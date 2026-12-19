import base64
import ctypes
import io
import json
import math
import mimetypes
import os
import shutil
import socket
import subprocess
import sys
import threading
import time
import uuid
import webbrowser
import zipfile
from ctypes import wintypes
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlparse

import cv2
import numpy as np
import onnxruntime as ort
from PIL import Image

if getattr(sys, "frozen", False):
    BASE_DIR = Path(getattr(sys, "_MEIPASS", Path(sys.executable).resolve().parent))
    DATA_DIR = Path(os.environ.get("LOCALAPPDATA", str(Path.home()))) / "PhotoID_Studio"
else:
    BASE_DIR = Path(__file__).resolve().parent
    DATA_DIR = BASE_DIR
STATIC_DIR = BASE_DIR / "static"
MODELS_DIR = BASE_DIR / "models"
ICON_PATH = BASE_DIR / "app.ico"
YUNET_PATH = MODELS_DIR / "yunet.onnx"
RMBG14_PATH = MODELS_DIR / "rmbg14.onnx"
ISNET_PATH = MODELS_DIR / "isnet.onnx"
HUMANSEG_PATH = MODELS_DIR / "pphumanseg.onnx"

_seg_session = None
_seg_model_type = None
_seg_provider = "CPU"
_seg_gpu_name = "CPU"
_hw_info_cache = None
_seg_lock = threading.Lock()
_face_lock = threading.Lock()
_startup_project_path: Path | None = None
_staged_files: dict[str, bytes] = {}
_staged_lock = threading.Lock()
_qt_confirm_exit_cb = None


def stage_bytes(data: bytes) -> str:
    token = uuid.uuid4().hex
    with _staged_lock:
        # Keep only most recent 5 staged items to bound memory
        if len(_staged_files) >= 5:
            oldest = next(iter(_staged_files))
            _staged_files.pop(oldest, None)
        _staged_files[token] = data
    return token


def pop_staged_bytes(token: str) -> bytes | None:
    with _staged_lock:
        return _staged_files.pop(token, None)


