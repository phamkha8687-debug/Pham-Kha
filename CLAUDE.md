# Kha Studio

Web sửa ảnh cá nhân, tiếng Việt, thuần HTML/CSS/JS, **không có bước build**.

## Quy tắc
- Phải chạy được khi mở `index.html` bằng `file://`: dùng `<script src>` thường, không dùng ES module, `fetch` hay CDN.
- Không gọi API ngoài, không ghi API key vào code. Web phải dùng được khi chủ repo không còn gói Claude.
- Chữ trên giao diện viết tiếng Việt, ngắn, dễ hiểu.
- Hỏi chủ repo trước khi đổi giao diện. Kiểu đã chọn: "Phòng tối" (nền xám trung tính, nhấn đỏ `#e5392b`), tên "Kha Studio".
- Không đổi `id` của hiệu ứng hoặc tham số đã có, vì preset đã lưu dựa vào chúng.

## Cấu trúc
- `js/core.js`: bộ dựng hình WebGL2. Thứ tự: màu theo mẫu → chỉnh → hiệu ứng. Chữ vẽ sau cùng bằng canvas 2D.
- `js/match.js`: đo màu mẫu, tính bảng màu, tách khung hình video.
- `js/detect.js`: dò hiệu ứng bằng phép đo, xuất phiếu mẫu.
- `js/text.js`, `js/fonts.js`, `css/fonts.css`: chữ và font.
- `js/titles.js`: mẫu tiêu đề nhiều dòng (`LIST`). Kiểu chữ nằm ở `styles` trong `js/text.js`, thuộc tính mới của kiểu phải có trong `plain`. Font: `js/fonts.js` (kèm nhóm), font người dùng tải lên ở `Studio.MyFonts` (IndexedDB `kha-fonts`). Kiểm tra: `node tests/video.cjs thư-mục chu`.
- `js/looks.js`: bộ phối sẵn. `js/app.js`: giao diện, hoàn tác, preset, xuất ảnh.

## Thêm hiệu ứng
```js
Studio.effect({ id: 'ten', name: 'Tên hiện ra', params: [
  { id: 'amount', name: 'Độ mạnh', min: 0, max: 1, def: .5 },      // số -> float p_amount
  { id: 'tone', name: 'Màu', type: 'color', def: '#ff8800' }],     // màu -> vec3 p_tone
  glsl: `vec3 fx(vec2 uv){ return mix(src(uv), p_tone, p_amount); }` });
```
Có sẵn: `src(uv)`, `luma(c)`, `hash(p)`, `noise(p)`, `blurAt(uv, r)`, `res`, `px`. `uv.y` hướng lên trên. Mọi khoảng cách phải nhân `px/res` để ảnh xuất giống ảnh xem trước. File mới thì thêm một dòng `<script>` trong `index.html`.

## Khi chủ repo gửi phiếu mẫu
Phiếu là một ảnh gồm các khung hình, mốc giây và số đo. Xem phiếu, viết hiệu ứng còn thiếu trong `js/effects/`, thêm một `Studio.look` vào `js/looks.js` (kiểu chữ mới thì thêm vào `styles` trong `js/text.js`). Muốn bộ phối mang màu của mẫu thì cắt khung hình từ phiếu, chạy `Studio.Match.stats([...])` rồi đặt vào `match`. Kiểm tra xong thì commit và đẩy lên `main`.

## Kiểm tra
`node tests/smoke.cjs [thư-mục-ảnh-chụp]` cho trang Ảnh, `node tests/video.cjs [thư-mục-ảnh-chụp]` cho trang Video (cần `playwright` và `ffmpeg`), rồi xem ảnh chụp bằng mắt.

