# Kha Studio

Web sửa ảnh và dựng video cá nhân: lấy màu từ video mẫu, hiệu ứng, chữ tiếng Việt, nhạc, xuất MP4. Chạy hoàn toàn trong trình duyệt, không cần máy chủ, API key hay cài đặt. Ảnh và video không rời khỏi máy.

## Mở web

**Trên máy tính, không cần mạng:** bấm **Code → Download ZIP**, giải nén, mở `index.html` bằng Chrome hoặc Edge.

**Có link riêng để mở cả trên điện thoại (GitHub Pages):**
1. Với GitHub miễn phí, repo phải công khai: **Settings → General → Danger Zone → Change visibility → Public**.
2. **Settings → Pages → Source: Deploy from a branch**, chọn nhánh `main`, thư mục `/ (root)`, bấm **Save**.
3. Vài phút sau link hiện ở đầu trang đó. Từ đó, mỗi lần nhánh `main` đổi là web tự cập nhật.

## Có gì

- **Mẫu:** lấy ánh sáng và màu từ video hoặc ảnh, chọn từng khung hình, giữ màu da, dò hiệu ứng quen thuộc trong mẫu.
- **Chỉnh, Cắt:** 10 thanh chỉnh, 7 tỉ lệ khung, xoay, lật, nghiêng, phóng to.
- **Tách nền:** tự tách người hoặc vật, nền trong suốt, mờ, màu, ảnh khác, viền quanh người, chữ nằm sau người, xuất PNG.
- **Cọ, Chọn, Lớp, Mặt:** xoá vật thừa rồi lấp nền, đóng dấu, vá, làm sáng, tối, nét, mờ từng chỗ; chọn theo vùng, theo màu, theo người; nhiều lớp với hơn 12 kiểu hoà trộn; làm mịn da, sáng mắt, trắng răng, đánh son. Có đường cong và chỉnh phối cảnh.
- **Hiệu ứng:** 92 hiệu ứng cho ảnh, 122 cho video, chia 10 nhóm, chồng nhiều lớp, đổi thứ tự.
- **Màu kiểu DaVinci (cả hai trang):** bốn bánh xe màu, chỉnh riêng một màu hoặc một vùng. Trang Video có thêm biểu đồ đo màu.
- **Chữ:** 71 font đủ dấu tiếng Việt chia nhóm, tải thêm font của bạn, 32 kiểu (chuyển màu, viền đôi, khối 3D, neon, rỗng ruột, nền từng dòng), tô màu nhấn từng từ, lưu kiểu riêng.
- **Tiêu đề động (Video):** 29 mẫu cho vlog, điện ảnh, TikTok, YouTube, thể thao; 25 kiểu hiện ra, kể cả từng từ và từng chữ cái.
- **Preset:** 8 bộ phối sẵn, lưu công thức riêng, sao lưu ra file.

## Dựng video

1. Bấm **Video**, chọn nhiều clip và ảnh cùng lúc.
2. Chọn một kiểu trong 22 kiểu (vlog, Reels, velocity, phim du lịch, phòng gym, đám cưới, bán hàng, nhảy...), bấm **Tự dựng**.
3. Chỉnh lại nếu muốn: cắt, dời, đổi tốc độ, 92 kiểu chuyển cảnh, chữ chuyển động, phụ đề, nhạc, màu theo mẫu.
4. **Xuất video** ra MP4 từ 540p tới 4K, 24 đến 60 hình mỗi giây, H.264 hoặc H.265, hoặc chỉ lấy tiếng.

**Giữ nét clip 4K:** web đọc thẳng file gốc khi xuất, không nén trước. Hộp xuất tự chọn cỡ và số hình mỗi giây ngang với clip của bạn, mục độ nét mặc định là **Nét như clip gốc**, và có ghi file sẽ nặng khoảng bao nhiêu. Vài điều nên biết:
- Lúc xem thử hình được vẽ nhỏ cho mượt, nên trông kém nét hơn file xuất.
- Mọi phần mềm dựng video đều phải nén lại khi xuất. Bản 4K đo thử giống bản gốc khoảng 98%.
- Clip HDR quay bằng iPhone được đổi về màu thường, nên có thể bớt rực.
- Phóng to clip, cắt khung ngang thành dọc hoặc lấy clip 1080p xuất ra 4K thì không thể nét hơn gốc.
- Điện thoại hay máy yếu có thể không nén nổi 4K, web sẽ báo và chọn cỡ thấp hơn. TikTok và các mạng khác cũng tự nén lại khi đăng.

