const PRESETS = {
  tr_bio: {
    name: "Türkiye Biyometrik",
    wMm: 50,
    hMm: 60,
    headMin: 0.55,
    headMax: 0.68,
    headTarget: 0.61,
    eyeTargetY: 0.43,
    bgLabel: "Düz Beyaz",
  },
  tr_vesikalik: {
    name: "Türkiye Vesikalık",
    wMm: 45,
    hMm: 60,
    headMin: 0.50,
    headMax: 0.65,
    headTarget: 0.57,
    eyeTargetY: 0.42,
    bgLabel: "Beyaz / Açık Fon",
  },
  eu_schengen: {
    name: "Schengen / AB Pasaport",
    wMm: 35,
    hMm: 45,
    headMin: 0.70,
    headMax: 0.80,
    headTarget: 0.75,
    eyeTargetY: 0.43,
    bgLabel: "Açık Gri / Beyaz",
  },
  us_visa: {
    name: "ABD Vize / Green Card",
    wMm: 51,
    hMm: 51,
    headMin: 0.50,
    headMax: 0.69,
    headTarget: 0.60,
    eyeTargetY: 0.42,
    bgLabel: "Saf Beyaz",
  },
  uk_passport: {
    name: "İngiltere Pasaport",
    wMm: 35,
    hMm: 45,
    headMin: 0.64,
    headMax: 0.76,
    headTarget: 0.70,
    eyeTargetY: 0.44,
    bgLabel: "Açık Gri / Krem",
  },
  custom: {
    name: "Özel Ölçü",
    wMm: 50,
    hMm: 60,
    headMin: 0.55,
    headMax: 0.75,
    headTarget: 0.62,
    eyeTargetY: 0.43,
    bgLabel: "Düz Beyaz",
  },
};

const PAPERS = {
  "10x15": { name: "10 × 15 cm (4×6\")", wMm: 101.6, hMm: 152.4 },
  "13x18": { name: "13 × 18 cm (5×7\")", wMm: 127.0, hMm: 177.8 },
  a4: { name: "A4 (210 × 297 mm)", wMm: 210.0, hMm: 297.0 },
};

const state = {
  presetKey: "tr_bio",
  sourceCanvas: null,
  maskCanvas: null,
  fgEdgeCanvas: null,
  featheredMaskCanvas: null,
  compositeCanvas: null,
  hasMask: false,
  sourceExt: "jpg",
  bgColor: "#FFFFFF",
  tighten: 1.0,
  feather: 0.5,
  zoom: 1.0,
  rotateDeg: 0.0,
  shoulderTiltDeg: 0.0,
  centerX: 0.5,
  centerY: 0.5,
  brightness: 0,
  contrast: 0,
  warmth: 0,
  showGuides: true,
  compareOriginal: false,
  analysis: null,
  stream: null,
  brushMode: null, // null | 'erase' | 'restore'
  brushSize: 18,
  targetCount: null, // null = auto fill max capacity
  undoStack: [],
  redoStack: [],
  pendingSnapshot: null,
  wheelSnapshotTaken: false,
  wheelTimer: null,
  isDragging: false,
  isPainting: false,
  dragStartX: 0,
  dragStartY: 0,
  viewW: 360,
  viewH: 432,
};

const el = {};

function $(id) {
  return document.getElementById(id);
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function getPreset() {
  const base = PRESETS[state.presetKey];
  if (state.presetKey === "custom") {
    const wMm = clamp(parseFloat(el.customWidth.value) || 50, 15, 150);
    const hMm = clamp(parseFloat(el.customHeight.value) || 60, 15, 150);
    return { ...base, wMm, hMm };
  }
  return base;
}

function getSelectedDpi() {
  return (el.dpiSelect && parseInt(el.dpiSelect.value, 10)) || 600;
}

function getExportPx(preset = getPreset(), dpi = getSelectedDpi()) {
  return {
    w: Math.round((preset.wMm / 25.4) * dpi),
    h: Math.round((preset.hMm / 25.4) * dpi),
  };
}

function initElements() {
  [
    "presetSelect", "customSizeRow", "customWidth", "customHeight", "presetSpecs", "btnOneClickTR",
    "cameraSelect", "chkMirror", "chkTimer", "btnStartCam", "btnCapture",
    "btnModeCamera", "fileInput", "btnSaveProject", "btnQuickExport", "btnAutoAlign",
    "sliderZoom", "valZoom", "sliderRotate", "valRotate", "sliderShoulder", "valShoulder",
    "chkGuides", "btnResetTransform",
    "countdownBadge", "btnCamSnap", "btnCamCancel", "btnEmptyCam",
    "stageStatus", "btnUndo", "btnRedo", "btnToggleGuides", "btnCompare", "dropZone", "emptyState", "cameraWrapper", "cameraVideo",
    "editorWrapper", "canvasShell", "studioCanvas", "guideCanvas", "brushCursorCanvas",
    "loadingOverlay", "loadingText",
    "btnRemoveBg", "sliderTighten", "valTighten", "sliderFeather", "valFeather",
    "btnBrushErase", "btnBrushRestore", "btnBrushOff", "sliderBrushSize", "valBrushSize",
    "sliderBrightness", "valBrightness", "sliderContrast", "valContrast",
    "sliderWarmth", "valWarmth", "btnAutoTone", "btnResetTone",
    "btnRunCheck", "checkList",
    "dpiSelect", "btnDownloadJpg", "btnDownloadPng", "btnDownloadOrigExt", "btnSaveProjectPrint",
    "paperSelect", "orientationSelect", "photoCountInput", "gapSelect", "chkCutMarks",
    "sheetPreviewCanvas", "sheetMeta", "btnDownloadSheet", "btnDownloadPdf", "btnDownloadBundle", "btnPrintSheet",
    "closeModal", "btnModalSave", "btnModalCancel", "btnModalConfirm",
  ].forEach((id) => {
    el[id] = $(id);
  });
}

function updatePresetUI() {
  const p = getPreset();
  const dpi = getSelectedDpi();
  const px = getExportPx(p, dpi);
  el.customSizeRow.classList.toggle("hidden", state.presetKey !== "custom");
  el.presetSpecs.innerHTML = `
    <div><strong>Boyut:</strong> ${p.wMm} × ${p.hMm} mm (${px.w} × ${px.h} px @ ${dpi} DPI)</div>
    <div><strong>Baş Oranı:</strong> %${Math.round(p.headMin * 100)} – %${Math.round(p.headMax * 100)} • <strong>Fon:</strong> ${p.bgLabel}</div>
  `;
  resizeStudioCanvases();
  renderAll();
}

function resizeStudioCanvases() {
  const p = getPreset();
  const ratio = p.wMm / p.hMm;
  const maxH = Math.min(480, Math.max(300, window.innerHeight - 210));
  const maxW = Math.min(480, Math.max(260, window.innerWidth - 720));
  let h = maxH;
  let w = h * ratio;
  if (w > maxW) {
    w = maxW;
    h = w / ratio;
  }
  state.viewW = Math.round(w);
  state.viewH = Math.round(h);

  const dpr = window.devicePixelRatio || 1;
  [el.studioCanvas, el.guideCanvas, el.brushCursorCanvas].forEach((c) => {
    c.style.width = `${state.viewW}px`;
    c.style.height = `${state.viewH}px`;
    c.width = Math.round(state.viewW * dpr);
    c.height = Math.round(state.viewH * dpr);
  });
}

function setLoading(show, text = "İşleniyor...") {
  el.loadingText.textContent = text;
  el.loadingOverlay.classList.toggle("hidden", !show);
}

function enableEditorControls(enabled) {
  [
    el.btnOneClickTR, el.btnSaveProject, el.btnQuickExport, el.btnAutoAlign, el.sliderZoom, el.sliderRotate, el.sliderShoulder,
    el.btnResetTransform, el.btnToggleGuides, el.btnCompare, el.btnRemoveBg,
    el.sliderBrightness, el.sliderContrast, el.sliderWarmth,
    el.btnAutoTone, el.btnResetTone, el.btnRunCheck,
    el.btnDownloadJpg, el.btnDownloadPng, el.btnDownloadOrigExt, el.btnSaveProjectPrint,
    el.btnDownloadSheet, el.btnDownloadPdf, el.btnDownloadBundle, el.btnPrintSheet,
  ].forEach((node) => {
    node.disabled = !enabled;
  });

  const maskReady = enabled && state.hasMask;
  [el.sliderTighten, el.sliderFeather, el.btnBrushErase, el.btnBrushRestore, el.sliderBrushSize].forEach((node) => {
    node.disabled = !maskReady;
  });
  updateHistoryButtons();
}

/* ==================== UNDO / REDO HISTORY ==================== */
function captureSnapshot() {
  if (!state.sourceCanvas) return null;
  let maskCopy = null;
  if (state.hasMask && state.maskCanvas) {
    maskCopy = document.createElement("canvas");
    maskCopy.width = state.maskCanvas.width;
    maskCopy.height = state.maskCanvas.height;
    maskCopy.getContext("2d").drawImage(state.maskCanvas, 0, 0);
  }
  return {
    presetKey: state.presetKey,
    hasMask: state.hasMask,
    maskCanvas: maskCopy,
    bgColor: state.bgColor,
    tighten: state.tighten,
    feather: state.feather,
    zoom: state.zoom,
    rotateDeg: state.rotateDeg,
    shoulderTiltDeg: state.shoulderTiltDeg,
    centerX: state.centerX,
    centerY: state.centerY,
    brightness: state.brightness,
    contrast: state.contrast,
    warmth: state.warmth,
  };
}

function restoreSnapshot(snap) {
  if (!snap || !state.sourceCanvas) return;
  const presetChanged = state.presetKey !== snap.presetKey;
  state.presetKey = snap.presetKey;
  el.presetSelect.value = snap.presetKey;

  state.hasMask = snap.hasMask;
  if (snap.maskCanvas) {
    const mc = document.createElement("canvas");
    mc.width = snap.maskCanvas.width;
    mc.height = snap.maskCanvas.height;
    mc.getContext("2d").drawImage(snap.maskCanvas, 0, 0);
    state.maskCanvas = mc;
  } else {
    state.maskCanvas = null;
  }

  state.bgColor = snap.bgColor;
  document.querySelectorAll(".swatch").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.bg === snap.bgColor);
  });

  state.tighten = snap.tighten;
  el.sliderTighten.value = snap.tighten;
  el.valTighten.textContent = `${snap.tighten.toFixed(1)} px`;

  state.feather = snap.feather;
  el.sliderFeather.value = snap.feather;
  el.valFeather.textContent = `${snap.feather} px`;

  state.zoom = snap.zoom;
  state.rotateDeg = snap.rotateDeg;
  state.shoulderTiltDeg = snap.shoulderTiltDeg;
  state.centerX = snap.centerX;
  state.centerY = snap.centerY;
  syncTransformSliders();

  state.brightness = snap.brightness;
  el.sliderBrightness.value = snap.brightness;
  el.valBrightness.textContent = snap.brightness;

  state.contrast = snap.contrast;
  el.sliderContrast.value = snap.contrast;
  el.valContrast.textContent = snap.contrast;

  state.warmth = snap.warmth;
  el.sliderWarmth.value = snap.warmth;
  el.valWarmth.textContent = snap.warmth;

  if (!state.hasMask) setBrushMode(null);
  enableEditorControls(true);
  rebuildCompositeSource();
  if (presetChanged) {
    updatePresetUI();
  } else {
    renderAll();
  }
}

