/* Giao diện và trạng thái của Kha Studio */
(() => {
const $ = s => document.querySelector(s), { GL, Match, Text, Detect } = Studio;
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.filter(k => k != null)); return n; };
const clone = o => JSON.parse(JSON.stringify(o)), clamp = (v, a, b) => Math.min(b, Math.max(a, v));

const ADJ = [['exposure', 'Ánh sáng'], ['contrast', 'Tương phản'], ['highlights', 'Vùng sáng'], ['shadows', 'Vùng tối'], ['temp', 'Ấm / lạnh'], ['tint', 'Hồng / xanh lá'], ['saturation', 'Độ đậm màu'], ['vibrance', 'Độ tươi'], ['sharpen', 'Độ nét', 0], ['fade', 'Bạc màu', 0]];
const RATIOS = [['0', 'Gốc'], ['1', '1:1'], ['0.8', '4:5'], ['0.5625', '9:16'], ['0.75', '3:4'], ['1.3333', '4:3'], ['1.7778', '16:9']];
const TABS = [['mau', 'Mẫu'], ['chinh', 'Chỉnh'], ['cat', 'Cắt'], ['fx', 'Hiệu ứng'], ['chu', 'Chữ'], ['preset', 'Preset']];
const blank = () => ({ match: { ref: null, strength: 85, skin: 65 }, adjust: {}, effects: [], texts: [], crop: { ratio: '0', zoom: 0, x: 0, y: 0, turn: 0, angle: 0, flip: false } });

let S = blank(), photo = null, photoStats = null, photoName = 'anh', tab = 'mau', sel = -1, comparing = false;
let hist = [], redo = [], last = JSON.stringify(S), refFrames = [], refPick = -1, busy = '', lutCache = {}, baseCache = {};

/* ---------- Lịch sử ---------- */
function commit() { const now = JSON.stringify(S); if (now === last) return; hist.push(last); if (hist.length > 80) hist.shift(); redo = []; last = now; buttons(); }
function step(from, to) { if (!from.length) return; to.push(last); last = from.pop(); S = JSON.parse(last); if (sel >= S.texts.length) sel = -1; buttons(); panel(); draw(); }
function buttons() { $('#undo').disabled = !hist.length; $('#redo').disabled = !redo.length; }

