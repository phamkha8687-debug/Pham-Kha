Tập lại bộ đọc chữ `vendor/doc-chu/docviet.js`. Trang web không cần thư mục này để chạy.
Chuẩn bị trong thư mục này (không đưa lên repo):
- `gf/`: bản sao https://github.com/google/fonts, chỉ cần các font có `subsets: "vietnamese"`.
- `fonts.txt`: mỗi dòng một font, `H đường/dẫn.ttf` nếu là chữ viết tay, `- đường/dẫn.ttf` nếu không.
- `w-Viet74K.txt`: danh sách từ, https://github.com/duyet/vietnamese-wordlist.
- `bg/`: ảnh nền trong gói scikit-image.
Chạy: `python tap.py 50` (số phút; cần torch, pillow, numpy), rồi `python xuat.py` (cần onnx, onnxruntime).
`tap.py` giữ riêng 60 họ font để chấm. Lần tập gần nhất: sai 7,1% chữ cái trên font chưa học.