function updateHistoryButtons() {
  if (!el.btnUndo || !el.btnRedo) return;
  el.btnUndo.disabled = !state.sourceCanvas || state.undoStack.length === 0;
  el.btnRedo.disabled = !state.sourceCanvas || state.redoStack.length === 0;
}

function pushUndoSnapshot(snap = null) {
  const s = snap || captureSnapshot();
  if (!s) return;
  state.undoStack.push(s);
  if (state.undoStack.length > 25) state.undoStack.shift();
  state.redoStack = [];
  updateHistoryButtons();
}

function undo() {
  if (!state.sourceCanvas || state.undoStack.length === 0) return;
  const current = captureSnapshot();
  const prev = state.undoStack.pop();
  if (current) state.redoStack.push(current);
  restoreSnapshot(prev);
  updateHistoryButtons();
  el.stageStatus.textContent = "↩️ Son işlem geri alındı";
}

function redo() {
  if (!state.sourceCanvas || state.redoStack.length === 0) return;
  const current = captureSnapshot();
  const next = state.redoStack.pop();
  if (current) state.undoStack.push(current);
  restoreSnapshot(next);
  updateHistoryButtons();
  el.stageStatus.textContent = "↪️ İşlem yinelendi";
}

/* ==================== CAMERA ==================== */
async function populateCameras() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) return;
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    const cams = devices.filter((d) => d.kind === "videoinput");
    if (cams.length === 0) return;
    const prev = el.cameraSelect.value;
    el.cameraSelect.innerHTML = "";
    cams.forEach((cam, idx) => {
      const opt = document.createElement("option");
      opt.value = cam.deviceId;
      opt.textContent = cam.label || `Kamera ${idx + 1}`;
      el.cameraSelect.appendChild(opt);
    });
    if (prev) el.cameraSelect.value = prev;
  } catch {
    // Ignore permission-restricted enumeration
  }
}

async function startCamera() {
  stopCamera();
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    alert("Tarayıcınız kamera erişimini desteklemiyor. Fotoğraf yükleme özelliğini kullanabilirsiniz.");
    return;
  }
  const deviceId = el.cameraSelect.value;
  const constraints = {
    video: {
      ...(deviceId ? { deviceId: { exact: deviceId } } : { facingMode: "user" }),
      width: { ideal: 1280 },
      height: { ideal: 720 },
    },
    audio: false,
  };
  try {
    state.stream = await navigator.mediaDevices.getUserMedia(constraints);
    el.cameraVideo.srcObject = state.stream;
    el.cameraVideo.classList.toggle("mirrored", el.chkMirror.checked);
    el.emptyState.classList.add("hidden");
    el.editorWrapper.classList.add("hidden");
    el.cameraWrapper.classList.remove("hidden");
    el.btnCapture.disabled = false;
    el.stageStatus.textContent = "Kamera aktif — Yüzünüzü oval rehbere yerleştirip çekin";
    await populateCameras();
  } catch (err) {
    alert("Kamera başlatılamadı: " + (err.message || err.name));
  }
}

function stopCamera() {
  if (state.stream) {
    state.stream.getTracks().forEach((t) => t.stop());
    state.stream = null;
  }
  el.cameraVideo.srcObject = null;
  el.cameraWrapper.classList.add("hidden");
  el.btnCapture.disabled = true;
}

function takePhotoFromCamera() {
  if (!state.stream) return;
  const runSnap = () => {
    const video = el.cameraVideo;
    const vw = video.videoWidth || 1280;
    const vh = video.videoHeight || 720;
    const c = document.createElement("canvas");
    c.width = vw;
    c.height = vh;
    const ctx = c.getContext("2d");
    if (el.chkMirror.checked) {
      ctx.translate(vw, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0, vw, vh);
    stopCamera();
    loadSourceImageElement(c);
  };

  if (el.chkTimer.checked) {
    let sec = 3;
    el.countdownBadge.textContent = sec;
    el.countdownBadge.classList.remove("hidden");
    el.btnCamSnap.disabled = true;
    el.btnCapture.disabled = true;
    const timer = setInterval(() => {
      sec -= 1;
      if (sec <= 0) {
        clearInterval(timer);
        el.countdownBadge.classList.add("hidden");
        el.btnCamSnap.disabled = false;
        runSnap();
      } else {
        el.countdownBadge.textContent = sec;
      }
    }, 1000);
  } else {
    runSnap();
  }
}

/* ==================== IMAGE & PROJECT LOADING ==================== */
function updateOrigExtButton() {
  if (!el.btnDownloadOrigExt) return;
  el.btnDownloadOrigExt.textContent = `🖼️ Kendi Uzantısında Kaydet (.${state.sourceExt.toUpperCase()})`;
}

function detectSourceExt(filename) {
  const m = (filename || "").toLowerCase().match(/\.([a-z0-9]+)$/);
  if (!m) return "jpg";
  const ext = m[1];
  if (ext === "jpeg" || ext === "jpg") return "jpg";
  if (ext === "png") return "png";
  if (ext === "webp") return "webp";
  return "jpg";
}

function handleFile(file) {
  if (!file) return;
  if (file.name && file.name.toLowerCase().endsWith(".photoid")) {
    stopCamera();
    const reader = new FileReader();
    reader.onload = async (e) => {
      try {
        const proj = JSON.parse(e.target.result);
        await loadProjectData(proj);
      } catch (err) {
        alert("Proje dosyası açılamadı: " + err.message);
      }
    };
    reader.readAsText(file, "utf-8");
    return;
  }
  if (!file.type.startsWith("image/")) return;
  state.sourceExt = detectSourceExt(file.name);
  updateOrigExtButton();
  stopCamera();
  const reader = new FileReader();
  reader.onload = (e) => {
    const img = new Image();
    img.onload = () => loadSourceImageElement(img, state.sourceExt);
    img.src = e.target.result;
  };
  reader.readAsDataURL(file);
}

async function loadSourceImageElement(imgOrCanvas, sourceExt = "jpg") {
  state.sourceExt = sourceExt;
  updateOrigExtButton();
  const srcW = imgOrCanvas.naturalWidth || imgOrCanvas.width;
  const srcH = imgOrCanvas.naturalHeight || imgOrCanvas.height;
  // Keep up to 2000px working copy (exceeds 600 DPI for 50x60mm while staying silky smooth)
  const scale = Math.min(1, 2000 / Math.max(srcW, srcH));
  const w = Math.max(1, Math.round(srcW * scale));
  const h = Math.max(1, Math.round(srcH * scale));

  const sc = document.createElement("canvas");
  sc.width = w;
  sc.height = h;
  const sctx = sc.getContext("2d");
  sctx.imageSmoothingEnabled = true;
  sctx.imageSmoothingQuality = "high";
  sctx.drawImage(imgOrCanvas, 0, 0, w, h);

  state.sourceCanvas = sc;
  state.maskCanvas = null;
  state.fgEdgeCanvas = null;
  state.tightenedMaskCanvas = null;
  state.featheredMaskCanvas = null;
  state.compositeCanvas = null;
  state.hasMask = false;
  state.analysis = null;
  state.brushMode = null;
  state.undoStack = [];
  state.redoStack = [];
  state.pendingSnapshot = null;
  setBrushMode(null);

  resetTransformState();
  resetToneState();

  el.emptyState.classList.add("hidden");
  el.cameraWrapper.classList.add("hidden");
  el.editorWrapper.classList.remove("hidden");
  enableEditorControls(true);
  resizeStudioCanvases();
  el.stageStatus.textContent = `Fotoğraf yüklendi (${w} × ${h} px) — Analiz ediliyor...`;

  renderAll();
  await analyzeCurrentPhoto(true);
}

function resetTransformState() {
  const p = getPreset();
  if (state.sourceCanvas) {
    const aspectOut = p.wMm / p.hMm;
    const aspectSrc = state.sourceCanvas.width / state.sourceCanvas.height;
    state.zoom = aspectSrc < aspectOut ? aspectOut / aspectSrc : 1.0;
  } else {
    state.zoom = 1.0;
  }
  state.rotateDeg = 0.0;
  state.shoulderTiltDeg = 0.0;
  state.centerX = 0.5;
  state.centerY = 0.5;
  syncTransformSliders();
}

function syncTransformSliders() {
  el.sliderZoom.value = clamp(state.zoom, 0.35, 3.0);
  el.valZoom.textContent = `${Math.round(state.zoom * 100)}%`;
  el.sliderRotate.value = clamp(state.rotateDeg, -15, 15);
  el.valRotate.textContent = `${state.rotateDeg.toFixed(1)}°`;
  el.sliderShoulder.value = clamp(state.shoulderTiltDeg, -8, 8);
  el.valShoulder.textContent = `${state.shoulderTiltDeg.toFixed(1)}°`;
}

function resetToneState() {
  state.brightness = 0;
  state.contrast = 0;
  state.warmth = 0;
  el.sliderBrightness.value = 0;
  el.valBrightness.textContent = "0";
  el.sliderContrast.value = 0;
  el.valContrast.textContent = "0";
  el.sliderWarmth.value = 0;
  el.valWarmth.textContent = "0";
}

function getModelInputDataUrl(maxSide = 1400) {
  const sc = state.sourceCanvas;
  const maxDim = Math.max(sc.width, sc.height);
  if (maxDim <= maxSide) {
    return sc.toDataURL("image/jpeg", 0.92);
  }
  const ratio = maxSide / maxDim;
  const tmp = document.createElement("canvas");
  tmp.width = Math.round(sc.width * ratio);
  tmp.height = Math.round(sc.height * ratio);
  const tctx = tmp.getContext("2d");
  tctx.imageSmoothingEnabled = true;
  tctx.imageSmoothingQuality = "high";
  tctx.drawImage(sc, 0, 0, tmp.width, tmp.height);
  return tmp.toDataURL("image/jpeg", 0.92);
}

/* ==================== BACKEND AI CALLS ==================== */
async function analyzeCurrentPhoto(autoAlignAfter = false) {
  if (!state.sourceCanvas) return;
  try {
    const dataUrl = getModelInputDataUrl(1280);
    const res = await fetch("/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ image: dataUrl }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Analiz hatası");
    state.analysis = data;
    if (autoAlignAfter && data.faceCount > 0) {
      applyAutoAlign();
    } else {
      evaluateCompliance();
    }
    el.stageStatus.textContent =
      data.faceCount > 0
        ? `Yüz tespit edildi (%${Math.round((data.confidence || 0.9) * 100)} güven) • ${getPreset().name}`
        : "Yüz otomatik algılanamadı — Elle konumlandırabilirsiniz";
  } catch (err) {
    el.stageStatus.textContent = "Analiz uyarısı: " + err.message;
  }
}

function applyAutoAlign(recordHistory = true) {
  const a = state.analysis;
  if (!a || a.faceCount === 0 || !state.sourceCanvas) {
    alert("Otomatik hizalama için yüz tespit edilemedi.");
    return;
  }
  if (recordHistory) pushUndoSnapshot();
  const p = getPreset();
  const imgW = state.sourceCanvas.width;
  const imgH = state.sourceCanvas.height;

  // Avoid tilting straight portraits for tiny landmark/glasses variance under 3.2 deg
  const rotateDeg = Math.abs(a.rollDeg) < 3.2 ? 0 : clamp(-a.rollDeg, -12, 12);
  let zoom = p.headTarget / Math.max(0.05, a.headHeight);
  // Keep bottom torso covered when source crop reaches chin/chest boundary, within legal headMax
  const bottomCoverZoom = (1.0 - p.eyeTargetY) / Math.max(0.18, 1.0 - a.eyeMid[1]);
  const maxLegalZoom = p.headMax / Math.max(0.05, a.headHeight);
  if (zoom < bottomCoverZoom && maxLegalZoom > zoom) {
    zoom = Math.min(bottomCoverZoom, maxLegalZoom);
  }
  zoom = clamp(zoom, 0.35, 3.0);

  const theta = (rotateDeg * Math.PI) / 180;
  const dyNorm = p.eyeTargetY - 0.5;

  state.rotateDeg = rotateDeg;
  state.shoulderTiltDeg = 0;
  state.zoom = zoom;
  state.centerX = a.eyeMid[0] - ((Math.sin(theta) * dyNorm) / zoom) * (imgH / imgW);
  state.centerY = a.eyeMid[1] - (Math.cos(theta) * dyNorm) / zoom;

  syncTransformSliders();
  renderAll();
}

function updateHardwareBadge(hw) {
  const badge = document.getElementById("hardwareBadge");
  if (!badge || !hw || !hw.provider) return;
  const modelMap = { rmbg14: "RMBG-1.4", isnet: "IS-Net", pphumanseg: "HumanSeg" };
  const modelLabel = modelMap[hw.model] || hw.model || "AI";
  const isGpu = hw.provider === "DirectML";
  let gpuShort = hw.gpuName || "GPU";
  gpuShort = gpuShort
    .replace(/\(R\)|\(TM\)/gi, "")
    .replace(/NVIDIA\s+GeForce\s+/i, "")
    .replace(/AMD\s+Radeon\s+/i, "Radeon ")
    .replace(/Intel\s+/i, "Intel ")
    .replace(/\s+Laptop\s+GPU/i, "")
    .replace(/\s{2,}/g, " ")
    .trim();
  badge.textContent = isGpu
    ? `• ⚡ ${gpuShort} (${modelLabel})`
    : `• 🖥️ CPU (${modelLabel})`;
  const pill = document.getElementById("privacyPill");
  if (pill) {
    pill.title = `Tüm işlemler kendi bilgisayarınızda yapılır • Hızlandırıcı: ${hw.provider} (${hw.gpuName || "CPU"}) • Model: ${modelLabel}`;
  }
}

async function fetchHardwareBadge() {
  try {
    const res = await fetch("/api/health");
    if (res.ok) updateHardwareBadge(await res.json());
  } catch {
    // Ignore health badge errors
  }
}

function loadDataUrlImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

async function applyBgRemovalResult(data) {
  const w = state.sourceCanvas.width;
  const h = state.sourceCanvas.height;
  const maskImg = await loadDataUrlImage(data.mask);
  const mc = document.createElement("canvas");
  mc.width = w;
  mc.height = h;
  mc.getContext("2d").drawImage(maskImg, 0, 0, w, h);
  state.maskCanvas = mc;
  state.hasMask = true;

  if (data.fgEdge) {
    const fgImg = await loadDataUrlImage(data.fgEdge);
    const fc = document.createElement("canvas");
    fc.width = w;
    fc.height = h;
    const fctx = fc.getContext("2d");
    fctx.imageSmoothingEnabled = true;
    fctx.imageSmoothingQuality = "high";
    fctx.drawImage(fgImg, 0, 0, w, h);
    state.fgEdgeCanvas = fc;
  } else {
    state.fgEdgeCanvas = null;
  }
  if (data.provider) updateHardwareBadge(data);
}

async function removeBackgroundAI() {
  if (!state.sourceCanvas) return;
  const beforeSnap = captureSnapshot();
  setLoading(true, "Yapay zeka arka planı temizliyor...");
  try {
    const dataUrl = getModelInputDataUrl(1500);
    const res = await fetch("/api/remove-bg", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ image: dataUrl }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Arka plan temizleme hatası");

    await applyBgRemovalResult(data);

    pushUndoSnapshot(beforeSnap);
    if (state.bgColor === "original") {
      selectBgSwatch("#FFFFFF", false);
    }
    rebuildCompositeSource();
    enableEditorControls(true);
    renderAll();
  } catch (err) {
    alert("Arka plan temizlenemedi: " + err.message);
  } finally {
    setLoading(false);
  }
}

/* ==================== COMPOSITING & RENDER ==================== */
function erodeAlphaCanvas(srcCanvas, dstCanvas, radiusPx) {
  const w = srcCanvas.width;
  const h = srcCanvas.height;
  dstCanvas.width = w;
  dstCanvas.height = h;
  const sctx = srcCanvas.getContext("2d", { willReadFrequently: true });
  const dctx = dstCanvas.getContext("2d");
  const imgData = sctx.getImageData(0, 0, w, h);
  const data = imgData.data;
  const r = Math.max(0, Math.round(radiusPx));
  if (r === 0) {
    dctx.putImageData(imgData, 0, 0);
    return;
  }

  const alpha = new Uint8Array(w * h);
  for (let i = 0; i < alpha.length; i++) {
    alpha[i] = data[i * 4 + 3];
  }

  // Separable 1D min filter: horizontal pass then vertical pass
  const tmp = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const rowOff = y * w;
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r);
      const x1 = Math.min(w - 1, x + r);
      let m = 255;
      for (let k = x0; k <= x1; k++) {
        const v = alpha[rowOff + k];
        if (v < m) m = v;
      }
      tmp[rowOff + x] = m;
    }
  }

  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r);
    const y1 = Math.min(h - 1, y + r);
    const rowOff = y * w;
    for (let x = 0; x < w; x++) {
      let m = 255;
      for (let k = y0; k <= y1; k++) {
        const v = tmp[k * w + x];
        if (v < m) m = v;
      }
      data[(rowOff + x) * 4 + 3] = m;
    }
  }
  dctx.putImageData(imgData, 0, 0);
}