/* ---------- Dựng hình ---------- */
function geometry() {
  const c = S.crop, t = c.turn % 2, W = t ? photo.height : photo.width, H = t ? photo.width : photo.height;
  const a = c.angle * Math.PI / 180, co = Math.abs(Math.cos(a)), si = Math.abs(Math.sin(a)), r = +c.ratio || W / H;
  const k = Math.min(W / (r * co + si), H / (r * si + co)) / (1 + c.zoom / 50), w = r * k, h = k;
  return { W, H, a, w, h, mx: (W - w * co - h * si) / 2, my: (H - w * si - h * co) / 2 };
}
function base(long) {
  const g = geometry(), k = Math.min(1, long / Math.max(g.w, g.h)), key = JSON.stringify([S.crop, long]);
  if (baseCache.key === key && baseCache.photo === photo) return baseCache.c;
  const c = document.createElement('canvas'); c.width = Math.max(2, Math.round(g.w * k)); c.height = Math.max(2, Math.round(g.h * k));
  const x = c.getContext('2d'); x.imageSmoothingQuality = 'high';
  x.translate(c.width / 2, c.height / 2); x.scale(k, k); x.rotate(g.a); x.translate(-S.crop.x / 100 * g.mx, -S.crop.y / 100 * g.my);
  if (S.crop.flip) x.scale(-1, 1); x.rotate(S.crop.turn * Math.PI / 2);
  x.drawImage(photo, -photo.width / 2, -photo.height / 2);
  if (long <= 2000 && long > 200) baseCache = { key, photo, c };
  return c;
}
function recipe(extra) {
  const m = S.match; let lut = null;
  if (m.ref) { const key = JSON.stringify(m.ref); if (lutCache.key !== key || lutCache.s !== photoStats) lutCache = { key, s: photoStats, lut: Match.lut(photoStats, m.ref) }; lut = lutCache.lut; }
  const adjust = {}; for (const [id] of ADJ) adjust[id] = (S.adjust[id] || 0) / 100;
  return { match: { lut, strength: m.strength / 100, skin: m.skin / 100 }, adjust, effects: S.effects, ...extra };
}
async function compose(target, long) {
  await Promise.all(S.texts.map(Text.load));
  const b = base(long), out = comparing && target === $('#view') ? b : GL.render(b, recipe());
  target.width = b.width; target.height = b.height;
  const x = target.getContext('2d'); x.drawImage(out, 0, 0);
  if (!(comparing && target === $('#view'))) for (const t of S.texts) Text.draw(x, t, b.width, b.height);
}
let queued = false;
function draw() {
  if (!photo || queued) return; queued = true;
  requestAnimationFrame(async () => { queued = false; try { fit(); await compose($('#view'), 1400); selection(); } catch (e) { console.error(e); toast(e.message); } });
}
function fit() {
  const st = $('#stage'), g = geometry(), pad = innerWidth < 820 ? 20 : 56, k = Math.min((st.clientWidth - pad) / g.w, (st.clientHeight - pad) / g.h);
  $('#wrap').style.width = g.w * k + 'px'; $('#wrap').style.height = g.h * k + 'px';
}
function selection() {
  const t = S.texts[sel], s = $('#sel'); s.hidden = !t || tab !== 'chu' || comparing; if (s.hidden) return;
  const v = $('#view'), w = $('#wrap'), k = w.clientWidth / v.width, b = Text.box(v.getContext('2d'), t, v.width, v.height);
  s.style.width = b.w * k + 12 + 'px'; s.style.height = b.h * k + 8 + 'px';
  s.style.transformOrigin = `${-b.x * k + 6}px ${-b.y * k + 4}px`;
  s.style.left = t.x * w.clientWidth + b.x * k - 6 + 'px'; s.style.top = t.y * w.clientHeight + b.y * k - 4 + 'px'; s.style.transform = `rotate(${t.rot}deg)`;
}