## Trang Video (`video.html`)
- `js/ui.js`: thanh kéo, danh sách hiệu ứng, bộ chỉnh chữ, preset. Dùng chung cho hai trang, sửa ở đây thì kiểm tra cả hai.
- `js/media.js`: đọc clip, chấm độ nét và độ động, tìm chỗ có tiếng nói, tìm nhịp nhạc. `js/auto.js`: tự dựng, `TEMPLATES` là các kiểu dựng.
- `js/render.js`: dựng một khung hình tại giây `t` và trộn tiếng. Xem trước lẫn xuất file đều đi qua `Render.draw`, nên chỉ sửa một chỗ.
- `js/motion.js`: chuyển cảnh (`Studio.transition({ id, name, d, sfx, draw(x, A, B, p, W, H) })`) và chuyển động chữ. `js/synth.js`: nhạc và tiếng động tự tạo. `js/export.js`: xuất MP4.
- `js/video.js`: giao diện, dòng thời gian, phát thử, tự lưu dự án vào IndexedDB.
- Hiệu ứng động: trong GLSL dùng `time` (giây) hoặc `tick(fps)`. Ở `time = 0` phải giống ảnh tĩnh. Chỉ có nghĩa khi chuyển động thì thêm `video: true`.
- Không đổi `id` của chuyển cảnh, mẫu dựng, nhạc, tiếng động đã có.
- `js/mimic.js`: nhái video mẫu. `analyse(file)` tìm chỗ cắt (hình đổi đột ngột) và chuyển cảnh (dựng thử từng `Studio.transition` rồi so với mẫu), `plan(style, media)` lắp clip vào khuôn. Thêm chuyển cảnh mới thì phần này tự nhận ra. Mẫu đã học nằm trong IndexedDB `kv` (`styles`, `style:<id>`). Kiểm tra: `node tests/video.cjs thư-mục mimic`.
- `vendor/` là thư viện ngoài, giữ nguyên bản gốc.
- `js/asr.js`: nghe tiếng Việt thành chữ (mô hình Zipformer + onnxruntime-web trong `vendor/nghe-viet/`, chỉ nạp khi bấm). Phụ đề là chữ có `sub: true`, neo vào clip gốc bằng `m` (clip), `s`, `sl`, `wt` (giây trong clip gốc), xem `follows()` trong `js/video.js`.
- Kiểm tra phụ đề: `KHA_NOI=video-co-tieng-noi.mp4 node tests/video.cjs thư-mục subs`.
- `js/transitions.js`: 53 chuyển cảnh GLSL (`glsl: vec3 tr(vec2 uv,float p)`), nhóm ở `Studio.transitionCats`. `js/effects/moi.js`: hiệu ứng thêm và bảng nhóm `Studio.fxCats`, hiệu ứng mới phải có `cat`.
- `js/sounds.js`: tiếng động `[id, tên, nhóm]`. `js/music.js`: nhạc tự soạn, trộn thẳng vào mảng. `js/voice.js`: đổi giọng.
- `js/templates.js`: mẫu dựng thêm, dùng mẫu tiêu đề (`tt`, `et`), chớp theo nhịp (`hits`, `each`), tốc độ (`ramps`), máy quay (`moves`).
- `js/hoi.js`: nút Hỏi Claude, chỉ là link `claude.ai/code?prompt=...&repositories=...`. Không gửi tên file hay nội dung chữ của chủ repo.
- Dự án video: `P.clips` (có `ramp`, `kf` mốc 0..1, `rot`, `flip`, `voice`, `orig` khi tua ngược), `P.overs` lớp chèn, `P.fxr` hiệu ứng theo đoạn, `P.sfx` `{id, fx, t, vol, len, name?, voice?}` (`fx` bắt đầu bằng `f:` là file riêng trong IndexedDB `files`), `P.lay` id media không phải clip chính, `P.fx.hsl/tone/cube` màu. Đổi giữa giây trên dòng thời gian và giây trong clip luôn qua `Render.srcOf`, `Render.outOf`, không chia cho `speed`.
- Kiểm tra: `node tests/video.cjs thư-mục <job>`, job: khung, net, desktop, exporting, phone, units, chu, mimic, subs, congcu, kieu (đặt `KHA_PHAN=0..2` để chia ba), hoi. Trang Ảnh: `node tests/smoke.cjs thư-mục`.