function rebuildCompositeSource() {
  if (!state.sourceCanvas) return;
  const w = state.sourceCanvas.width;
  const h = state.sourceCanvas.height;

  if (!state.compositeCanvas) {
    state.compositeCanvas = document.createElement("canvas");
  }
  state.compositeCanvas.width = w;
  state.compositeCanvas.height = h;
  const ctx = state.compositeCanvas.getContext("2d");

  if (!state.hasMask || !state.maskCanvas || state.bgColor === "original" || state.compareOriginal) {
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(state.sourceCanvas, 0, 0);
    return;
  }

  if (!state.tightenedMaskCanvas) {
    state.tightenedMaskCanvas = document.createElement("canvas");
  }
  const erodePx = Math.round(state.tighten * (h / 700));
  if (erodePx > 0) {
    erodeAlphaCanvas(state.maskCanvas, state.tightenedMaskCanvas, erodePx);
  } else {
    state.tightenedMaskCanvas.width = w;
    state.tightenedMaskCanvas.height = h;
    state.tightenedMaskCanvas.getContext("2d").drawImage(state.maskCanvas, 0, 0);
  }

  // Build feathered mask
  if (!state.featheredMaskCanvas) {
    state.featheredMaskCanvas = document.createElement("canvas");
  }
  state.featheredMaskCanvas.width = w;
  state.featheredMaskCanvas.height = h;
  const fctx = state.featheredMaskCanvas.getContext("2d");
  fctx.clearRect(0, 0, w, h);
  fctx.filter = state.feather > 0 ? `blur(${state.feather}px)` : "none";
  fctx.drawImage(state.tightenedMaskCanvas, 0, 0);
  fctx.filter = "none";

  // Draw full-res subject + decontaminated fringe overlay clipped to mask, then studio background
  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(state.sourceCanvas, 0, 0);
  if (state.fgEdgeCanvas) {
    ctx.drawImage(state.fgEdgeCanvas, 0, 0, w, h);
  }
  ctx.globalCompositeOperation = "destination-in";
  ctx.drawImage(state.featheredMaskCanvas, 0, 0);
  ctx.globalCompositeOperation = "destination-over";
  ctx.fillStyle = state.bgColor;
  ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = "source-over";
}

function getToneFilterString() {
  if (state.compareOriginal) return "none";
  const b = 100 + state.brightness * 0.8;
  const c = 100 + state.contrast * 0.9;
  const sepia = state.warmth > 0 ? state.warmth * 0.6 : 0;
  const hue = state.warmth < 0 ? state.warmth * 0.45 : 0;
  return `brightness(${b}%) contrast(${c}%) sepia(${sepia}%) hue-rotate(${hue}deg)`;
}

function applyShoulderTiltWarp(ctx, outW, outH, tiltDeg) {
  const imgData = ctx.getImageData(0, 0, outW, outH);
  const src = imgData.data;
  const dstData = ctx.createImageData(outW, outH);
  const dst = dstData.data;
  dst.set(src);

  const p = getPreset();
  const pivotY = Math.round((p.eyeTargetY + p.headTarget * 0.62) * outH);
  const rampH = Math.max(1, outH * 0.19);
  const tanA = Math.tan((tiltDeg * Math.PI) / 180);
  const halfW = outW / 2;

  for (let y = pivotY; y < outH; y++) {
    const t = clamp((y - pivotY) / rampH, 0, 1);
    const smooth = t * t * (3 - 2 * t);
    const rowOff = y * outW;
    for (let x = 0; x < outW; x++) {
      const sy = y - (x - halfW) * tanA * smooth;
      const syClamped = clamp(sy, 0, outH - 1.001);
      const y0 = Math.floor(syClamped);
      const y1 = Math.min(outH - 1, y0 + 1);
      const fy = syClamped - y0;
      const invFy = 1 - fy;

      const idxDst = (rowOff + x) * 4;
      const idx0 = (y0 * outW + x) * 4;
      const idx1 = (y1 * outW + x) * 4;
      dst[idxDst] = src[idx0] * invFy + src[idx1] * fy;
      dst[idxDst + 1] = src[idx0 + 1] * invFy + src[idx1 + 1] * fy;
      dst[idxDst + 2] = src[idx0 + 2] * invFy + src[idx1 + 2] * fy;
      dst[idxDst + 3] = src[idx0 + 3] * invFy + src[idx1 + 3] * fy;
    }
  }
  ctx.putImageData(dstData, 0, 0);
}

