/* Trang dựng video: trạng thái, phát thử, dòng thời gian, các bảng công cụ */
(() => {
const { UI, Media, Render, Auto, Motion, Synth, Match, Detect, Text } = Studio, { $, el, clone, clamp, toast, btn, h2, hint, slider, filePick, choices, lookFx, defaults, download } = UI;
const TABS = [['dung', 'Tự dựng'], ['clip', 'Clip'], ['chu', 'Chữ'], ['nhac', 'Nhạc'], ['fx', 'Hiệu ứng'], ['mau', 'Màu']];
const RATIOS = { '9:16': [9, 16], '16:9': [16, 9], '1:1': [1, 1], '4:5': [4, 5] };
const blank = () => ({ v: 1, ratio: '9:16', clips: [], texts: [], sfx: [], autoSfx: true, voice: 100, pulse: 0, beat: null, bars: false, fade: true, music: { kind: null, id: null, vol: 55, from: 0, duck: true }, fx: { match: { ref: null, strength: 85, skin: 65 }, adjust: {}, effects: [] } });
const auto = { tpl: 'vlog', title: null, end: null, target: 0, talk: true, sub: false };

let P = blank(), L = Render.layout(P), tab = 'dung', cur = null, txt = null, t = 0, playing = false, pps = 60, busy = '', scope = 'all', refFrames = [], song = null, resumeBtn = null;
let hist = [], redo = [], last = JSON.stringify(P); const media = new Map();
const clipOf = id => P.clips.find(c => c.id === id), sel = () => clipOf(cur), txtSel = () => P.texts.find(x => x.id === txt), fmt = s => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;

/* ---------- Lưu dự án vào trình duyệt ---------- */
const DB = (() => {
  let p; const open = () => p ||= new Promise((ok, no) => { const r = indexedDB.open('kha-studio', 1); r.onupgradeneeded = () => { r.result.createObjectStore('files'); r.result.createObjectStore('kv'); }; r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  const run = async (s, mode, f) => { const db = await open(); return new Promise((ok, no) => { const x = db.transaction(s, mode), r = f(x.objectStore(s)); x.oncomplete = () => ok(r?.result); x.onerror = x.onabort = () => no(x.error); }); };
  return { put: (s, k, v) => run(s, 'readwrite', o => o.put(v, k)), get: (s, k) => run(s, 'readonly', o => o.get(k)), del: (s, k) => run(s, 'readwrite', o => o.delete(k)), clear: s => run(s, 'readwrite', o => o.clear()) };
})();
let saveT, warned = false; const saveSoon = () => { clearTimeout(saveT); saveT = setTimeout(() => DB.put('kv', 'project', { P, order: [...media.keys()], at: Date.now() }).catch(() => {}), 700); };
const keep = (id, file) => DB.put('files', id, file).catch(() => { if (!warned) { warned = true; toast('Máy không đủ chỗ để lưu tạm dự án. Đừng tải lại trang trước khi xuất.'); } });

/* ---------- Lịch sử ---------- */
function relayout() { L = Render.layout(P); t = clamp(t, 0, Math.max(0, L.T - .001)); }
/* Phụ đề bám theo clip gốc: cắt, dời, đổi tốc độ clip thì phụ đề đi theo */
let sig = ''; const signature = () => JSON.stringify(L.items.map(o => [o.start, o.c.m, o.c.in, o.c.out, o.c.speed]));
function anchor(x) { const near = L.items.filter(o => x.start >= o.start - .001 && x.start < o.end), o = near.find(o => o.c.m === x.m) || near.pop(); if (!o) return; const s = o.c.in + (x.start - o.start) * o.c.speed, sl = x.len * o.c.speed; if (x.m !== o.c.m || !(Math.abs(s - x.s) < .002)) { x.m = o.c.m; x.s = s; } if (!(Math.abs(sl - x.sl) < .002)) x.sl = sl; }
function follows() {
  const now = signature(); if (now === sig) { P.texts.forEach(x => x.sub && anchor(x)); return; } sig = now;
  P.texts = P.texts.filter(x => { if (!x.sub || !x.m) return true; const o = L.items.find(o => o.c.m === x.m && x.s >= o.c.in - .06 && x.s < o.c.out - .05); if (!o) return false; x.start = Math.max(o.start, o.start + (x.s - o.c.in) / o.c.speed); x.len = Math.max(.2, Math.min(x.sl / o.c.speed, L.items[o.i + 1]?.c.m === x.m && Math.abs(L.items[o.i + 1].c.in - o.c.out) < .05 ? 1e9 : o.end - x.start)); if (x.wt) x.times = x.wt.map(q => q / o.c.speed); return true; });
  if (txt && !txtSel()) txt = null;
}
function commit() { relayout(); follows(); const now = JSON.stringify(P); if (now !== last) { hist.push(last); if (hist.length > 60) hist.shift(); redo = []; last = now; saveSoon(); } timeline(); }
async function step(a, b) { if (!a.length) return; pause(); b.push(last); last = a.pop(); const m0 = JSON.stringify([P.music.kind, P.music.id]); P = JSON.parse(last); if (!sel()) cur = null; if (!txtSel()) txt = null; if (JSON.stringify([P.music.kind, P.music.id]) !== m0) await loadSong(); relayout(); sig = signature(); saveSoon(); timeline(); panel(); draw(); }
Object.assign(UI.hooks, { draw, commit, panel });

/* ---------- Hình ---------- */
const coarse = matchMedia('(pointer:coarse)').matches;
function size(short) { const [a, b] = RATIOS[P.ratio], k = short / Math.min(a, b); return [Math.round(a * k / 2) * 2, Math.round(b * k / 2) * 2]; }
/* Ba thẻ video dùng xoay vòng: clip đang chạy, clip chồng khi chuyển cảnh, clip kế tiếp nạp sẵn. */
let ac = null; const pool = [];
function audio() { if (!ac) { ac = new (window.AudioContext || webkitAudioContext)(); } if (ac.state === 'suspended') ac.resume(); return ac; }
function slot() { const v = el('video', { playsInline: true, preload: 'auto', muted: false }); const s = { v, id: null, m: null, gain: null }; v.preservesPitch = false; v.addEventListener('seeked', () => { if (!playing) draw(); }); v.addEventListener('loadeddata', () => { if (!playing) draw(); }); pool.push(s); return s; }
function wire(s) { if (!s.gain && ac) { try { s.gain = ac.createGain(); ac.createMediaElementSource(s.v).connect(s.gain); s.gain.connect(ac.destination); } catch (e) { console.warn(e); } } }
function assign() {
  const act = Render.active(L, t), want = L.items.length ? [...act, ...L.items.filter(o => o.start > t && o.start < t + 3).slice(0, 3 - act.length)] : [];
  const vids = want.filter(o => media.get(o.c.m)?.kind === 'video');
  for (const s of pool) if (s.id && !vids.some(o => o.c.id === s.id)) { s.id = null; s.v.pause(); }
  for (const o of vids) {
    if (pool.some(s => s.id === o.c.id)) continue; const m = media.get(o.c.m), s = pool.find(s => !s.id && s.m === m.id) || pool.find(s => !s.id) || (pool.length < 3 ? slot() : null); if (!s) continue;
    s.id = o.c.id; if (s.m !== m.id) { s.m = m.id; s.v.src = m.url; } s.v.currentTime = Render.srcTime(o, Math.max(t, o.start), m); wire(s);
  }
  for (const s of pool) { const o = s.id && L.items.find(o => o.c.id === s.id); if (!o) continue; const on = act.includes(o), m = media.get(o.c.m);
    const to = Render.srcTime(o, Math.max(t, o.start), m), off = Math.abs(s.v.currentTime - to);
    if (playing && on) { s.v.playbackRate = o.c.speed; if (off > .25 && !s.v.seeking) s.v.currentTime = to; if (s.v.paused) s.v.play().catch(() => {}); if (s.gain) s.gain.gain.value = Render.clipGain(P, o, L.items[o.i + 1], t); }
    else { if (!s.v.paused) s.v.pause(); if (off > .03 && !s.v.seeking) s.v.currentTime = to; } }
  return act;
}
function frame(o) { // hình của clip lúc này; video chưa kịp tải thì dùng ảnh nhỏ
  const m = media.get(o.c.m); if (m.kind === 'photo') return [m.img, m.w, m.h];
  const s = pool.find(s => s.id === o.c.id); if (s && s.v.readyState >= 2 && !(s.v.seeking && playing === false && !s.ok)) { s.ok = true; return [s.v, m.w, m.h]; }
  const th = m.thumbs[clamp(Render.srcTime(o, t, m) / m.gap | 0, 0, m.thumbs.length - 1)]; return [th, m.w, m.h];
}
let queued = false;
function draw() { if (queued || playing) return; queued = true; requestAnimationFrame(async () => { queued = false; if (playing || !P.clips.length) return; try { relayout(); fit(); assign(); await Promise.all(P.texts.map(Text.load)); paint(); } catch (e) { console.error(e); toast(e.message); } }); }
function paint() { const [W, H] = size(coarse ? 480 : 640); Render.draw(P, L, t, $('#view'), W, H, media, frame); stageText.selection(); $('#clock').textContent = `${fmt(t)} / ${fmt(L.T)}`; }
function fit() { const st = $('#stage'), [a, b] = RATIOS[P.ratio], pad = innerWidth < 820 ? 16 : 40, k = Math.min((st.clientWidth - pad) / a, (st.clientHeight - pad) / b); $('#wrap').style.width = a * k + 'px'; $('#wrap').style.height = b * k + 'px'; }

/* ---------- Phát thử ---------- */
let base = 0, nodes = [], curve = null, stalled = false;
function sound(on) {
  for (const n of nodes) try { n.stop(); } catch { } nodes = []; if (!on) return; const now = ac.currentTime;
  if (song && P.music.vol) { const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = song.buffer; s.loop = true; s.connect(g); g.connect(ac.destination); g.gain.value = 0; s.start(now, (P.music.from + t) % song.buffer.duration); s.g = g; nodes.push(s); }
  for (const q of Render.sounds(P, L)) if (q.t >= t - .02) Synth.sfx(q.id).then(b => { if (!playing) return; const at = base + q.t; if (at < ac.currentTime - .05) return; const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = b; g.gain.value = q.vol / 100; s.connect(g); g.connect(ac.destination); s.start(Math.max(at, ac.currentTime)); nodes.push(s); });
}
async function play() {
  if (!P.clips.length) return; if (t >= L.T - .05) t = 0; audio(); pool.forEach(wire); const act = assign();
  for (const s of pool) if (s.id && !act.some(o => o.c.id === s.id)) s.v.play().then(() => s.v.pause()).catch(() => {}); // xin quyền phát cho clip kế tiếp ngay trong lần bấm này
  await Promise.all(P.texts.map(Text.load)); curve = Render.musicCurve(P, L, media); playing = true; stalled = false; base = ac.currentTime - t; sound(true); icon(); stageText.selection(); requestAnimationFrame(loop);
}
function pause() { if (!playing) return; playing = false; sound(false); pool.forEach(s => s.v.pause()); icon(); draw(); }
function loop() {
  if (!playing) return; const act = assign(), wait = act.some(o => { const s = pool.find(s => s.id === o.c.id); return s && s.v.readyState < 2; });
  if (wait) { if (!stalled) { stalled = true; sound(false); } base = ac.currentTime - t; }
  else { if (stalled) { stalled = false; base = ac.currentTime - t; sound(true); } t = ac.currentTime - base; }
  if (t >= L.T) { t = Math.max(0, L.T - .01); pause(); follow(); return; }
  const m = nodes.find(n => n.g); if (m) m.g.gain.value = curve[Math.min(curve.length - 1, t * 10 | 0)];
  try { paint(); } catch (e) { console.error(e); pause(); } follow(); requestAnimationFrame(loop);
}
const seek = x => { t = clamp(x, 0, Math.max(0, L.T - .001)); follow(); draw(); };
addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

/* ---------- Dòng thời gian ---------- */
const tl = $('#tl'), track = $('#track'); let auto_ = false;
function follow() { auto_ = true; tl.scrollLeft = t * pps; }
tl.addEventListener('scroll', () => { if (playing) return; if (auto_ && Math.abs(tl.scrollLeft - t * pps) < 2) { auto_ = false; return; } auto_ = false; t = clamp(tl.scrollLeft / pps, 0, Math.max(0, L.T - .001)); draw(); });
tl.addEventListener('wheel', e => { pause(); if (e.ctrlKey) { e.preventDefault(); zoom(e.deltaY < 0 ? 1.15 : .87); } else if (!e.shiftKey && Math.abs(e.deltaY) > Math.abs(e.deltaX)) { e.preventDefault(); tl.scrollLeft += e.deltaY; } }, { passive: false });
const zoom = k => { pps = clamp(pps * k, 8, 260); timeline(); follow(); };
function timeline() {
  if (!P.clips.length) return; track.style.width = L.T * pps + 'px'; const kids = [];
  const gap = [.5, 1, 2, 5, 10, 30, 60].find(g => g * pps > 58) || 60; for (let s = 0; s <= L.T; s += gap) { const k = el('span', { className: 'tick', textContent: gap < 1 ? s.toFixed(1) : `${s / 60 | 0}:${String(s % 60).padStart(2, '0')}` }); k.style.left = s * pps + 'px'; kids.push(k); }
  for (const o of L.items) {
    const m = media.get(o.c.m), w = Math.max(6, o.len * pps - 2), n = el('div', { className: 'ck' + (o.c.id === cur ? ' on' : '') }); n.style.left = o.start * pps + 'px'; n.style.width = w + 'px'; n.dataset.id = o.c.id;
    const h = 62, cw = Math.min(2400, Math.round(w)), c = el('canvas', { width: cw, height: h }), x = c.getContext('2d'); c.style.width = '100%';
    if (m) { const tw = h * m.thumbs[0].width / m.thumbs[0].height; for (let p = 0; p < cw; p += tw) { const st = o.c.in + (p + tw / 2) / cw * (o.c.out - o.c.in); x.drawImage(m.thumbs[clamp(st / m.gap | 0, 0, m.thumbs.length - 1)], p, 0, tw, h); } }
    n.append(c); if (w > 44) n.append(el('small', { textContent: o.len.toFixed(1) + 's' + (o.c.speed !== 1 ? ` · ${o.c.speed}x` : '') }));
    if (o.c.id === cur) n.append(handle('l', o.c), handle('r', o.c)); kids.push(n);
    if (o.i && o.c.id !== cur && L.items[o.i - 1].c.id !== cur) { const j = btn(o.c.tr.id === 'none' ? '+' : '◆', () => { pause(); cur = o.c.id; txt = null; tab = 'clip'; seek(o.start + o.tr / 2); timeline(); panel(); $('#trs')?.scrollIntoView(); }, 'tj' + (o.c.tr.id === 'none' ? '' : ' set')); j.title = j.ariaLabel = 'Chuyển cảnh: ' + (Studio.findTransition(o.c.tr.id)?.name || ''); j.style.left = (o.start + o.tr / 2) * pps + 'px'; kids.push(j); }
  }
  const rows = [], top = innerWidth < 820 ? 71 : 93; for (const s of [...P.texts].sort((a, b) => a.start - b.start)) { let r = rows.findIndex(e => e <= s.start + .01); if (r < 0) r = rows.length < 2 ? rows.length : 1; rows[r] = s.start + s.len; const n = el('div', { className: 'tk' + (s.id === txt ? ' on' : ''), textContent: s.text.split('\n')[0] || '(trống)' }); n.style.left = s.start * pps + 'px'; n.style.width = Math.max(14, s.len * pps - 2) + 'px'; n.style.top = top + r * 27 + 'px'; n.dataset.tx = s.id; if (s.id === txt) n.append(handle('l', s, true), handle('r', s, true)); kids.push(n); }
  for (const q of Render.sounds(P, L)) { const n = el('i', { className: 'sk' }); n.style.left = q.t * pps + 'px'; kids.push(n); }
  const mk = el('div', { className: 'mk', textContent: song ? '♪ ' + song.name : '+ Thêm nhạc' }); mk.style.left = 0; mk.style.width = Math.max(90, L.T * pps - 2) + 'px'; mk.onclick = () => { tab = 'nhac'; panel(); };
  if (song && P.beat) { const b = 60 / P.beat.bpm, every = b * pps > 7 ? 1 : 4; for (let s = P.beat.first, i = 0; s < L.T && i < 900; s += b * every, i++) { const n = el('i'); n.style.left = s * pps + 'px'; mk.append(n); } } kids.push(mk);
  track.replaceChildren(...kids); $('#undo').disabled = !hist.length; $('#redo').disabled = !redo.length;
}
/* Kéo mép để cắt ngắn, kéo dài */
function handle(side, o, isText) {
  const h = el('i', { className: 'hd ' + side });
  h.onpointerdown = e => {
    e.stopPropagation(); e.preventDefault(); pause(); const x0 = e.clientX, a = { ...o }, m = !isText && media.get(o.m), sp = o.speed || 1, box = h.parentNode, left0 = parseFloat(box.style.left), w0 = parseFloat(box.style.width);
    const move = e => { const d = (e.clientX - x0) / pps;
      if (isText) { if (side === 'l') { const s = clamp(a.start + d, 0, a.start + a.len - .2); o.len = a.len + a.start - s; o.start = s; } else o.len = clamp(a.len + d, .2, 600); box.style.left = o.start * pps + 'px'; box.style.width = o.len * pps - 2 + 'px'; }
      else { if (side === 'l') o.in = clamp(a.in + d * sp, 0, a.out - .2 * sp); else o.out = clamp(a.out + d * sp, a.in + .2 * sp, m.dur); const w = (o.out - o.in) / sp * pps - 2; box.style.width = w + 'px'; if (side === 'l') box.style.left = left0 + w0 - w + 'px'; relayout(); const it = L.items.find(q => q.c === o); t = side === 'l' ? it.start : it.end - .02; }
      draw(); };
    const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); commit(); follow(); panel(); draw(); };
    addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
  }; return h;
}
tl.addEventListener('pointerdown', e => {
  if (e.target.closest('.hd,button')) return; pause(); const ck = e.target.closest('.ck'), tk = e.target.closest('.tk'), x0 = e.clientX, s0 = tl.scrollLeft, mouse = e.pointerType === 'mouse'; let moved = false, to = null;
  const s = tk && tk.dataset.tx === txt ? txtSel() : null, mates = s?.g ? P.texts.filter(x => x !== s && x.g === s.g).map(x => [x, x.start - s.start]) : [], st0 = s?.start, c = mouse && ck ? clipOf(ck.dataset.id) : null; if (s) { e.preventDefault(); tl.style.overflowX = 'hidden'; }
  const move = e => { const d = e.clientX - x0; if (Math.abs(d) > 5) moved = true; if (!moved) return;
    if (s) { s.start = clamp(st0 + d / pps, 0, Math.max(0, L.T - .2)); for (const [x, k] of mates) x.start = clamp(s.start + k, 0, Math.max(0, L.T - .2)); tk.style.left = s.start * pps + 'px'; draw(); }
    else if (c && c.id === cur) { ck.style.transform = `translateX(${d}px)`; ck.style.zIndex = 9; const mid = (e.clientX - track.getBoundingClientRect().left) / pps; to = L.items.filter(o => o.c !== c && (o.start + o.end) / 2 < mid).length; }
    else if (mouse) tl.scrollLeft = s0 - d; };
  const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', cancel); tl.style.overflowX = '';
    if (!moved) { if (ck) { cur = ck.dataset.id; txt = null; tab = tab === 'fx' ? 'fx' : 'clip'; } else if (tk) { txt = tk.dataset.tx; cur = null; tab = 'chu'; const q = txtSel(); if (t < q.start || t > q.start + q.len) seek(q.start + Math.min(.6, q.len / 2)); } else if (!e.target.closest('.mk')) cur = txt = null; else return; timeline(); panel(); draw(); }
    else if (s) commit(); else if (to != null) { P.clips.splice(P.clips.indexOf(c), 1); P.clips.splice(to, 0, c); commit(); draw(); } else timeline(); };
  const cancel = () => { moved = true; to = null; up(); };
  addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', cancel);
});

/* Thanh nút */
const ICON = { play: '<path d="M7 4v16l13-8z"/>', pause: '<path d="M6 4h4v16H6zM14 4h4v16h-4z"/>', undo: '<path d="M8 5 4 9l4 4M4 9h10a6 6 0 0 1 0 12h-4"/>', redo: '<path d="m16 5 4 4-4 4M20 9H10a6 6 0 0 0 0 12h4"/>' };
const svg = k => `<svg viewBox="0 0 24 24">${ICON[k]}</svg>`, icon = () => { $('#play').innerHTML = svg(playing ? 'pause' : 'play'); $('#play').ariaLabel = playing ? 'Dừng' : 'Phát'; };
const at = () => Render.active(L, t).slice(-1)[0], target = () => sel() || at()?.c;
function split() { pause(); const o = at(); if (!o) return; const s = Render.srcTime(o, t, media.get(o.c.m)); if (s - o.c.in < .1 || o.c.out - s < .1) return toast('Đưa vạch trắng vào giữa clip rồi bấm Cắt đôi.'); const n = { ...clone(o.c), id: Auto.uid(), in: s, tr: { id: 'none', d: .4 } }; o.c.out = s; P.clips.splice(o.i + 1, 0, n); cur = n.id; commit(); panel(); draw(); }
function remove() { pause(); if (txtSel()) { P.texts = P.texts.filter(x => x.id !== txt); txt = null; } else { const c = target(); if (!c) return; if (P.clips.length === 1) return toast('Cần giữ ít nhất một clip.'); P.clips.splice(P.clips.indexOf(c), 1); cur = null; } commit(); panel(); draw(); }
function copy() { const x = txtSel(); if (x) { const n = { ...clone(x), id: Auto.uid(), start: Math.min(L.T - .3, x.start + x.len) }; P.texts.push(n); txt = n.id; } else { const c = target(); if (!c) return; const n = { ...clone(c), id: Auto.uid() }; P.clips.splice(P.clips.indexOf(c) + 1, 0, n); cur = n.id; } commit(); panel(); draw(); }
function shift(d) { const c = target(), i = P.clips.indexOf(c); if (!c || i + d < 0 || i + d >= P.clips.length) return; P.clips.splice(i, 1); P.clips.splice(i + d, 0, c); cur = c.id; commit(); seek(L.items[i + d].start + L.items[i + d].tr + .02); panel(); }
{ const b = (id, text, title, fn, icon) => { const n = btn(text, fn); n.id = id; n.title = title; if (icon) { n.innerHTML = svg(icon); n.ariaLabel = title; } return n; };
  $('#bar').append(b('play', '', 'Phát (phím cách)', () => playing ? pause() : play(), 'play'), el('span', { id: 'clock' }), b('split', 'Cắt đôi', 'Cắt tại vạch trắng (S)', split), b('del', 'Xoá', 'Xoá phần đang chọn (Delete)', remove), b('copy', 'Nhân đôi', 'Nhân đôi phần đang chọn', copy), b('ml', '← Dời', 'Đưa clip lên trước', () => shift(-1)), b('mr', 'Dời →', 'Đưa clip ra sau', () => shift(1)), el('span', { className: 'gap' }), b('undo', '', 'Hoàn tác (Ctrl+Z)', () => step(hist, redo), 'undo'), b('redo', '', 'Làm lại (Ctrl+Shift+Z)', () => step(redo, hist), 'redo'), b('zo', '−', 'Thu nhỏ dòng thời gian', () => zoom(.7)), b('zi', '+', 'Phóng to dòng thời gian', () => zoom(1.4))); }

/* ---------- Nạp clip ---------- */
async function addFiles(files, saved) {
  files = files.filter(Boolean); if (!files.length || busy) return []; const got = [];
  for (const [i, f] of files.entries()) {
    const file = f.file || f, id = f.id || Auto.uid(), say = p => { busy = `Đang đọc clip ${i + 1}/${files.length}, ${Math.round(p * 100)}%`; const h = $('#busy'); if (h) h.textContent = busy; else $('#empty span').textContent = busy; }; say(0); if (P.clips.length) panel();
    try { const m = await Media.load(id, file, say); media.set(id, m); got.push(m); if (!saved) await keep(id, file); } catch (e) { console.error(e); toast(e.message); }
  }
  busy = ''; $('#empty span').textContent = 'Chọn nhiều video và ảnh cùng lúc. Mọi thứ ở lại trên máy bạn.'; return got;
}
async function start(files) {
  if (busy) return toast('Đợi việc đang chạy xong đã.');
  const first = !P.clips.length; if (first) await DB.clear('files').catch(() => {}); const got = await addFiles(files); if (!got.length) { panel(); return; }
  if (first) { const land = got.filter(m => m.w > m.h).length > got.length / 2; P.ratio = land ? '16:9' : '9:16'; auto.talk = got.some(m => Media.speech(m).length); }
  for (const m of got) P.clips.push(Auto.clip(m, 0, m.kind === 'photo' ? 3 : m.dur)); show(); commit(); if (first) { hist = []; tab = 'dung'; } panel(); draw();
  if (first && style) return copyStyle();
  if (first) toast('Đã nạp xong. Chọn một kiểu rồi bấm Tự dựng.');
}
function show() { const on = P.clips.length > 0; $('#empty').hidden = on; for (const s of ['#wrap', '#time', '#tools']) $(s).hidden = !on; $('main').classList.toggle('none', !on); }
$('#files').onchange = e => { start([...e.target.files]); e.target.value = ''; };

/* ---------- Nhạc ---------- */
async function loadSong(file) {
  song = null; const m = P.music;
  try {
    if (m.kind === 'synth') song = await Synth.music(m.id);
    else if (m.kind === 'file') { const f = file || await DB.get('files', 'music:' + m.id); if (!f) throw 0; const c = new OfflineAudioContext(2, 1, 48000), buffer = await c.decodeAudioData(await f.arrayBuffer()); song = { buffer, name: m.id, ...Media.beats(buffer) }; }
  } catch (e) { console.warn(e); m.kind = null; toast('Không mở được nhạc này. Hãy dùng file MP3, M4A hoặc WAV.'); }
  beatGrid();
}
function beatGrid() { if (!song) { P.beat = null; return; } const bpm = P.music.bpm || song.bpm, b = 60 / bpm; P.beat = { bpm, first: (((song.first - P.music.from) % b) + b) % b }; }
async function setSong(kind, id, file) { pause(); P.music.kind = kind; P.music.id = id; P.music.from = 0; P.music.bpm = null; await loadSong(file); if (kind === 'file' && song) { P.music.from = song.first; beatGrid(); await keep('music:' + id, file); } commit(); panel(); }

/* ---------- Nhái video mẫu ---------- */
let style = null, styles = []; const mim = { music: true, voice: false };
const stylesReady = DB.get('kv', 'styles').then(l => { styles = l || []; if (!P.clips.length && !busy) panel(); }).catch(() => {});
const saveStyles = () => DB.put('kv', 'styles', styles).catch(() => toast('Máy không đủ chỗ để lưu mẫu. Bạn vẫn dùng được trong lần này.'));
async function learn(f) {
  if (!f) return; if (busy) return toast('Đợi việc đang chạy xong đã.'); pause(); stopAsk = false; busy = 'Đang mở video mẫu'; panel();
  try {
    const r = await Studio.Mimic.analyse(f, (n, p) => { busy = `${n}, ${Math.round(p * 100)}%`; const h = $('#busy'); if (h) h.textContent = busy; }, () => stopAsk); busy = ''; if (!r) { panel(); return toast('Đã dừng.'); }
    await stylesReady; const { music, ...data } = r; style = { id: Auto.uid(), ...data, hasMusic: !!music }; styles.unshift(style); for (const old of styles.splice(20)) DB.del('kv', 'style:' + old.id).catch(() => {}); if (music) await DB.put('kv', 'style:' + style.id, music).catch(() => { style.hasMusic = false; }); saveStyles();
    tab = 'dung'; panel(); $('#panel').scrollTop = 0; toast(P.clips.length ? 'Đã học xong mẫu. Bấm Dựng giống mẫu.' : 'Đã học xong mẫu. Giờ chọn clip và ảnh của bạn.');
  } catch (e) { busy = ''; console.error(e); panel(); toast(e.message || 'Không đọc được video mẫu này.'); }
}
async function copyStyle() {
  if (busy || !style) return; pause(); busy = 'Đang lắp clip của bạn vào mẫu…'; panel(); await new Promise(r => setTimeout(r, 30));
  try {
    const r = Studio.Mimic.plan(style, [...media.values()], { voice: mim.voice }), m = { kind: 'synth', id: null, vol: 55, from: 0, duck: true, bpm: null }; let file = null;
    if (mim.music && style.hasMusic && (file = await DB.get('kv', 'style:' + style.id).catch(() => null))) { Object.assign(m, { kind: 'file', id: 'Nhạc của ' + style.name, vol: 100, duck: mim.voice }); await keep('music:' + m.id, file); }
    else m.id = [...Synth.TRACKS].sort((a, b) => Math.abs(a.bpm - (style.bpm || 100)) - Math.abs(b.bpm - (style.bpm || 100)))[0].id;
    P.music = m; await loadSong(file); P.clips = r.clips; P.texts = P.texts.filter(x => x.keep && !x.sub); P.sfx = []; P.ratio = style.ratio; P.bars = style.bars; P.fade = style.fade; P.pulse = 0; P.voice = 100; P.autoSfx = !file;
    P.fx = { match: { ref: clone(style.ref), strength: 85, skin: 65 }, adjust: {}, effects: style.effects.filter(e => Studio.findEffect(e.id)).map(e => ({ id: e.id, params: defaults(Studio.findEffect(e.id), e.params) })) };
    refFrames = []; cur = txt = null; t = 0; busy = ''; commit(); follow(); panel(); $('#panel').scrollTop = 0; draw(); toast(`Xong: ${P.clips.length} cảnh, ${fmt(L.T)}, đúng nhịp của mẫu.` + (r.unused ? ` Còn ${r.unused} clip chưa dùng.` : r.repeat ? ' Có clip lặp lại, thêm clip sẽ đẹp hơn.' : ''));
  } catch (e) { busy = ''; console.error(e); panel(); toast('Không dựng được: ' + e.message); }
}
function mimicPanel(p) {
  p.append(h2('Nhái video mẫu')); const box = el('div', { className: 'mim' });
  if (style) {
    const kinds = [...new Set(style.shots.map(q => q.tr))].filter(q => q !== 'none').map(q => Studio.findTransition(q)?.name.toLowerCase()).filter(Boolean), fx = style.effects.map(e => Studio.findEffect(e.id)?.name.toLowerCase()).filter(Boolean), n = style.shots.length;
    box.append(el('b', { textContent: style.name }), el('img', { src: style.strip, alt: 'Các cảnh trong mẫu' }), hint(`${n} cảnh trong ${fmt(style.dur)}, mỗi cảnh khoảng ${(style.dur / n).toFixed(1)} giây. Chuyển cảnh: ${kinds.join(', ') || 'cắt thẳng'}.` + (style.bpm ? ` Nhạc ${Math.round(style.bpm)} nhịp mỗi phút.` : '') + (fx.length ? ` Hiệu ứng: ${fx.join(', ')}.` : '') + (style.cut ? ' Mẫu dài nên chỉ lấy 5 phút đầu.' : '')));
    const ck = (text, k) => { const c = el('input', { type: 'checkbox', checked: mim[k] }); c.onchange = () => { mim[k] = c.checked; }; return el('label', { className: 'check' }, c, text); };
    if (style.hasMusic) box.append(ck('Dùng luôn tiếng và nhạc của mẫu', 'music')); box.append(ck('Giữ tiếng trong clip của tôi', 'voice'));
    box.append(P.clips.length ? btn('Dựng giống mẫu', copyStyle, 'main big') : filePick('Chọn clip và ảnh của tôi', 'video/*,image/*', start, 'btn main', true)); if (style.hasMusic) box.append(hint('Nhạc trong mẫu thuộc về người khác, đăng lên có thể bị tắt tiếng. Bỏ tích thì web dùng nhạc có sẵn gần nhịp nhất.')); p.append(box, filePick('Đổi video mẫu khác', 'video/*', learn));
  } else p.append(hint('Đưa một video bạn thích vào. Web đo từng chỗ cắt, chuyển cảnh, màu và nhạc, rồi lắp clip của bạn vào y như vậy.'), filePick('Chọn video mẫu', 'video/*', learn, 'btn main'));
  const old = styles.filter(q => q !== style); if (old.length) { p.append(h2('Mẫu đã học')); for (const q of old) p.append(el('div', { className: 'item' }, btn(`${q.name}  (${q.shots.length} cảnh)`, () => { style = q; panel(); $('#panel').scrollTop = 0; }), btn('Xoá', () => { styles = styles.filter(z => z !== q); DB.del('kv', 'style:' + q.id).catch(() => {}); saveStyles(); panel(); }))); }
}

/* ---------- Tự dựng ---------- */
async function build() {
  if (busy) return; pause(); const tpl = Auto.TEMPLATES.find(x => x.id === auto.tpl), list = [...media.values()]; busy = 'Đang chọn đoạn đẹp và cắt theo nhạc…'; panel(); await new Promise(r => setTimeout(r, 30));
  try {
    if (P.music.kind !== 'file' || !song) { P.music.kind = 'synth'; P.music.id = tpl.music; P.music.from = 0; P.music.bpm = null; await loadSong(); }
    const keepTx = P.texts.filter(x => x.keep), r = Auto.build({ tpl, media: list, bpm: P.beat.bpm, target: auto.target, talk: auto.talk, title: auto.title ?? tpl.title, end: auto.end ?? tpl.end });
    P.clips = r.clips; P.texts = [...r.texts, ...keepTx]; P.pulse = tpl.pulse; P.bars = !!tpl.bars; P.autoSfx = true; P.fx.adjust = { ...tpl.adjust }; P.fx.effects = lookFx(tpl);
    cur = txt = null; t = 0; busy = ''; commit(); follow(); panel(); draw(); toast(`Xong: ${P.clips.length} cảnh, ${fmt(L.T)}. Bấm phát để xem.`); if (auto.sub) await captions();
  } catch (e) { busy = ''; console.error(e); toast('Không dựng được: ' + e.message); panel(); }
}
/* ---------- Phụ đề ---------- */
const SUBS = [
  { id: 'nhan', name: 'Nhấn mạnh', words: 4, set: { font: 'Montserrat', size: 8.4, caps: true, stroke: 18, shadow: 30, hi: '#ffd83d', hiPop: true, y: .72, wrap: 86 } },
  { id: 'tutu', name: 'Từng từ một', words: 3, set: { font: 'Anton', size: 15, caps: true, stroke: 14, hi: '#ffffff', hiMode: 'one', y: .62 } },
  { id: 'hien', name: 'Hiện theo lời', set: { font: 'Be Vietnam Pro', size: 6.2, stroke: 14, hi: '#ffd83d', hiMode: 'reveal' } },
  { id: 'tiktok', name: 'Nền trắng', set: { font: 'Be Vietnam Pro', size: 5.6, line: 128, color: '#111111', bg: 100, bgColor: '#ffffff', bgRound: 35, bgLine: true } },
  { id: 'phim', name: 'Điện ảnh', set: { font: 'EB Garamond', size: 5.8, shadow: 40, color: '#fff6e0', y: .88 } },
  { id: 'glow', name: 'Từ sáng màu', set: { font: 'Be Vietnam Pro', size: 6.2, stroke: 16, hi: '#ffd83d' } },
  { id: 'box', name: 'Khung chạy', set: { font: 'Be Vietnam Pro', size: 6.2, stroke: 8, hi: '#e5392b', hiBox: true } },
  { id: 'one', name: 'Từng cụm to', words: 3, set: { font: 'Anton', size: 10, stroke: 14, hi: '#ffd83d', y: .7, ain: 'pop' } },
  { id: 'plain', name: 'Đơn giản', set: { font: 'Be Vietnam Pro', size: 5.6, stroke: 14 } },
  { id: 'label', name: 'Nền đen', set: { font: 'Be Vietnam Pro', size: 5.4, bg: 60, bgRound: 14 } }];
let chuTab = 'mau', subStyle = 'glow', stopAsk = false; const subCount = () => P.texts.filter(x => x.sub).length;
const styleOf = () => SUBS.find(x => x.id === subStyle), subLook = () => ({ ...Text.plain, y: .82, rot: 0, ain: 'none', aout: 'none', hi: null, hiBox: false, hiPop: false, hiMode: '', caps: false, line: 115, wrap: 0, slant: 0, spacing: 0, acc: [], ...styleOf().set });
const addSub = (text, start, len, wt) => { const x = { ...Auto.textAt({ text: wrapLine(text), ...subLook() }, start, len), sub: true, keep: true, times: wt }; relayout(); anchor(x); const o = L.items.find(o => o.c.m === x.m && start >= o.start - .001 && start < o.end); x.wt = wt.map(q => q * (o?.c.speed || 1)); P.texts.push(x); };
/* Nghe tiếng trong các clip rồi tự viết phụ đề */
async function captions() { chuTab = 'sub';
  if (busy) return; pause(); relayout(); const by = new Map(); stopAsk = false;
  for (const o of L.items) { const m = media.get(o.c.m); if (!m?.loud || !o.c.vol || !P.voice) continue; const l = by.get(m) || []; by.set(m, l); l.push([o.c.in, o.c.out]); }
  const list = []; for (const [m, l] of by) { l.sort((a, b) => a[0] - b[0]); let c = null; for (const [a, b] of l) if (c && a <= c.b + .3) c.b = Math.max(c.b, b); else list.push(c = { m, a, b }); }
  if (!list.length) return toast('Các clip đang dùng không có tiếng, hoặc đang bị tắt tiếng.');
  const say = (n, p) => { busy = `${n}, ${Math.round(p * 100)}%`; const h = $('#busy'); if (h) h.textContent = busy; }; busy = 'Đang chuẩn bị bộ nghe'; panel();
  try {
    const res = await Studio.Asr.listen(list, say, () => stopAsk); busy = ''; if (!res) { panel(); return toast('Đã dừng, chưa thêm phụ đề.'); }
    const wide = RATIOS[P.ratio][0] > RATIOS[P.ratio][1], maxC = wide ? 52 : 34, maxW = styleOf().words || 99, phrases = [], lines = [];
    for (const o of L.items) { let g = null, prev = -9; if (!o.c.vol) continue; for (const q of res.get(o.c.m) || []) { if (q.t < o.c.in - .05 || q.t > o.c.out - .1) continue; const t = Math.max(o.start, o.start + (q.t - o.c.in) / o.c.speed), pauseGap = t - prev > (g?.w.length === 1 ? 1.4 : .75);
      if (!g || pauseGap) phrases.push(g = { o, w: [], t: [] }); g.w.push(q.w); g.t.push(t); prev = t; } }
    for (const g of phrases) {
      if (g.w.every(w => /^(ừ+m*|ờ+m*|à|ơ|ạ|hừ+m*)$/.test(w))) continue; // tiếng đệm, hoặc nhạc bị nghe nhầm // câu dài chia thành các dòng đều nhau, không để lẻ một chữ
      const n = g.w.length, size = g.w.join(' ').length, k = Math.min(n, Math.max(Math.ceil(size / maxC), Math.ceil(n / maxW), Math.ceil((g.t[n - 1] - g.t[0]) / 4.5))); let c = 0, l = null;
      g.w.forEach((w, i) => { const at = Math.min(k - 1, Math.floor((maxW < 99 ? i / n : (c + w.length / 2) / size) * k)); if (!l || at !== l.at) lines.push(l = { o: g.o, w: [], t: [], cap: !l, at }); l.w.push(w); l.t.push(g.t[i]); c += w.length + 1; });
    }
    if (!lines.length) { panel(); return toast('Không nghe ra lời nói nào. Có thể tiếng quá nhỏ hoặc nhạc trong clip quá to.'); }
    P.texts = P.texts.filter(x => !x.sub); lines.forEach((l, i) => { const a = l.t[0], s = l.w.join(' '), end = Math.min(l.o.end, l.t[l.t.length - 1] + .7, lines[i + 1] ? lines[i + 1].t[0] : 1e9); addSub(l.cap ? s[0].toUpperCase() + s.slice(1) : s, a, Math.max(.2, end - a), l.t.map(q => q - a)); });
    txt = null; tab = 'chu'; commit(); panel(); draw(); toast(`Xong ${lines.length} câu. Nghe lại và sửa chữ sai trong danh sách.`);
  } catch (e) { busy = ''; console.error(e); panel(); toast('Không làm được phụ đề: ' + e.message); }
}
/* Rải lời thoại dán sẵn vào chỗ có tiếng nói, dòng dài thì hiện lâu hơn */
function subtitles(raw) { chuTab = 'sub';
  const lines = raw.split('\n').map(s => s.trim()).filter(Boolean); if (!lines.length) return toast('Dán lời thoại vào ô, mỗi dòng một câu.');
  let spans = []; for (const o of L.items) { const m = media.get(o.c.m); if (m.kind !== 'video' || o.c.vol < 30) continue; for (const [a, b] of Media.speech(m)) { const s = Math.max(a, o.c.in), e = Math.min(b, o.c.out); if (e - s > .2) spans.push([o.start + (s - o.c.in) / o.c.speed, o.start + (e - o.c.in) / o.c.speed]); } }
  if (!spans.length) spans = [[.2, L.T - .3]]; const total = spans.reduce((s, [a, b]) => s + b - a, 0), chars = lines.reduce((s, l) => s + l.length + 6, 0);
  const pos = k => { for (const [a, b] of spans) { if (k <= b - a + 1e-6) return a + k; k -= b - a; } return spans[spans.length - 1][1]; };
  P.texts = P.texts.filter(x => !x.sub); let k = 0; for (const l of lines) { const a = pos(k + .001), n = (l.length + 6) / chars * total; k += n; const b = Math.max(a + .5, pos(k)), w = l.split(/\s+/); addSub(l, a, b - a, w.map((_, i) => (b - a) * i / w.length)); }
  commit(); panel(); draw(); toast(`Đã rải ${lines.length} câu phụ đề. Kéo trên dòng thời gian nếu lệch.`);
}
function srt() { const f = s => new Date(Math.round(s * 1000)).toISOString().slice(11, 23).replace('.', ','); download(new Blob([P.texts.filter(x => x.sub).sort((a, b) => a.start - b.start).map((x, i) => `${i + 1}\n${f(x.start)} --> ${f(x.start + x.len)}\n${x.text}\n`).join('\n')], { type: 'text/plain' }), 'phu-de.srt'); }
const wrapLine = s => { // ngắt thành các dòng dài gần bằng nhau
  const w = s.trim().split(/\s+/), size = w.join(' ').length, max = RATIOS[P.ratio][0] > RATIOS[P.ratio][1] ? 44 : 24, k = Math.ceil(size / max), out = []; let c = 0;
  for (const q of w) { const at = Math.min(k - 1, Math.floor((c + q.length / 2) / size * k)); out[at] = out[at] ? out[at] + ' ' + q : q; c += q.length + 1; } return out.filter(Boolean).join('\n'); };

/* ---------- Các bảng ---------- */
const small = () => { const o = at(), m = o && media.get(o.c.m); if (!m) return null; const s = m.thumbs[clamp(Render.srcTime(o, t, m) / m.gap | 0, 0, m.thumbs.length - 1)], c = Media.canvas(140, 140); const k = Math.max(140 / s.width, 140 / s.height); c.getContext('2d').drawImage(s, (140 - s.width * k) / 2, (140 - s.height * k) / 2, s.width * k, s.height * k); return c; };
const rec = extra => { const o = at(), f = P.fx, m = o && media.get(o.c.m), a = {}; for (const k in f.adjust) a[k] = f.adjust[k] / 100; return { match: { lut: f.match.ref && m ? Match.lut(m.stats, f.match.ref) : null, strength: f.match.strength / 100, skin: f.match.skin / 100 }, adjust: a, effects: [], ...extra }; };
const check = (text, get, set) => { const c = el('input', { type: 'checkbox', checked: get() }); c.onchange = () => { set(c.checked); commit(); draw(); }; return el('label', { className: 'check' }, c, text); };
const field = (label, value, set, ph = '') => { const i = el('input', { type: 'text', value, placeholder: ph, maxLength: 80 }); i.oninput = () => set(i.value); return el('label', { className: 'field' }, el('span', { textContent: label }), i); };
const PANELS = {
  dung(p) {
    const tpl = Auto.TEMPLATES.find(x => x.id === auto.tpl), g = el('div', { className: 'tpl' }), md = el('div', { className: 'media' });
    for (const m of media.values()) { const s = m.thumbs[m.thumbs.length >> 1], c = el('canvas', { width: s.width, height: s.height, title: m.name }); c.getContext('2d').drawImage(s, 0, 0); md.append(c); }
    for (const x of Auto.TEMPLATES) g.append(el('button', { type: 'button', className: x.id === auto.tpl ? 'on' : '', onclick: () => { auto.tpl = x.id; auto.title = auto.end = null; panel(); } }, el('b', { textContent: x.name }), el('small', { textContent: x.about })));
    const tg = el('select'); for (const [v, n] of [[0, 'Tự chọn cho vừa'], [15, 'Khoảng 15 giây'], [30, 'Khoảng 30 giây'], [60, 'Khoảng 1 phút'], [180, 'Khoảng 3 phút']]) tg.append(el('option', { value: v, textContent: n, selected: v === auto.target })); tg.onchange = () => auto.target = +tg.value;
    if (style) mimicPanel(p); p.append(h2(`${media.size} clip và ảnh`), md, filePick('Thêm clip hoặc ảnh', 'video/*,image/*', start, 'btn', true)); if (!style) mimicPanel(p); p.append(h2(style ? 'Hoặc dựng theo kiểu có sẵn' : 'Hoặc chọn kiểu có sẵn'), g,
      field('Chữ mở đầu', auto.title ?? tpl.title, v => auto.title = v, 'Để trống nếu không cần'), field('Chữ kết thúc', auto.end ?? tpl.end, v => auto.end = v, 'Để trống nếu không cần'), el('label', { className: 'field' }, el('span', { textContent: 'Độ dài' }), tg));
    const talk = el('input', { type: 'checkbox', checked: auto.talk }); talk.onchange = () => auto.talk = talk.checked; const sb = el('input', { type: 'checkbox', checked: auto.sub }); sb.onchange = () => auto.sub = sb.checked;
    p.append(el('label', { className: 'check' }, talk, 'Giữ lời nói, tự cắt khoảng lặng'), el('label', { className: 'check' }, sb, 'Tự làm phụ đề tiếng Việt'), btn(P.texts.length || hist.length ? 'Tự dựng lại' : 'Tự dựng', build, style ? '' : 'main big'), hint('Web tự chọn đoạn nét và có chuyển động, cắt theo nhịp nhạc, thêm chuyển cảnh, màu và chữ. Dựng lại sẽ thay bản hiện tại, bấm hoàn tác để quay về. Muốn dùng nhạc của bạn thì chọn ở tab Nhạc trước.'),
      h2('Khung hình'), choices(Object.keys(RATIOS).map(k => [k, k]), () => P.ratio, v => P.ratio = v), check('Viền đen kiểu phim', () => P.bars, v => P.bars = v), check('Kết thúc mờ dần', () => P.fade, v => P.fade = v), slider('Giật theo nhịp', () => P.pulse * 100, v => P.pulse = v / 100, { min: 0 }),
      btn('Bắt đầu dự án mới', function () { if (!this.dataset.sure) { this.dataset.sure = 1; this.textContent = 'Bấm lần nữa để xoá dự án này'; return; } pause(); DB.clear('files').catch(() => {}); DB.del('kv', 'project').catch(() => {}); clearTimeout(saveT); location.reload(); }));
  },
  clip(p) {
    const c = target(); if (!c) return; const m = media.get(c.m), i = P.clips.indexOf(c), s = (n, k, min, max, o = {}) => slider(n, () => c[k], v => c[k] = v, { min, max, ...o });
    p.append(h2(`Clip ${i + 1}: ${m.name.slice(0, 28)}`), hint('Kéo hai mép trắng trên dòng thời gian để cắt ngắn hoặc kéo dài.'));
    if (m.kind === 'video') p.append(slider('Tốc độ', () => c.speed, v => c.speed = v, { min: .25, max: 4, step: .05, def: 1, unit: 'x' }), s('Âm lượng', 'vol', 0, 200, { def: 100 }));
    p.append(slider('Phóng to', () => c.zoom, v => c.zoom = v, { min: 0 }), s('Trái / phải', 'x', -100, 100), s('Lên / xuống', 'y', -100, 100), h2('Kiểu khung'), choices([['cover', 'Đầy khung'], ['blur', 'Giữ nguyên, nền mờ'], ['contain', 'Nền đen']], () => c.fit, v => c.fit = v),
      h2('Máy quay chuyển động'), choices([['none', 'Đứng yên'], ['in', 'Tiến vào'], ['out', 'Lùi ra'], ['left', 'Lia trái'], ['right', 'Lia phải']], () => c.move, v => c.move = v));
    const talk = m.kind === 'video' ? Media.speech(m).filter(([a, b]) => b > c.in + .1 && a < c.out - .1) : [];
    if (talk.length > 1) p.append(btn('Cắt khoảng lặng trong clip này', () => { const parts = talk.map(([a, b], k) => ({ ...clone(c), id: Auto.uid(), in: Math.max(a, c.in), out: Math.min(b, c.out), zoom: c.zoom + (k % 2 ? 8 : 0), tr: k ? { id: 'none', d: .4 } : c.tr })); P.clips.splice(i, 1, ...parts); cur = parts[0].id; commit(); panel(); draw(); toast(`Đã cắt thành ${parts.length} đoạn có tiếng nói.`); }));
    if (i) { const h = h2('Chuyển cảnh vào clip này'); h.id = 'trs'; const at2 = (q, s) => { const m = media.get(q.m); return m.thumbs[clamp(s / m.gap | 0, 0, m.thumbs.length - 1)]; }, pv = P.clips[i - 1], [w, h2_] = RATIOS[P.ratio];
      p.append(h); UI.transitions(p, { get: () => c.tr.id, set: v => { c.tr = { id: v, d: Studio.findTransition(v).d || .4 }; relayout(); const o = L.items[i]; t = Math.max(0, o.start - .3); setTimeout(() => { follow(); play(); }, 60); }, a: at2(pv, pv.out - .2), b: at2(c, c.in + .2), w, h: h2_ }); p.append(slider('Thời lượng', () => c.tr.d, v => c.tr.d = v, { min: .1, max: 2, def: .5, unit: 's' }),
      btn('Đổi chuyển cảnh khác cho mỗi chỗ nối', () => { const hop = { co: ['fade', 'none', 'blurfade'], may: ['whip', 'warpin', 'elastic', 'whipup', 'roll'], truot: ['slide', 'cover', 'stack', 'strips', 'slideup'], hinh: ['circle', 'brush', 'paper', 'diamond'], sang: ['leak', 'bloom', 'sweep', 'burn'], nhieu: ['rgb', 'slices', 'glitch', 'pixelate'], bachieu: ['cube', 'page', 'doors', 'cubeup'], phim: ['smoke', 'luma', 'double', 'shutter'] }[Studio.findTransition(c.tr.id)?.cat || 'co']; let z = 0; P.clips.forEach((q, k) => { if (!k) return; const v = hop[z++ % hop.length]; q.tr = { id: v, d: Studio.findTransition(v).d || .4 }; }); commit(); panel(); draw(); toast('Đã xoay vòng các kiểu cùng nhóm cho cả video.'); }), btn('Dùng cho mọi chỗ nối', () => { P.clips.forEach((q, k) => { if (k) q.tr = { ...c.tr }; }); commit(); draw(); toast('Đã áp cho mọi chỗ nối.'); })); }
  },
  chu(p) {
    const x = txtSel(), place = (list, len = 3) => { const t0 = Math.min(t, Math.max(0, L.T - .5)), g = list.length > 1 ? Auto.uid() : null, made = list.map(({ at = 0, ...o }) => { const q = Auto.textAt({ ain: 'pop', ...o }, Math.min(t0 + at, Math.max(0, L.T - .4)), 1); q.len = Math.max(.4, Math.min(len - at, L.T - q.start)); q.keep = true; if (g) q.g = g; P.texts.push(q); return q; }); txt = made[made.length > 1 ? made.findIndex(q => q.size === Math.max(...made.map(z => z.size))) : 0].id; cur = null; commit(); seek(Math.min(L.T - .05, t0 + Math.min(1.4, len / 2))); panel(); $('#panel').scrollTop = 0; };
    if (x) {
      const an = (n, k, list) => [h2(n), choices(list, () => x[k], v => { x[k] = v; t = k === 'aout' ? Math.max(x.start, x.start + x.len - 1.6) : x.start; setTimeout(() => { follow(); play(); const end = Math.min(L.T, x.start + x.len) - (k === 'aout' ? 0 : Math.max(0, x.len - 2.4)); const w = () => { if (playing) t >= end - .03 ? pause() : requestAnimationFrame(w); }; requestAnimationFrame(w); }, 60); })];
      const mates = x.g ? P.texts.filter(q => q.g === x.g) : [], all = P.texts.filter(q => q.sub), open = q => { txt = q.id; if (t < q.start || t >= q.start + q.len) seek(q.start + Math.min(.6, q.len / 2)); timeline(); panel(); draw(); };
      const top = [el('div', { className: 'row' }, btn('‹ Xong', () => { txt = null; timeline(); panel(); draw(); }), btn('Xoá', remove), ...(mates.length > 1 ? [btn('Xoá cả cụm', () => { P.texts = P.texts.filter(q => q.g !== x.g); txt = null; commit(); panel(); draw(); })] : []))];
      if (mates.length > 1) { const r = el('div', { className: 'row chips' }); for (const q of mates) r.append(btn(q.text.split('\n')[0].slice(0, 18) || '(trống)', () => open(q), q === x ? 'on' : '')); top.push(hint('Cụm chữ này gồm:'), r); }
      if (x.sub && all.length > 1) top.push(btn('Dùng kiểu này cho mọi phụ đề', () => { const { text, id, start, len, m, s, sl, wt, times, acc, g, ...st } = x; all.forEach(q => Object.assign(q, clone(st))); commit(); draw(); toast('Đã áp cho mọi phụ đề.'); }));
      if (x.hi) top.push(UI.color('Màu từ đang nói', () => x.hi, v => x.hi = v));
      UI.textControls(p, x, { top, motion: () => [slider('Bắt đầu', () => x.start, v => x.start = v, { min: 0, max: Math.max(1, L.T), step: .1, unit: 's' }), slider('Hiện trong', () => x.len, v => x.len = v, { min: .2, max: Math.max(5, L.T), step: .1, def: 3, unit: 's' }), slider('Tốc độ hiện', () => x.ad || 0, v => x.ad = v, { min: 0, max: 3, step: .1, unit: 's' }), hint('Tốc độ hiện để 0 thì web tự chọn.'), ...an('Lúc hiện ra', 'ain', Motion.ins), ...an('Trong lúc hiện', 'loop', Motion.loops), ...an('Lúc biến mất', 'aout', Motion.outs)] });
      return;
    }
    const nav = el('div', { className: 'seg' }); for (const [id, n] of [['mau', 'Tiêu đề'], ['sub', 'Phụ đề'], ['ds', `Đã thêm (${P.texts.filter(q => !q.sub).length})`]]) nav.append(btn(n, () => { chuTab = id; panel(); $('#panel').scrollTop = 0; }, chuTab === id ? 'on' : '')); p.append(nav);
    if (chuTab === 'mau') { const [W, H] = size(720); p.append(btn('Thêm chữ', () => place([{ wrap: 90 }]), 'main'), h2('Mẫu tiêu đề')); UI.titles(p, q => place(Studio.Titles.parts(q, W, H), q.len || 3), W / H); UI.emoji(p, o => place([{ ...o, loop: 'float' }])); return; }
    const subs = P.texts.filter(q => q.sub).sort((a, b) => a.start - b.start), rest = P.texts.filter(q => !q.sub).sort((a, b) => a.start - b.start), go = q => { txt = q.id; cur = null; seek(q.start + Math.min(.6, q.len / 2)); timeline(); panel(); };
    if (chuTab === 'ds') { if (!rest.length) p.append(hint('Chưa có chữ nào. Chọn một mẫu ở mục Tiêu đề.')); for (const q of rest) p.append(el('div', { className: 'item' }, btn(`${fmt(q.start)}  ${q.text.split('\n')[0].slice(0, 30)}`, () => go(q)))); return; }
    p.append(h2('Phụ đề tự động'), choices(SUBS.map(x => [x.id, x.name]), () => subStyle, v => { subStyle = v; for (const q of subs) Object.assign(q, subLook()); }),
      btn(subs.length ? 'Nghe lại từ đầu' : 'Tự nghe và viết phụ đề', captions, 'main'), hint(subs.length ? 'Nghe lại sẽ thay toàn bộ phụ đề đang có.' : 'Dành cho tiếng Việt. Lần đầu tải bộ nghe khoảng 80 MB, sau đó tiếng được xử lý ngay trên máy bạn.'));
    if (subs.length) {
      p.append(h2(`${subs.length} câu phụ đề`));
      for (const q of subs) { const i = el('input', { type: 'text', value: q.text.replace(/\n/g, ' '), ariaLabel: 'Câu lúc ' + fmt(q.start) }); i.onfocus = () => seek(q.start + Math.min(.3, q.len / 2)); i.onchange = () => { q.text = wrapLine(i.value) || ' '; commit(); draw(); }; const x = btn('×', () => { P.texts = P.texts.filter(z => z !== q); commit(); panel(); draw(); }); x.ariaLabel = x.title = 'Xoá câu này'; p.append(el('div', { className: 'item sub' }, btn(fmt(q.start), () => go(q)), i, x)); }
      p.append(el('div', { className: 'row' }, btn('Tải file .srt', srt), btn('Xoá hết phụ đề', () => { P.texts = P.texts.filter(z => !z.sub); commit(); panel(); draw(); })));
    }
    const ta = el('textarea', { placeholder: 'Chào mọi người\nHôm nay mình mở hộp nha', ariaLabel: 'Lời thoại' }); p.append(h2('Đã có sẵn lời thoại?'), hint('Dán vào đây, mỗi dòng một câu. Web rải vào những chỗ có tiếng nói.'), ta, btn('Rải phụ đề', () => subtitles(ta.value)));
  },
  nhac(p) {
    const m = P.music, g = el('div', { className: 'tpl' }); for (const x of Synth.TRACKS) g.append(el('button', { type: 'button', className: m.kind === 'synth' && m.id === x.id ? 'on' : '', onclick: async () => { await setSong('synth', x.id); play(); } }, el('b', { textContent: x.name }), el('small', { textContent: `${x.bpm} nhịp mỗi phút` })));
    p.append(filePick('Chọn nhạc của bạn', 'audio/*,.mp3,.m4a,.wav,.aac,.ogg', async f => { if (!f) return; toast('Đang tìm nhịp của bài…'); await setSong('file', f.name.slice(0, 60), f); if (song) toast(`Bài này khoảng ${Math.round(song.bpm)} nhịp mỗi phút. Bấm Tự dựng để cắt lại theo nhạc.`); }, 'btn main'), h2('Nhạc có sẵn'), g);
    if (song) p.append(slider('Âm lượng nhạc', () => m.vol, v => m.vol = v, { min: 0, def: 55 }), m.kind === 'file' ? slider('Bắt đầu từ', () => m.from, v => { m.from = v; beatGrid(); }, { min: 0, max: Math.max(1, song.buffer.duration - 2), step: .1, unit: 's' }) : '', m.kind === 'file' ? slider('Nhịp mỗi phút', () => m.bpm || song.bpm, v => { m.bpm = v; beatGrid(); }, { min: 60, max: 180, step: .5, def: song.bpm }) : '', check('Nhạc tự nhỏ lại khi có tiếng nói', () => m.duck, v => m.duck = v), btn('Bỏ nhạc', () => setSong(null, null)));
    p.append(slider('Tiếng trong clip', () => P.voice, v => P.voice = v, { min: 0, max: 200, def: 100 }), h2('Tiếng động'), check('Tự thêm tiếng cho chuyển cảnh', () => P.autoSfx, v => P.autoSfx = v), hint('Bấm để chèn tiếng tại vạch trắng.'));
    const r = el('div', { className: 'row chips' }); for (const [id, n] of Synth.SFX) r.append(btn(n, async () => { audio(); P.sfx.push({ id, t: +t.toFixed(2), vol: 70 }); commit(); panel(); const s = ac.createBufferSource(); s.buffer = await Synth.sfx(id); s.connect(ac.destination); s.start(); })); p.append(r);
    P.sfx.forEach((q, i) => p.append(el('div', { className: 'item' }, btn(`${fmt(q.t)}  ${Synth.SFX.find(x => x[0] === q.id)?.[1]}`, () => seek(q.t)), btn('Xoá', () => { P.sfx.splice(i, 1); commit(); panel(); }))));
    p.append(hint('Nhạc có sẵn do web tự tạo nên không dính bản quyền. Nhạc của bạn thì bạn tự lo phần bản quyền khi đăng.'));
  },
  fx(p) {
    const c = target(); p.append(choices([['all', 'Cả video'], ['clip', 'Chỉ clip đang chọn']], () => scope, v => { scope = v; setTimeout(panel); }, 'row')); if (scope === 'clip' && c && cur !== c.id) { cur = c.id; timeline(); }
    UI.effects(p, scope === 'clip' && c ? c.effects : P.fx.effects, small(), rec, true);
  },
  mau(p) {
    const f = P.fx; p.append(h2('Lấy màu theo mẫu'), filePick(refFrames.length ? 'Đổi mẫu khác' : 'Chọn video hoặc ảnh mẫu', 'video/*,image/*', sample, 'btn main'));
    if (refFrames.length > 1) { const g = el('div', { className: 'grid frames' }); g.append(btn('Cả video', () => pick(-1), 'all')); refFrames.forEach((q, i) => { const c = el('canvas', { width: q.width, height: q.height }); c.getContext('2d').drawImage(q, 0, 0); const b = btn('', () => pick(i)); b.ariaLabel = 'Khung hình ' + (i + 1); b.append(c); g.append(b); }); p.append(g); }
    if (f.match.ref) p.append(slider('Độ giống', () => f.match.strength, v => f.match.strength = v, { min: 0, def: 85 }), slider('Giữ màu da', () => f.match.skin, v => f.match.skin = v, { min: 0, def: 65 }), refFrames.length ? el('div', { className: 'row' }, btn('Dò hiệu ứng', () => { const { found } = Detect.run(refFrames); for (const q of found) if (!f.effects.some(e => e.id === q.id)) f.effects.push({ id: q.id, params: defaults(Studio.findEffect(q.id), q.params) }); commit(); draw(); toast(found.length ? 'Đã bật: ' + found.map(q => Studio.findEffect(q.id).name).join(', ') : 'Không thấy hiệu ứng quen thuộc nào.'); }), btn('Xuất phiếu mẫu', () => Detect.sheet(refFrames, Detect.run(refFrames)).toBlob(b => download(b, 'phieu-mau.jpg'), 'image/jpeg', .9))) : '', btn('Bỏ mẫu', () => { f.match.ref = null; refFrames = []; commit(); panel(); draw(); }));
    else p.append(hint('Mỗi clip được chỉnh riêng để cả video cùng một tông màu với mẫu.'));
    p.append(h2('Chỉnh màu cả video')); UI.adjust(p, () => f.adjust);
    const m = media.get(at()?.c.m); UI.presets(p, { small: small(), recipe: rec, stats: m?.stats, applyLook: l => { f.adjust = { ...l.adjust }; f.effects = lookFx(l); if (l.match) f.match.ref = l.match; }, applyMine: d => { f.match = d.match; f.adjust = d.adjust; f.effects = d.effects; refFrames = []; }, current: () => ({ match: f.match, adjust: f.adjust, effects: f.effects, texts: [] }) });
  },
};
function pick(i) { P.fx.match.ref = Match.stats(Detect.trim(i < 0 ? refFrames : [refFrames[i]])); commit(); draw(); }
async function sample(f) { if (!f) return; pause(); toast('Đang đọc mẫu…'); try { if (Media.isPhoto(f)) { const b = await createImageBitmap(f), c = Media.canvas(480, 480 * b.height / b.width); c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); refFrames = [c]; } else refFrames = await Match.frames(f, 11); pick(-1); panel(); } catch (e) { toast(e.message || 'Không mở được mẫu này.'); } }
function panel() {
  UI.stopThumbs(); const p = $('#panel'), y = p.scrollTop, key = tab + (tab === 'chu' ? txt : ''), same = p.dataset.tab === key; p.dataset.tab = key; p.replaceChildren();
  if (busy) p.append(el('p', { id: 'busy', className: 'hint', textContent: busy }), ...(/nghe|khung hình/.test(busy) ? [btn('Dừng', () => { stopAsk = true; })] : [])); else if (!P.clips.length) { if (resumeBtn) p.append(resumeBtn); if (tab === 'dung') mimicPanel(p); else p.append(hint('Chọn clip trước, rồi các công cụ sẽ hiện ở đây.')); $('#empty strong').textContent = style ? 'Giờ chọn clip của bạn' : 'Chọn clip để bắt đầu'; } else PANELS[tab](p);
  p.scrollTop = same ? y : 0; for (const b of $('#tabs').children) b.setAttribute('aria-selected', b.dataset.t === tab); stageText.selection();
}
for (const [id, name] of TABS) { const b = btn(name, () => { tab = id; panel(); }); b.dataset.t = id; b.setAttribute('role', 'tab'); $('#tabs').append(b); }
const stageText = UI.textStage({ texts: () => P.texts.filter(x => t >= x.start && t < x.start + x.len), all: () => P.texts, sel: txtSel, shown: () => tab === 'chu' && !playing && !!txtSel() && t >= txtSel().start && t < txtSel().start + txtSel().len, pick: x => { pause(); txt = x?.id || null; if (x) { tab = 'chu'; cur = null; } timeline(); panel(); } });