## Nhận người, tách nền, công cụ kiểu Photoshop
- `vendor/nhan-dien/`: mô hình đóng gói thành `.js` (`nguoi` phân vùng người 256x256, `vat` vật nổi bật, `mat` tìm mặt, `luoimat` 478 điểm). Chỉ nạp khi bấm. `js/ort.js` nạp onnxruntime và mô hình, `js/ai.js` (`Studio.Ai`) là các hàm nhận diện, `js/heal.js` lấp nền, `js/face.js` làm đẹp bề mặt da. **Không thêm bóp mặt, đổi dáng người**.
- Trang Ảnh: `js/layers.js` lớp và điểm ảnh, `js/tools.js` các bảng Tách nền, Cọ, Chọn, Mặt, Lớp. Kiểm tra: `node tests/photo.cjs thư-mục <job>`, job: tach, chon, co, lop, mat, dien-thoai.
- `GL.run(id, glsl, w, h, texs, uniforms)` chạy một đoạn GLSL có `main` riêng. Kết quả nằm trên canvas chung, phải chép ra ngay.
- Trang Video, `js/cut.js`: `Studio.Cut.analyse(m, a, b)` xem clip 10 hình mỗi giây, cất mặt nạ [người, da]; `Cut.apply` ghép vào hình trước khi `Render.place`. Clip và lớp chèn có `cut {mode: nen|mau|anh|trong, blur, bw, dim, color, pic, line, lineColor, soft}`, `skin` 0..100, `steady` 0..100, `fix` (màu riêng). Chữ có `behind: true`.
- `js/track.js`: `follow` bám vật, `faces` tìm mặt, `shake`/`steady` chống rung. Thứ đang bám có `track {m, pts: [[giây trong clip gốc, x, y, cỡ]], a, grow, live?}`, độ lệch lúc `t` lấy từ `Render.drift`.
- `P.masks` vùng che `{start, len, x, y, size, ar, shape, mode: mo|o|den, k, face?, track?}`. Vùng che mặt (`track.live`) hiện theo giây của clip gốc, nên dời clip thì vẫn che đúng.
- `js/pro.js`: giao diện của các phần trên và file dự án `.khastudio`. Mặt nạ và số đo rung cất trong IndexedDB `files` với khoá `cut:<id clip>`, `move:<id clip>`.
- Kiểm tra: `node tests/video.cjs thư-mục nguoi` và `bam`. Hình thử là người vẽ, nên job `nguoi` thay máy nhận người bằng phân loại theo màu.