function renderToTarget(ctx, outW, outH, isHiDpi = false) {
  if (!state.sourceCanvas) return;
  const imgW = state.sourceCanvas.width;
  const imgH = state.sourceCanvas.height;
  const src = state.compareOriginal ? state.sourceCanvas : (state.compositeCanvas || state.sourceCanvas);
  const needShoulder = !state.compareOriginal && Math.abs(state.shoulderTiltDeg) > 0.05;

  if (needShoulder) {
    const tmp = document.createElement("canvas");
    tmp.width = outW;
    tmp.height = outH;
    const tctx = tmp.getContext("2d", { willReadFrequently: true });
    tctx.fillStyle = state.bgColor === "original" || !state.hasMask ? "#ffffff" : state.bgColor;
    tctx.fillRect(0, 0, outW, outH);
    const pxScale = state.zoom * (outH / imgH);
    tctx.translate(outW / 2, outH / 2);
    tctx.rotate((state.rotateDeg * Math.PI) / 180);
    tctx.scale(pxScale, pxScale);
    tctx.filter = getToneFilterString();
    tctx.imageSmoothingEnabled = true;
    tctx.imageSmoothingQuality = "high";
    tctx.drawImage(src, -state.centerX * imgW, -state.centerY * imgH, imgW, imgH);
    tctx.setTransform(1, 0, 0, 1, 0, 0);
    tctx.filter = "none";
    applyShoulderTiltWarp(tctx, outW, outH, state.shoulderTiltDeg);
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(tmp, 0, 0, outW, outH);
    ctx.restore();
    return;
  }

  ctx.save();
  ctx.fillStyle = state.bgColor === "original" || !state.hasMask ? "#ffffff" : state.bgColor;
  ctx.fillRect(0, 0, outW, outH);

  const pxScale = state.zoom * (outH / imgH);
  ctx.translate(outW / 2, outH / 2);
  ctx.rotate((state.rotateDeg * Math.PI) / 180);
  ctx.scale(pxScale, pxScale);
  ctx.filter = getToneFilterString();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(src, -state.centerX * imgW, -state.centerY * imgH, imgW, imgH);
  ctx.restore();
}

function renderGuides() {
  const c = el.guideCanvas;
  const ctx = c.getContext("2d");
  const dpr = window.devicePixelRatio || 1;
  const w = state.viewW;
  const h = state.viewH;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);

  if (state.compareOriginal) {
    ctx.setLineDash([]);
    ctx.fillStyle = "rgba(239, 68, 68, 0.9)";
    ctx.fillRect(w - 74, 8, 66, 20);
    ctx.fillStyle = "#ffffff";
    ctx.font = "700 10px Segoe UI, sans-serif";
    ctx.fillText("ORİJİNAL", w - 65, 22);
    return;
  }
  if (!state.showGuides || !state.sourceCanvas) return;
  const p = getPreset();

  // Center vertical axis
  ctx.strokeStyle = "rgba(56, 189, 248, 0.55)";
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(w / 2, 0);
  ctx.lineTo(w / 2, h);
  ctx.stroke();

  // Eye target band
  const eyeY = p.eyeTargetY * h;
  ctx.strokeStyle = "rgba(16, 185, 129, 0.85)";
  ctx.lineWidth = 1.5;
  ctx.setLineDash([6, 4]);
  ctx.beginPath();
  ctx.moveTo(0, eyeY);
  ctx.lineTo(w, eyeY);
  ctx.stroke();

  // Head oval guide derived from headTarget & eyeTargetY
  const headH = p.headTarget * h;
  const headTop = eyeY - headH * 0.44;
  const chinY = headTop + headH;
  const ovalCy = (headTop + chinY) / 2;
  const ovalRy = headH / 2;
  const ovalRx = ovalRy * 0.72;

  ctx.strokeStyle = "rgba(56, 189, 248, 0.75)";
  ctx.lineWidth = 1.5;
  ctx.setLineDash([5, 5]);
  ctx.beginPath();
  ctx.ellipse(w / 2, ovalCy, ovalRx, ovalRy, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Shoulder level guide
  const shoulderY = Math.min(h - 14, (p.eyeTargetY + p.headTarget * 0.72) * h);
  ctx.strokeStyle = "rgba(250, 204, 21, 0.65)";
  ctx.lineWidth = 1.2;
  ctx.setLineDash([5, 5]);
  ctx.beginPath();
  ctx.moveTo(0, shoulderY);
  ctx.lineTo(w, shoulderY);
  ctx.stroke();

  // Subtle labels
  ctx.setLineDash([]);
  ctx.font = "600 10px Segoe UI, sans-serif";
  ctx.fillStyle = "rgba(16, 185, 129, 0.95)";
  ctx.fillText("Göz Hizası", 8, eyeY - 5);
  ctx.fillStyle = "rgba(250, 204, 21, 0.85)";
  ctx.fillText("Omuz Hizası", 8, shoulderY - 5);
  ctx.fillStyle = "rgba(148, 163, 184, 0.9)";
  ctx.fillText(`${p.wMm}×${p.hMm} mm`, 8, h - 8);
}

function renderStudioView() {
  if (!state.sourceCanvas) return;
  const dpr = window.devicePixelRatio || 1;
  const ctx = el.studioCanvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  renderToTarget(ctx, state.viewW, state.viewH);
  renderGuides();
}

let _rafRenderId = 0;
let _debouncedMetaTimer = null;

function renderAll(immediateMeta = false) {
  if (!state.compositeCanvas && state.sourceCanvas) {
    rebuildCompositeSource();
  }
  if (!_rafRenderId) {
    _rafRenderId = requestAnimationFrame(() => {
      _rafRenderId = 0;
      renderStudioView();
    });
  }
  if (immediateMeta) {
    clearTimeout(_debouncedMetaTimer);
    evaluateCompliance();
    renderPrintSheetPreview();
  } else {
    clearTimeout(_debouncedMetaTimer);
    _debouncedMetaTimer = setTimeout(() => {
      evaluateCompliance();
      renderPrintSheetPreview();
    }, 110);
  }
}

/* ==================== COMPLIANCE CHECKS ==================== */
function addCheckItem(status, title, detail) {
  const icon = status === "ok" ? "✅" : status === "warn" ? "⚠️" : status === "fail" ? "❌" : "ℹ️";
  const li = document.createElement("li");
  li.className = `check-item ${status}`;
  li.innerHTML = `<span class="badge">${icon}</span><div><strong>${title}</strong><p>${detail}</p></div>`;
  el.checkList.appendChild(li);
}

function evaluateCompliance() {
  el.checkList.innerHTML = "";
  if (!state.sourceCanvas) {
    addCheckItem("info", "Fotoğraf Bekleniyor", "Çekim veya yükleme yaptığınızda kontroller çalışır.");
    return;
  }

  const p = getPreset();
  const exp = getExportPx(p);
  const a = state.analysis;

  // 1. Face Detection
  if (!a) {
    addCheckItem("info", "Yüz Analizi", "Analiz sonucu bekleniyor...");
  } else if (a.faceCount === 0) {
    addCheckItem("fail", "Yüz Tespit Edilemedi", "Kameraya tam karşıdan ve iyi ışıkta bakın.");
  } else if (a.faceCount > 1) {
    addCheckItem("warn", `${a.faceCount} Yüz Algılandı`, "Biyometrik fotoğrafta yalnızca tek kişi bulunmalıdır.");
  } else {
    addCheckItem("ok", "Tek Yüz Doğrulandı", `Güven skoru: %${Math.round((a.confidence || 0.9) * 100)}`);
  }

  // 2. Head ratio & alignment
  if (a && a.faceCount >= 1) {
    const effHeadRatio = a.headHeight * state.zoom;
    const pct = Math.round(effHeadRatio * 100);
    const minP = Math.round(p.headMin * 100);
    const maxP = Math.round(p.headMax * 100);
    if (effHeadRatio >= p.headMin && effHeadRatio <= p.headMax) {
      addCheckItem("ok", `Baş Boyutu İdeal (%${pct})`, `${p.name} standardı (%${minP}–%${maxP}) aralığında.`);
    } else if (effHeadRatio < p.headMin) {
      addCheckItem("warn", `Baş Küçük (%${pct})`, `Hedef aralık %${minP}–%${maxP}. Yakınlaştırın veya "Otomatik Yüz Hizala"ya tıklayın.`);
    } else {
      addCheckItem("warn", `Baş Büyük (%${pct})`, `Hedef aralık %${minP}–%${maxP}. Biraz uzaklaştırın.`);
    }

    const effRoll = Math.abs(a.rollDeg + state.rotateDeg);
    if (effRoll <= 4.0) {
      addCheckItem("ok", `Göz Hizası Düz (${effRoll.toFixed(1)}°)`, "Baş dik ve yatay eksen dengeli.");
    } else {
      addCheckItem("warn", `Baş Eğik (${effRoll.toFixed(1)}°)`, "Eğim Düzeltme kaydırıcısı veya Otomatik Hizala ile düzeltin.");
    }

    // Check horizontal centering
    const imgW = state.sourceCanvas.width;
    const imgH = state.sourceCanvas.height;
    const dxNorm = ((a.eyeMid[0] - state.centerX) * imgW * state.zoom) / (imgH * (p.wMm / p.hMm));
    if (Math.abs(dxNorm) <= 0.05) {
      addCheckItem("ok", "Yatay Konum Ortalanmış", "Yüz çerçevenin tam merkezinde.");
    } else {
      addCheckItem("warn", "Yüz Merkezden Kayık", "Fotoğrafı sürükleyerek mavi merkez çizgisine ortalayın.");
    }
  }

  // 3. Background check
  if (state.hasMask && state.bgColor !== "original") {
    addCheckItem("ok", "Stüdyo Arka Planı Aktif", `Arka plan yapay zeka ile temizlendi (${state.bgColor}).`);
  } else if (a) {
    if (a.bgBrightness >= 200 && a.bgUniformityStd <= 24) {
      addCheckItem("ok", "Arka Plan Aydınlık ve Düz", "Doğal arka plan resmi standartlara yakın görünüyor.");
    } else {
      addCheckItem("warn", "Arka Plan Koyu veya Karışık", 'Düzenle sekmesinden "Arka Planı Otomatik Temizle"ye tıklayın.');
    }
  }

  // 4. Resolution check
  const dpi = getSelectedDpi();
  const min300H = Math.round((p.hMm / 25.4) * 300);
  const srcCropH = state.sourceCanvas.height / state.zoom;
  if (srcCropH >= exp.h * 0.85) {
    addCheckItem("ok", `Ultra Net Baskı Kalitesi (${dpi} DPI)`, `${exp.w}×${exp.h} px çıktı için kaynak netliği mükemmel.`);
  } else if (srcCropH >= min300H * 0.85) {
    addCheckItem("ok", "Baskı Çözünürlüğü Uygun (300+ DPI)", `Kaynak ${Math.round(srcCropH)} px — ${dpi} DPI (${exp.w}×${exp.h} px) olarak yüksek kalitede dışa aktarılır.`);
  } else {
    addCheckItem("warn", "Düşük Çözünürlük", `Kaynak alan ${Math.round(srcCropH)} px. Daha net baskı için daha yüksek çözünürlüklü foto önerilir.`);
  }
}