/* ---------- Xuất ---------- */
$('#save').onclick = () => { pause(); const s = L.T; $('#info').textContent = `Video dài ${fmt(s)}. Giữ trang này mở trong lúc xuất.` + (s > 600 ? ' Video trên 10 phút cần nhiều bộ nhớ, nên xuất 720p.' : ''); $('#dlg').returnValue = ''; $('#dlg').showModal(); };
let lastUrl = null;
$('#dlg').onclose = async () => {
  if ($('#dlg').returnValue !== 'ok') return; const [W, H] = size(+$('#dim').value), ctl = new AbortController(), d = $('#run'), acts = $('#runa'), v = $('#done');
  $('#runt').textContent = 'Đang xuất'; v.hidden = true; $('#prog').hidden = false; $('#prog').value = 0; $('#runm').textContent = ''; acts.replaceChildren(btn('Huỷ', () => ctl.abort())); d.oncancel = e => { e.preventDefault(); ctl.abort(); }; d.showModal(); pool.forEach(s => { s.v.pause(); s.id = null; });
  try {
    const r = await Studio.Export.run({ P: clone(P), media, music: song, W, H, fps: +$('#fps').value, signal: ctl.signal, onProgress: (p, m) => { $('#prog').value = p; $('#runm').textContent = `${Math.round(p * 100)}%  ${m}`; } });
    const name = `kha-studio-${new Date().toLocaleDateString('sv')}.mp4`, file = new File([r.blob], name, { type: 'video/mp4' }); if (lastUrl) URL.revokeObjectURL(lastUrl); lastUrl = URL.createObjectURL(r.blob);
    $('#runt').textContent = 'Video đã xong'; $('#prog').hidden = true; v.src = lastUrl; v.hidden = false; $('#runm').textContent = `${W}×${H}, ${fmt(r.seconds)}, ${(r.blob.size / 1e6).toFixed(1)} MB.` + (r.codec !== 'avc' || (r.audio && r.audio !== 'aac') ? ' Trình duyệt này không xuất được chuẩn phổ biến nhất nên vài app có thể không mở được. Hãy thử Chrome hoặc Edge.' : '');
    acts.replaceChildren(btn('Đóng', () => { v.pause(); d.close(); }), ...(coarse && navigator.canShare?.({ files: [file] }) ? [btn('Chia sẻ', () => navigator.share({ files: [file] }).catch(() => {}))] : []), btn('Lưu về máy', () => download(r.blob, name), 'main'));
  } catch (e) { d.close(); if (e.name === 'AbortError') toast('Đã huỷ xuất.'); else { console.error(e); toast('Xuất lỗi: ' + e.message); } }
  draw();
};