def _pick_best_dml_device() -> tuple[int, str, int]:
    """Return (device_id, adapter_name, dedicated_vram_mb) for strongest non-software GPU, or (-1, '', 0)."""
    global _hw_info_cache
    if _hw_info_cache is not None:
        return _hw_info_cache
    best = (-1, "", 0)
    if os.name != "nt":
        _hw_info_cache = best
        return best
    try:
        class GUID(ctypes.Structure):
            _fields_ = [
                ("Data1", wintypes.DWORD),
                ("Data2", wintypes.WORD),
                ("Data3", wintypes.WORD),
                ("Data4", ctypes.c_ubyte * 8),
            ]

        class LUID(ctypes.Structure):
            _fields_ = [("LowPart", wintypes.DWORD), ("HighPart", wintypes.LONG)]

        class DXGI_ADAPTER_DESC1(ctypes.Structure):
            _fields_ = [
                ("Description", wintypes.WCHAR * 128),
                ("VendorId", wintypes.UINT),
                ("DeviceId", wintypes.UINT),
                ("SubSysId", wintypes.UINT),
                ("Revision", wintypes.UINT),
                ("DedicatedVideoMemory", ctypes.c_size_t),
                ("DedicatedSystemMemory", ctypes.c_size_t),
                ("SharedSystemMemory", ctypes.c_size_t),
                ("AdapterLuid", LUID),
                ("Flags", wintypes.UINT),
            ]

        dxgi = ctypes.windll.dxgi
        iid = GUID(0x770AAE78, 0xF26F, 0x4DBA, (0xA8, 0x29, 0x25, 0x3C, 0x83, 0xD1, 0xB3, 0x87))
        factory = ctypes.c_void_p()
        hr = dxgi.CreateDXGIFactory1(ctypes.byref(iid), ctypes.byref(factory))
        if hr != 0 or not factory.value:
            _hw_info_cache = best
            return best

        def _com_method(obj_ptr, slot, restype, *argtypes):
            vtbl = ctypes.cast(
                ctypes.cast(obj_ptr, ctypes.POINTER(ctypes.c_void_p)).contents,
                ctypes.POINTER(ctypes.c_void_p),
            )
            return ctypes.WINFUNCTYPE(restype, ctypes.c_void_p, *argtypes)(vtbl[slot])

        enum_adapters = _com_method(factory.value, 12, ctypes.c_long, wintypes.UINT, ctypes.POINTER(ctypes.c_void_p))
        release_factory = _com_method(factory.value, 2, wintypes.ULONG)
        best_vram = -1
        idx = 0
        while True:
            adapter = ctypes.c_void_p()
            if enum_adapters(factory.value, idx, ctypes.byref(adapter)) < 0 or not adapter.value:
                break
            get_desc = _com_method(adapter.value, 10, ctypes.c_long, ctypes.POINTER(DXGI_ADAPTER_DESC1))
            release_adapter = _com_method(adapter.value, 2, wintypes.ULONG)
            desc = DXGI_ADAPTER_DESC1()
            if get_desc(adapter.value, ctypes.byref(desc)) >= 0:
                is_software = bool(desc.Flags & 2)
                vram = int(desc.DedicatedVideoMemory)
                if not is_software and vram > best_vram:
                    best_vram = vram
                    best = (idx, desc.Description.strip(), vram // (1024 * 1024))
            release_adapter(adapter.value)
            idx += 1
        release_factory(factory.value)
    except Exception:
        pass
    _hw_info_cache = best
    return best


def _target_seg_model() -> tuple[Path, str]:
    if RMBG14_PATH.is_file():
        return RMBG14_PATH, "rmbg14"
    if ISNET_PATH.is_file():
        return ISNET_PATH, "isnet"
    return HUMANSEG_PATH, "pphumanseg"


def _create_seg_session(model_path: Path, force_cpu: bool = False):
    avail = ort.get_available_providers()
    if not force_cpu and "DmlExecutionProvider" in avail:
        dev_id, gpu_name, _ = _pick_best_dml_device()
        if dev_id >= 0:
            try:
                opts = ort.SessionOptions()
                opts.enable_mem_pattern = False
                opts.execution_mode = ort.ExecutionMode.ORT_SEQUENTIAL
                sess = ort.InferenceSession(
                    str(model_path),
                    sess_options=opts,
                    providers=[("DmlExecutionProvider", {"device_id": dev_id}), "CPUExecutionProvider"],
                )
                if "DmlExecutionProvider" in sess.get_providers():
                    return sess, "DirectML", (gpu_name or f"GPU #{dev_id}")
            except Exception:
                pass

    opts = ort.SessionOptions()
    opts.intra_op_num_threads = max(1, min(6, os.cpu_count() or 2))
    opts.inter_op_num_threads = 1
    sess = ort.InferenceSession(str(model_path), sess_options=opts, providers=["CPUExecutionProvider"])
    return sess, "CPU", "CPU"


def get_seg_session(force_cpu: bool = False):
    global _seg_session, _seg_model_type, _seg_provider, _seg_gpu_name
    with _seg_lock:
        if _seg_session is None or (force_cpu and _seg_provider != "CPU"):
            model_path, model_type = _target_seg_model()
            _seg_session, _seg_provider, _seg_gpu_name = _create_seg_session(model_path, force_cpu=force_cpu)
            _seg_model_type = model_type
    return _seg_session, _seg_model_type, _seg_provider, _seg_gpu_name


def get_hardware_summary() -> dict:
    _, model_type = _target_seg_model()
    if _seg_session is not None:
        return {
            "provider": _seg_provider,
            "gpuName": _seg_gpu_name,
            "model": _seg_model_type or model_type,
            "warmedUp": True,
        }
    avail = ort.get_available_providers()
    if "DmlExecutionProvider" in avail:
        dev_id, gpu_name, _ = _pick_best_dml_device()
        if dev_id >= 0:
            return {
                "provider": "DirectML",
                "gpuName": gpu_name or "GPU",
                "model": model_type,
                "warmedUp": False,
            }
    return {"provider": "CPU", "gpuName": "CPU", "model": model_type, "warmedUp": False}


def warmup_models():
    try:
        get_seg_session()
    except Exception:
        pass


def decode_data_url(data_url: str) -> np.ndarray:
    """Decode a base64 data URL into an OpenCV BGR uint8 image."""
    if "," in data_url:
        _, b64_data = data_url.split(",", 1)
    else:
        b64_data = data_url
    raw = base64.b64decode(b64_data)
    arr = np.frombuffer(raw, dtype=np.uint8)
    img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if img is None:
        raise ValueError("Görüntü çözümlenemedi.")
    return img


def encode_png_data_url(img: np.ndarray) -> str:
    ok, buf = cv2.imencode(".png", img)
    if not ok:
        raise ValueError("PNG kodlama hatası.")
    return "data:image/png;base64," + base64.b64encode(buf.tobytes()).decode("ascii")


def guided_filter(guide_gray: np.ndarray, src: np.ndarray, radius: int = 8, eps: float = 1e-3) -> np.ndarray:
    """Fast edge-aware guided filter using OpenCV boxFilter."""
    mean_i = cv2.boxFilter(guide_gray, cv2.CV_32F, (radius, radius))
    mean_p = cv2.boxFilter(src, cv2.CV_32F, (radius, radius))
    mean_ip = cv2.boxFilter(guide_gray * src, cv2.CV_32F, (radius, radius))
    cov_ip = mean_ip - mean_i * mean_p

    mean_ii = cv2.boxFilter(guide_gray * guide_gray, cv2.CV_32F, (radius, radius))
    var_i = mean_ii - mean_i * mean_i

    a = cov_ip / (var_i + eps)
    b = mean_p - a * mean_i

    mean_a = cv2.boxFilter(a, cv2.CV_32F, (radius, radius))
    mean_b = cv2.boxFilter(b, cv2.CV_32F, (radius, radius))
    q = mean_a * guide_gray + mean_b
    return np.clip(q, 0.0, 1.0)


def _decontaminate_fringe(bgr: np.ndarray, alpha_f: np.ndarray) -> np.ndarray:
    """Build transparent-interior RGBA overlay with foreground-color-propagated fringe pixels."""
    h, w = bgr.shape[:2]
    scale = min(1.0, 960.0 / max(h, w))
    sw, sh = max(1, int(round(w * scale))), max(1, int(round(h * scale)))
    bgr_s = (
        cv2.resize(bgr, (sw, sh), interpolation=cv2.INTER_AREA)
        if scale < 1.0
        else bgr
    ).astype(np.float32)
    alpha_s = (
        cv2.resize(alpha_f, (sw, sh), interpolation=cv2.INTER_LINEAR)
        if scale < 1.0
        else alpha_f
    ).astype(np.float32)

    known = (alpha_s >= 0.94).astype(np.float32)
    col_sum = bgr_s * known[:, :, None]
    w_sum = known.copy()
    for _ in range(10):
        blur_col = cv2.boxFilter(col_sum, -1, (5, 5), normalize=False)
        blur_w = cv2.boxFilter(w_sum, -1, (5, 5), normalize=False)
        fill = (w_sum < 0.5) & (blur_w > 1e-4)
        if not np.any(fill):
            break
        new_col = blur_col / np.maximum(blur_w[:, :, None], 1e-4)
        col_sum = np.where(fill[:, :, None], new_col, col_sum)
        w_sum = np.where(fill, 1.0, w_sum)

    fg_clean_s = np.where(w_sum[:, :, None] > 0.1, col_sum, bgr_s)
    fg_clean = (
        cv2.resize(fg_clean_s, (w, h), interpolation=cv2.INTER_LINEAR)
        if scale < 1.0
        else fg_clean_s
    )

    edge_strength = np.where(
        (alpha_f > 0.02) & (alpha_f < 0.94),
        np.clip((0.94 - alpha_f) / 0.55, 0.0, 1.0),
        0.0,
    )
    rgba = np.zeros((h, w, 4), dtype=np.uint8)
    rgba[:, :, :3] = np.clip(fg_clean, 0, 255).astype(np.uint8)
    rgba[:, :, 3] = np.clip(edge_strength * 255.0, 0, 255).astype(np.uint8)
    return rgba


def _refine_portrait_alpha(bgr: np.ndarray, raw_alpha_01: np.ndarray) -> np.ndarray:
    """Suppress background haze and snap boundary transitions to true image edges."""
    h, w = bgr.shape[:2]
    alpha_clean = np.clip((raw_alpha_01 - 0.38) / (0.86 - 0.38), 0.0, 1.0)
    scale = min(1.0, 1024.0 / max(h, w))
    gh, gw = max(1, int(round(h * scale))), max(1, int(round(w * scale)))
    guide_s = cv2.resize(bgr, (gw, gh), interpolation=cv2.INTER_AREA) if scale < 1.0 else bgr
    guide_gray = cv2.cvtColor(guide_s, cv2.COLOR_BGR2GRAY).astype(np.float32) / 255.0
    alpha_s = cv2.resize(alpha_clean, (gw, gh), interpolation=cv2.INTER_LINEAR) if scale < 1.0 else alpha_clean
    radius = max(5, int(round(min(gw, gh) * 0.008)))
    guided_s = guided_filter(guide_gray, alpha_s, radius=radius, eps=8e-4)
    guided = cv2.resize(guided_s, (w, h), interpolation=cv2.INTER_CUBIC) if scale < 1.0 else guided_s
    band = np.clip(1.0 - np.abs(alpha_clean - 0.5) * 2.0, 0.0, 1.0)
    blended = alpha_clean * (1.0 - 0.40 * band) + guided * (0.40 * band)
    return np.clip(blended, 0.0, 1.0).astype(np.float32)


def _run_seg_inference(session, model_type: str, rgb: np.ndarray) -> np.ndarray:
    input_name = session.get_inputs()[0].name
    if model_type in ("rmbg14", "isnet"):
        resized = cv2.resize(rgb, (1024, 1024), interpolation=cv2.INTER_AREA).astype(np.float32)
        norm = resized / 255.0 - 0.5
        inp = np.transpose(norm, (2, 0, 1))[np.newaxis, ...].astype(np.float32)
        out = session.run(None, {input_name: inp})[0][0, 0].astype(np.float32)
        if model_type == "rmbg14":
            mi, ma = float(out.min()), float(out.max())
            if ma - mi > 1e-3:
                out = (out - mi) / (ma - mi)
            else:
                out = np.clip(out, 0.0, 1.0)
        return out

    resized = cv2.resize(rgb, (192, 192), interpolation=cv2.INTER_AREA).astype(np.float32)
    norm = (resized / 255.0 - 0.5) / 0.5
    inp = np.transpose(norm, (2, 0, 1))[np.newaxis, ...].astype(np.float32)
    return session.run(None, {input_name: inp})[0][0].astype(np.float32)


def compute_portrait_alpha(bgr: np.ndarray) -> tuple[np.ndarray, np.ndarray, dict]:
    """Run RMBG-1.4/IS-Net (DirectML GPU or CPU) -> (alpha_u8, fg_edge_rgba, hw_meta)."""
    h, w = bgr.shape[:2]
    rgb = cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)
    session, model_type, provider, gpu_name = get_seg_session()
    try:
        out = _run_seg_inference(session, model_type, rgb)
    except Exception:
        if provider != "CPU":
            session, model_type, provider, gpu_name = get_seg_session(force_cpu=True)
            out = _run_seg_inference(session, model_type, rgb)
        else:
            raise

    meta = {"provider": provider, "gpuName": gpu_name, "model": model_type}
    if model_type in ("rmbg14", "isnet"):
        raw_alpha = cv2.resize(out, (w, h), interpolation=cv2.INTER_CUBIC)
        alpha_f = _refine_portrait_alpha(bgr, np.clip(raw_alpha, 0.0, 1.0))
        fg_edge = _decontaminate_fringe(bgr, alpha_f)
        return np.clip(alpha_f * 255.0, 0, 255).astype(np.uint8), fg_edge, meta

    # Fallback: PP-HumanSeg 192x192 + guided edge refinement
    max_logit = np.max(out, axis=0, keepdims=True)
    exp_logits = np.exp(out - max_logit)
    probs = exp_logits / np.sum(exp_logits, axis=0, keepdims=True)
    fg_prob_small = probs[1].astype(np.float32)

    scale = min(1.0, 1200.0 / max(h, w))
    gh, gw = max(1, int(round(h * scale))), max(1, int(round(w * scale)))
    fg_prob = cv2.resize(fg_prob_small, (gw, gh), interpolation=cv2.INTER_CUBIC)
    guide_small = cv2.resize(bgr, (gw, gh), interpolation=cv2.INTER_AREA)
    guide_gray = cv2.cvtColor(guide_small, cv2.COLOR_BGR2GRAY).astype(np.float32) / 255.0

    radius = max(4, int(round(min(gw, gh) * 0.014)))
    refined = guided_filter(guide_gray, fg_prob, radius=radius, eps=1.5e-3)
    refined = np.clip((refined - 0.32) / (0.74 - 0.32), 0.0, 1.0)
    if (gw, gh) != (w, h):
        refined = cv2.resize(refined, (w, h), interpolation=cv2.INTER_CUBIC)

    fg_edge = _decontaminate_fringe(bgr, refined)
    return np.clip(refined * 255.0, 0, 255).astype(np.uint8), fg_edge, meta