/* ---------- Mở ảnh và video mẫu ---------- */
async function readImage(file) {
  let b;
  try { b = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
  catch { throw new Error('Không mở được ảnh này. Ảnh HEIC của iPhone cần đổi sang JPG trước.'); }
  const k = Math.min(1, GL.maxSide() / Math.max(b.width, b.height), Math.sqrt(16e6 / (b.width * b.height)));
  const c = document.createElement('canvas'); c.width = Math.round(b.width * k); c.height = Math.round(b.height * k);
  const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(b, 0, 0, c.width, c.height); b.close(); c.small = k < 1;
  return c;
}
async function openPhoto(file) {
  if (!file) return;
  try {
    const c = await readImage(file); photo = c; photoStats = Match.stats([c]); photoName = file.name.replace(/\.[^.]+$/, '') || 'anh';
    S.crop = blank().crop; last = JSON.stringify(S); hist = []; redo = [];
    $('#empty').hidden = true; $('#wrap').hidden = $('#tools').hidden = false; buttons(); panel(); draw();
    if (c.small) toast(`Ảnh rất lớn nên được thu về ${c.width}×${c.height} để chạy mượt.`);
  } catch (e) { toast(e.message); }
}
async function openRef(file) {
  if (!file) return;
  busy = 'Đang đọc mẫu…'; panel();
  try {
    if (/^video\//.test(file.type) || /\.(mp4|mov|webm|m4v|mkv)$/i.test(file.name)) refFrames = await Match.frames(file, 11, (i, n) => { busy = `Đang tách khung hình ${i}/${n}…`; const h = $('#busy'); if (h) h.textContent = busy; });
    else refFrames = [await readImage(file)];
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
let toastT; function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 4500); }
Studio.onEffectError = k => toast(`Hiệu ứng "${Studio.findEffect(k)?.name || k}" bị lỗi nên được bỏ qua.`);
Studio.onRestore = draw;
const btn = (text, onclick, cls = '') => el('button', { type: 'button', textContent: text, onclick, className: cls });
const h2 = t => el('h2', { textContent: t }), hint = t => el('p', { className: 'hint', textContent: t });
function slider(name, get, set, { min = -100, max = 100, step, def = 0, after = draw } = {}) {
  step ??= max - min <= 10 ? .01 : 1;
  const out = el('output'), show = () => out.textContent = +(+get()).toFixed(2);
  const r = el('input', { type: 'range', min, max, step, ariaLabel: name, title: 'Bấm đúp để về mặc định' }); r.value = get();
  r.oninput = () => { set(+r.value); show(); after(); }; r.onchange = commit;
  r.ondblclick = () => { r.value = def; r.oninput(); commit(); }; show();
  return el('label', { className: 'sl' }, el('span', { textContent: name }), r, out);
}
function color(name, get, set) { const i = el('input', { type: 'color', value: get() }); i.oninput = () => { set(i.value); draw(); }; i.onchange = commit; return el('label', { className: 'col' }, name, i); }
function filePick(text, accept, fn, cls = 'btn') { const i = el('input', { type: 'file', accept, hidden: true }); i.onchange = () => { fn(i.files[0]); i.value = ''; }; const l = el('label', { className: cls, tabIndex: 0 }, text, i); return l; }

/* Ảnh nhỏ xem thử từng hiệu ứng */
let thumbRun = 0;
function thumbs(list) {
  if (!photo) return; const run = ++thumbRun, small = base(150);
  const next = () => { if (run !== thumbRun || !list.length) return;
    const [cv, extra] = list.shift();
    try { const o = GL.render(small, recipe(extra)); cv.width = small.width; cv.height = small.height; cv.getContext('2d').drawImage(o, 0, 0); } catch (e) { console.error(e); }
    setTimeout(next); };
  setTimeout(next, 30);
}
const defaults = (def, over = {}) => Object.fromEntries(def.params.map(p => [p.id, over[p.id] ?? p.def]));
const lookFx = l => l.effects.map(([id, o]) => ({ id, params: defaults(Studio.findEffect(id), o) }));

/* ---------- Các tab ---------- */
const PANELS = {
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
    p.append(h2('Chỉnh ánh sáng và màu'));
    for (const [id, name, min = -100] of ADJ) p.append(slider(name, () => S.adjust[id] || 0, v => S.adjust[id] = v, { min }));
    p.append(btn('Đặt lại', () => { S.adjust = {}; commit(); panel(); draw(); }));
  },
  cat(p) {
    const c = S.crop, r = el('div', { className: 'row chips' });
    for (const [v, n] of RATIOS) r.append(btn(n, () => { c.ratio = v; commit(); panel(); draw(); }, c.ratio === v ? 'on' : ''));
    p.append(h2('Khung ảnh'), r, el('div', { className: 'row' }, btn('Xoay 90°', () => { c.turn = (c.turn + 1) % 4; commit(); draw(); }), btn('Lật ngang', () => { c.flip = !c.flip; commit(); draw(); })),
      slider('Phóng to', () => c.zoom, v => c.zoom = v, { min: 0 }), slider('Nghiêng', () => c.angle, v => c.angle = v, { min: -45, max: 45, step: .5 }), hint('Kéo trực tiếp trên ảnh để chọn phần muốn giữ.'),
      btn('Đặt lại', () => { S.crop = blank().crop; commit(); panel(); draw(); }));
  },
  fx(p) {
    if (S.effects.length) p.append(h2('Đang dùng'));
    S.effects.forEach((e, i) => {
      const def = Studio.findEffect(e.id); if (!def) return;
      const mini = (t, label, fn, dis) => { const b = btn(t, fn, 'mini'); b.ariaLabel = b.title = label; b.disabled = !!dis; return b; };
      const box = el('div', { className: 'fx' }, el('div', {}, el('b', { textContent: def.name }),
        mini('↑', 'Đưa lên trước', () => { S.effects.splice(i - 1, 0, S.effects.splice(i, 1)[0]); commit(); panel(); draw(); }, !i),
        mini(e.off ? 'Bật' : 'Tắt', 'Bật hoặc tắt', () => { e.off = !e.off; commit(); panel(); draw(); }), mini('Xoá', 'Xoá hiệu ứng', () => { S.effects.splice(i, 1); commit(); panel(); draw(); })));
      if (!e.off) for (const q of def.params) box.append(q.type === 'color' ? color(q.name, () => e.params[q.id], v => e.params[q.id] = v) : slider(q.name, () => e.params[q.id], v => e.params[q.id] = v, q));
      p.append(box);
    });
    const g = el('div', { className: 'grid' }), list = [];
    for (const def of Studio.effects) {
      const cv = el('canvas', { width: 90, height: 90 }), b = btn('', () => { S.effects.push({ id: def.id, params: defaults(def) }); commit(); panel(); $('#panel').scrollTop = 0; draw(); }, S.effects.some(e => e.id === def.id) ? 'on' : '');
      b.append(cv, def.name); b.dataset.fx = def.id; g.append(b); list.push([cv, { effects: [{ id: def.id, params: defaults(def) }] }]);
    }
    p.append(h2('Thêm hiệu ứng'), g); thumbs(list);
  },
  chu(p) {
    const add = o => { S.texts.push(Text.make(o)); sel = S.texts.length - 1; commit(); panel(); draw(); };
    p.append(btn('Thêm chữ', () => add(S.texts.length ? { y: clamp(.3 + S.texts.length * .12, .1, .9) } : {}), 'main'));
    S.texts.forEach((t, i) => p.append(el('div', { className: 'item' }, btn(t.text.split('\n')[0].slice(0, 28) || '(trống)', () => { sel = i; panel(); draw(); }, i === sel ? 'main' : ''), btn('Xoá', () => { S.texts.splice(i, 1); sel = -1; commit(); panel(); draw(); }))));
    const t = S.texts[sel]; if (!t) { if (S.texts.length) p.append(hint('Bấm vào chữ trên ảnh để sửa, kéo để di chuyển.')); return; }
    const ta = el('textarea', { value: t.text, ariaLabel: 'Nội dung chữ' }); ta.oninput = () => { t.text = ta.value; draw(); }; ta.onchange = commit;
    const fonts = el('div', { className: 'fonts' });
    for (const [f, w] of Studio.fonts) { const b = btn(f, () => { t.font = f; commit(); fonts.querySelector('.on')?.classList.remove('on'); b.classList.add('on'); draw(); }, t.font === f ? 'on' : ''); b.style.fontFamily = `"${f}"`; b.style.fontWeight = w; fonts.append(b); }
    const st = el('div', { className: 'row chips' }); for (const s of Text.styles) { const b = btn(s.name, () => { Object.assign(t, Text.plain, s.set); commit(); panel(); draw(); }); st.append(b); }
    const al = el('div', { className: 'row' }); for (const [v, n] of [['left', 'Trái'], ['center', 'Giữa'], ['right', 'Phải']]) al.append(btn(n, () => { t.align = v; commit(); panel(); draw(); }, t.align === v ? 'on' : ''));
    const s = (n, k, min, max, def = 0) => slider(n, () => t[k], v => t[k] = v, { min, max, def }), c = (n, k) => color(n, () => t[k], v => t[k] = v);
    p.append(ta, h2('Font'), fonts, h2('Kiểu có sẵn'), st, h2('Tuỳ chỉnh'), c('Màu chữ', 'color'), s('Cỡ chữ', 'size', 2, 50, 11), s('Xoay', 'rot', -180, 180), s('Cong', 'curve', -100, 100), s('Giãn chữ', 'spacing', -10, 80), s('Giãn dòng', 'line', 70, 220, 115), s('Độ rõ', 'opacity', 0, 100, 100), al,
      s('Viền', 'stroke', 0, 40), c('Màu viền', 'strokeColor'), s('Bóng', 'shadow', 0, 100), c('Màu bóng', 'shadowColor'), s('Neon', 'glow', 0, 100), c('Màu neon', 'glowColor'), s('Nền chữ', 'bg', 0, 100), c('Màu nền', 'bgColor'), s('Bo góc nền', 'bgRound', 0, 100, 25));
    requestAnimationFrame(() => { const on = fonts.querySelector('.on'); if (on) fonts.scrollLeft = on.offsetLeft - fonts.offsetLeft - 20; });
  },
  preset(p) {
    const g = el('div', { className: 'grid' }), list = [];
    for (const l of Studio.looks) { const cv = el('canvas', { width: 90, height: 90 }), b = btn('', () => { S.adjust = { ...l.adjust }; S.effects = lookFx(l); if (l.match) { S.match.ref = l.match; refFrames = []; } commit(); draw(); toast(`Đã áp "${l.name}"`); }); b.append(cv, l.name); g.append(b);
      list.push([cv, { ...(l.match && { match: { lut: Match.lut(photoStats, l.match), strength: S.match.strength / 100, skin: S.match.skin / 100 } }), adjust: Object.fromEntries(ADJ.map(([id]) => [id, (l.adjust[id] || 0) / 100])), effects: lookFx(l) }]); }
    p.append(h2('Phối sẵn'), g, h2('Preset của tôi'));
    const mine = store();
    if (!mine.length) p.append(hint('Chưa có. Chỉnh ảnh ưng ý rồi lưu công thức lại để dùng cho ảnh sau, kể cả màu lấy từ video mẫu.'));
    mine.forEach((m, i) => p.append(el('div', { className: 'item' }, btn(m.name, () => { const d = clone(m.data); S.match = d.match; S.adjust = d.adjust; S.effects = d.effects; if (d.texts.length) S.texts = d.texts; refFrames = []; sel = -1; commit(); draw(); toast(`Đã áp "${m.name}"`); }),
      btn('Xoá', () => { if (confirm(`Xoá preset "${m.name}"?`)) { mine.splice(i, 1); store(mine); panel(); } }))));
    const name = el('input', { type: 'text', placeholder: 'Tên preset', maxLength: 40, ariaLabel: 'Tên preset' }), ck = el('input', { type: 'checkbox' });
    p.append(name, el('label', { className: 'check' }, ck, 'Lưu kèm chữ'), btn('Lưu công thức hiện tại', () => {
      mine.push({ name: name.value.trim() || 'Preset ' + (mine.length + 1), data: clone({ match: S.match, adjust: S.adjust, effects: S.effects, texts: ck.checked ? S.texts : [] }) }); if (store(mine)) { panel(); toast('Đã lưu preset'); } }, 'main'),
      el('div', { className: 'row' }, btn('Sao lưu ra file', () => mine.length ? download(new Blob([JSON.stringify({ khaStudio: 1, presets: mine }, null, 1)], { type: 'application/json' }), 'kha-studio-preset.json') : toast('Chưa có preset nào để sao lưu')), filePick('Nạp từ file', '.json,application/json', importPresets)),
      hint('Preset nằm trong trình duyệt này. Xoá dữ liệu duyệt web sẽ mất, nên thỉnh thoảng hãy sao lưu.'));
    thumbs(list);
  },
};
function panel() {
  thumbRun++; const p = $('#panel'), y = p.scrollTop, same = p.dataset.tab === tab; p.dataset.tab = tab; p.replaceChildren();
  if (!photo) p.append(hint('Chọn ảnh trước, rồi các công cụ sẽ hiện ở đây.')); else PANELS[tab](p);
  p.scrollTop = same ? y : 0;
  [...$('#tabs').children].forEach(b => b.setAttribute('aria-selected', b.dataset.t === tab));
}
for (const [id, name] of TABS) { const b = btn(name, () => { tab = id; panel(); selection(); }); b.dataset.t = id; b.setAttribute('role', 'tab'); $('#tabs').append(b); }

/* ---------- Preset ---------- */
function store(v) {
  try { if (!v) return (JSON.parse(localStorage.getItem('kha-presets')) || []).map(cleanPreset).filter(Boolean); localStorage.setItem('kha-presets', JSON.stringify(v)); return true; }
  catch { if (v) toast('Trình duyệt không cho lưu. Hãy tắt chế độ ẩn danh rồi thử lại.'); return v ? false : []; }
}
/* Chỉ nhận đúng những trường web hiểu, để file hỏng không làm sập trang. */
function cleanPreset(m) {
  try {
    const num = (v, a, b, d) => Number.isFinite(v) ? clamp(v, a, b) : d, hex = (v, d) => /^#[0-9a-f]{6}$/i.test(v) ? v : d, d = m.data, r = d.match.ref;
    const okRef = r && r.q?.length === 65 && r.q.every(Number.isFinite) && r.zones?.length === 5 && r.zones.every(z => z.length === 3 && z.every(Number.isFinite));
    const base = Text.make();
    return { name: String(m.name).slice(0, 40), data: {
      match: { ref: okRef ? r : null, strength: num(d.match.strength, 0, 100, 85), skin: num(d.match.skin, 0, 100, 65) },
      adjust: Object.fromEntries(ADJ.map(([k]) => [k, num(d.adjust?.[k], -100, 100, 0)])),
      effects: (d.effects || []).flatMap(e => { const f = Studio.findEffect(e.id); return f ? [{ id: f.id, off: !!e.off, params: Object.fromEntries(f.params.map(p => [p.id, p.type === 'color' ? hex(e.params?.[p.id], p.def) : num(e.params?.[p.id], p.min, p.max, p.def)])) }] : []; }),
      texts: (d.texts || []).slice(0, 50).map(t => Object.fromEntries(Object.entries(base).map(([k, v]) => [k, typeof v === 'number' ? num(t[k], -360, 500, v) : v[0] === '#' ? hex(t[k], v) : k === 'font' ? (Studio.fonts.some(f => f[0] === t[k]) ? t[k] : v) : String(t[k] ?? v).slice(0, 2000)]))) } };
  } catch { return null; }
}
async function importPresets(f) {
  if (!f) return;
  try { const add = JSON.parse(await f.text()).presets.map(cleanPreset).filter(Boolean); if (!add.length) throw 0; if (store([...store(), ...add])) { panel(); toast(`Đã nạp ${add.length} preset`); } }
  catch { toast('File này không phải preset của Kha Studio.'); }
}

/* ---------- Lưu ảnh ---------- */
function download(blob, name) { const u = URL.createObjectURL(blob), a = el('a', { href: u, download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); }
$('#save').onclick = () => {
  const g = geometry(), long = Math.round(Math.max(g.w, g.h)), s = $('#dim'); s.replaceChildren();
  for (const [n, v] of [['Gốc', long], ['Vừa', 2048], ['Nhỏ', 1080]]) if (n === 'Gốc' || v < long) { const k = v / long; s.append(el('option', { value: v, textContent: `${n}, ${Math.round(g.w * k)}×${Math.round(g.h * k)}` })); }
  $('#dlg').returnValue = ''; $('#dlg').showModal();
};
$('#dlg').onclose = async () => {
  if ($('#dlg').returnValue !== 'ok') return;
  try {
    toast('Đang xuất ảnh…'); const c = document.createElement('canvas'), type = $('#fmt').value; await compose(c, +$('#dim').value);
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
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('label[tabindex]')) { e.preventDefault(); e.target.click(); return; }
  if (!photo || $('#dlg').open) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? step(redo, hist) : step(hist, redo); }
  if ((e.key === 'Delete' || e.key === 'Backspace') && tab === 'chu' && S.texts[sel]) { S.texts.splice(sel, 1); sel = -1; commit(); panel(); draw(); }
});
const stage = $('#stage');
addEventListener('dragover', e => { e.preventDefault(); stage.classList.add('drop'); });
addEventListener('dragleave', e => { if (!e.relatedTarget) stage.classList.remove('drop'); });
addEventListener('drop', e => { e.preventDefault(); stage.classList.remove('drop'); const f = e.dataTransfer.files[0]; if (!f) return; if (/^video\//.test(f.type)) { if (!photo) return toast('Chọn ảnh của bạn trước, rồi thả video mẫu.'); tab = 'mau'; openRef(f); } else openPhoto(f); });

let drag = null;
$('#wrap').onpointerdown = e => {
  if (!photo || e.target.id === 'grip') return; const w = $('#wrap'), r = w.getBoundingClientRect(), v = $('#view');
  if (tab === 'cat') drag = { crop: true, x: e.clientX, y: e.clientY, cx: S.crop.x, cy: S.crop.y, k: geometry().w / r.width };
  else {
    const k = v.width / r.width, px = (e.clientX - r.left) * k, py = (e.clientY - r.top) * k; let hit = -1;
    for (let i = S.texts.length - 1; i >= 0 && hit < 0; i--) { const t = S.texts[i], a = -t.rot * Math.PI / 180, dx = px - t.x * v.width, dy = py - t.y * v.height, x = dx * Math.cos(a) - dy * Math.sin(a), y = dx * Math.sin(a) + dy * Math.cos(a), b = Text.box(v.getContext('2d'), t, v.width, v.height), m = 10 * k; if (x > b.x - m && x < b.x + b.w + m && y > b.y - m && y < b.y + b.h + m) hit = i; }
    if (hit < 0) { if (tab === 'chu' && sel >= 0) { sel = -1; panel(); selection(); } return; }
    if (hit !== sel || tab !== 'chu') { sel = hit; tab = 'chu'; panel(); selection(); }
    const t = S.texts[hit]; drag = { t, x: e.clientX, y: e.clientY, tx: t.x, ty: t.y, w: r.width, h: r.height };
  }
  w.setPointerCapture(e.pointerId);
};
$('#grip').onpointerdown = e => {
  e.stopPropagation(); const t = S.texts[sel], r = $('#wrap').getBoundingClientRect(), cx = r.left + t.x * r.width, cy = r.top + t.y * r.height;
  drag = { t, grip: true, cx, cy, d: Math.hypot(e.clientX - cx, e.clientY - cy), a: Math.atan2(e.clientY - cy, e.clientX - cx), size: t.size, rot: t.rot }; $('#wrap').setPointerCapture(e.pointerId);
};
$('#wrap').onpointermove = e => {
  if (!drag) return; const d = drag;
  if (d.crop) { const g = geometry(), c = S.crop, mv = (o, dx, m) => m > .5 ? clamp(o - dx * d.k / m * 100, -100, 100) : 0; c.x = mv(d.cx, e.clientX - d.x, g.mx); c.y = mv(d.cy, e.clientY - d.y, g.my); }
  else if (d.grip) { d.t.size = clamp(d.size * Math.hypot(e.clientX - d.cx, e.clientY - d.cy) / Math.max(1, d.d), 2, 50); let a = d.rot + (Math.atan2(e.clientY - d.cy, e.clientX - d.cx) - d.a) * 180 / Math.PI; a = ((a + 540) % 360) - 180; d.t.rot = Math.abs(a) < 3 ? 0 : Math.round(a); }
  else { const snap = v => Math.abs(v - .5) < .012 ? .5 : clamp(v, 0, 1); d.t.x = snap(d.tx + (e.clientX - d.x) / d.w); d.t.y = snap(d.ty + (e.clientY - d.y) / d.h); }
  draw();
};
const end = () => { if (!drag) return; const g = drag.grip; drag = null; commit(); if (g) panel(); };
$('#wrap').onpointerup = end; $('#wrap').onpointercancel = end;
new ResizeObserver(draw).observe(stage);
buttons(); panel();
})();
