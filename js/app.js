/* Giao diện và trạng thái của Kha Studio */
(() => {
const { GL, Match, Text, Detect, UI, Layers, Tools } = Studio, { $, el, clone, clamp, ADJ, toast, btn, h2, hint, slider, filePick, defaults, lookFx, download } = UI;

const RATIOS = [['0', 'Gốc'], ['1', '1:1'], ['0.8', '4:5'], ['0.5625', '9:16'], ['0.75', '3:4'], ['1.3333', '4:3'], ['1.7778', '16:9']];
const TABS = [['mau', 'Mẫu', 'image'], ['tach', 'Tách nền', 'person'], ['ve', 'Cọ', 'brush'], ['chon', 'Chọn', 'select'], ['mat', 'Mặt', 'face'], ['lop', 'Lớp', 'layers'], ['chinh', 'Chỉnh', 'sliders'], ['cat', 'Cắt', 'crop'], ['fx', 'Hiệu ứng', 'wand'], ['chu', 'Chữ', 'type'], ['preset', 'Preset', 'save']];
const blank = () => ({ match: { ref: null, strength: 85, skin: 65 }, adjust: {}, hsl: {}, tone: { cs: '#1d4f91', cm: '#808080', ch: '#ffb066', ks: 0, km: 0, kh: 0 }, curve: {}, pro: null, cube: null, effects: [], texts: [], layers: [], face: null, pts: null, crop: { ratio: '0', zoom: 0, x: 0, y: 0, turn: 0, angle: 0, flip: false, px: 0, py: 0 } });

let S = blank(), photo = null, orig = null, photoStats = null, photoName = 'anh', tab = 'mau', sel = -1, comparing = false;
let hist = [], redo = [], last = JSON.stringify(S), refFrames = [], refPick = -1, busy = '', lutCache = {}, baseCache = {}, clear = false;
const Z = { k: 1, x: 0, y: 0 }; // phóng to, dời khung nhìn

/* ---------- Lịch sử ---------- */
function commit() { const now = JSON.stringify(S); if (now === last) return; hist.push(last); if (hist.length > 80) hist.shift(); redo = []; last = now; hist = Layers.tidy(hist, [last]); buttons(); }
function step(from, to) { if (!from.length) return; to.push(last); last = from.pop(); S = JSON.parse(last); Layers.sync(S); if (sel >= S.texts.length) sel = -1; buttons(); panel(); draw(); }
function buttons() { $('#undo').disabled = !hist.length; $('#redo').disabled = !redo.length; }

/* ---------- Dựng hình ---------- */
function geometry() {
  const c = S.crop, t = c.turn % 2, W = t ? photo.height : photo.width, H = t ? photo.width : photo.height;
  const a = c.angle * Math.PI / 180, co = Math.abs(Math.cos(a)), si = Math.abs(Math.sin(a)), r = +c.ratio || W / H;
  const k = Math.min(W / (r * co + si), H / (r * si + co)) / (1 + c.zoom / 50), w = r * k, h = k;
  return { W, H, a, w, h, mx: (W - w * co - h * si) / 2, my: (H - w * si - h * co) / 2 };
}
const PERS = `uniform sampler2D img; uniform vec2 ab_; void main(){ vec2 n=vUv*2.-1.; float s=1.-abs(ab_.x)-abs(ab_.y), w=1.+ab_.x*n.x-ab_.y*n.y; vec4 t=texture(img,n*s/w*.5+.5); outColor=vec4(t.rgb*t.a,t.a); }`;
const tilt = () => [(S.crop.px || 0) / 100 * .4, (S.crop.py || 0) / 100 * .4];
/* Đưa một canvas phủ cả ảnh về khung đang cắt, cạnh dài là long */
function project(src, long) {
  const g = geometry(), k = Math.min(1, long / Math.max(g.w, g.h)), ab = tilt(); if (ab[0] || ab[1]) src = Layers.copy(GL.run('#phoicanh', PERS, src.width, src.height, { img: src }, { ab_: ab }));
  const c = document.createElement('canvas'); c.width = Math.max(2, Math.round(g.w * k)); c.height = Math.max(2, Math.round(g.h * k));
  const x = c.getContext('2d'); x.imageSmoothingQuality = 'high';
  x.translate(c.width / 2, c.height / 2); x.scale(k, k); x.rotate(g.a); x.translate(-S.crop.x / 100 * g.mx, -S.crop.y / 100 * g.my);
  if (S.crop.flip) x.scale(-1, 1); x.rotate(S.crop.turn * Math.PI / 2);
  x.drawImage(src, -photo.width / 2, -photo.height / 2, photo.width, photo.height); return c;
}
/* Tỉ lệ ghép lớp vừa đủ nét cho khung xem */
const viewLong = () => Math.round(Math.min(2600, 1400 * Math.max(1, Z.k))), flatK = long => { const g = geometry(); return Math.min(1, long / Math.max(g.w, g.h)); };
function base(long) {
  const small = long <= 200, f = Layers.flat(S, flatK(small ? viewLong() : long)), key = JSON.stringify([S.crop, long]);
  if (!Layers.plain(S) || long > 2600) { if (small) return project(f, long); return project(f, long); }
  const b = Layers.get(Layers.plain(S).buf); if (baseCache.key === key && baseCache.b === b && baseCache.t === b.tick) return baseCache.c;
  const c = project(f, long); if (!small) baseCache = { key, b, t: b.tick, c }; return c;
}
/* Điểm trên màn hình đổi sang điểm trên ảnh gốc */
function toDoc(e) {
  const r = $('#wrap').getBoundingClientRect(), g = geometry(), c = S.crop, X = ((e.clientX - r.left) / r.width - .5) * g.w, Y = ((e.clientY - r.top) / r.height - .5) * g.h;
  const m = new DOMMatrix().rotate(c.angle).translate(-c.x / 100 * g.mx, -c.y / 100 * g.my).scale(c.flip ? -1 : 1, 1).rotate(c.turn * 90).inverse().transformPoint(new DOMPoint(X, Y)), hw = photo.width / 2, hh = photo.height / 2, [a, b] = tilt(), nx = m.x / hw, ny = m.y / hh, w = (1 - Math.abs(a) - Math.abs(b)) / (1 + a * nx + b * ny); return [nx * w * hw + hw, ny * w * hh + hh];
}
function recipe(extra) {
  const m = S.match; let lut = null;
  if (m.ref) { const key = JSON.stringify(m.ref); if (lutCache.key !== key || lutCache.s !== photoStats) lutCache = { key, s: photoStats, lut: Match.lut(photoStats, m.ref) }; lut = lutCache.lut; }
  const adjust = {}; for (const [id] of ADJ) adjust[id] = (S.adjust[id] || 0) / 100;
  return { match: { lut, strength: m.strength / 100, skin: m.skin / 100 }, adjust, hsl: S.hsl, tone: S.tone, curve: S.curve, pro: S.pro, cube: S.cube, effects: S.effects, ...extra };
}
async function compose(target, long) {
  await Promise.all(S.texts.map(Text.load));
  const view = target === $('#view'), raw = comparing && view, b = raw ? project(orig, long) : base(long), hole = !raw && !Layers.plain(S) || photo.see ? Layers.alphaOf(b) : false; if (view) clear = hole;
  const o = raw ? b : GL.render(hole ? Layers.spread(b) : b, recipe()); let out = o;
  if (hole && !raw) { out = Layers.copy(o); const y = out.getContext('2d'); y.globalCompositeOperation = 'destination-in'; y.drawImage(b, 0, 0); }
  target.width = b.width; target.height = b.height;
  const x = target.getContext('2d'); x.drawImage(out, 0, 0); if (raw) return;
  const back = S.texts.filter(t => t.behind && S.subj && Layers.get(S.subj)); for (const t of back) Text.draw(x, t, b.width, b.height);
  if (back.length) { const s = Layers.copy(target), y = s.getContext('2d'), m = project(Layers.get(S.subj).c, long); y.clearRect(0, 0, s.width, s.height); y.drawImage(GL.render(hole ? Layers.spread(b) : b, recipe()), 0, 0); y.globalCompositeOperation = 'destination-in'; if (hole) y.drawImage(b, 0, 0); y.drawImage(m, 0, 0); x.drawImage(s, 0, 0); }
  for (const t of S.texts) if (!back.includes(t)) Text.draw(x, t, b.width, b.height);
}
let queued = false;
function draw() {
  if (!photo || queued) return; queued = true;
  requestAnimationFrame(async () => { queued = false; try { fit(); await compose($('#view'), viewLong()); $('#view').classList.toggle('ca', clear); over(); selection(); } catch (e) { console.error(e); toast(e.message); } });
}
function fit() {
  const st = $('#stage'), g = geometry(), pad = innerWidth < 820 ? 20 : 56, k = Math.min((st.clientWidth - pad) / g.w, (st.clientHeight - pad) / g.h);
  const w = g.w * k * Z.k, h = g.h * k * Z.k, mx = Math.max(0, (w - st.clientWidth) / 2 + 40), my = Math.max(0, (h - st.clientHeight) / 2 + 40); Z.x = clamp(Z.x, -mx, mx); Z.y = clamp(Z.y, -my, my); if (Z.k === 1) Z.x = Z.y = 0;
  const q = $('#wrap').style; q.width = w + 'px'; q.height = h + 'px'; q.translate = `${Z.x}px ${Z.y}px`; $('#zoomv').textContent = Math.round(Z.k * 100) + '%';
}
/* Phóng to quanh điểm (cx, cy) trên màn hình */
function zoomAt(k, cx, cy) { const r = $('#stage').getBoundingClientRect(), n = clamp(k, 1, 12), x = (cx ?? r.left + r.width / 2) - r.left - r.width / 2, y = (cy ?? r.top + r.height / 2) - r.top - r.height / 2, f = n / Z.k; Z.x = x - (x - Z.x) * f; Z.y = y - (y - Z.y) * f; Z.k = n; cursor(); draw(); }
/* Lớp phủ: viền vùng chọn, nét đang tô */
function over() { const c = comparing ? null : tools.overlay(), o = $('#over'); o.hidden = !c; if (!c) return; const p = project(c, 1400); o.width = p.width; o.height = p.height; o.getContext('2d').drawImage(p, 0, 0); }
function cursor(e) { const c = $('#cur'); if (e) c.at = [e.clientX, e.clientY]; const on = photo && !comparing && tools.brushy() && c.at && c.over; c.hidden = !on; $('#wrap').style.cursor = on ? 'none' : tools.hot() ? 'crosshair' : ''; if (!on) return; const r = $('#stage').getBoundingClientRect(), g = geometry(), d = Math.max(4, tools.diam() * $('#wrap').clientWidth / g.w); c.style.width = c.style.height = d + 'px'; c.style.left = c.at[0] - r.left - d / 2 + 'px'; c.style.top = c.at[1] - r.top - d / 2 + 'px'; }
const tools = Tools({ get S() { return S; }, draw: () => draw(), commit: () => commit(), panel: () => panel(), at: () => tab, tab: t => { tab = t; }, k: () => flatK(viewLong()), zoom: () => Z.k, geometry, toDoc, recipe, small: () => base(150), read: f => readImage(f), cursor: () => cursor(),
  colorAt: e => { const v = $('#view'), r = v.getBoundingClientRect(), d = v.getContext('2d').getImageData(clamp((e.clientX - r.left) / r.width * v.width | 0, 0, v.width - 1), clamp((e.clientY - r.top) / r.height * v.height | 0, 0, v.height - 1), 1, 1).data; return '#' + [0, 1, 2].map(i => d[i].toString(16).padStart(2, '0')).join(''); } });
/* ---------- Mở ảnh và video mẫu ---------- */
async function readImage(file, white) {
  let b;
  try { b = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
  catch { throw new Error('Không mở được ảnh này. Ảnh HEIC của iPhone cần đổi sang JPG trước.'); }
  const k = Math.min(1, GL.maxSide() / Math.max(b.width, b.height), Math.sqrt(16e6 / (b.width * b.height)));
  const c = document.createElement('canvas'); c.width = Math.round(b.width * k); c.height = Math.round(b.height * k);
  const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; if (white) { x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); } x.drawImage(b, 0, 0, c.width, c.height); b.close(); c.small = k < 1; c.see = !white && /png|webp|gif|avif/.test(file.type) && Layers.alphaOf(c);
  return c;
}
async function openPhoto(file) {
  if (!file) return;
  try {
    if (hist.length && S.layers.length > 1 && !confirm('Mở ảnh khác sẽ bỏ các lớp đang làm. Tiếp tục?')) return; const c = await readImage(file); photo = { width: c.width, height: c.height, see: c.see }; orig = Layers.copy(c); Layers.reset(c); tools.reset(); Object.assign(Z, { k: 1, x: 0, y: 0 }); photoStats = Match.stats([c]); photoName = file.name.replace(/\.[^.]+$/, '') || 'anh';
    S.crop = blank().crop; S.layers = [Layers.layer('photo', { buf: Layers.make(c) })]; S.face = S.pts = null; delete S.subj; for (const t of S.texts) t.behind = false; last = JSON.stringify(S); hist = []; redo = [];
    $('#empty').hidden = true; $('#wrap').hidden = $('#tools').hidden = $('#zoom').hidden = false; buttons(); panel(); draw();
    if (c.small) toast(`Ảnh rất lớn nên được thu về ${c.width}×${c.height} để chạy mượt.`);
  } catch (e) { toast(e.message); }
}
async function openRef(file) {
  if (!file) return;
  busy = 'Đang đọc mẫu…'; panel();
  try {
    if (/^video\//.test(file.type) || /\.(mp4|mov|webm|m4v|mkv)$/i.test(file.name)) refFrames = await Match.frames(file, 11, (i, n) => { busy = `Đang tách khung hình ${i}/${n}…`; const h = $('#busy'); if (h) h.textContent = busy; });
    else refFrames = [await readImage(file, true)];
    busy = ''; pickRef(-1);
  } catch (e) { busy = ''; toast(e.message); panel(); }
}
function pickRef(i) { refPick = i; S.match.ref = Match.stats(Detect.trim(i < 0 ? refFrames : [refFrames[i]])); commit(); panel(); draw(); }

function detect() {
  const { found } = Detect.run(refFrames), add = found.filter(f => !S.effects.some(e => e.id === f.id));
  for (const f of add) S.effects.push({ id: f.id, params: defaults(Studio.findEffect(f.id), f.params) });
  const names = found.map(f => Studio.findEffect(f.id).name).join(', ');
  commit(); draw(); if (add.length) { tab = 'fx'; panel(); }
  toast(!found.length ? 'Không thấy hiệu ứng quen thuộc nào. Hãy xuất phiếu mẫu rồi gửi cho Claude.' : add.length ? `Đã bật: ${names}. Kéo thanh để chỉnh lại.` : `Mẫu có: ${names}. Bạn đang bật sẵn rồi.`);
}
async function sheet() {
  await document.fonts.load('700 19px "Be Vietnam Pro"', 'Phiếu mẫu'); await document.fonts.load('500 15px "Be Vietnam Pro"', 'Cỡ gốc');
  Detect.sheet(refFrames, Detect.run(refFrames)).toBlob(b => { download(b, 'phieu-mau.jpg'); toast('Đã lưu phiếu mẫu. Gửi ảnh này cho Claude kèm điều bạn muốn.'); }, 'image/jpeg', .9);
}

/* ---------- Mảnh giao diện ---------- */
Studio.onRestore = draw;

/* ---------- Các tab ---------- */
const PANELS = {
  ...tools.panels,
  mau(p) {
    p.append(h2('Lấy màu theo mẫu'), filePick(refFrames.length ? 'Đổi mẫu khác' : 'Chọn video hoặc ảnh mẫu', 'video/*,image/*', openRef, 'btn main'));
    if (busy) { p.append(el('p', { id: 'busy', className: 'hint', textContent: busy })); return; }
    if (!S.match.ref) { p.append(hint('Video được đọc ngay trên máy bạn. Web đo ánh sáng và màu của mẫu rồi áp lên ảnh, không tốn token.')); return; }
    if (refFrames.length > 1) {
      const g = el('div', { className: 'grid frames' }); const all = btn('Cả video', () => pickRef(-1), 'all' + (refPick < 0 ? ' on' : '')); g.append(all);
      refFrames.forEach((f, i) => { const c = el('canvas', { width: f.width, height: f.height }); c.getContext('2d').drawImage(f, 0, 0); const b = btn('', () => pickRef(i), refPick === i ? 'on' : ''); b.ariaLabel = 'Khung hình ' + (i + 1); b.append(c); g.append(b); });
      p.append(hint('Chọn khung có màu bạn thích nhất:'), g);
    }
    p.append(slider('Độ giống', () => S.match.strength, v => S.match.strength = v, { min: 0, def: 85 }), slider('Giữ màu da', () => S.match.skin, v => S.match.skin = v, { min: 0, def: 65 }),
      hint('Ảnh chụp càng gần ánh sáng của mẫu thì càng khớp.'),
      ...(refFrames.length ? [h2('Hiệu ứng trong mẫu'), el('div', { className: 'row' }, btn('Dò hiệu ứng', detect), btn('Xuất phiếu mẫu', sheet)), hint('Dò hiệu ứng là phép đo nên có lúc đoán sai. Mẫu khó thì xuất phiếu, gửi cho Claude để thêm hiệu ứng mới vào web.')] : []), btn('Bỏ mẫu', () => { S.match.ref = null; refFrames = []; commit(); panel(); draw(); }));
  },
  chinh(p) {
    p.append(h2('Chỉnh ánh sáng và màu'), btn('Tự cân sáng và màu', () => { S.adjust = UI.autoAdjust(base(150)); commit(); panel(); draw(); toast('Đã cân. Kéo thanh để chỉnh lại theo ý bạn.'); }, 'main'));
    UI.adjust(p, () => S.adjust);
    p.append(h2('Đường cong')); UI.curves(p, () => S.curve ||= {}, base(150)); UI.grade(p, S); Studio.Grade.panel(p, () => S, cb => { toast('Bấm vào màu cần chỉnh trên hình.'); $('#stage').addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); const v = $('#view'), r = v.getBoundingClientRect(), d = v.getContext('2d').getImageData(clamp((e.clientX - r.left) / r.width * v.width | 0, 0, v.width - 1), clamp((e.clientY - r.top) / r.height * v.height | 0, 0, v.height - 1), 1, 1).data; cb('#' + [0, 1, 2].map(i => d[i].toString(16).padStart(2, '0')).join('')); }, { capture: true, once: true }); });
    p.append(h2('Bảng màu .cube'), S.cube ? el('div', { className: 'item' }, btn(S.cube.name, () => {}), btn('Bỏ', () => { S.cube = null; commit(); panel(); draw(); })) : hint('Dùng được file LUT .cube của Photoshop, Premiere, DaVinci.'), ...(S.cube ? [slider('Độ đậm', () => S.cube.k, v => S.cube.k = v, { min: 0, def: 80 })] : []), filePick(S.cube ? 'Đổi file .cube' : 'Chọn file .cube', '.cube', async f => { if (!f) return; try { const q = { id: 'a' + Date.now().toString(36), name: f.name.replace(/\.cube$/i, '').slice(0, 30), k: 80 }; Studio.Cubes.set(q.id, Studio.readCube(await f.text())); S.cube = q; commit(); panel(); draw(); } catch (e) { toast(e.message); } }));
    p.append(btn('Đặt lại', () => { const b = blank(); for (const k of ['adjust', 'hsl', 'tone', 'curve', 'pro', 'cube']) S[k] = b[k]; commit(); panel(); draw(); }));
  },
  cat(p) {
    const c = S.crop, r = el('div', { className: 'row chips' });
    for (const [v, n] of RATIOS) r.append(btn(n, () => { c.ratio = v; commit(); panel(); draw(); }, c.ratio === v ? 'on' : ''));
    p.append(h2('Khung ảnh'), r, el('div', { className: 'row' }, btn('Xoay 90°', () => { c.turn = (c.turn + 1) % 4; commit(); draw(); }), btn('Lật ngang', () => { c.flip = !c.flip; commit(); draw(); })),
      slider('Phóng to', () => c.zoom, v => c.zoom = v, { min: 0 }), slider('Nghiêng', () => c.angle, v => c.angle = v, { min: -45, max: 45, step: .5 }), h2('Sửa phối cảnh'), slider('Phối cảnh dọc', () => c.py || 0, v => c.py = v), slider('Phối cảnh ngang', () => c.px || 0, v => c.px = v), hint('Nắn toà nhà, trang giấy bị chụp xéo. Kéo trực tiếp trên ảnh để chọn phần muốn giữ.'),
      btn('Đặt lại', () => { S.crop = blank().crop; commit(); panel(); draw(); }));
  },
  fx(p) {
    UI.effects(p, S.effects, base(150), recipe);
  },
  chu(p) {
    const add = o => { S.texts.push(Text.make(o)); sel = S.texts.length - 1; commit(); panel(); draw(); };
    if (S.texts[sel]) p.append(btn('‹ Mẫu chữ và biểu tượng', () => { sel = -1; panel(); draw(); }));
    p.append(btn('Thêm chữ', () => add(S.texts.length ? { y: clamp(.3 + S.texts.length * .12, .1, .9) } : {}), 'main'));
    S.texts.forEach((t, i) => p.append(el('div', { className: 'item' }, btn(t.text.split('\n')[0].slice(0, 28) || '(trống)', () => { sel = i; panel(); draw(); }, i === sel ? 'main' : ''), btn('Xoá', () => { S.texts.splice(i, 1); sel = -1; commit(); panel(); draw(); }))));
    const t = S.texts[sel]; if (!t) { if (S.texts.length) p.append(hint('Bấm vào chữ trên ảnh để sửa, kéo để di chuyển.')); const v = $('#view'), g = 'g' + Date.now().toString(36); p.append(h2('Mẫu tiêu đề')); UI.titles(p, q => { for (const { at, ain, aout, loop, ad, ...o } of Studio.Titles.parts(q, v.width, v.height)) S.texts.push(Text.make({ ...o, ...(q.parts.length > 1 ? { g } : {}) })); sel = S.texts.length - q.parts.length; commit(); panel(); draw(); }, v.width / v.height); UI.emoji(p, add); return; }
    const i = el('input', { type: 'checkbox', checked: !!t.behind }); i.onchange = async () => { t.behind = i.checked; if (t.behind && !(S.subj && Layers.get(S.subj))) { await tools.behind(); if (!S.subj) t.behind = false; } commit(); panel(); draw(); };
    UI.textControls(p, t, { top: [el('label', { className: 'check' }, i, 'Chữ nằm sau người, vật')] });
  },
  preset(p) {
    UI.presets(p, { small: base(150), recipe, stats: photoStats, texts: true,
      applyLook: l => { S.adjust = { ...l.adjust }; S.hsl = {}; S.curve = {}; S.pro = null; S.tone = blank().tone; S.effects = lookFx(l); if (l.match) { S.match.ref = l.match; refFrames = []; } },
      applyMine: d => { S.match = d.match; S.adjust = d.adjust; S.hsl = d.hsl || {}; S.curve = d.curve || {}; S.pro = d.pro || null; S.tone = d.tone || blank().tone; S.effects = d.effects; if (d.texts.length) S.texts = d.texts; refFrames = []; sel = -1; },
      current: t => ({ match: S.match, adjust: S.adjust, hsl: S.hsl, tone: S.tone, curve: S.curve, pro: S.pro, effects: S.effects, texts: t ? S.texts : [] }) });
  },
};
/* Chưa có ảnh: vẫn cho xem công cụ, bấm thử thì mở ảnh mẫu */
const TEN = { mau: ['Lấy màu theo mẫu', 'Dò hiệu ứng', 'Độ giống', 'Giữ màu da'], tach: ['Tách chủ thể', 'Tách người', 'Đổi nền', 'Làm mờ nền'], ve: ['Cọ vẽ', 'Tẩy', 'Đóng dấu', 'Xoá vật thừa'], chon: ['Chọn vùng', 'Đũa thần', 'Khoanh tay'], mat: ['Mịn da', 'Trắng răng', 'Sáng mắt', 'Son môi'], lop: ['Lớp', 'Mặt nạ', 'Chế độ hoà trộn', 'Nhóm'], chinh: ['Ánh sáng', 'Tương phản', 'Đường cong', 'Từng màu'], cat: ['Tỉ lệ', 'Xoay', 'Lật', 'Phối cảnh'], chu: ['Thêm chữ', 'Mẫu tiêu đề', 'Font', 'Biểu tượng', 'Chữ nằm sau người'] };
async function tryPhoto(then) { await openPhoto(await Studio.Demo.file(0, 1200, 1500)); then?.(); commit(); panel(); draw(); }
function blankPanel(p) {
  p.append(el('div', { className: 'mim demo' }, hint('Chọn ảnh để bắt đầu, hoặc mở thử bằng ảnh mẫu để xem hết công cụ.'), btn('Chọn ảnh của tôi', () => $('#empty input').click(), 'main'), btn('Mở thử bằng ảnh mẫu', () => tryPhoto())));
  const s = blankPanel.s ||= Studio.Demo.draw(0, 120, 150);
  if (tab === 'fx') UI.effects(p, [], s, recipe, false, d => tryPhoto(() => { S.effects = [{ id: d.id, params: UI.defaults(d) }]; })); else if (tab === 'preset') UI.presets(p, { small: s, recipe, stats: Match.stats([s]), applyLook: l => tryPhoto(() => { S.adjust = { ...l.adjust }; S.effects = lookFx(l); if (l.match) S.match.ref = l.match; }), applyMine: () => tryPhoto(), current: () => null });
  else { const g = el('div', { className: 'row chips' }); for (const n of TEN[tab] || []) g.append(btn(n, () => tryPhoto())); p.append(g); }
}
function panel() {
  UI.stopThumbs(); const p = $('#panel'), y = p.scrollTop, same = p.dataset.tab === tab; p.dataset.tab = tab; p.replaceChildren();
  if (!photo) blankPanel(p); else PANELS[tab](p);
  p.scrollTop = same ? y : 0;
  [...$('#tabs').children].forEach(b => b.setAttribute('aria-selected', b.dataset.t === tab));
}
$('#zout').replaceChildren(Studio.UI.icon('zoomout')); $('#zin').replaceChildren(Studio.UI.icon('zoomin'));
for (const [id, name, ic] of TABS) { const b = btn(name, () => { tab = id; if (!/^(giu|bo)$/.test(tools.T.tool) || !/^(tach|lop)$/.test(id)) tools.T.tool = ''; panel(); cursor(); draw(); }); b.dataset.t = id; b.replaceChildren(Studio.UI.icon(ic), name); b.setAttribute('role', 'tab'); $('#tabs').append(b); }