def analyze_face_and_bg(bgr: np.ndarray) -> dict:
    """Detect face + landmarks using YuNet and check background uniformity."""
    h, w = bgr.shape[:2]

    # Perimeter background check (top, left-upper, right-upper strips)
    pad_w = max(8, int(w * 0.08))
    pad_h = max(8, int(h * 0.08))
    samples = np.concatenate([
        bgr[0:pad_h, :, :].reshape(-1, 3),
        bgr[0:int(h * 0.5), 0:pad_w, :].reshape(-1, 3),
        bgr[0:int(h * 0.5), w - pad_w:w, :].reshape(-1, 3),
    ], axis=0)
    mean_bgr = np.mean(samples, axis=0)
    std_bgr = np.std(samples, axis=0)
    bg_brightness = float(np.mean(mean_bgr))
    bg_std = float(np.mean(std_bgr))

    # Downscale large images for fast, consistent YuNet detection
    det_scale = min(1.0, 800.0 / max(h, w))
    dw, dh = max(32, int(round(w * det_scale))), max(32, int(round(h * det_scale)))
    det_img = cv2.resize(bgr, (dw, dh), interpolation=cv2.INTER_AREA) if det_scale < 1.0 else bgr

    with _face_lock:
        detector = cv2.FaceDetectorYN.create(
            str(YUNET_PATH), "", (dw, dh), score_threshold=0.55, nms_threshold=0.3, top_k=10
        )
        _, faces = detector.detect(det_img)

    if faces is None or len(faces) == 0:
        return {
            "faceCount": 0,
            "imageWidth": w,
            "imageHeight": h,
            "bgBrightness": round(bg_brightness, 1),
            "bgUniformityStd": round(bg_std, 1),
        }

    # Pick largest face
    faces_sorted = sorted(faces, key=lambda f: f[2] * f[3], reverse=True)
    f = faces_sorted[0]
    fx, fy, fw, fh = float(f[0] / dw), float(f[1] / dh), float(f[2] / dw), float(f[3] / dh)
    # YuNet landmarks: [4,5]=right eye, [6,7]=left eye, [8,9]=nose, [10,11]=right mouth, [12,13]=left mouth
    re_x, re_y = float(f[4] / dw), float(f[5] / dh)
    le_x, le_y = float(f[6] / dw), float(f[7] / dh)
    if re_x > le_x:
        re_x, le_x = le_x, re_x
        re_y, le_y = le_y, re_y

    nose_x, nose_y = float(f[8] / dw), float(f[9] / dh)
    rm_x, rm_y = float(f[10] / dw), float(f[11] / dh)
    lm_x, lm_y = float(f[12] / dw), float(f[13] / dh)
    if rm_x > lm_x:
        rm_x, lm_x = lm_x, rm_x
        rm_y, lm_y = lm_y, rm_y

    eye_dx_px = max(1.0, (le_x - re_x) * w)
    eye_dy_px = (le_y - re_y) * h
    eye_roll = math.degrees(math.atan2(eye_dy_px, eye_dx_px))

    raw_eye_mid_x = (re_x + le_x) / 2.0
    eye_mid_y = (re_y + le_y) / 2.0
    mouth_mid_x = (rm_x + lm_x) / 2.0
    mouth_mid_y = (rm_y + lm_y) / 2.0

    # Combine eye line, mouth line, and eye-to-mouth vertical symmetry axis to ignore single-eye noise
    roll_cues = [eye_roll]
    mouth_dx_px = (lm_x - rm_x) * w
    if mouth_dx_px > eye_dx_px * 0.35:
        mouth_roll = math.degrees(math.atan2((lm_y - rm_y) * h, mouth_dx_px))
        roll_cues.append(mouth_roll)
    axis_dy_px = (mouth_mid_y - eye_mid_y) * h
    if axis_dy_px > eye_dx_px * 0.35:
        axis_roll = -math.degrees(math.atan2((mouth_mid_x - raw_eye_mid_x) * w, axis_dy_px))
        roll_cues.append(axis_roll)

    roll_sorted = sorted(roll_cues)
    roll_deg = roll_sorted[len(roll_sorted) // 2]

    # Blend eye midpoint with nose bridge and mouth midpoint so horizontal alignment sits on true facial midline
    eye_mid_x = 0.55 * raw_eye_mid_x + 0.30 * nose_x + 0.15 * mouth_mid_x

    # Preserve natural full head estimate even if top of hair approaches upper image border
    raw_head_top = fy - fh * 0.20
    raw_chin = fy + fh * 1.02
    head_top_y = float(max(0.0, raw_head_top))
    chin_y = float(min(1.0, raw_chin))
    head_height = float(max(0.05, raw_chin - raw_head_top))

    return {
        "faceCount": int(len(faces)),
        "confidence": round(float(f[14]), 3),
        "imageWidth": int(w),
        "imageHeight": int(h),
        "bbox": [round(fx, 4), round(fy, 4), round(fw, 4), round(fh, 4)],
        "eyeMid": [round(float(eye_mid_x), 4), round(float(eye_mid_y), 4)],
        "rightEye": [round(re_x, 4), round(re_y, 4)],
        "leftEye": [round(le_x, 4), round(le_y, 4)],
        "rollDeg": round(float(roll_deg), 2),
        "headTopY": round(head_top_y, 4),
        "chinY": round(chin_y, 4),
        "headHeight": round(head_height, 4),
        "bgBrightness": round(bg_brightness, 1),
        "bgUniformityStd": round(bg_std, 1),
    }


def stamp_dpi_image(data_url: str, fmt: str = "jpeg", dpi: int = 600) -> tuple[bytes, str]:
    """Re-encode an exported PNG/JPEG canvas image with explicit DPI metadata."""
    dpi = max(150, min(1200, int(dpi)))
    if "," in data_url:
        _, b64_data = data_url.split(",", 1)
    else:
        b64_data = data_url
    raw = base64.b64decode(b64_data)
    im = Image.open(io.BytesIO(raw))
    out = io.BytesIO()
    fmt_lower = fmt.lower()
    if fmt_lower in ("jpg", "jpeg"):
        if im.mode in ("RGBA", "LA", "P"):
            bg = Image.new("RGB", im.size, (255, 255, 255))
            if im.mode == "P":
                im = im.convert("RGBA")
            bg.paste(im, mask=im.split()[-1] if im.mode in ("RGBA", "LA") else None)
            im = bg
        else:
            im = im.convert("RGB")
        im.save(out, format="JPEG", quality=98, subsampling=0, dpi=(dpi, dpi))
        return out.getvalue(), "image/jpeg"
    elif fmt_lower == "webp":
        im = im.convert("RGB")
        im.save(out, format="WEBP", quality=96, method=6)
        return out.getvalue(), "image/webp"
    elif fmt_lower == "pdf":
        if im.mode != "RGB":
            im = im.convert("RGB")
        im.save(out, format="PDF", resolution=float(dpi))
        return out.getvalue(), "application/pdf"
    else:
        im.save(out, format="PNG", dpi=(dpi, dpi))
        return out.getvalue(), "image/png"


def build_zip_bundle(files: list[dict], readme_text: str = "") -> bytes:
    """Package multiple exported images/PDFs and a readme into a single ZIP archive."""
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, mode="w", compression=zipfile.ZIP_DEFLATED) as zf:
        for item in files:
            data_bytes, _ = stamp_dpi_image(
                item["image"],
                fmt=item.get("format", "jpeg"),
                dpi=int(item.get("dpi", 600)),
            )
            zf.writestr(item["name"], data_bytes)
        if readme_text:
            zf.writestr("BILGI_OKUYUN.txt", readme_text.encode("utf-8"))
    return buf.getvalue()


