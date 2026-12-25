Bộ nghe tiếng Việt, nén gzip rồi đổi sang base64 trong file `.js` để mở bằng `file://` vẫn chạy. Nội dung không thay đổi.
- `encoder1`, `encoder2`, `decoder`, `joiner`, `tokens`: mô hình `zzasdf/viet_iter3_pseudo_label`, giấy phép Apache-2.0 (`LICENSE-Apache-2.0.txt`), https://huggingface.co/zzasdf/viet_iter3_pseudo_label. Lấy từ bản phát hành `sherpa-onnx-zipformer-vi-int8-2025-04-20` của https://github.com/k2-fsa/sherpa-onnx
- `ort`, `mjs`, `wasm`: onnxruntime-web 1.31.1, Copyright (c) Microsoft Corporation, giấy phép MIT (`LICENSE-MIT.txt`), https://github.com/microsoft/onnxruntime