## Ghép hình, thời gian, âm thanh, màu nâng cao
- `js/grade.js` (hai trang): bánh xe màu và chỉnh riêng một màu, dữ liệu `pro {w: {l,g,h,o}, sec}`, nằm ở `S.pro`, `c.pro` (một clip), `P.fx.pro` (cả video). `Grade.scope` vẽ biểu đồ.
- `js/fuse.js`: mốc của lớp chèn, chữ, vùng che (`kf: [{p 0..1, x, y lệch thêm, s nhân cỡ, r xoay thêm, o, e kiểu nối}]`, đọc qua `Fuse.keyed`), mặt nạ hình `mask`, hiệu ứng quanh người `c.aura {id, k, c1, c2}`, `c.only: nen|nguoi`, khung giữa cho quay chậm (`c.smooth: tron|ve`, chỉ chạy lúc xuất).
- Hiệu ứng nhớ khung cũ (nhóm `gian`): khai báo `past {ago, code}`, còn `glsl` chỉ để vẽ hình nhỏ. `Render` chạy riêng sau các hiệu ứng thường. Phải truyền `t` tăng dần, nhảy quá 0,3 giây thì quên khung cũ.
- `js/doc.js` (`Studio.Doc`): đọc chữ trong mẫu, mô hình ở `vendor/doc-chu/`. `scan(file, cuts)` trả về danh sách chữ đúng dạng `Studio.Text.make` kèm `t`, `len`, `conf`; lưu ở `style.texts`. `rec` đọc một dòng, `spell` sửa theo âm tiết tiếng Việt, `fonts` so nét với mọi font trong `js/fonts.js` nên thêm font mới là tự nhận ra. Tập lại bộ đọc: `tests/tap-doc-chu/`. Đổi bảng ký tự `CH` thì phải tập lại. Kiểm tra: job `docchu`.
- `js/idea.js` (`Studio.Idea`): dựng theo lời tả. `read(lời)` đổi chữ thành bảng việc (`ops` là việc riêng cho clip, đoạn hoặc giây), `tell(R)` kể lại cho người dùng, `build(R, media, {bpm, fw, fh})` lắp clip qua `Auto.build` và `Auto.dress`. Dạy từ mới thì thêm một dòng `add(...)` trong `lexicon()`, cụm dài được ưu tiên. Tên hiệu ứng, chuyển cảnh, tiếng động, font, kiểu dựng tự vào bảng; nhạc mới thì thêm vào `N(...)`. Giao diện ở `ideaPanel`, `makeIdea` trong `js/video.js`. Kiểm tra: job `ytuong`.
- `js/see.js` (`Studio.See`): biết trong clip có gì bằng TinyCLIP (`vendor/nhan-dien/nhin.js`, chỉ nạp khi cần). `look` xem clip, `tags` kể tên, `find` tìm clip và đoạn, `resolve(lời, clip)` thay "cảnh con mèo" bằng dấu `\uE004k\uE005` để `Idea.read` hiểu như số clip (`at.see`). Từ ở `js/tu-hinh.js`, thêm thứ mới theo `tests/tap-nhin/README.md`. Điểm 3 là ngưỡng thấy rõ. Job `nhin`.
- `js/demo.js` (`Studio.Demo`): cảnh mẫu tự vẽ. Khi chưa có clip, `EMPTY[tab]` trong `js/video.js` và `blankPanel` trong `js/app.js` vẫn bày công cụ. Thêm tab hay công cụ mới thì thêm vào đó. `P.demo` là đang dùng cảnh mẫu. Job `trong`.
- `js/listen.js` (`Studio.Listen`): nghe nhạc mẫu. `look(buf, cuts)` trả về nhịp, phách, tông, `env` (to nhỏ mỗi 0,25 giây), `drop`, `hits` (tiếng động); lưu ở `style.ear`. `rank` xếp bài gần nhất theo bảng `SIG`, `tune` ra id kèm nhịp và tông như `phonk~127.5~-2` (`Synth.parse`). Thêm hoặc sửa bài trong `js/music.js` thì thêm vào `CAT` rồi chạy `node tests/do-nhac.cjs` để đo lại `SIG`. Kiểm tra: job `nghe`.
- `Studio.Sound.stretch(buf, rate)`: đổi nhanh chậm giữ cao độ, dùng cho `P.music.tempo`.
- `js/audio.js` (`Studio.Sound`): khử ồn bằng AudioWorklet nạp từ link `data:` (link `blob:` hỏng khi mở bằng `file://`), chỉnh âm, đo LUFS, chặn đỉnh, ghi WAV. Clip có `dn`, `eq [3 số]`, `fi`, `fo`. `P.loud` đưa về -14 LUFS lúc xuất.
- `js/plus.js`: giao diện của các phần trên, tách cảnh, bản xem nhẹ (`m.proxy`, IndexedDB `proxy:<id>`, chỉ dùng để xem). `P.marks` điểm đánh dấu, `c.ramp = 'tay'` với `c.rv` là đường tốc độ tự vẽ, `c.aim [[giây, x, y, 1]]` căn khung theo người.
- `js/effects/them.js`: 45 hiệu ứng thêm và nhóm `net` (Làm rõ).
- Kiểm tra: `node tests/video.cjs thư-mục <job>`, job ghep, dot3, nhe, theo. Trang Ảnh: `node tests/photo.cjs thư-mục mau`.
- `js/dien.js`: bộ "rẹt rẹt" gồm tiếng `zap*`, `powercut`, `shimmer`, chuyển cảnh `spark glowin burnhit rgbwhip flick stay`, hiệu ứng `strobeinv scribble blackout`, chữ `phim-ret`, kiểu dựng `retret`. Chuyển cảnh có `hold` (là `stay`) giữ người của cảnh cũ: `Render` vẽ người lên, `holdOk()` trong `js/video.js` xin mặt nạ trước, không có người thì chỉ tối dần.
- `Mimic.tricks` nhìn ra các chiêu trên từ số đo từng khung hình, chỗ chớp âm bản (`style.flashes`, đưa vào `P.fxr`) và đoạn logo cuối (`style.logo`). `Mimic.hear(file)` tạo khuôn từ riêng một đoạn tiếng (`style.sound`, `ref` là null), `Mimic.part` lấy một đoạn trong đó. `Listen.crackle` tìm tiếng rẹt (`kind: 'ret'`, đã đúng chỗ nên có `on: true`). Kiểm tra: job `ret`.
- `js/du-bo.js`: chuyển cảnh `wipeup wipedown wipediag flarecut scanline dipcolor` (màu ở `c.tr.color`), hiệu ứng `wavewarp`, `lopmau` (lớp điều chỉnh màu, nằm trong `P.fxr`), `Studio.Bass.at(buffer, giây)` cho `P.bass`. Bài nhạc đang dùng nằm ở `Render.low`.
- Tiếng của clip và `P.music` dùng chung `Sound.chain`: `pit` nấc cao độ, `lo` lọc ù, `hi` bịt bùng, `vang`, `vong`. Thêm thuộc tính mới thì thêm vào cả `Sound.key`. `P.music.fi`, `P.music.fo` là to dần, nhỏ dần.
- Kiểu nối mốc `e` có thể là đường tự vẽ `b x1,y1,x2,y2` (viết liền sau chữ b), giao diện ở `Plus.easing`. `ripple()` là xoá dồn, `forward()`, `rewind()` là phím L, J. Bảng phím ở `PHIM`. Kiểm tra: job `dubo`.
- Nút và thanh kéo (hai trang): biểu tượng ở `ICON` trong `js/ui.js`, lấy bằng `UI.icon(tên)`. `btn` và `filePick` tự gắn biểu tượng theo ký tự đứng đầu (`GLYPH`, ví dụ `'+ Ảnh'`, `'‹ Xong'`) hoặc đúng tên nút (`NAMED`), không để ký tự thô trên nút. Thanh kéo ngoài `slider()` thì gọi `UI.track(input, mốc)` mỗi lần đổi để tô phần đỏ. Chiều cao nút lấy từ `--h` (34px, màn cảm ứng 40px).
- Nhái mẫu **không đụng tới màu** (chủ repo yêu cầu): `copyStyle` chỉ lấy cách dựng và hiệu ứng trong `DUNG`. Màu (`style.ref`) cùng hạt, tối góc, mềm nét lấy riêng bằng `takeColour` ở tab Màu. `P.fxTu` là dấu của màu do kiểu dựng tự đặt, còn khớp `fxSign()` thì lần nhái sau được xoá, đã sửa tay thì giữ.
- `js/khung.js` (`Studio.Khung`): nhìn mẫu cắt nhanh theo từng khung hình. `look(R, tricks)` nhận khung nhỏ của `Mimic.read`, trả về chỗ cắt và chỗ nháy; mẫu dưới 20 hình mỗi giây thì bỏ qua. Chuyển cảnh `cheotrai cheophai mang chuthe chuthelen toiloe loechay quat`, hiệu ứng `nhayam nhaysang loekhung dendo` (`hard`: bật tắt ngay, không mờ dần). Cảnh trong khuôn có `a` là phần chuyển cảnh nằm trước chỗ cắt (0 là bắt đầu đúng chỗ cắt). Chuyển cảnh có `chu` vẽ chủ thể cảnh sau lên cảnh trước, hiệu ứng có `who` chỉ đổi phần chủ thể; `holdOk()` tìm vật nổi bật trước (`Cut.thing`, cất ở khoá `<id>#vat`), không có thì tìm người; riêng `hold` và ảnh thì tìm người trước. Kiểm tra: job `khung`.
- Chất lượng xuất: `Export.weigh` tính độ nặng (`rich` 0 là nét như gốc, dựa vào độ nặng của chính clip gốc), `Export.store` ghi dần ra Blob khi file lớn. Hộp xuất tự chọn cỡ và số hình theo clip (`goc` trong `js/video.js`), thứ người dùng tự chọn thì không đổi. Không thêm chỗ nào hạ cỡ hình lúc xuất. Kiểm tra: job `net` (4K vào, 4K ra, so SSIM với bản gốc).
- `js/sua.js` (`Studio.Sua`): mục "Chưa vừa ý?" ở tab Tự dựng, hiện khi đã dựng một lần (`dungRoi()`). `read(lời, số cảnh, clip gốc)` đọc câu sửa (nhanh hơn, ngắn lại, đổi cảnh 3, bỏ chớp…), phần còn lại giao cho `Idea.read`; `apply(E, ctx)` sửa thẳng vào dự án đang có, không dựng lại. "cảnh 3" là cảnh thứ 3 trong bản đang dựng. Đổi thứ tự thì chỉ đổi nội dung, độ dài và chuyển cảnh của chỗ đó giữ nguyên; chữ, tiếng, hiệu ứng bám theo cảnh nó đang đứng (`pinned`). Nút nhanh ở `QUICK` cũng chỉ là một câu lời. Dạy thêm câu mới thì thêm một dòng `eat(...)` hoặc `go(...)`, viết có dấu, bản không dấu tự có. Kiểm tra: job `sua`.
