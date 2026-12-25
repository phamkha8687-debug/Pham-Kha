/* Giao diện và trạng thái của Kha Studio */
(() => {
const { GL, Match, Text, Detect, UI } = Studio, { $, el, clone, clamp, ADJ, toast, btn, h2, hint, slider, filePick, defaults, lookFx, download } = UI;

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
Studio.onRestore = draw;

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
    UI.adjust(p, () => S.adjust);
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
    UI.effects(p, S.effects, base(150), recipe);
  },
  chu(p) {
    const add = o => { S.texts.push(Text.make(o)); sel = S.texts.length - 1; commit(); panel(); draw(); };
    if (S.texts[sel]) p.append(btn('‹ Mẫu chữ và biểu tượng', () => { sel = -1; panel(); draw(); }));
    p.append(btn('Thêm chữ', () => add(S.texts.length ? { y: clamp(.3 + S.texts.length * .12, .1, .9) } : {}), 'main'));
    S.texts.forEach((t, i) => p.append(el('div', { className: 'item' }, btn(t.text.split('\n')[0].slice(0, 28) || '(trống)', () => { sel = i; panel(); draw(); }, i === sel ? 'main' : ''), btn('Xoá', () => { S.texts.splice(i, 1); sel = -1; commit(); panel(); draw(); }))));
    const t = S.texts[sel]; if (!t) { if (S.texts.length) p.append(hint('Bấm vào chữ trên ảnh để sửa, kéo để di chuyển.')); const v = $('#view'), g = 'g' + Date.now().toString(36); p.append(h2('Mẫu tiêu đề')); UI.titles(p, q => { for (const { at, ain, aout, loop, ad, ...o } of Studio.Titles.parts(q, v.width, v.height)) S.texts.push(Text.make({ ...o, ...(q.parts.length > 1 ? { g } : {}) })); sel = S.texts.length - q.parts.length; commit(); panel(); draw(); }, v.width / v.height); UI.emoji(p, add); return; }
    UI.textControls(p, t);
  },
  preset(p) {
    UI.presets(p, { small: base(150), recipe, stats: photoStats, texts: true,
      applyLook: l => { S.adjust = { ...l.adjust }; S.effects = lookFx(l); if (l.match) { S.match.ref = l.match; refFrames = []; } },
      applyMine: d => { S.match = d.match; S.adjust = d.adjust; S.effects = d.effects; if (d.texts.length) S.texts = d.texts; refFrames = []; sel = -1; },
      current: t => ({ match: S.match, adjust: S.adjust, effects: S.effects, texts: t ? S.texts : [] }) });
  },
};
function panel() {
  UI.stopThumbs(); const p = $('#panel'), y = p.scrollTop, same = p.dataset.tab === tab; p.dataset.tab = tab; p.replaceChildren();
  if (!photo) p.append(hint('Chọn ảnh trước, rồi các công cụ sẽ hiện ở đây.')); else PANELS[tab](p);
  p.scrollTop = same ? y : 0;
  [...$('#tabs').children].forEach(b => b.setAttribute('aria-selected', b.dataset.t === tab));
}
for (const [id, name] of TABS) { const b = btn(name, () => { tab = id; panel(); selection(); }); b.dataset.t = id; b.setAttribute('role', 'tab'); $('#tabs').append(b); }

/* ---------- Lưu ảnh ---------- */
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
  if (!photo || $('#dlg').open) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? step(redo, hist) : step(hist, redo); }
  if ((e.key === 'Delete' || e.key === 'Backspace') && tab === 'chu' && S.texts[sel]) { S.texts.splice(sel, 1); sel = -1; commit(); panel(); draw(); }
});
const stage = $('#stage');
addEventListener('dragover', e => { e.preventDefault(); stage.classList.add('drop'); });
addEventListener('dragleave', e => { if (!e.relatedTarget) stage.classList.remove('drop'); });
addEventListener('drop', e => { e.preventDefault(); stage.classList.remove('drop'); const f = e.dataTransfer.files[0]; if (!f) return; if (/^video\//.test(f.type)) { if (!photo) return toast('Chọn ảnh của bạn trước, rồi thả video mẫu.'); tab = 'mau'; openRef(f); } else openPhoto(f); });

const { selection } = UI.textStage({ texts: () => S.texts, sel: () => S.texts[sel], shown: () => tab === 'chu' && !comparing,
  pick: t => { sel = S.texts.indexOf(t); if (t) tab = 'chu'; panel(); selection(); },
  free: (e, r) => { if (tab !== 'cat') return; const x0 = e.clientX, y0 = e.clientY, c0 = { ...S.crop }, k = geometry().w / r.width; // kéo khung cắt
    return e => { const g = geometry(), c = S.crop, mv = (o, dx, m) => m > .5 ? clamp(o - dx * k / m * 100, -100, 100) : 0; c.x = mv(c0.x, e.clientX - x0, g.mx); c.y = mv(c0.y, e.clientY - y0, g.my); }; } });
Object.assign(UI.hooks, { draw, commit, panel });
new ResizeObserver(draw).observe(stage);
buttons(); panel();
/* Cho nút Hỏi Claude biết đang làm gì */
if (Studio.Hoi) { Studio.Hoi.info = () => !$('#wrap') || $('#wrap').hidden ? 'Trang Ảnh, chưa mở ảnh nào.' : `Trang Ảnh, ảnh ${$('#view').width}x${$('#view').height}\nChỉnh màu: ${JSON.stringify(S.adjust)}\nHiệu ứng: ${JSON.stringify(S.effects)}\nChữ: ${S.texts.length} dòng\nTrình duyệt: ${navigator.userAgent.slice(0, 120)}`.slice(0, 2500); Studio.Hoi.shot = async () => { if ($('#wrap').hidden) return null; const v = $('#view'), c = document.createElement('canvas'); c.width = v.width; c.height = v.height; c.getContext('2d').drawImage(v, 0, 0); return c; }; }
})();
