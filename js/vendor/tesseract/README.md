# Bundled OCR dependencies

Tesseract.js 7.0.0 and tesseract.js-core 7.0.0 are distributed under Apache-2.0. License texts are included here.
English LSTM weights come from @tesseract.js-data/eng 1.0.0, 4.0.0_best_int, from the Apache-2.0 Tesseract tessdata project.

All files run locally in an extension iframe. No CDN or external OCR service is used.

Only the LSTM engine is used. Its three embedded-WASM builds cover scalar, SIMD, and relaxed SIMD devices. Separate WASM binaries and legacy engines are omitted because the bundled loader never requests them in LSTM mode.

Sources
- https://github.com/naptha/tesseract.js
- https://github.com/naptha/tesseract.js-core
- https://github.com/tesseract-ocr/tessdata_best