/* ==================== BRUSH TOUCH-UP ==================== */
function setBrushMode(mode) {
  state.brushMode = mode;
  el.btnBrushErase.classList.toggle("active-tool", mode === "erase");
  el.btnBrushRestore.classList.toggle("active-tool", mode === "restore");
  el.btnBrushOff.classList.toggle("hidden", mode === null);
  el.canvasShell.classList.toggle("brush-mode", mode !== null);
  const cctx = el.brushCursorCanvas.getContext("2d");
  cctx.clearRect(0, 0, el.brushCursorCanvas.width, el.brushCursorCanvas.height);
}

function viewPointToSource(vx, vy) {
  const imgW = state.sourceCanvas.width;
  const imgH = state.sourceCanvas.height;
  const pxScale = state.zoom * (state.viewH / imgH);
  const theta = (state.rotateDeg * Math.PI) / 180;
  const dx = vx - state.viewW / 2;
  const dy = vy - state.viewH / 2;
  const rx = dx * Math.cos(-theta) - dy * Math.sin(-theta);
  const ry = dx * Math.sin(-theta) + dy * Math.cos(-theta);
  return {
    sx: rx / pxScale + state.centerX * imgW,
    sy: ry / pxScale + state.centerY * imgH,
    srcBrushRadius: (state.brushSize / 2) / pxScale,
  };
}

function paintMaskAt(vx, vy) {
  if (!state.maskCanvas || !state.brushMode) return;
  const { sx, sy, srcBrushRadius } = viewPointToSource(vx, vy);
  const mctx = state.maskCanvas.getContext("2d");
  mctx.save();
  const grad = mctx.createRadialGradient(sx, sy, srcBrushRadius * 0.35, sx, sy, srcBrushRadius);
  if (state.brushMode === "erase") {
    mctx.globalCompositeOperation = "destination-out";
    grad.addColorStop(0, "rgba(0,0,0,1)");
    grad.addColorStop(1, "rgba(0,0,0,0)");
  } else {
    mctx.globalCompositeOperation = "source-over";
    grad.addColorStop(0, "rgba(255,255,255,1)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
  }
  mctx.fillStyle = grad;
  mctx.beginPath();
  mctx.arc(sx, sy, srcBrushRadius, 0, Math.PI * 2);
  mctx.fill();
  mctx.restore();

  rebuildCompositeSource();
  renderStudioView();
}

function drawBrushCursor(vx, vy) {
  const c = el.brushCursorCanvas;
  const ctx = c.getContext("2d");
  const dpr = window.devicePixelRatio || 1;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, state.viewW, state.viewH);
  if (!state.brushMode || vx < 0) return;

  ctx.strokeStyle = state.brushMode === "erase" ? "#ef4444" : "#10b981";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(vx, vy, state.brushSize / 2, 0, Math.PI * 2);
  ctx.stroke();
}

/* ==================== PRINT SHEET LAYOUT ==================== */
function computeSheetLayout(paperOverride = null, forceMaxCount = false) {
  const preset = getPreset();
  const paperKey = paperOverride || el.paperSelect.value;
  const paper = PAPERS[paperKey];
  const gapMm = parseFloat(el.gapSelect.value);
  const orient = paperOverride ? "auto" : (el.orientationSelect ? el.orientationSelect.value : "auto");

  function calcFit(pw, ph, iw, ih) {
    const margin = gapMm <= 1.5 ? 0.3 : 3;
    let cols = Math.floor((pw - 2 * margin + gapMm) / (iw + gapMm));
    let rows = Math.floor((ph - 2 * margin + gapMm) / (ih + gapMm));
    if (cols < 1 && pw >= iw) cols = 1;
    if (rows < 1 && ph >= ih) rows = 1;
    return { cols: Math.max(0, cols), rows: Math.max(0, rows) };
  }

  let candidates = [];
  if (orient === "auto" || orient === "portrait") {
    candidates.push(
      { pw: paper.wMm, ph: paper.hMm, rotatedPhoto: false, ...calcFit(paper.wMm, paper.hMm, preset.wMm, preset.hMm) },
      { pw: paper.wMm, ph: paper.hMm, rotatedPhoto: true, ...calcFit(paper.wMm, paper.hMm, preset.hMm, preset.wMm) }
    );
  }
  if (orient === "auto" || orient === "landscape") {
    candidates.push(
      { pw: paper.hMm, ph: paper.wMm, rotatedPhoto: false, ...calcFit(paper.hMm, paper.wMm, preset.wMm, preset.hMm) },
      { pw: paper.hMm, ph: paper.wMm, rotatedPhoto: true, ...calcFit(paper.hMm, paper.wMm, preset.hMm, preset.wMm) }
    );
  }

  candidates.sort((a, b) => b.cols * b.rows - a.cols * a.rows);
  const best = candidates[0];
  const maxCount = best.cols * best.rows;
  const placedCount =
    forceMaxCount || state.targetCount === null
      ? maxCount
      : Math.min(maxCount, Math.max(1, state.targetCount));

  return {
    paperKey,
    paperW: best.pw,
    paperH: best.ph,
    cols: best.cols,
    rows: best.rows,
    maxCount,
    placedCount,
    count: placedCount,
    cellW: best.rotatedPhoto ? preset.hMm : preset.wMm,
    cellH: best.rotatedPhoto ? preset.wMm : preset.hMm,
    rotatedPhoto: best.rotatedPhoto,
    gapMm,
  };
}

function renderSheetToCanvas(targetCanvas, dpi = 300, paperOverride = null, forceMaxCount = false) {
  const layout = computeSheetLayout(paperOverride, forceMaxCount);
  const pxPerMm = dpi / 25.4;
  const W = Math.round(layout.paperW * pxPerMm);
  const H = Math.round(layout.paperH * pxPerMm);
  targetCanvas.width = W;
  targetCanvas.height = H;

  const ctx = targetCanvas.getContext("2d");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, H);

  if (!state.sourceCanvas || layout.placedCount === 0) return layout;

  const p = getPreset();
  const singleW = Math.round(p.wMm * pxPerMm);
  const singleH = Math.round(p.hMm * pxPerMm);
  const singleCanvas = document.createElement("canvas");
  singleCanvas.width = singleW;
  singleCanvas.height = singleH;
  renderToTarget(singleCanvas.getContext("2d"), singleW, singleH, true);

  const cellWpx = layout.cellW * pxPerMm;
  const cellHpx = layout.cellH * pxPerMm;
  const gapPx = layout.gapMm * pxPerMm;
  const usedCols = Math.min(layout.cols, layout.placedCount);
  const usedRows = Math.ceil(layout.placedCount / layout.cols);
  const gridW = usedCols * cellWpx + (usedCols - 1) * gapPx;
  const gridH = usedRows * cellHpx + (usedRows - 1) * gapPx;
  const startX = (W - gridW) / 2;
  const startY = (H - gridH) / 2;

  const drawCut = el.chkCutMarks.checked;
  const tick = Math.max(4, Math.round(2.5 * pxPerMm));

  let drawn = 0;
  for (let r = 0; r < usedRows && drawn < layout.placedCount; r++) {
    for (let c = 0; c < layout.cols && drawn < layout.placedCount; c++) {
      const x = startX + c * (cellWpx + gapPx);
      const y = startY + r * (cellHpx + gapPx);
      drawn += 1;

      ctx.save();
      if (layout.rotatedPhoto) {
        ctx.translate(x + cellWpx / 2, y + cellHpx / 2);
        ctx.rotate(Math.PI / 2);
        ctx.drawImage(singleCanvas, -singleW / 2, -singleH / 2, singleW, singleH);
      } else {
        ctx.drawImage(singleCanvas, x, y, cellWpx, cellHpx);
      }
      ctx.restore();

      ctx.strokeStyle = "rgba(180, 188, 200, 0.7)";
      ctx.lineWidth = Math.max(1, pxPerMm * 0.15);
      ctx.strokeRect(x, y, cellWpx, cellHpx);

      if (drawCut) {
        ctx.strokeStyle = "#64748b";
        ctx.lineWidth = Math.max(1, pxPerMm * 0.2);
        ctx.beginPath();
        ctx.moveTo(x - tick, y); ctx.lineTo(x + tick * 0.4, y);
        ctx.moveTo(x, y - tick); ctx.lineTo(x, y + tick * 0.4);
        ctx.moveTo(x + cellWpx - tick * 0.4, y); ctx.lineTo(x + cellWpx + tick, y);
        ctx.moveTo(x + cellWpx, y - tick); ctx.lineTo(x + cellWpx, y + tick * 0.4);
        ctx.moveTo(x - tick, y + cellHpx); ctx.lineTo(x + tick * 0.4, y + cellHpx);
        ctx.moveTo(x, y + cellHpx - tick * 0.4); ctx.lineTo(x, y + cellHpx + tick);
        ctx.moveTo(x + cellWpx - tick * 0.4, y + cellHpx); ctx.lineTo(x + cellWpx + tick, y + cellHpx);
        ctx.moveTo(x + cellWpx, y + cellHpx - tick * 0.4); ctx.lineTo(x + cellWpx, y + cellHpx + tick);
        ctx.stroke();
      }
    }
  }
  return layout;
}

function renderPrintSheetPreview() {
  const layout = renderSheetToCanvas(el.sheetPreviewCanvas, 45);
  if (el.photoCountInput) {
    el.photoCountInput.max = Math.max(1, layout.maxCount);
    if (state.targetCount === null) {
      el.photoCountInput.value = layout.maxCount;
    } else {
      el.photoCountInput.value = layout.placedCount;
    }
  }
  const overWarn =
    state.targetCount !== null && state.targetCount > layout.maxCount
      ? ` (Maks kapasite: ${layout.maxCount})`
      : "";
  el.sheetMeta.textContent =
    layout.placedCount > 0
      ? `${layout.placedCount} / ${layout.maxCount} adet • ${Math.round(layout.paperW)}×${Math.round(layout.paperH)} mm${overWarn}`
      : "Bu kağıda sığmıyor";
}