class StudioHandler(BaseHTTPRequestHandler):
    def log_message(self, format, *args):
        # Keep console quiet unless error
        pass

    def _send_json(self, status: int, payload: dict):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def _read_json(self) -> dict:
        length = int(self.headers.get("Content-Length", "0"))
        if length == 0:
            return {}
        if length < 0 or length > 80 * 1024 * 1024:
            raise ValueError("Geçersiz istek boyutu.")
        raw = self.rfile.read(length)
        return json.loads(raw.decode("utf-8"))

    def do_GET(self):
        path = self.path.split("?", 1)[0]
        if path == "/":
            target = STATIC_DIR / "index.html"
        elif path.startswith("/static/"):
            rel = path[len("/static/"):]
            target = (STATIC_DIR / rel).resolve()
            if not str(target).startswith(str(STATIC_DIR.resolve())):
                self.send_error(403)
                return
        elif path == "/api/health":
            hw = get_hardware_summary()
            self._send_json(200, {"ok": True, **hw})
            return
        elif path.startswith("/api/download-staged/"):
            token = path[len("/api/download-staged/"):].strip("/")
            raw = pop_staged_bytes(token)
            if raw is None:
                self.send_error(404, "Dosya bulunamadi.")
                return
            qs = parse_qs(urlparse(self.path).query)
            filename = unquote(qs.get("name", ["dosya.bin"])[0]).replace('"', "")
            mime, _ = mimetypes.guess_type(filename)
            self.send_response(200)
            self.send_header("Content-Type", mime or "application/octet-stream")
            self.send_header("Content-Disposition", f'attachment; filename="{filename}"')
            self.send_header("Content-Length", str(len(raw)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(raw)
            return
        elif path == "/api/startup-project":
            global _startup_project_path
            if _startup_project_path and _startup_project_path.is_file():
                try:
                    data = json.loads(_startup_project_path.read_text(encoding="utf-8"))
                    _startup_project_path = None
                    self._send_json(200, {"project": data})
                except Exception as exc:
                    _startup_project_path = None
                    self._send_json(400, {"error": str(exc)})
            else:
                self._send_json(200, {"project": None})
            return
        else:
            self.send_error(404)
            return

        if not target.is_file():
            self.send_error(404)
            return

        mime, _ = mimetypes.guess_type(str(target))
        data = target.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", (mime or "application/octet-stream") + ("; charset=utf-8" if mime and mime.startswith("text/") else ""))
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(data)

    def do_POST(self):
        path = self.path.split("?", 1)[0]
        try:
            body = self._read_json()
            if path == "/api/analyze":
                bgr = decode_data_url(body["image"])
                result = analyze_face_and_bg(bgr)
                self._send_json(200, result)
            elif path == "/api/remove-bg":
                bgr = decode_data_url(body["image"])
                alpha, fg_edge, hw_meta = compute_portrait_alpha(bgr)
                # Return RGBA mask + decontaminated edge overlay so full-res core pixels stay crisp
                rgba = np.zeros((bgr.shape[0], bgr.shape[1], 4), dtype=np.uint8)
                rgba[:, :, :3] = 255
                rgba[:, :, 3] = alpha
                self._send_json(200, {
                    "mask": encode_png_data_url(rgba),
                    "fgEdge": encode_png_data_url(fg_edge),
                    **hw_meta,
                })
            elif path == "/api/stamp-dpi":
                fmt = body.get("format", "jpeg")
                dpi = int(body.get("dpi", 600))
                filename = body.get("filename", f"biyometrik.{fmt}")
                data_bytes, mime = stamp_dpi_image(body["image"], fmt=fmt, dpi=dpi)
                if body.get("stage"):
                    token = stage_bytes(data_bytes)
                    self._send_json(200, {"token": token, "filename": filename})
                    return
                self.send_response(200)
                self.send_header("Content-Type", mime)
                self.send_header("Content-Disposition", f'attachment; filename="{filename}"')
                self.send_header("Content-Length", str(len(data_bytes)))
                self.end_headers()
                self.wfile.write(data_bytes)
            elif path == "/api/export-bundle":
                zip_bytes = build_zip_bundle(
                    body.get("files", []), readme_text=body.get("readme", "")
                )
                zip_name = body.get("zipName", "PhotoID_Studio_Paket.zip")
                if body.get("stage"):
                    token = stage_bytes(zip_bytes)
                    self._send_json(200, {"token": token, "filename": zip_name})
                    return
                self.send_response(200)
                self.send_header("Content-Type", "application/zip")
                self.send_header("Content-Disposition", f'attachment; filename="{zip_name}"')
                self.send_header("Content-Length", str(len(zip_bytes)))
                self.end_headers()
                self.wfile.write(zip_bytes)
            elif path == "/api/stage-text":
                text_bytes = body["text"].encode("utf-8")
                token = stage_bytes(text_bytes)
                self._send_json(200, {"token": token, "filename": body.get("filename", "proje.photoid")})
            elif path == "/api/confirm-exit":
                if _qt_confirm_exit_cb is not None:
                    _qt_confirm_exit_cb()
                self._send_json(200, {"ok": True})
            else:
                self.send_error(404)
        except Exception as exc:
            self._send_json(400, {"error": str(exc)})


def find_free_port(preferred: int = 8765) -> int:
    for port in [preferred] + list(range(8766, 8800)):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            try:
                s.bind(("127.0.0.1", port))
                return port
            except OSError:
                continue
    return 0


def find_app_browser() -> str | None:
    """Locate Chrome or Edge executable for clean frameless app-window mode."""
    candidates = [
        shutil.which("msedge"),
        shutil.which("chrome"),
        os.path.expandvars(r"%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"),
        os.path.expandvars(r"%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"),
        os.path.expandvars(r"%ProgramFiles%\Google\Chrome\Application\chrome.exe"),
        os.path.expandvars(r"%LocalAppData%\Google\Chrome\Application\chrome.exe"),
    ]
    for path in candidates:
        if path and os.path.isfile(path):
            return path
    return None


def launch_desktop_window(url: str, server: ThreadingHTTPServer):
    browser_exe = find_app_browser()
    if not browser_exe:
        webbrowser.open(url)
        return

    profile_dir = DATA_DIR / ".app_profile"
    profile_dir.mkdir(parents=True, exist_ok=True)
    cmd = [
        browser_exe,
        f"--app={url}",
        "--window-size=1380,860",
        f"--user-data-dir={profile_dir}",
        "--no-first-run",
        "--no-default-browser-check",
    ]
    t0 = time.time()
    proc = subprocess.Popen(cmd)
    proc.wait()
    # If the standalone window ran for >2s and the user closed it, shut down cleanly
    if time.time() - t0 > 2.0:
        server.shutdown()


class FastHTTPServer(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = True


def launch_native_window(url: str, server: ThreadingHTTPServer) -> bool:
    global _qt_confirm_exit_cb
    try:
        from PySide6.QtCore import QObject, QSize, QUrl, Signal
        from PySide6.QtGui import QColor, QIcon
        from PySide6.QtPrintSupport import QPrintDialog, QPrinter
        from PySide6.QtWebEngineCore import QWebEnginePage, QWebEngineProfile, QWebEngineSettings
        from PySide6.QtWebEngineWidgets import QWebEngineView
        from PySide6.QtWidgets import QApplication, QFileDialog, QMainWindow
    except Exception:
        return False

    if os.name == "nt":
        try:
            ctypes.windll.shell32.SetCurrentProcessExplicitAppUserModelID("mvklabs.PhotoIDStudio.Desktop.1")
        except Exception:
            pass

    qt_app = QApplication.instance() or QApplication(sys.argv)
    qt_app.setApplicationName("PhotoID Studio")
    app_icon = QIcon()
    if ICON_PATH.is_file():
        app_icon.addFile(str(ICON_PATH))
    logo_png = STATIC_DIR / "logo.png"
    if logo_png.is_file():
        app_icon.addFile(str(logo_png), QSize(256, 256))
    if not app_icon.isNull():
        qt_app.setWindowIcon(app_icon)

    storage_dir = DATA_DIR / "qt_cache"
    storage_dir.mkdir(parents=True, exist_ok=True)
    profile = QWebEngineProfile("PhotoIDStudio", qt_app)
    profile.setPersistentStoragePath(str(storage_dir))
    profile.setCachePath(str(storage_dir / "cache"))

    class ExitBridge(QObject):
        exit_requested = Signal()

    exit_bridge = ExitBridge()

    class StudioWindow(QMainWindow):
        def __init__(self):
            super().__init__()
            self.allow_close = False
            self.setWindowTitle("PhotoID Studio — Biyometrik Fotoğraf Stüdyosu")
            if not app_icon.isNull():
                self.setWindowIcon(app_icon)
            self.resize(1380, 860)
            self.setMinimumSize(1040, 680)
            self.setStyleSheet("QMainWindow { background-color: #0b0f17; }")

            self.view = QWebEngineView(self)
            self.page = QWebEnginePage(profile, self.view)
            self.view.setPage(self.page)
            self.page.setBackgroundColor(QColor("#0b0f17"))

            settings = self.page.settings()
            settings.setAttribute(QWebEngineSettings.WebAttribute.LocalContentCanAccessRemoteUrls, True)
            settings.setAttribute(QWebEngineSettings.WebAttribute.JavascriptCanAccessClipboard, True)

            self.page.featurePermissionRequested.connect(self._on_permission)
            self.page.printRequested.connect(self._on_print_requested)
            self.setCentralWidget(self.view)
            self.view.load(QUrl(url))

        def _on_permission(self, origin, feature):
            if origin.host() in ("127.0.0.1", "localhost") and feature in (
                QWebEnginePage.Feature.MediaVideoCapture,
                QWebEnginePage.Feature.MediaAudioCapture,
                QWebEnginePage.Feature.MediaAudioVideoCapture,
            ):
                self.page.setFeaturePermission(
                    origin, feature, QWebEnginePage.PermissionPolicy.PermissionGrantedByUser
                )
            else:
                self.page.setFeaturePermission(
                    origin, feature, QWebEnginePage.PermissionPolicy.PermissionDeniedByUser
                )

        def _on_print_requested(self):
            printer = QPrinter(QPrinter.PrinterMode.HighResolution)
            dlg = QPrintDialog(printer, self)
            dlg.setWindowTitle("PhotoID Studio — Yazdır")
            if dlg.exec():
                self.view.print(printer)

        def closeEvent(self, event):
            if self.allow_close:
                event.accept()
                return
            event.ignore()

            def _after_js(ok):
                if not ok:
                    self.allow_close = True
                    self.close()

            self.page.runJavaScript(
                "window.showCloseConfirmModal ? (window.showCloseConfirmModal(), true) : false",
                _after_js,
            )

    win = StudioWindow()

    def _force_exit():
        win.allow_close = True
        win.close()
        qt_app.quit()

    exit_bridge.exit_requested.connect(_force_exit)
    _qt_confirm_exit_cb = exit_bridge.exit_requested.emit

    def on_download_requested(download):
        suggested = download.downloadFileName() or "biyometrik.jpg"
        default_dir = Path.home() / "Downloads"
        if not default_dir.is_dir():
            default_dir = Path.home()
        ext = os.path.splitext(suggested)[1].lower().lstrip(".")
        flt = f"{ext.upper()} Dosyası (*.{ext});;Tüm Dosyalar (*.*)" if ext else "Tüm Dosyalar (*.*)"
        target_path, _ = QFileDialog.getSaveFileName(
            win, "Farklı Kaydet — PhotoID Studio", str(default_dir / suggested), flt
        )
        if not target_path:
            download.cancel()
            return
        p = Path(target_path)
        download.setDownloadDirectory(str(p.parent))
        download.setDownloadFileName(p.name)
        download.accept()

        def _on_finished():
            if download.isFinished():
                safe_path = json.dumps(str(p))
                win.page.runJavaScript(
                    f"(() => {{ const s = document.getElementById('stageStatus'); if (s) s.textContent = '✅ Kaydedildi: ' + {safe_path}; }})()"
                )

        download.isFinishedChanged.connect(_on_finished)

    profile.downloadRequested.connect(on_download_requested)

    win.show()
    try:
        qt_app.exec()
    finally:
        _qt_confirm_exit_cb = None
        server.shutdown()
        server.server_close()
    return True


def main():
    global _startup_project_path
    no_browser = "--no-browser" in sys.argv
    for arg in sys.argv[1:]:
        if not arg.startswith("--") and arg.lower().endswith(".photoid") and os.path.isfile(arg):
            _startup_project_path = Path(arg).resolve()
            break
    port = find_free_port(8765)
    server = FastHTTPServer(("127.0.0.1", port), StudioHandler)
    srv_thread = threading.Thread(target=server.serve_forever, daemon=True)
    srv_thread.start()
    url = f"http://127.0.0.1:{port}"
    if sys.stdout:
        print(f"PhotoID Studio calisiyor: {url}", flush=True)
    threading.Timer(2.0, warmup_models).start()
    if not no_browser:
        if launch_native_window(url, server):
            return
        threading.Timer(0.4, lambda: launch_desktop_window(url, server)).start()
    try:
        while srv_thread.is_alive():
            srv_thread.join(timeout=0.5)
    except KeyboardInterrupt:
        if sys.stdout:
            print("\nKapatiliyor...")
    finally:
        server.shutdown()
        server.server_close()


if __name__ == "__main__":
    main()