/* ---------- Phím tắt, kéo thả, mở lại dự án ---------- */
addEventListener('keydown', e => {
  if (/TEXTAREA|SELECT/.test(e.target.tagName) || e.target.type === 'text' || !P.clips.length || document.querySelector('dialog[open]')) return; const k = e.key.toLowerCase();
  if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); e.shiftKey ? step(redo, hist) : step(hist, redo); }
  else if (k === ' ' && !e.target.closest('button,label,a')) { e.preventDefault(); playing ? pause() : play(); } else if (k === 's' && !e.ctrlKey && !e.metaKey) split(); else if (k === 'delete' || k === 'backspace') remove();
  else if ((k === 'arrowleft' || k === 'arrowright') && e.target.type !== 'range') { e.preventDefault(); pause(); seek(t + (k === 'arrowleft' ? -1 : 1) * (e.shiftKey ? 1 : 1 / 30)); }
});
const stage = $('#stage'); addEventListener('dragover', e => { e.preventDefault(); stage.classList.add('drop'); }); addEventListener('dragleave', e => { if (!e.relatedTarget) stage.classList.remove('drop'); });
addEventListener('drop', e => { e.preventDefault(); stage.classList.remove('drop'); const f = [...e.dataTransfer.files], a = f.filter(x => /^audio\//.test(x.type)), v = f.filter(x => /^(video|image)\//.test(x.type)); if (v.length) start(v); else if (a[0] && P.clips.length) setSong('file', a[0].name.slice(0, 60), a[0]); });
new ResizeObserver(() => { draw(); if (P.clips.length) { timeline(); follow(); } }).observe(stage); Studio.onRestore = draw;
async function resume() {
  const s = await DB.get('kv', 'project').catch(() => null); if (!s?.P?.clips?.length || P.clips.length) return;
  const b = btn(`Mở lại dự án dở (${s.P.clips.length} cảnh)`, async () => {
    b.disabled = true; const files = []; for (const id of s.order) { const f = await DB.get('files', id); if (f) files.push({ id, file: f }); } await addFiles(files, true);
    P = { ...blank(), ...s.P }; P.clips = P.clips.filter(c => media.has(c.m)); if (!P.clips.length) { P = blank(); panel(); return toast('Clip của dự án cũ không còn trên máy.'); } await loadSong(); relayout(); sig = signature(); last = JSON.stringify(P); show(); timeline(); panel(); draw();
  }, style ? '' : 'main'); resumeBtn = b; panel();
}
show(); icon(); panel(); resume();
})();
