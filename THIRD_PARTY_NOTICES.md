# Third-Party Licenses & Model Notices

PhotoID Studio's own source code (`app.py`, `static/*`, build & setup scripts) is licensed under the **MIT License** (see `LICENSE`).
The following third-party libraries and pre-trained AI model weights are used or downloaded by the project:

## AI Models (`models/`)
- **BRIA RMBG-1.4 (`models/rmbg14.onnx`)** — `briaai/RMBG-1.4`
  - License: **BRIA AI Non-Commercial License** (`briaai/RMBG-1.4` on Hugging Face: free for personal, educational, open-source, and non-commercial use; commercial usage requires a commercial license from BRIA AI).
  - Source: `https://huggingface.co/briaai/RMBG-1.4`
- **OpenCV Zoo YuNet (`models/yunet.onnx`)**
  - License: **MIT License** (`opencv/opencv_zoo`)
- **PaddleSeg PP-HumanSeg (`models/pphumanseg.onnx`)**
  - License: **Apache License 2.0** (`PaddlePaddle/PaddleSeg`)

## Core Python & Runtime Dependencies
- **PySide6 (Qt for Python / Qt WebEngine):** LGPLv3 / GPLv3
- **ONNX Runtime / ONNX Runtime DirectML:** MIT License
- **OpenCV (`opencv-python`):** Apache License 2.0
- **Pillow (`PIL`):** HPND / MIT-CMU License
- **NumPy:** BSD 3-Clause License