/* ---------- Lưu ảnh ---------- */
$('#save').onclick = () => {
  const g = geometry(), long = Math.round(Math.max(g.w, g.h)), s = $('#dim'); s.replaceChildren();
  for (const [n, v] of [['Gốc', long], ['Vừa', 2048], ['Nhỏ', 1080]]) if (n === 'Gốc' || v < long) { const k = v / long; s.append(el('option', { value: v, textContent: `${n}, ${Math.round(g.w * k)}×${Math.round(g.h * k)}` })); }
  $('#fmt').value = clear ? 'image/png' : $('#fmt').value; $('#dlg').returnValue = ''; $('#dlg').showModal();
};
$('#dlg').onclose = async () => {
  if ($('#dlg').returnValue !== 'ok') return;
  try {
    toast('Đang xuất ảnh…'); const c = document.createElement('canvas'), type = $('#fmt').value; await compose(c, +$('#dim').value); if (type !== 'image/png') { const x = c.getContext('2d'); x.globalCompositeOperation = 'destination-over'; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); } Layers.forget();
    const b = await new Promise(r => c.toBlob(r, type, .94)); if (!b) throw new Error('Không xuất được. Hãy thử kích thước nhỏ hơn.');
    download(b, `${photoName}-kha-studio.${type === 'image/png' ? 'png' : 'jpg'}`); toast('Đã lưu ảnh về máy'); draw();
  } catch (e) { toast(e.message); }
};

