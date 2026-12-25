# Kha Studio

Web sửa ảnh cá nhân: lấy màu từ video mẫu, hiệu ứng, chữ tiếng Việt, preset. Chạy hoàn toàn trong trình duyệt, không cần máy chủ, API key hay cài đặt. Ảnh và video không rời khỏi máy.

## Mở web

**Trên máy tính, không cần mạng:** bấm **Code → Download ZIP**, giải nén, mở `index.html` bằng Chrome hoặc Edge.

**Có link riêng để mở cả trên điện thoại (GitHub Pages):**
1. Với GitHub miễn phí, repo phải công khai: **Settings → General → Danger Zone → Change visibility → Public**.
2. **Settings → Pages → Source: Deploy from a branch**, chọn nhánh `main`, thư mục `/ (root)`, bấm **Save**.
3. Vài phút sau link hiện ở đầu trang đó. Từ đó, mỗi lần nhánh `main` đổi là web tự cập nhật.

## Có gì

- **Mẫu:** lấy ánh sáng và màu từ video hoặc ảnh, chọn từng khung hình, giữ màu da.
- **Chỉnh, Cắt:** 10 thanh chỉnh, 7 tỉ lệ khung, xoay, lật, nghiêng, phóng to.
- **Hiệu ứng:** 18 hiệu ứng, chồng nhiều lớp, đổi thứ tự.
- **Chữ:** 24 font có dấu tiếng Việt, 10 kiểu, viền, bóng, neon, nền, chữ cong.
- **Preset:** 8 bộ phối sẵn, lưu công thức riêng, sao lưu ra file.

Dựng video (cắt ghép, nhạc, xuất MP4) là chặng tiếp theo, chưa có.

## Thêm hiệu ứng

Mỗi hiệu ứng là một lệnh `Studio.effect({...})` trong `js/effects/`. Xem [CLAUDE.md](CLAUDE.md) để biết cách viết.

Font lấy từ Fontsource, giấy phép trong `fonts/licenses/`.