**Công cụ thêm:**
- **Tách người (tab Clip hoặc Chèn):** làm mờ, đổi màu, trắng đen hay thay nền sau lưng người, xoá hẳn nền của clip chèn, viền quanh người, làm mịn da. Chữ có nút **Nằm sau người**. Lần đầu tải thêm khoảng 10 MB, clip dài thì phải đợi.
- **Hiệu ứng quanh người (tab Clip):** viền sáng, neon, lửa, tia điện, khói, phân thân, hào quang, tan thành hạt... Hiệu ứng riêng của clip áp được chỉ vào nền hoặc chỉ vào người.
- **Tự căn khung theo người:** quay ngang đổi sang dọc mà người vẫn ở giữa.
- **Tốc độ tự vẽ, quay chậm mượt:** kéo đường nhanh chậm, chọn "Vẽ thêm khung" để hết giật khi quay chậm. Phần làm mượt chỉ thấy ở video xuất ra.
- **Lớp chèn:** 16 kiểu hoà trộn, mặt nạ hình (tròn, tim, sao, chia đôi...), mốc chuyển động. Chữ và vùng che cũng đặt được mốc.
- **Tiếng:** khử ồn, chỉnh trầm, giữa, trong, to nhỏ dần cho từng clip, tách tiếng khỏi hình. Lúc xuất tự đưa âm lượng về mức mạng xã hội.
- **Dòng thời gian:** hiện sóng âm, kéo thì hút vào mép và nhịp nhạc (giữ Alt để tắt), đánh dấu, cắt đôi cả lớp chèn và chữ, tách clip dài thành từng cảnh. "Xoá dồn" kéo cả chữ và tiếng phía sau lên theo. Phím tắt giống Premiere, CapCut: bấm `?` để xem bảng.
- **Lớp điều chỉnh màu:** Hiệu ứng → Một đoạn. Đổi màu mọi thứ nằm dưới nó trong đoạn đó.
- **Chỉnh tiếng:** đổi cao độ, lọc ù, bịt bùng, vang, vọng cho từng clip và nhạc nền. Nhạc to dần, nhỏ dần, đánh dấu nhịp, hình rung theo tiếng bass.
- **Clip nặng:** cuối tab Tự dựng có nút tạo bản xem nhẹ và chọn độ nét lúc xem.
- **Bám theo vật:** chữ, hình chèn, vùng che đi theo vật bạn bấm vào.
- **Che mặt, biển số (tab Chèn):** tự tìm và che mọi khuôn mặt, hoặc tự đặt vùng che. Luôn xem lại hết video trước khi đăng.
- **Chống rung, tự cân màu, chép kiểu cho mọi clip** ở tab Clip.
- **Tiện ích (cuối tab Tự dựng):** lưu ảnh bìa, khung canh chữ cho TikTok, lưu file dự án để mở ở máy khác.
- **Chèn:** video nhỏ ở góc, cảnh minh hoạ, logo, xoá phông xanh.
- **Clip:** tốc độ lên xuống, mốc chuyển động, đóng băng, tua ngược, 14 kiểu máy quay.
- **Nhạc:** 38 bài có sẵn chia theo nhóm, 102 tiếng động, chỉnh nhanh chậm bài của bạn mà giữ giọng, tải tiếng riêng, thu âm lời đọc, 12 kiểu đổi giọng.
- **Hiệu ứng → Một đoạn:** hiệu ứng chỉ chạy vài giây, hoặc rải theo nhịp nhạc.
- **Màu:** chỉnh từng dải màu, đường cong, nhuộm vùng tối và sáng, mở file `.cube`.