/* ---------- Thao tác ---------- */
$('#undo').onclick = () => step(hist, redo); $('#redo').onclick = () => step(redo, hist);
for (const i of ['#photo', '#photo2']) $(i).onchange = e => { openPhoto(e.target.files[0]); e.target.value = ''; };
const cmp = on => { if (comparing !== on) { comparing = on; draw(); } };
$('#compare').onpointerdown = () => cmp(true); for (const e of ['pointerup', 'pointercancel', 'blur']) addEventListener(e, () => cmp(false));
$('#compare').onkeydown = e => { if (e.key === ' ' || e.key === 'Enter') cmp(true); }; $('#compare').onkeyup = () => cmp(false); $('#compare').oncontextmenu = e => e.preventDefault();
addEventListener('keydown', e => {
  if (/TEXTAREA|SELECT/.test(e.target.tagName) || e.target.type === 'text') return;
  if (!photo || $('#dlg').open) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? step(redo, hist) : step(hist, redo); }
  if (e.key === '[' || e.key === ']') { tools.T.size = clamp(tools.T.size + (e.key === ']' ? 4 : -4), 2, 100); cursor(); panel(); }
  if (e.key === 'Escape' || (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') { if (tools.hasSel()) { e.preventDefault(); tools.deselect(); } }
  if (e.key === '0' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); zoomAt(1); }
  if (e.key === 'Delete' && tab === 'chon' && tools.hasSel()) return void tools.fillSel();
  if ((e.key === 'Delete' || e.key === 'Backspace') && tab === 'chu' && S.texts[sel]) { S.texts.splice(sel, 1); sel = -1; commit(); panel(); draw(); }
});
const stage = $('#stage');
addEventListener('dragover', e => { e.preventDefault(); stage.classList.add('drop'); });
addEventListener('dragleave', e => { if (!e.relatedTarget) stage.classList.remove('drop'); });
addEventListener('drop', e => { e.preventDefault(); stage.classList.remove('drop'); const f = e.dataTransfer.files[0]; if (!f) return; if (/^video\//.test(f.type)) { if (!photo) return toast('Chọn ảnh của bạn trước, rồi thả video mẫu.'); tab = 'mau'; openRef(f); } else openPhoto(f); });

const { selection } = UI.textStage({ texts: () => S.texts, sel: () => S.texts[sel], shown: () => tab === 'chu' && !comparing,
  pick: t => { sel = S.texts.indexOf(t); if (t) tab = 'chu'; panel(); selection(); },
  free: (e, r) => { if (e.button === 1 || held) return pan(e); if (tab !== 'cat') { const t = tab === 'chu' ? null : tools.down(e); if (t) { track = t; const f = q => { if (track === t) t(q); }; f.end = q => { if (track === t) { track = null; return t.end ? t.end(q) : (commit(), panel()); } }; return f; } return tab === 'chu' || Z.k === 1 ? null : pan(e); } const x0 = e.clientX, y0 = e.clientY, c0 = { ...S.crop }, k = geometry().w / r.width; // kéo khung cắt
    return e => { const g = geometry(), c = S.crop, mv = (o, dx, m) => m > .5 ? clamp(o - dx * k / m * 100, -100, 100) : 0; c.x = mv(c0.x, e.clientX - x0, g.mx); c.y = mv(c0.y, e.clientY - y0, g.my); }; } });
/* Phóng to: lăn chuột, chụm hai ngón, giữ phím cách để kéo */
let held = false, track = null; const fingers = new Map(); let pinch = null;
function pan(e) { const x = e.clientX - Z.x, y = e.clientY - Z.y, f = e => { Z.x = e.clientX - x; Z.y = e.clientY - y; fit(); }; f.end = () => draw(); return f; }
addEventListener('keydown', e => { if (e.key === ' ' && !/INPUT|TEXTAREA|SELECT|BUTTON|LABEL/.test(e.target.tagName)) { held = true; e.preventDefault(); } }); addEventListener('keyup', e => { if (e.key === ' ') held = false; });
stage.addEventListener('wheel', e => { if (!photo) return; e.preventDefault(); zoomAt(Z.k * Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0016)), e.clientX, e.clientY); }, { passive: false });
stage.addEventListener('pointerdown', e => { if (e.pointerType !== 'touch') return; fingers.set(e.pointerId, e); if (fingers.size === 2) { const t = track; track = null; t?.cancel?.(); const [a, b] = [...fingers.values()]; pinch = { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), k: Z.k, x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 }; e.stopPropagation(); } }, true);
stage.addEventListener('pointermove', e => { cursor(e); if (!fingers.has(e.pointerId)) return; fingers.set(e.pointerId, e); if (!pinch) return; e.stopPropagation(); if (fingers.size < 2) return; const [a, b] = [...fingers.values()], x = (a.clientX + b.clientX) / 2, y = (a.clientY + b.clientY) / 2; Z.x += x - pinch.x; Z.y += y - pinch.y; pinch.x = x; pinch.y = y; zoomAt(pinch.k * Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) / Math.max(20, pinch.d), x, y); }, true);
for (const k of ['pointerup', 'pointercancel']) addEventListener(k, e => { fingers.delete(e.pointerId); if (!fingers.size) pinch = null; }, true);
stage.addEventListener('pointerenter', () => { $('#cur').over = true; }); stage.addEventListener('pointerleave', () => { $('#cur').over = false; cursor(); });
$('#zin').onclick = () => zoomAt(Z.k * 1.5); $('#zout').onclick = () => zoomAt(Z.k / 1.5); $('#zoomv').onclick = () => zoomAt(1);
Object.assign(UI.hooks, { draw, commit, panel });
new ResizeObserver(draw).observe(stage);
buttons(); panel();
/* Cho nút Hỏi Claude biết đang làm gì */
if (Studio.Hoi) { Studio.Hoi.info = () => !$('#wrap') || $('#wrap').hidden ? 'Trang Ảnh, chưa mở ảnh nào.' : `Trang Ảnh, ảnh ${$('#view').width}x${$('#view').height}\nChỉnh màu: ${JSON.stringify(S.adjust)}\nHiệu ứng: ${JSON.stringify(S.effects)}\nLớp: ${S.layers.map(L => L.name).join(', ')}\nChữ: ${S.texts.length} dòng\nTrình duyệt: ${navigator.userAgent.slice(0, 120)}`.slice(0, 2500); Studio.Hoi.shot = async () => { if ($('#wrap').hidden) return null; const v = $('#view'), c = document.createElement('canvas'); c.width = v.width; c.height = v.height; c.getContext('2d').drawImage(v, 0, 0); return c; }; }
})();