function triggerUrlDownload(url, filename) {
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

async function saveBlobFallback(blob, filename) {
  const url = URL.createObjectURL(blob);
  triggerUrlDownload(url, filename);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function downloadStampedCanvas(canvas, filename, format, dpi = getSelectedDpi()) {
  setLoading(true, `${dpi} DPI yüksek kaliteli dosya hazırlanıyor...`);
  try {
    const dataUrl = canvas.toDataURL(format === "png" ? "image/png" : "image/jpeg", 0.98);
    const res = await fetch("/api/stamp-dpi", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ image: dataUrl, format, dpi, filename, stage: true }),
    });
    if (!res.ok) throw new Error("Dosya oluşturulamadı.");
    const info = await res.json();
    setLoading(false);
    triggerUrlDownload(`/api/download-staged/${info.token}?name=${encodeURIComponent(info.filename || filename)}`, info.filename || filename);
  } catch (err) {
    setLoading(false);
    alert(err.message);
  }
}

async function exportSingle(format) {
  if (!state.sourceCanvas) return;
  const p = getPreset();
  const dpi = getSelectedDpi();
  const { w, h } = getExportPx(p, dpi);
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  renderToTarget(c.getContext("2d"), w, h, true);
  const ext = format === "png" ? "png" : format === "webp" ? "webp" : "jpg";
  await downloadStampedCanvas(c, `biyometrik_${p.wMm}x${p.hMm}mm_${dpi}dpi.${ext}`, format, dpi);
}

async function exportSheet() {
  if (!state.sourceCanvas) return;
  const dpi = getSelectedDpi();
  const c = document.createElement("canvas");
  const layout = renderSheetToCanvas(c, dpi);
  await downloadStampedCanvas(c, `baski_${el.paperSelect.value}_${layout.placedCount}adet_${dpi}dpi.jpg`, "jpeg", dpi);
}

async function exportSheetPdf() {
  if (!state.sourceCanvas) return;
  const dpi = getSelectedDpi();
  const c = document.createElement("canvas");
  const layout = renderSheetToCanvas(c, dpi);
  await downloadStampedCanvas(c, `baski_${el.paperSelect.value}_${layout.placedCount}adet_${dpi}dpi.pdf`, "pdf", dpi);
}

async function exportBundleZip() {
  if (!state.sourceCanvas) return;
  const p = getPreset();
  const dpi = getSelectedDpi();
  setLoading(true, `📦 Toplu paket (ZIP • ${dpi} DPI) hazırlanıyor...`);
  try {
    // 1. Single photo
    const { w, h } = getExportPx(p, dpi);
    const singleC = document.createElement("canvas");
    singleC.width = w;
    singleC.height = h;
    renderToTarget(singleC.getContext("2d"), w, h, true);
    const singleJpg = singleC.toDataURL("image/jpeg", 0.98);
    const singlePng = singleC.toDataURL("image/png");

    // 2. Selected print sheet (JPG + PDF)
    const sheetC = document.createElement("canvas");
    const layout = renderSheetToCanvas(sheetC, dpi);
    const sheetJpg = sheetC.toDataURL("image/jpeg", 0.98);

    const files = [
      { name: `tekli_${p.wMm}x${p.hMm}mm_${dpi}dpi.jpg`, image: singleJpg, format: "jpeg", dpi },
      { name: `tekli_${p.wMm}x${p.hMm}mm_${dpi}dpi.png`, image: singlePng, format: "png", dpi },
      { name: `baski_${el.paperSelect.value}_${layout.placedCount}adet_${dpi}dpi.jpg`, image: sheetJpg, format: "jpeg", dpi },
      { name: `baski_${el.paperSelect.value}_${layout.placedCount}adet_${dpi}dpi.pdf`, image: sheetJpg, format: "pdf", dpi },
    ];

    // 3. Bonus A4 sheet PDF if user selected 10x15 or 13x18
    let a4Note = "";
    if (el.paperSelect.value !== "a4") {
      const a4C = document.createElement("canvas");
      const a4Layout = renderSheetToCanvas(a4C, 300, "a4", true);
      if (a4Layout.placedCount > 0) {
        files.push({
          name: `baski_a4_${a4Layout.placedCount}adet_300dpi.pdf`,
          image: a4C.toDataURL("image/jpeg", 0.96),
          format: "pdf",
          dpi: 300,
        });
        a4Note = `\n- baski_a4_${a4Layout.placedCount}adet_300dpi.pdf (Ev yazıcısı için ${a4Layout.placedCount} adetlik A4 PDF)`;
      }
    }

    const readme = `PhotoID Studio — Biyometrik Fotoğraf Paketi
Standart: ${p.name} (${p.wMm} x ${p.hMm} mm)
Çözünürlük: ${dpi} DPI (${w} x ${h} px)

Paket İçeriği:
- tekli_${p.wMm}x${p.hMm}mm_${dpi}dpi.jpg (E-Devlet / dijital başvuru için)
- tekli_${p.wMm}x${p.hMm}mm_${dpi}dpi.png (Kayıpsız PNG arşiv kopyası)
- baski_${el.paperSelect.value}_${layout.placedCount}adet_${dpi}dpi.jpg (${layout.placedCount} adetlik baskı görseli)
- baski_${el.paperSelect.value}_${layout.placedCount}adet_${dpi}dpi.pdf (1:1 ölçekli baskı PDF'i)${a4Note}

Yazdırma İpucu:
Yazdırırken "Sayfaya Sığdır" seçeneğini KAPATIN; "%100 Gerçek Boyut" seçin ki milimetre ölçüleri tam çıksın.
`;

    const res = await fetch("/api/export-bundle", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        files,
        readme,
        zipName: `PhotoID_${p.wMm}x${p.hMm}mm_${dpi}dpi_Paket.zip`,
        stage: true,
      }),
    });
    if (!res.ok) throw new Error("ZIP paketi oluşturulamadı.");
    const info = await res.json();
    setLoading(false);
    triggerUrlDownload(`/api/download-staged/${info.token}?name=${encodeURIComponent(info.filename)}`, info.filename);
  } catch (err) {
    setLoading(false);
    alert(err.message);
  }
}

function printSheet() {
  if (!state.sourceCanvas) return;
  const dpi = getSelectedDpi();
  const c = document.createElement("canvas");
  const layout = renderSheetToCanvas(c, dpi);
  const dataUrl = c.toDataURL("image/jpeg", 0.98);
  const iframe = document.createElement("iframe");
  iframe.style.position = "fixed";
  iframe.style.right = "0";
  iframe.style.bottom = "0";
  iframe.style.width = "0";
  iframe.style.height = "0";
  iframe.style.border = "0";
  document.body.appendChild(iframe);
  const doc = iframe.contentWindow.document;
  doc.open();
  doc.write(`
    <!DOCTYPE html><html><head><title>Baskı Şablonu</title>
    <style>
      @page { size: ${layout.paperW}mm ${layout.paperH}mm; margin: 0; }
      body { margin: 0; display: grid; place-items: center; }
      img { width: ${layout.paperW}mm; height: ${layout.paperH}mm; display: block; }
    </style></head>
    <body><img src="${dataUrl}" onload="setTimeout(() => { window.focus(); window.print(); }, 100)" /></body></html>
  `);
  doc.close();
  setTimeout(() => iframe.remove(), 60000);
}

function selectBgSwatch(bg, recordHistory = true) {
  if (recordHistory && state.bgColor !== bg) pushUndoSnapshot();
  state.bgColor = bg;
  document.querySelectorAll(".swatch").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.bg === bg);
  });
  rebuildCompositeSource();
  renderAll();
}

function measureAverageLuma(canvas) {
  const tmp = document.createElement("canvas");
  tmp.width = 64;
  tmp.height = 64;
  const tctx = tmp.getContext("2d");
  tctx.drawImage(canvas, 0, 0, 64, 64);
  const d = tctx.getImageData(0, 0, 64, 64).data;
  let sum = 0;
  for (let i = 0; i < d.length; i += 4) {
    sum += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
  }
  return sum / (64 * 64);
}

async function prepareTurkeyOneClick() {
  if (!state.sourceCanvas) return;
  const beforeSnap = captureSnapshot();
  setLoading(true, "🇹🇷 Türkiye Biyometrik (50×60 mm) otomatik hazırlanıyor...");
  try {
    // 1. Select Turkey Biometric preset
    state.presetKey = "tr_bio";
    el.presetSelect.value = "tr_bio";
    if (el.dpiSelect) el.dpiSelect.value = "600";
    updatePresetUI();

    // 2. Analyze & align face if not analyzed yet
    if (!state.analysis) {
      await analyzeCurrentPhoto(true);
    } else if (state.analysis.faceCount > 0) {
      applyAutoAlign(false);
    }

    // 3. Remove background via RMBG-1.4 / IS-Net if not done yet
    if (!state.hasMask) {
      const dataUrl = getModelInputDataUrl(1500);
      const res = await fetch("/api/remove-bg", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: dataUrl }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Arka plan temizleme hatası");
      await applyBgRemovalResult(data);
    }

    // 4. Apply pure white studio background & shadow-tight edge settings
    state.tighten = 1.0;
    state.feather = 0.5;
    el.sliderTighten.value = 1.0;
    el.valTighten.textContent = "1.0 px";
    el.sliderFeather.value = 0.5;
    el.valFeather.textContent = "0.5 px";
    selectBgSwatch("#FFFFFF", false);

    // 5. Gentle auto tone only if slightly dim
    const avgLuma = measureAverageLuma(state.sourceCanvas);
    state.brightness = avgLuma < 130 ? 7 : 2;
    state.contrast = 5;
    state.warmth = 0;
    el.sliderBrightness.value = state.brightness;
    el.valBrightness.textContent = state.brightness;
    el.sliderContrast.value = state.contrast;
    el.valContrast.textContent = state.contrast;
    el.sliderWarmth.value = 0;
    el.valWarmth.textContent = "0";

    // 6. Set print sheet to 10x15 cm with 1 mm gap (4 copies of 50x60 mm)
    el.paperSelect.value = "10x15";
    el.orientationSelect.value = "auto";
    el.gapSelect.value = "1";
    el.chkCutMarks.checked = true;
    state.targetCount = null;
    document.querySelectorAll(".count-chip").forEach((b) => b.classList.toggle("active-tool", b.dataset.count === "auto"));

    pushUndoSnapshot(beforeSnap);
    enableEditorControls(true);
    rebuildCompositeSource();
    renderAll();

    // Switch to Print/Download tab so user can immediately save
    document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
    document.querySelectorAll(".tab-content").forEach((c) => c.classList.remove("active"));
    document.querySelector('.tab-btn[data-tab="tabPrint"]').classList.add("active");
    $("tabPrint").classList.add("active");
    renderPrintSheetPreview();

    el.stageStatus.textContent = "✅ Türkiye Biyometrik (50×60 mm • 600 DPI) hazır! İndirebilir veya yazdırabilirsiniz.";
  } catch (err) {
    alert("Otomatik hazırlama hatası: " + err.message);
  } finally {
    setLoading(false);
  }
}