**Hỏi Claude:** nút trên đầu trang mở Claude với câu hỏi viết sẵn, gắn đúng repo này. Cần đăng nhập Claude và còn gói có Claude Code. Phần còn lại của web không cần.

**Dựng theo ý tưởng:** tab **Tự dựng → Tả ý tưởng của tôi**, viết vài dòng như đang nhắn cho người dựng, rồi chọn clip, ảnh và file nhạc cùng lúc. Web hiện mục **Web hiểu là** để bạn kiểm tra trước, và nói rõ câu nào chưa hiểu.
- Cả video: kiểu, độ dài, khung dọc hay ngang, nhạc, màu, hiệu ứng, chuyển cảnh, cắt nhanh hay chậm, giữ tiếng, phụ đề, tiếng động.
- Từng chỗ: `Mở đầu ghi "Đà Lạt"`, `Clip 2: quay chậm, đen trắng`, `ảnh 3 dài 4 giây`, `từ giây 5 đến giây 8 cho tuyết rơi`, `bỏ clip 4`, `ảnh 5 làm logo`.
- Gõ không dấu cũng được. Chữ muốn hiện thì để trong ngoặc kép.
- **Web tự biết trong clip có gì:** viết `cảnh con mèo quay chậm`, `mở đầu bằng cảnh biển`, `bỏ cảnh trời mưa`, web tự tìm đúng clip và đúng đoạn. Nhận ra 219 thứ: người, con vật, đồ ăn, phong cảnh, xe cộ, thể thao, dịp lễ. Lần đầu tải khoảng 41 MB, clip không rời máy.
- Web có thể nhìn nhầm, nên mục **Web hiểu là** ghi rõ thấy ở clip nào. Sai thì gọi theo số clip. Nó không biết ai là ai (`cảnh chị Lan` thì phải gọi theo số).
- Phần đọc lời tả dùng bảng từ khoá: câu quá bóng bẩy có thể bỏ sót, và web không vẽ ra hình mới.

**Chưa có clip vẫn xem được công cụ:** bấm tab nào cũng thấy món trong đó, bấm một món là chạy thử trên cảnh mẫu. Bấm **Thay bằng clip của tôi** thì những gì đã thử được giữ lại.

**Nhái video mẫu:** tab **Tự dựng → Chọn video mẫu**, đợi web xem xong rồi chọn clip và ảnh của bạn. Web đo từng chỗ cắt, chuyển cảnh, chữ và nhạc của mẫu, rồi lắp clip của bạn vào đúng khuôn đó. Màu clip giữ nguyên, thích màu của mẫu thì vào tab **Màu** bấm **Lấy màu của "tên mẫu"**. Mẫu đã học được lưu lại để dùng lần sau. Hiệu ứng lạ thì thay bằng kiểu gần nhất hoặc cắt thẳng. Nhạc của mẫu thuộc về người khác, đăng lên có thể bị tắt tiếng.

**Mẫu cắt nhanh, nhiều chiêu:** web xem từng khung hình nên nhận ra loạt ảnh chớp nhoáng, cắt chéo từng nửa, chủ thể của cảnh sau nhảy vào hoặc trượt lên trước, tối sầm rồi loé trắng, quật nhoè, hiện từng mảng, người chớp âm bản, toà nhà nháy sáng, đèn đỏ bật tắt. Web tự tìm người hoặc vật chính trong clip của bạn để làm lại. Clip nào chủ thể rõ, đứng tách khỏi nền thì đẹp nhất; không tìm thấy thì web dùng mảng cắt chéo thay vào. Muốn dùng mà không cần mẫu thì chọn kiểu **Chặt theo khung**.

**Đọc chữ trong mẫu:** web tìm chữ được chèn trong mẫu, đọc lời, đo chỗ đứng, lúc hiện và mất, màu, viền, nền, cách chữ vào, rồi chọn font giống nhất trong các font có sẵn. Mở mục **Chữ trong mẫu** để sửa thành lời của bạn trước khi dựng. Bỏ tích **Chép cả chữ của mẫu** nếu không muốn lấy chữ. Chữ quá nhỏ, quá bay bướm hoặc bị che thì có thể đọc sai; biển hiệu đứng yên trong cảnh có thể bị nhận nhầm là chữ chèn.

