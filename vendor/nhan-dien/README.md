Bộ nhận diện hình ảnh, nén gzip rồi đổi sang base64 trong file `.js` để mở bằng `file://` vẫn chạy.
- `nguoi`: Selfie Multiclass 256x256, `mat`: BlazeFace, `luoimat`: Face Landmarker (478 điểm). Của Google MediaPipe, giấy phép Apache-2.0, https://ai.google.dev/edge/mediapipe. Đổi từ TFLite sang ONNX, trọng số lưu dạng 16 bit.
- `vat`: Silueta, bản rút gọn của U²-Net (Apache-2.0, https://github.com/xuebinqin/U-2-Net), lấy từ bản phát hành của https://github.com/danielgatis/rembg (MIT). Bỏ các đầu ra phụ.
Giấy phép Apache-2.0: `../nghe-viet/LICENSE-Apache-2.0.txt`.