async function saveProjectFile() {
  if (!state.sourceCanvas) return;
  const p = getPreset();
  const payload = {
    app: "PhotoID Studio",
    version: 1,
    savedAt: new Date().toISOString(),
    sourceExt: state.sourceExt || "jpg",
    sourceImage: getModelInputDataUrl(1800),
    maskImage: state.hasMask && state.maskCanvas ? state.maskCanvas.toDataURL("image/png") : null,
    analysis: state.analysis,
    settings: {
      presetKey: state.presetKey,
      customWidth: el.customWidth.value,
      customHeight: el.customHeight.value,
      bgColor: state.bgColor,
      tighten: state.tighten,
      feather: state.feather,
      zoom: state.zoom,
      rotateDeg: state.rotateDeg,
      shoulderTiltDeg: state.shoulderTiltDeg,
      centerX: state.centerX,
      centerY: state.centerY,
      brightness: state.brightness,
      contrast: state.contrast,
      warmth: state.warmth,
      showGuides: state.showGuides,
      dpi: el.dpiSelect ? el.dpiSelect.value : "600",
      paper: el.paperSelect.value,
      orientation: el.orientationSelect.value,
      targetCount: state.targetCount,
      gap: el.gapSelect.value,
      cutMarks: el.chkCutMarks.checked,
    },
  };
  const text = JSON.stringify(payload);
  const filename = `biyometrik_${p.wMm}x${p.hMm}mm.photoid`;
  try {
    const res = await fetch("/api/stage-text", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, filename }),
    });
    if (!res.ok) throw new Error("Proje dosyası hazırlanamadı.");
    const info = await res.json();
    triggerUrlDownload(`/api/download-staged/${info.token}?name=${encodeURIComponent(info.filename || filename)}`, info.filename || filename);
  } catch {
    const blob = new Blob([text], { type: "application/json;charset=utf-8" });
    return saveBlobFallback(blob, filename);
  }
}

async function loadProjectData(proj) {
  if (!proj || proj.app !== "PhotoID Studio" || !proj.sourceImage) {
    throw new Error("Geçersiz .photoid proje dosyası.");
  }
  const loadImg = (src) =>
    new Promise((resolve, reject) => {
      const im = new Image();
      im.onload = () => resolve(im);
      im.onerror = reject;
      im.src = src;
    });

  const srcImg = await loadImg(proj.sourceImage);
  const sc = document.createElement("canvas");
  sc.width = srcImg.naturalWidth;
  sc.height = srcImg.naturalHeight;
  sc.getContext("2d").drawImage(srcImg, 0, 0);

  state.sourceCanvas = sc;
  state.sourceExt = proj.sourceExt || "jpg";
  updateOrigExtButton();

  if (proj.maskImage) {
    const mImg = await loadImg(proj.maskImage);
    const mc = document.createElement("canvas");
    mc.width = sc.width;
    mc.height = sc.height;
    mc.getContext("2d").drawImage(mImg, 0, 0, mc.width, mc.height);
    state.maskCanvas = mc;
    state.hasMask = true;
  } else {
    state.maskCanvas = null;
    state.hasMask = false;
  }

  state.fgEdgeCanvas = null;
  state.tightenedMaskCanvas = null;
  state.featheredMaskCanvas = null;
  state.compositeCanvas = null;
  state.analysis = proj.analysis || null;
  state.undoStack = [];
  state.redoStack = [];
  setBrushMode(null);

  const s = proj.settings || {};
  state.presetKey = s.presetKey || "tr_bio";
  el.presetSelect.value = state.presetKey;
  if (s.customWidth) el.customWidth.value = s.customWidth;
  if (s.customHeight) el.customHeight.value = s.customHeight;
  state.bgColor = s.bgColor || "#FFFFFF";
  document.querySelectorAll(".swatch").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.bg === state.bgColor);
  });
  state.tighten = s.tighten ?? 1.0;
  el.sliderTighten.value = state.tighten;
  el.valTighten.textContent = `${state.tighten.toFixed(1)} px`;
  state.feather = s.feather ?? 0.5;
  el.sliderFeather.value = state.feather;
  el.valFeather.textContent = `${state.feather} px`;

  state.zoom = s.zoom ?? 1.0;
  state.rotateDeg = s.rotateDeg ?? 0.0;
  state.shoulderTiltDeg = s.shoulderTiltDeg ?? 0.0;
  state.centerX = s.centerX ?? 0.5;
  state.centerY = s.centerY ?? 0.5;
  syncTransformSliders();

  state.brightness = s.brightness ?? 0;
  el.sliderBrightness.value = state.brightness;
  el.valBrightness.textContent = state.brightness;
  state.contrast = s.contrast ?? 0;
  el.sliderContrast.value = state.contrast;
  el.valContrast.textContent = state.contrast;
  state.warmth = s.warmth ?? 0;
  el.sliderWarmth.value = state.warmth;
  el.valWarmth.textContent = state.warmth;

  if (el.dpiSelect && s.dpi) el.dpiSelect.value = s.dpi;
  if (s.paper) el.paperSelect.value = s.paper;
  if (s.orientation) el.orientationSelect.value = s.orientation;
  state.targetCount = s.targetCount ?? null;
  if (s.gap) el.gapSelect.value = s.gap;
  if (typeof s.cutMarks === "boolean") el.chkCutMarks.checked = s.cutMarks;

  state.showGuides = s.showGuides !== false;
  el.chkGuides.checked = state.showGuides;
  el.btnToggleGuides.classList.toggle("active-tool", state.showGuides);
  el.btnToggleGuides.textContent = state.showGuides ? "📐 Çizgiler: Açık" : "📐 Çizgiler: Kapalı";

  el.emptyState.classList.add("hidden");
  el.cameraWrapper.classList.add("hidden");
  el.editorWrapper.classList.remove("hidden");
  enableEditorControls(true);
  rebuildCompositeSource();
  updatePresetUI();
  el.stageStatus.textContent = "📂 Proje (.photoid) yüklendi — Kaldığınız yerden devam edebilirsiniz";
}

function bindSliderUndo(slider) {
  slider.addEventListener("pointerdown", () => {
    state.pendingSnapshot = captureSnapshot();
  });
  slider.addEventListener("change", () => {
    if (state.pendingSnapshot) {
      pushUndoSnapshot(state.pendingSnapshot);
      state.pendingSnapshot = null;
    }
  });
}