**Chưa vừa ý?** Nhái xong hoặc dựng xong, đầu tab **Tự dựng** có mục này. Web chỉ sửa chỗ bạn nhắc, phần còn lại giữ nguyên, và luôn có nút **Hoàn tác**. Có ba cách:
- **Nhắn lời:** "cắt nhanh hơn xíu", "cảnh 3 đổi clip khác", "đổi cảnh 2 với cảnh 5", "bỏ cảnh 4", "video còn 15 giây", "bỏ chớp", "nhạc phonk", "nhạc nhỏ lại", "thêm chữ "Xin chào" ở cảnh 2, màu vàng". Web cho xem trước nó hiểu gì rồi mới sửa. Web hiểu theo bảng từ có sẵn, không phải AI, nên câu nào lạ quá thì nó báo chưa hiểu.
- **Bấm nút nhanh:** nhanh hơn, ngắn lại, đổi hết clip, đổi chuyển cảnh, đổi nhạc…
- **Sửa từng cảnh:** bấm vào hình của cảnh để đổi đoạn, kéo dài, đưa lên trước, bỏ, thay bằng clip khác. Muốn kỹ hơn thì bấm **Chỉnh kỹ cảnh này**.

**Nhái phần tiếng:** web nghe mẫu để đo nhịp, tông, chỗ to nhỏ, chỗ bùng nổ và tiếng động chèn thêm. Sau đó chọn một trong bốn cách: dùng tiếng của mẫu, để web soạn bài gần giống, dùng nhạc của bạn (tự chỉnh cho khớp nhịp mẫu) hoặc không nhạc. Bài web soạn giống về thể loại, nhịp và không khí, không phải giai điệu của mẫu. Muốn đổi thì vào tab **Nhạc**, mục **Gần nhạc của mẫu nhất**.

**Chỉ có âm thanh, không có video mẫu:** tab **Tự dựng → Chọn âm thanh tôi thích**, rồi chọn clip và ảnh của bạn. Web tìm tiếng rẹt, tiếng vút, tiếng đập và nhịp, rồi cắt cảnh đúng những chỗ đó.

**Kiểu "Rẹt rẹt điện":** nét điện, cháy màu, tắt nền còn người, bừng từ giữa, quất lệch màu, chớp âm bản và tiếng rẹt. Chọn trong **Tự dựng**, hoặc viết "kiểu rẹt rẹt" ở **Tả ý tưởng của tôi**. Kiểu này nhấp nháy nhanh, người nhạy với ánh sáng nên tránh.

**Phụ đề tự động:** tab **Chữ → Tự nghe và viết phụ đề**. Web nghe tiếng Việt ngay trên máy, viết thành chữ, từ đang nói sáng lên. Lần đầu tải bộ nghe khoảng 80 MB. Tên riêng, tiếng Anh hoặc chỗ ồn có thể sai, sửa trong danh sách ngay bên dưới. Tải được file `.srt` để đăng YouTube.

Muốn cắt theo nhạc của bạn thì chọn nhạc ở tab **Nhạc** trước rồi mới bấm Tự dựng. Nên dùng Chrome hoặc Edge bản mới. Dự án tự lưu trong trình duyệt để mở lại sau. Nhạc và tiếng động có sẵn do web tự tạo.

## Thêm hiệu ứng cùng Claude

1. Tab **Mẫu**, chọn video, bấm **Xuất phiếu mẫu**.
2. Mở phiên Claude Code với repo này, gửi `phieu-mau.jpg` và nói bạn muốn giống ở điểm nào.
3. Claude viết hiệu ứng, kiểm tra rồi đẩy lên `main`. Hiệu ứng ở lại trong web, dùng lại không cần Claude.

## Tự viết hiệu ứng

Mỗi hiệu ứng là một lệnh `Studio.effect({...})` trong `js/effects/`. Xem [CLAUDE.md](CLAUDE.md) để biết cách viết.

Font lấy từ Fontsource, giấy phép trong `fonts/licenses/`. Thư viện xuất video nằm trong `vendor/`, có ghi giấy phép.
