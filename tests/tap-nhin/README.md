# Dạy web nhận ra thêm thứ mới trong hình

Chỉ thêm cách gọi khác cho thứ đã có: sửa thẳng `js/tu-hinh.js` (và `tu.txt` cho khớp).

Thêm thứ mới: thêm một dòng vào `tu.txt` dạng `tên tiếng Việt|cách gọi khác = mô tả tiếng Anh; mô tả khác`, rồi chạy trong thư mục này (cần Python với torch, onnx, onnxruntime, pillow):

1. Tải vào đây: `TinyCLIP-ViT-40M-32-Text-19M-LAION400M.pt` (github.com/wkcn/TinyCLIP-model-zoo, mục checkpoints), `bpe_simple_vocab_16e6.txt.gz` của github.com/openai/CLIP và đổi tên thành `bpe.gz`, `annotations_trainval2017.zip` của COCO và đổi tên thành `cap.zip`. Tạo thư mục `coco`.
2. `python 1-tai-anh.py`: tải 900 ảnh COCO để đo mức bình thường của từng thứ.
3. `python 2-nen.py`: nén mô hình và đổi từ thành số.
4. `python 3-xuat.py`: ghi `js/tu-hinh.js`, `vendor/nhan-dien/tuhinh.js`, `vendor/nhan-dien/nhin.js`.

Đừng đưa các file tải về lên GitHub (đã có trong `.gitignore`).