/* ==================== EVENT BINDINGS ==================== */
function bindEvents() {
  el.btnUndo.addEventListener("click", undo);
  el.btnRedo.addEventListener("click", redo);

  window.addEventListener("keydown", (e) => {
    const tag = document.activeElement && document.activeElement.tagName;
    const isNumberInput = tag === "INPUT" && document.activeElement.type === "number";
    if (isNumberInput || tag === "TEXTAREA") return;
    if ((e.ctrlKey || e.metaKey) && !e.altKey) {
      const key = e.key.toLowerCase();
      if (key === "z" && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if (key === "y" || (key === "z" && e.shiftKey)) {
        e.preventDefault();
        redo();
      }
    }
  });

  el.presetSelect.addEventListener("change", () => {
    if (state.sourceCanvas) pushUndoSnapshot();
    state.presetKey = el.presetSelect.value;
    updatePresetUI();
  });
  el.btnOneClickTR.addEventListener("click", prepareTurkeyOneClick);
  el.dpiSelect.addEventListener("change", updatePresetUI);
  el.customWidth.addEventListener("input", updatePresetUI);
  el.customHeight.addEventListener("input", updatePresetUI);

  el.btnStartCam.addEventListener("click", startCamera);
  el.btnModeCamera.addEventListener("click", startCamera);
  el.btnEmptyCam.addEventListener("click", startCamera);
  el.btnCamCancel.addEventListener("click", () => {
    stopCamera();
    if (state.sourceCanvas) {
      el.editorWrapper.classList.remove("hidden");
    } else {
      el.emptyState.classList.remove("hidden");
    }
  });
  el.chkMirror.addEventListener("change", () => {
    el.cameraVideo.classList.toggle("mirrored", el.chkMirror.checked);
  });
  el.btnCapture.addEventListener("click", takePhotoFromCamera);
  el.btnCamSnap.addEventListener("click", takePhotoFromCamera);

  el.fileInput.addEventListener("change", (e) => {
    if (e.target.files && e.target.files[0]) {
      handleFile(e.target.files[0]);
      e.target.value = "";
    }
  });

  // Drag & Drop
  ["dragenter", "dragover"].forEach((ev) => {
    el.dropZone.addEventListener(ev, (e) => {
      e.preventDefault();
      el.dropZone.classList.add("drag-over");
    });
  });
  ["dragleave", "drop"].forEach((ev) => {
    el.dropZone.addEventListener(ev, (e) => {
      e.preventDefault();
      el.dropZone.classList.remove("drag-over");
    });
  });
  el.dropZone.addEventListener("drop", (e) => {
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFile(e.dataTransfer.files[0]);
    }
  });

  // Transform sliders
  el.btnAutoAlign.addEventListener("click", () => applyAutoAlign(true));
  [el.sliderZoom, el.sliderRotate, el.sliderShoulder, el.sliderTighten, el.sliderFeather, el.sliderBrightness, el.sliderContrast, el.sliderWarmth].forEach(bindSliderUndo);
  el.sliderZoom.addEventListener("input", () => {
    state.zoom = parseFloat(el.sliderZoom.value);
    el.valZoom.textContent = `${Math.round(state.zoom * 100)}%`;
    renderAll();
  });
  el.sliderRotate.addEventListener("input", () => {
    state.rotateDeg = parseFloat(el.sliderRotate.value);
    el.valRotate.textContent = `${state.rotateDeg.toFixed(1)}°`;
    renderAll();
  });
  el.sliderShoulder.addEventListener("input", () => {
    state.shoulderTiltDeg = parseFloat(el.sliderShoulder.value);
    el.valShoulder.textContent = `${state.shoulderTiltDeg.toFixed(1)}°`;
    renderAll();
  });
  const setGuidesVisible = (visible) => {
    state.showGuides = visible;
    el.chkGuides.checked = visible;
    el.btnToggleGuides.classList.toggle("active-tool", visible);
    el.btnToggleGuides.textContent = visible ? "📐 Çizgiler: Açık" : "📐 Çizgiler: Kapalı";
    renderGuides();
  };
  el.chkGuides.addEventListener("change", () => setGuidesVisible(el.chkGuides.checked));
  el.btnToggleGuides.addEventListener("click", () => setGuidesVisible(!state.showGuides));
  el.btnResetTransform.addEventListener("click", () => {
    pushUndoSnapshot();
    resetTransformState();
    renderAll();
  });

  // Canvas drag, wheel, and brush painting
  el.canvasShell.addEventListener("mousedown", (e) => {
    if (!state.sourceCanvas) return;
    state.pendingSnapshot = captureSnapshot();
    const rect = el.canvasShell.getBoundingClientRect();
    const vx = e.clientX - rect.left;
    const vy = e.clientY - rect.top;
    if (state.brushMode) {
      state.isPainting = true;
      paintMaskAt(vx, vy);
    } else {
      state.isDragging = true;
      state.dragStartX = e.clientX;
      state.dragStartY = e.clientY;
    }
  });

  window.addEventListener("mousemove", (e) => {
    if (!state.sourceCanvas) return;
    const rect = el.canvasShell.getBoundingClientRect();
    const vx = e.clientX - rect.left;
    const vy = e.clientY - rect.top;

    if (state.brushMode) {
      if (vx >= 0 && vx <= rect.width && vy >= 0 && vy <= rect.height) {
        drawBrushCursor(vx, vy);
      } else {
        drawBrushCursor(-1, -1);
      }
      if (state.isPainting) {
        paintMaskAt(vx, vy);
      }
      return;
    }

    if (!state.isDragging) return;
    const dx = e.clientX - state.dragStartX;
    const dy = e.clientY - state.dragStartY;
    state.dragStartX = e.clientX;
    state.dragStartY = e.clientY;

    const imgW = state.sourceCanvas.width;
    const imgH = state.sourceCanvas.height;
    const pxScale = state.zoom * (state.viewH / imgH);
    const theta = (state.rotateDeg * Math.PI) / 180;
    const ux = (dx * Math.cos(-theta) - dy * Math.sin(-theta)) / (pxScale * imgW);
    const uy = (dx * Math.sin(-theta) + dy * Math.cos(-theta)) / (pxScale * imgH);
    state.centerX -= ux;
    state.centerY -= uy;
    renderStudioView();
  });

  window.addEventListener("mouseup", () => {
    if (state.isDragging || state.isPainting) {
      const wasPainting = state.isPainting;
      state.isDragging = false;
      state.isPainting = false;
      if (state.pendingSnapshot) {
        const moved =
          Math.abs(state.pendingSnapshot.centerX - state.centerX) > 1e-4 ||
          Math.abs(state.pendingSnapshot.centerY - state.centerY) > 1e-4;
        if (wasPainting || moved) {
          pushUndoSnapshot(state.pendingSnapshot);
        }
        state.pendingSnapshot = null;
      }
      evaluateCompliance();
      renderPrintSheetPreview();
    }
  });

  el.canvasShell.addEventListener("wheel", (e) => {
    if (!state.sourceCanvas) return;
    e.preventDefault();
    if (!state.wheelSnapshotTaken) {
      pushUndoSnapshot();
      state.wheelSnapshotTaken = true;
    }
    clearTimeout(state.wheelTimer);
    state.wheelTimer = setTimeout(() => {
      state.wheelSnapshotTaken = false;
    }, 350);
    const factor = e.deltaY < 0 ? 1.06 : 0.94;
    state.zoom = clamp(state.zoom * factor, 0.35, 3.0);
    syncTransformSliders();
    renderAll();
  }, { passive: false });

  // Compare original (supports both press-and-hold and quick-click toggle)
  let compareDownTime = 0;
  let compareToggled = false;
  const setCompareState = (active) => {
    state.compareOriginal = active;
    el.btnCompare.classList.toggle("active-tool", active);
    el.btnCompare.textContent = active ? "👁️ Orijinal Gösteriliyor" : "👁️ Basılı Tut: Orijinal";
    renderStudioView();
  };

  el.btnCompare.addEventListener("pointerdown", (e) => {
    if (!state.sourceCanvas || el.btnCompare.disabled) return;
    e.preventDefault();
    compareDownTime = performance.now();
    if (compareToggled) {
      compareToggled = false;
      setCompareState(false);
    } else {
      setCompareState(true);
    }
  });

  const handleCompareRelease = () => {
    if (!state.compareOriginal || compareDownTime === 0) return;
    const heldMs = performance.now() - compareDownTime;
    compareDownTime = 0;
    if (heldMs < 220) {
      // Quick click toggles original view ON until next click
      compareToggled = true;
    } else {
      compareToggled = false;
      setCompareState(false);
    }
  };
  window.addEventListener("pointerup", handleCompareRelease);
  window.addEventListener("pointercancel", () => {
    compareDownTime = 0;
    compareToggled = false;
    if (state.compareOriginal) setCompareState(false);
  });
  window.addEventListener("blur", () => {
    compareDownTime = 0;
    if (state.compareOriginal && !compareToggled) setCompareState(false);
  });

  // Background & Brush
  el.btnRemoveBg.addEventListener("click", removeBackgroundAI);
  document.querySelectorAll(".swatch").forEach((btn) => {
    btn.addEventListener("click", () => selectBgSwatch(btn.dataset.bg));
  });
  let _maskRebuildTimer = null;
  const scheduleMaskRebuild = () => {
    clearTimeout(_maskRebuildTimer);
    _maskRebuildTimer = setTimeout(() => {
      rebuildCompositeSource();
      renderAll();
    }, 45);
  };
  el.sliderTighten.addEventListener("input", () => {
    state.tighten = parseFloat(el.sliderTighten.value);
    el.valTighten.textContent = `${state.tighten.toFixed(1)} px`;
    scheduleMaskRebuild();
  });
  el.sliderFeather.addEventListener("input", () => {
    state.feather = parseFloat(el.sliderFeather.value);
    el.valFeather.textContent = `${state.feather} px`;
    scheduleMaskRebuild();
  });
  el.btnBrushErase.addEventListener("click", () => setBrushMode(state.brushMode === "erase" ? null : "erase"));
  el.btnBrushRestore.addEventListener("click", () => setBrushMode(state.brushMode === "restore" ? null : "restore"));
  el.btnBrushOff.addEventListener("click", () => setBrushMode(null));
  el.sliderBrushSize.addEventListener("input", () => {
    state.brushSize = parseInt(el.sliderBrushSize.value, 10);
    el.valBrushSize.textContent = `${state.brushSize} px`;
  });

  // Tone sliders
  el.sliderBrightness.addEventListener("input", () => {
    state.brightness = parseInt(el.sliderBrightness.value, 10);
    el.valBrightness.textContent = state.brightness;
    renderAll();
  });
  el.sliderContrast.addEventListener("input", () => {
    state.contrast = parseInt(el.sliderContrast.value, 10);
    el.valContrast.textContent = state.contrast;
    renderAll();
  });
  el.sliderWarmth.addEventListener("input", () => {
    state.warmth = parseInt(el.sliderWarmth.value, 10);
    el.valWarmth.textContent = state.warmth;
    renderAll();
  });
  el.btnAutoTone.addEventListener("click", () => {
    pushUndoSnapshot();
    state.brightness = 8;
    state.contrast = 10;
    state.warmth = 2;
    el.sliderBrightness.value = 8; el.valBrightness.textContent = "8";
    el.sliderContrast.value = 10; el.valContrast.textContent = "10";
    el.sliderWarmth.value = 2; el.valWarmth.textContent = "2";
    renderAll();
  });
  el.btnResetTone.addEventListener("click", () => {
    pushUndoSnapshot();
    resetToneState();
    renderAll();
  });

  // Tabs
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
      document.querySelectorAll(".tab-content").forEach((c) => c.classList.remove("active"));
      btn.classList.add("active");
      $(btn.dataset.tab).classList.add("active");
      if (btn.dataset.tab === "tabPrint") renderPrintSheetPreview();
    });
  });

  // Checks & Exports
  el.btnRunCheck.addEventListener("click", () => analyzeCurrentPhoto(false));
  el.btnSaveProject.addEventListener("click", saveProjectFile);
  el.btnSaveProjectPrint.addEventListener("click", saveProjectFile);
  el.btnQuickExport.addEventListener("click", () => exportSingle("jpeg"));
  el.btnDownloadJpg.addEventListener("click", () => exportSingle("jpeg"));
  el.btnDownloadPng.addEventListener("click", () => exportSingle("png"));
  el.btnDownloadOrigExt.addEventListener("click", () => {
    const ext = state.sourceExt || "jpg";
    exportSingle(ext === "jpg" ? "jpeg" : ext);
  });
  el.paperSelect.addEventListener("change", () => {
    state.targetCount = null;
    document.querySelectorAll(".count-chip").forEach((b) => b.classList.toggle("active-tool", b.dataset.count === "auto"));
    renderPrintSheetPreview();
  });
  el.orientationSelect.addEventListener("change", renderPrintSheetPreview);
  el.photoCountInput.addEventListener("input", () => {
    const val = parseInt(el.photoCountInput.value, 10);
    state.targetCount = isNaN(val) ? null : Math.max(1, val);
    document.querySelectorAll(".count-chip").forEach((b) => b.classList.remove("active-tool"));
    renderPrintSheetPreview();
  });
  document.querySelectorAll(".count-chip").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".count-chip").forEach((b) => b.classList.remove("active-tool"));
      btn.classList.add("active-tool");
      const raw = btn.dataset.count;
      state.targetCount = raw === "auto" ? null : parseInt(raw, 10);
      renderPrintSheetPreview();
    });
  });
  el.gapSelect.addEventListener("change", renderPrintSheetPreview);
  el.chkCutMarks.addEventListener("change", renderPrintSheetPreview);
  el.btnDownloadSheet.addEventListener("click", exportSheet);
  el.btnDownloadPdf.addEventListener("click", exportSheetPdf);
  el.btnDownloadBundle.addEventListener("click", exportBundleZip);
  el.btnPrintSheet.addEventListener("click", printSheet);

  // Close confirmation modal
  window.showCloseConfirmModal = () => {
    if (!el.closeModal) return;
    el.btnModalSave.classList.toggle("hidden", !state.sourceCanvas);
    el.closeModal.classList.remove("hidden");
    el.btnModalCancel.focus();
  };
  const hideCloseModal = () => {
    if (el.closeModal) el.closeModal.classList.add("hidden");
  };
  el.btnModalCancel.addEventListener("click", hideCloseModal);
  el.closeModal.addEventListener("click", (e) => {
    if (e.target === el.closeModal) hideCloseModal();
  });
  el.btnModalSave.addEventListener("click", async () => {
    hideCloseModal();
    await saveProjectFile();
  });
  el.btnModalConfirm.addEventListener("click", async () => {
    hideCloseModal();
    try {
      const res = await fetch("/api/confirm-exit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      if (!res.ok) window.close();
    } catch {
      window.close();
    }
  });
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && el.closeModal && !el.closeModal.classList.contains("hidden")) {
      hideCloseModal();
    }
  });

  window.addEventListener("resize", () => {
    resizeStudioCanvases();
    renderStudioView();
  });
}

document.addEventListener("DOMContentLoaded", async () => {
  initElements();
  bindEvents();
  updatePresetUI();
  populateCameras();
  fetchHardwareBadge();
  try {
    const res = await fetch("/api/startup-project");
    if (res.ok) {
      const data = await res.json();
      if (data.project) await loadProjectData(data.project);
    }
  } catch {
    // Ignore startup check errors
  }
});
