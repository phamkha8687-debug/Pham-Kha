/* Trang dựng video: trạng thái, phát thử, dòng thời gian, các bảng công cụ */
(() => {
const { UI, Media, Render, Auto, Motion, Synth, Match, Detect, Text, Fuse, Sound, See } = Studio, { $, el, clone, clamp, toast, btn, h2, hint, slider, filePick, choices, lookFx, defaults, download } = UI;
const TABS = [['dung', 'Tự dựng', 'star'], ['clip', 'Clip', 'film'], ['chu', 'Chữ', 'type'], ['chen', 'Chèn', 'layers'], ['nhac', 'Nhạc', 'music'], ['fx', 'Hiệu ứng', 'wand'], ['mau', 'Màu', 'drop']];
const RATIOS = { '9:16': [9, 16], '16:9': [16, 9], '1:1': [1, 1], '4:5': [4, 5] };
const blank = () => ({ v: 1, ratio: '9:16', clips: [], texts: [], sfx: [], overs: [], fxr: [], masks: [], lay: [], marks: [], loud: true, autoSfx: true, voice: 100, pulse: 0, beat: null, bars: false, fade: true, music: { kind: null, id: null, vol: 55, from: 0, duck: true }, fx: { match: { ref: null, strength: 85, skin: 65 }, adjust: {}, effects: [], hsl: {}, tone: { cs: '#1d4e6b', cm: '#8a8a8a', ch: '#ffb36b', ks: 0, km: 0, kh: 0 }, curve: {}, pro: null, cube: null } });
const auto = { tpl: 'vlog', title: null, end: null, target: 0, talk: true, sub: false };

let P = blank(), L = Render.layout(P), tab = 'dung', cur = null, txt = null, t = 0, playing = false, pps = 60, nhacTab = 'nhac', busy = '', scope = 'all', refFrames = [], song = null, resumeBtn = null, other = null; // other: lớp chèn (o), hiệu ứng theo đoạn (f) hoặc tiếng (s) đang chọn
let hist = [], redo = [], last = JSON.stringify(P); const media = new Map();
const POOLS = { o: 'overs', f: 'fxr', s: 'sfx', h: 'masks' }, oSel = k => other && (!k || other.k === k) ? P[POOLS[other.k]].find(x => x.id === other.id) : null, choose = (k, id) => { other = k ? { k, id } : null; if (k) cur = txt = null; };
const clipOf = id => P.clips.find(c => c.id === id), sel = () => clipOf(cur), txtSel = () => P.texts.find(x => x.id === txt), fmt = s => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;

/* ---------- Lưu dự án vào trình duyệt ---------- */
const DB = (() => {
  let p; const open = () => p ||= new Promise((ok, no) => { const r = indexedDB.open('kha-studio', 1); r.onupgradeneeded = () => { r.result.createObjectStore('files'); r.result.createObjectStore('kv'); }; r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  const run = async (s, mode, f) => { const db = await open(); return new Promise((ok, no) => { const x = db.transaction(s, mode), r = f(x.objectStore(s)); x.oncomplete = () => ok(r?.result); x.onerror = x.onabort = () => no(x.error); }); };
  return { put: (s, k, v) => run(s, 'readwrite', o => o.put(v, k)), get: (s, k) => run(s, 'readonly', o => o.get(k)), del: (s, k) => run(s, 'readwrite', o => o.delete(k)), clear: s => run(s, 'readwrite', o => o.clear()), keys: s => run(s, 'readonly', o => o.getAllKeys()) };
})();
let saveT, warned = false; const saveSoon = () => { clearTimeout(saveT); saveT = setTimeout(() => DB.put('kv', 'project', { P, order: [...media.keys()], at: Date.now() }).catch(() => {}), 700); };
const keep = (id, file) => DB.put('files', id, file).catch(() => { if (!warned) { warned = true; toast('Máy không đủ chỗ để lưu tạm dự án. Đừng tải lại trang trước khi xuất.'); } });

/* ---------- Lịch sử ---------- */
function relayout() { L = Render.layout(P); t = clamp(t, 0, Math.max(0, L.T - .001)); }
/* Phụ đề bám theo clip gốc: cắt, dời, đổi tốc độ clip thì phụ đề đi theo */
let sig = ''; const signature = () => JSON.stringify(L.items.map(o => [o.start, o.c.m, o.c.in, o.c.out, o.c.speed, o.c.ramp]));
function anchor(x) { const near = L.items.filter(o => x.start >= o.start - .001 && x.start < o.end), o = near.find(o => o.c.m === x.m) || near.pop(); if (!o) return; const s = Render.srcOf(o, x.start), sl = Render.srcOf(o, x.start + x.len) - s; if (x.m !== o.c.m || !(Math.abs(s - x.s) < .002)) { x.m = o.c.m; x.s = s; } if (!(Math.abs(sl - x.sl) < .002)) x.sl = sl; }
function follows() {
  const now = signature(); if (now === sig) { P.texts.forEach(x => x.sub && anchor(x)); return; } sig = now;
  P.texts = P.texts.filter(x => { if (!x.sub || !x.m) return true; const o = L.items.find(o => o.c.m === x.m && x.s >= o.c.in - .06 && x.s < o.c.out - .05); if (!o) return false; const s0 = Render.outOf(o, x.s); x.start = Math.max(o.start, s0); x.len = Math.max(.2, Math.min(Render.outOf(o, x.s + x.sl) - s0, L.items[o.i + 1]?.c.m === x.m && Math.abs(L.items[o.i + 1].c.in - o.c.out) < .05 ? 1e9 : o.end - x.start)); if (x.wt) x.times = x.wt.map(q => Render.outOf(o, x.s + q) - s0); return true; });
  if (txt && !txtSel()) txt = null;
}
function tidy() { P.masks ||= []; Pro.spans(); if (other && !oSel()) other = null; for (const k of ['overs', 'fxr']) P[k] = P[k].filter(x => x.start < L.T - .05); }
function commit() { relayout(); follows(); tidy(); const now = JSON.stringify(P); if (now !== last) { hist.push(last); if (hist.length > 60) hist.shift(); redo = []; last = now; saveSoon(); } timeline(); }
async function step(a, b) { if (!a.length) return; pause(); b.push(last); last = a.pop(); const m0 = JSON.stringify([P.music.kind, P.music.id]); P = JSON.parse(last); if (!sel()) cur = null; if (other && !oSel()) other = null; if (!txtSel()) txt = null; if (JSON.stringify([P.music.kind, P.music.id]) !== m0) await loadSong(); relayout(); sig = signature(); saveSoon(); timeline(); panel(); draw(); }
Object.assign(UI.hooks, { draw, commit, panel });

/* ---------- Hình ---------- */
const coarse = matchMedia('(pointer:coarse)').matches;
function size(short) { const [a, b] = RATIOS[P.ratio], k = short / Math.min(a, b); return [Math.round(a * k / 2) * 2, Math.round(b * k / 2) * 2]; }
/* Ba thẻ video dùng xoay vòng: clip đang chạy, clip chồng khi chuyển cảnh, clip kế tiếp nạp sẵn. */
let ac = null; const pool = [];
function audio() { if (!ac) { ac = new (window.AudioContext || webkitAudioContext)(); Sound.prepare(ac).then(ok => { if (ok) pool.forEach(s => { s.vk = null; }); }); } if (ac.state === 'suspended') ac.resume(); return ac; }
function slot() { const v = el('video', { playsInline: true, preload: 'auto', muted: false }); const s = { v, id: null, m: null, gain: null }; v.preservesPitch = false; v.addEventListener('seeked', () => { if (!playing) draw(); }); v.addEventListener('loadeddata', () => { if (!playing) draw(); }); pool.push(s); return s; }
function wire(s) { if (!s.gain && ac) { try { s.gain = ac.createGain(); s.src = ac.createMediaElementSource(s.v); s.src.connect(s.gain); s.vk = ''; s.gain.connect(ac.destination); } catch (e) { console.warn(e); } } }
function voicing(s, c) { const k = Sound.key(c); if (!s.gain || s.vk === k) return; s.vk = k; s.src.disconnect(); s.vx?.out.disconnect(); s.vx = Sound.chain(ac, c); if (s.vx) { s.src.connect(s.vx.in); s.vx.out.connect(s.gain); } else s.src.connect(s.gain); }
function assign() {
  const act = Render.active(L, t), want = L.items.length ? [...act, ...L.items.filter(o => o.start > t && o.start < t + 3).slice(0, 3 - act.length)] : [];
  const near = (L.overs || []).filter(o => o.end > t && o.start < t + 2); want.push(...near); act.push(...near.filter(o => t >= o.start)); const vids = want.filter(o => media.get(o.c.m)?.kind === 'video'), cap = 3 + Math.min(3, near.length), all = [...L.items, ...(L.overs || [])];
  for (const s of pool) if (s.id && !vids.some(o => o.c.id === s.id)) { s.id = null; s.v.pause(); }
  for (const o of vids) {
    if (pool.some(s => s.id === o.c.id)) continue; const m = media.get(o.c.m), s = pool.find(s => !s.id && s.m === m.id) || pool.find(s => !s.id) || (pool.length < cap ? slot() : null); if (!s) continue;
    s.id = o.c.id; if (s.m !== m.id) { s.m = m.id; s.v.src = m.proxy || m.url; } s.v.currentTime = Render.srcTime(o, Math.max(t, o.start), m); wire(s);
  }
  for (const s of pool) { const o = s.id && all.find(o => o.c.id === s.id); if (!o) continue; voicing(s, o.c); const on = act.includes(o), m = media.get(o.c.m);
    const to = Render.srcTime(o, Math.max(t, o.start), m), off = Math.abs(s.v.currentTime - to);
    if (playing && on) { s.v.playbackRate = clamp(Render.rate(o, t) * fast, .1, 8); if (off > (o.c.ramp ? .4 : .25) * fast && !s.v.seeking) s.v.currentTime = to; if (s.v.paused) s.v.play().catch(() => {}); if (s.gain) s.gain.gain.value = hush || fast > 1 ? 0 : Render.clipGain(P, o, o.ov ? null : L.items[o.i + 1], t); }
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
/* Độ nét xem thử: tự hạ khi máy vẽ không kịp, đứng hình thì luôn vẽ nét */
let quality = 'auto', level = 0, slow = 0, lastFrame = 0; const LV = [1, .75, .56, .42], top = () => coarse ? 480 : 640;
function pace() { const n = performance.now(), d = n - lastFrame; lastFrame = n; if (d > 400) { slow = 0; return; } slow = slow * .85 + d * .15; if (quality === 'auto') { if (slow > 45 && level < 3) { level++; slow = 25; } else if (slow < 18.5 && level > 0 && Math.random() < .004) level--; } }
function paint() { if (playing) pace(); const [W, H] = size(quality === 'nhe' ? 270 : Math.round(top() * (playing && quality === 'auto' ? LV[level] : quality === 'net' ? 1.35 : 1))); Render.draw(P, L, t, $('#view'), W, H, media, frame); Plus.painted(); stageText.selection(); $('#clock').textContent = `${fmt(t)} / ${fmt(L.T)}`; }
function fit() { const st = $('#stage'), [a, b] = RATIOS[P.ratio], pad = innerWidth < 820 ? 16 : 40, k = Math.min((st.clientWidth - pad) / a, (st.clientHeight - pad) / b); $('#wrap').style.width = a * k + 'px'; $('#wrap').style.height = b * k + 'px'; }

/* ---------- Phát thử ---------- */
let base = 0, nodes = [], curve = null, stalled = false, fast = 1, back = 0; // fast: phát nhanh 2x, 4x (tắt tiếng). back: đang tua ngược
function sound(on) {
  for (const n of nodes) try { n.stop(); } catch { } nodes = []; if (!on || hush || fast > 1) return; const now = ac.currentTime;
  if (song && P.music.vol) { const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = song.buffer; s.loop = true; s.connect(g); const vx = Sound.chain(ac, P.music); if (vx) { g.connect(vx.in); vx.out.connect(ac.destination); } else g.connect(ac.destination); g.gain.value = 0; s.start(now, (P.music.from + t) % song.buffer.duration); s.g = g; nodes.push(s); }
  for (const q of Render.sounds(P, L)) if (q.t >= t - .02) Promise.resolve(Synth.sfx(q.fx)).then(b => { if (!playing || !b) return; const at = base + q.t; if (at < ac.currentTime - .05) return; const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = b; g.gain.value = q.vol / 100; s.connect(g); g.connect(ac.destination); s.start(Math.max(at, ac.currentTime)); nodes.push(s); });
}
let hush = false; // đang thu âm: không phát tiếng ra loa
async function play(k = 1) {
  if (!P.clips.length) return; back = 0; fast = k > 1 ? k : 1; if (t >= L.T - .05) t = 0; audio(); pool.forEach(wire); const act = assign();
  for (const s of pool) if (s.id && !act.some(o => o.c.id === s.id)) s.v.play().then(() => s.v.pause()).catch(() => {}); // xin quyền phát cho clip kế tiếp ngay trong lần bấm này
  await Promise.all(P.texts.map(Text.load)); curve = Render.musicCurve(P, L, media); playing = true; stalled = false; base = ac.currentTime - t / fast; sound(true); icon(); stageText.selection(); requestAnimationFrame(loop);
}
function pause() { back = 0; if (!playing) return; if (mic?.state === 'recording') return mic.stop(); playing = false; sound(false); pool.forEach(s => s.v.pause()); icon(); draw(); }
function loop() {
  if (!playing) return; const act = assign(), wait = act.some(o => { const s = pool.find(s => s.id === o.c.id); return s && s.v.readyState < 2; });
  if (wait) { if (!stalled) { stalled = true; sound(false); } base = ac.currentTime - t / fast; }
  else { if (stalled) { stalled = false; base = ac.currentTime - t / fast; sound(true); } t = (ac.currentTime - base) * fast; }
  if (t >= L.T) { t = Math.max(0, L.T - .01); pause(); follow(); return; }
  const m = nodes.find(n => n.g); if (m) m.g.gain.value = curve[Math.min(curve.length - 1, t * 10 | 0)];
  try { paint(); } catch (e) { console.error(e); pause(); } follow(); requestAnimationFrame(loop);
}
/* L: phát, bấm thêm để phát 2x rồi 4x. J: tua ngược 1x, 2x, 4x. K: dừng */
function forward() { if (!playing) return play(1); const k = Math.min(4, fast * 2); if (k === fast) return; pause(); play(k); toast(`Phát nhanh ${k}x, tạm tắt tiếng`); }
function rewind() { const k = back ? Math.min(4, back * 2) : 1; pause(); back = k; if (k > 1) return toast(`Tua ngược ${k}x`); let last = performance.now(); const go = now => { if (!back) return; t = Math.max(0, t - (now - last) / 1000 * back); last = now; follow(); draw(); if (t <= 0) back = 0; else requestAnimationFrame(go); }; requestAnimationFrame(go); }
addEventListener('pointerdown', () => { back = 0; }, true); // chạm vào đâu cũng dừng tua ngược
const seek = x => { t = clamp(x, 0, Math.max(0, L.T - .001)); follow(); draw(); };
addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

/* ---------- Dòng thời gian ---------- */
const tl = $('#tl'), track = $('#track'); let auto_ = false;
function follow() { auto_ = true; tl.scrollLeft = t * pps; }
tl.addEventListener('scroll', () => { if (playing) return; if (auto_ && Math.abs(tl.scrollLeft - t * pps) < 2) { auto_ = false; return; } auto_ = false; back = 0; t = clamp(tl.scrollLeft / pps, 0, Math.max(0, L.T - .001)); draw(); });
tl.addEventListener('wheel', e => { pause(); if (e.ctrlKey) { e.preventDefault(); zoom(e.deltaY < 0 ? 1.15 : .87); } else if (!e.shiftKey && Math.abs(e.deltaY) > Math.abs(e.deltaX)) { e.preventDefault(); tl.scrollLeft += e.deltaY; } }, { passive: false });
const zoom = k => { pps = clamp(pps * k, 8, 260); timeline(); follow(); };
function timeline() {
  if (!P.clips.length) return; track.style.width = L.T * pps + 'px'; const kids = [];
  const gap = [.5, 1, 2, 5, 10, 30, 60].find(g => g * pps > 58) || 60; for (let s = 0; s <= L.T; s += gap) { const k = el('span', { className: 'tick', textContent: gap < 1 ? s.toFixed(1) : `${s / 60 | 0}:${String(s % 60).padStart(2, '0')}` }); k.style.left = s * pps + 'px'; kids.push(k); }
  for (const o of L.items) {
    const m = media.get(o.c.m), w = Math.max(6, o.len * pps - 2), n = el('div', { className: 'ck' + (o.c.id === cur ? ' on' : '') }); n.style.left = o.start * pps + 'px'; n.style.width = w + 'px'; n.dataset.id = o.c.id;
    const h = 62, cw = Math.min(2400, Math.round(w)), c = el('canvas', { width: cw, height: h }), x = c.getContext('2d'); c.style.width = '100%';
    if (m) { const tw = h * m.thumbs[0].width / m.thumbs[0].height; for (let p = 0; p < cw; p += tw) { const st = o.c.in + (p + tw / 2) / cw * (o.c.out - o.c.in); x.drawImage(m.thumbs[clamp(st / m.gap | 0, 0, m.thumbs.length - 1)], p, 0, tw, h); } if (m.loud && o.c.vol) { x.fillStyle = '#0009'; x.fillRect(0, h - 20, cw, 20); wave(x, cw, h, 19, m.loud, Media.RATE, p => Render.srcOf(o, o.start + p * o.len), o.c.vol / 100 * P.voice / 100, '#8fe0b4', p => Math.min(1, p * o.len / Math.max(.015, o.c.fi || 0), (1 - p) * o.len / Math.max(.015, o.c.fo || 0))); } }
    n.append(c); if (w > 44) n.append(el('small', { textContent: o.len.toFixed(1) + 's' + (o.c.speed !== 1 ? ` · ${o.c.speed}x` : '') }));
    if (o.c.id === cur) n.append(handle('l', o.c), handle('r', o.c)); kids.push(n);
    if (o.i && o.c.id !== cur && L.items[o.i - 1].c.id !== cur) { const j = btn(o.c.tr.id === 'none' ? '+' : '◆', () => { pause(); cur = o.c.id; txt = null; tab = 'clip'; seek(o.start + o.tr / 2); timeline(); panel(); $('#trs')?.scrollIntoView(); }, 'tj' + (o.c.tr.id === 'none' ? '' : ' set')); j.title = j.ariaLabel = 'Chuyển cảnh: ' + (Studio.findTransition(o.c.tr.id)?.name || ''); j.style.left = (o.start + o.tr / 2) * pps + 'px'; kids.push(j); }
  }
  let top = innerWidth < 820 ? 71 : 93; const lanes = (list, max, len, make) => { const ends = []; for (const s of [...list].sort((a, b) => a.start - b.start)) { let r = ends.findIndex(e => e <= s.start + .01); if (r < 0) r = ends.length < max ? ends.length : max - 1; const l = len(s); ends[r] = s.start + l; make(s, r, l); } top += ends.length * 27; };
  const bar = (k, s, r, l, text) => { const n = el('div', { className: `bk ${k}` + (other?.id === s.id ? ' on' : ''), textContent: text }); n.style.left = s.start * pps + 'px'; n.style.width = Math.max(12, l * pps - 2) + 'px'; n.style.top = top + r * 27 + 'px'; n.dataset.k = k; n.dataset.id = s.id; if (other?.id === s.id) slide(n, k, s, l); kids.push(n); };
  lanes(P.overs, 2, s => Math.min((s.out - s.in) / s.speed, L.T - s.start), (s, r, l) => bar('o', s, r, l, media.get(s.m)?.name || 'Lớp chèn')); lanes(P.fxr, 2, s => s.len, (s, r, l) => bar('f', s, r, l, Studio.findEffect(s.fx)?.name || '')); lanes(P.masks.filter(s => s.len > 0), 2, s => s.len, (s, r, l) => bar('h', s, r, l, s.face ? 'Che mặt' : 'Vùng che'));
  const rows = []; for (const s of [...P.texts].sort((a, b) => a.start - b.start)) { let r = rows.findIndex(e => e <= s.start + .01); if (r < 0) r = rows.length < 2 ? rows.length : 1; rows[r] = s.start + s.len; const n = el('div', { className: 'tk' + (s.id === txt ? ' on' : ''), textContent: s.text.split('\n')[0] || '(trống)' }); n.style.left = s.start * pps + 'px'; n.style.width = Math.max(14, s.len * pps - 2) + 'px'; n.style.top = top + r * 27 + 'px'; n.dataset.tx = s.id; if (s.id === txt) n.append(handle('l', s, true), handle('r', s, true)); kids.push(n); }
  top += rows.length * 27; { const own = P.sfx.map(q => { q.start = q.t; return q; }); lanes(own, 2, s => s.len || .5, (s, r, l) => bar('s', s, r, l, sfxName(s))); P.sfx.forEach(q => { delete q.start; }); }
  const auto1 = Render.sounds(P, L).slice(P.sfx.filter(s => s.t < L.T).length); for (const q of auto1) { const n = el('i', { className: 'sk' }); n.style.left = q.t * pps + 'px'; n.style.top = top + 1 + 'px'; kids.push(n); } if (auto1.length) top += 13; $('#track').style.height = tl.style.height = $('#head').style.height = Math.max(innerWidth < 820 ? 132 : 158, top + 30) + 'px';
  for (const s of P.marks || []) { const n = btn('', () => { pause(); seek(s); }, 'mark'); n.ariaLabel = n.title = 'Điểm đánh dấu ' + fmt(s); n.style.left = s * pps + 'px'; kids.push(n); }
  const mk = el('div', { className: 'mk' }); if (song) { const w = Math.min(4000, Math.max(90, Math.round(L.T * pps))), c = el('canvas', { width: w, height: 26 }); song.wave ||= peaks(song.buffer); wave(c.getContext('2d'), w, 26, 24, song.wave, 20, p => (P.music.from + p * L.T) % song.buffer.duration, P.music.vol / 70, '#ffffff40'); mk.append(c); } mk.append(el('span', { textContent: song ? '♪ ' + song.name : '+ Thêm nhạc' })); mk.style.left = 0; mk.style.width = Math.max(90, L.T * pps - 2) + 'px'; mk.onclick = () => { tab = 'nhac'; panel(); };
  if (song && P.beat) { const b = 60 / P.beat.bpm, every = b * pps > 7 ? 1 : 4; for (let s = P.beat.first, i = 0; s < L.T && i < 900; s += b * every, i++) { const n = el('i'); n.style.left = s * pps + 'px'; mk.append(n); } } kids.push(mk);
  track.replaceChildren(...kids); $('#undo').disabled = !hist.length; $('#redo').disabled = !redo.length;
}
/* Vẽ sóng âm. at(0..1) cho biết giây nào của nguồn, gain là độ lớn, env là to dần nhỏ dần */
function wave(x, w, base, tall, loud, rate, at, gain, color, env) { x.fillStyle = color; for (let p = 0; p < w; p += 2) { const a = at(p / w) * rate, b = at(Math.min(1, (p + 2) / w)) * rate; let v = 0; for (let i = Math.floor(Math.min(a, b)); i <= Math.max(a, b); i++) v = Math.max(v, loud[i] || 0); const h = Math.min(1, Math.sqrt(v) * 1.35 * Math.sqrt(gain) * (env ? env(p / w) : 1)) * tall; x.fillRect(p, base - h, 1.5, h); } }
function peaks(b) { const d = b.getChannelData(0), S = b.sampleRate / 20 | 0, o = new Float32Array(Math.ceil(d.length / S)); for (let i = 0; i < o.length; i++) { let s = 0, n = 0; for (let j = i * S; j < Math.min(d.length, (i + 1) * S); j += 9) { s += d[j] * d[j]; n++; } o[i] = Math.sqrt(s / Math.max(1, n)); } return o; }
/* Hút vào mép clip, vạch trắng, nhịp nhạc, điểm đánh dấu. Giữ Alt để tắt */
const snapEl = $('#snap'); let snapped = null; function snap(e, v, self, len) { snapped = null; if (e.altKey) return v; const to = [0, L.T, t, ...(P.marks || [])]; for (const o of L.items) to.push(o.start, o.end); for (const k of ['overs', 'fxr', 'masks', 'texts']) for (const q of P[k] || []) if (q !== self) to.push(q.start, q.start + (q.len || (q.out - q.in) / (q.speed || 1))); if (P.beat && pps * 60 / P.beat.bpm > 30) for (let s = P.beat.first; s < L.T; s += 60 / P.beat.bpm) to.push(s); let best = 8 / pps, r = v; for (const q of to) for (const d of len ? [0, len] : [0]) { const g = Math.abs(q - v - d); if (g < best) { best = g; r = q - d; snapped = q; } } const g = snapEl; g.hidden = snapped == null; if (snapped != null) g.style.left = snapped * pps + 'px'; if (!g.isConnected || g.parentNode !== track) track.append(g); return r; }
const unsnap = () => { snapEl.hidden = true; };
/* Kéo mép để cắt ngắn, kéo dài */
function handle(side, o, isText) {
  const h = el('i', { className: 'hd ' + side });
  h.onpointerdown = e => {
    e.stopPropagation(); e.preventDefault(); pause(); const x0 = e.clientX, a = { ...o }, m = !isText && media.get(o.m), sp = o.speed || 1, box = h.parentNode, left0 = parseFloat(box.style.left), w0 = parseFloat(box.style.width);
    const move = e => { const d = (e.clientX - x0) / pps;
      if (isText) { if (side === 'l') { const s = clamp(snap(e, a.start + d, o), 0, a.start + a.len - .2); o.len = a.len + a.start - s; o.start = s; } else o.len = clamp(snap(e, a.start + a.len + d, o) - a.start, .2, 600); box.style.left = o.start * pps + 'px'; box.style.width = o.len * pps - 2 + 'px'; }
      else { if (side === 'l') o.in = clamp(a.in + d * sp, 0, a.out - .2 * sp); else o.out = clamp(a.out + d * sp, a.in + .2 * sp, m.dur); const w = (o.out - o.in) / sp * pps - 2; box.style.width = w + 'px'; if (side === 'l') box.style.left = left0 + w0 - w + 'px'; relayout(); const it = L.items.find(q => q.c === o); t = side === 'l' ? it.start : it.end - .02; }
      draw(); };
    const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); unsnap(); commit(); follow(); panel(); draw(); };
    addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
  }; return h;
}
/* Thanh của lớp chèn, hiệu ứng, tiếng: kéo giữa để dời, kéo mép để đổi độ dài */
function slide(n, k, s, l) {
  const key = k === 's' ? 't' : 'start', edge = k === 's' ? [] : ['l', 'r'], m = k === 'o' ? media.get(s.m) : null;
  const run = (e, side) => { e.stopPropagation(); e.preventDefault(); pause(); if (s.track?.live) return toast('Vùng che mặt tự đi theo clip nên không kéo được. Xoá nó nếu không cần.'); const x0 = e.clientX, a = { ...s }, sp = s.speed || 1, still = m?.kind === 'photo';
    const move = e => { const d = (e.clientX - x0) / pps; if (!side) s[key] = clamp(snap(e, a[key] + d, s, k === 's' ? 0 : l), 0, Math.max(0, L.T - .1)); else if (k === 'f' || k === 'h') { if (side === 'l') { s.start = clamp(a.start + d, 0, a.start + a.len - .1); s.len = a.len + a.start - s.start; } else s.len = clamp(a.len + d, .1, 600); } else if (side === 'l') { const q = clamp(d * sp, still ? -a.start : Math.max(-a.in, -a.start * sp), a.out - a.in - .1); if (still) s.out = a.out - q; else s.in = a.in + q; s.start = a.start + q / sp; } else s.out = clamp(a.out + d * sp, a.in + .1, still ? 600 : m.dur);
      n.style.left = s[key] * pps + 'px'; if (side) n.style.width = (k === 'f' || k === 'h' ? s.len : (s.out - s.in) / sp) * pps - 2 + 'px'; draw(); };
    const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); unsnap(); if (k === 's') s.t = +s.t.toFixed(3); commit(); panel(); draw(); }; addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up); };
  n.style.touchAction = 'none'; n.onpointerdown = e => run(e, ''); for (const q of edge) n.append(el('i', { className: 'hd ' + q, onpointerdown: e => run(e, q) }));
}
tl.addEventListener('pointerdown', e => {
  if (e.target.closest('.hd,button')) return; const bk = e.target.closest('.bk'); pause(); const ck = e.target.closest('.ck'), tk = e.target.closest('.tk'), x0 = e.clientX, s0 = tl.scrollLeft, mouse = e.pointerType === 'mouse'; let moved = false, to = null;
  const s = tk && tk.dataset.tx === txt ? txtSel() : null, mates = s?.g ? P.texts.filter(x => x !== s && x.g === s.g).map(x => [x, x.start - s.start]) : [], st0 = s?.start, c = mouse && ck ? clipOf(ck.dataset.id) : null; if (s) { e.preventDefault(); tl.style.overflowX = 'hidden'; }
  const move = e => { const d = e.clientX - x0; if (Math.abs(d) > 5) moved = true; if (!moved) return;
    if (s) { s.start = clamp(snap(e, st0 + d / pps, s, s.len), 0, Math.max(0, L.T - .2)); for (const [x, k] of mates) x.start = clamp(s.start + k, 0, Math.max(0, L.T - .2)); tk.style.left = s.start * pps + 'px'; draw(); }
    else if (c && c.id === cur) { ck.style.transform = `translateX(${d}px)`; ck.style.zIndex = 9; const mid = (e.clientX - track.getBoundingClientRect().left) / pps; to = L.items.filter(o => o.c !== c && (o.start + o.end) / 2 < mid).length; }
    else if (mouse) tl.scrollLeft = s0 - d; };
  const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', cancel); tl.style.overflowX = ''; unsnap();
    if (!moved) { if (bk) { choose(bk.dataset.k, bk.dataset.id); tab = { o: 'chen', h: 'chen', f: 'fx', s: 'nhac' }[bk.dataset.k]; if (bk.dataset.k === 'f') scope = 'doan'; if (bk.dataset.k === 's') nhacTab = oSel()?.voice ? 'thu' : 'tieng'; const q = oSel(), a = q.t ?? q.start; if (t < a || t > a + (q.len || (q.out - q.in) / (q.speed || 1) || .3)) seek(a + .05); timeline(); panel(); draw(); return; } other = null; if (ck) { cur = ck.dataset.id; txt = null; tab = tab === 'fx' ? 'fx' : 'clip'; } else if (tk) { txt = tk.dataset.tx; cur = null; tab = 'chu'; const q = txtSel(); if (t < q.start || t > q.start + q.len) seek(q.start + Math.min(.6, q.len / 2)); } else if (!e.target.closest('.mk')) cur = txt = null; else return; timeline(); panel(); draw(); }
    else if (s) commit(); else if (to != null) { P.clips.splice(P.clips.indexOf(c), 1); P.clips.splice(to, 0, c); commit(); draw(); } else timeline(); };
  const cancel = () => { moved = true; to = null; up(); };
  addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', cancel);
});

/* Thanh nút */
const icon = () => { $('#play').replaceChildren(UI.icon(playing ? 'pause' : 'play')); $('#play').ariaLabel = playing ? 'Dừng' : 'Phát'; };
const at = () => Render.active(L, t).slice(-1)[0], target = () => sel() || at()?.c;
/* Cắt đôi phần đang chọn (chữ, lớp chèn, hiệu ứng, vùng che) tại vạch trắng */
function splitOne() { const q = oSel() || txtSel(); if (!q || other?.k === 's' || q.track?.live) return false; const len = Fuse.lenOf(q), u = t - q.start; if (u < .1 || len - u < .1) return false; const n = { ...clone(q), id: Auto.uid(), start: t }; if (q.kf) { const w = u / len, z = Fuse.now(q, w); n.kf = [{ ...z, p: 0 }, ...q.kf.filter(k => k.p > w + .01).map(k => ({ ...k, p: (k.p - w) / (1 - w) }))]; q.kf = [...q.kf.filter(k => k.p < w - .01).map(k => ({ ...k, p: k.p / w })), { ...z, p: 1 }]; } if (q.len) { n.len = len - u; q.len = u; } else if (media.get(q.m)?.kind === 'photo') { n.out = n.in + len - u; q.out = q.in + u; } else { n.in = q.in + u * (q.speed || 1); q.out = n.in; } q.aout = 'none'; n.ain = 'none'; if (other) { P[POOLS[other.k]].push(n); other = { k: other.k, id: n.id }; } else { delete n.g; P.texts.push(n); txt = n.id; } commit(); panel(); draw(); return true; }
function mark() { P.marks ||= []; const i = P.marks.findIndex(s => Math.abs(s - t) < .06); if (i < 0) P.marks.push(+t.toFixed(3)); else P.marks.splice(i, 1); commit(); toast(i < 0 ? 'Đã đánh dấu. Bấm M lần nữa tại đây để bỏ.' : 'Đã bỏ điểm đánh dấu.'); }
function split() { pause(); if (splitOne()) return; const o = at(); if (!o) return; const s = Render.srcTime(o, t, media.get(o.c.m)); if (s - o.c.in < .1 || o.c.out - s < .1) return toast('Đưa vạch trắng vào giữa clip rồi bấm Cắt đôi.'); const u = (t - o.start) / o.len, n = { ...clone(o.c), id: Auto.uid(), in: s, ramp: null, tr: { id: 'none', d: .4 } }; if (o.c.kf?.length) { const all = o.c.kf, mid = { p: 1, ...Render.pose(o.c, u) }; o.c.kf = [...all.filter(q => q.p < u - .01).map(q => ({ ...q, p: q.p / u })), { ...mid, p: 1 }]; n.kf = [{ ...mid, p: 0 }, ...all.filter(q => q.p > u + .01).map(q => ({ ...q, p: (q.p - u) / (1 - u) }))]; } o.c.ramp = null; if (o.c.fo) { n.fo = o.c.fo; o.c.fo = 0; n.fi = 0; } o.c.out = s; P.clips.splice(o.i + 1, 0, n); cur = n.id; commit(); panel(); draw(); }
/* Xoá dồn: bỏ clip và kéo cả chữ, tiếng, lớp chèn, hiệu ứng phía sau lên theo */
function ripple() {
  pause(); if (oSel() || txtSel()) return remove(); const c = target(); if (!c) return; if (P.clips.length === 1) return toast('Cần giữ ít nhất một clip.'); const o = L.items.find(o => o.c === c), a = o.start, b = o.end, T0 = L.T; P.clips.splice(P.clips.indexOf(c), 1); cur = null; relayout(); const d = T0 - L.T; let gone = 0;
  const fit1 = (l, key, len) => l.filter(x => { if (x.sub || x.track?.live) return true; const s = x[key], e = s + len(x); if (s >= b - .05) { x[key] = +(s - d).toFixed(3); return true; } if (s < a - .02) return true; if (e <= b + .05) { gone++; return false; } if (x.len != null && key === 'start') x.len = +Math.max(.2, e - d - a).toFixed(3); x[key] = +a.toFixed(3); return true; });
  P.texts = fit1(P.texts, 'start', x => x.len); P.overs = fit1(P.overs, 'start', x => (x.out - x.in) / (x.speed || 1)); P.fxr = fit1(P.fxr, 'start', x => x.len); P.masks = fit1(P.masks || [], 'start', x => x.len); P.sfx = fit1(P.sfx, 't', x => x.len || .3); P.marks = (P.marks || []).filter(s => s < a || s >= b - .05).map(s => s >= b - .05 ? +(s - d).toFixed(3) : s);
  t = Math.min(a, Math.max(0, L.T - .001)); commit(); follow(); panel(); draw(); toast('Đã xoá và dồn mọi thứ phía sau lên.' + (gone ? ` Bỏ luôn ${gone} chữ, tiếng hoặc hiệu ứng nằm trọn trong đoạn đó.` : ''));
}
function remove() { pause(); if (oSel()) { const k = POOLS[other.k]; P[k] = P[k].filter(x => x.id !== other.id); other = null; } else if (txtSel()) { P.texts = P.texts.filter(x => x.id !== txt); txt = null; } else { const c = target(); if (!c) return; if (P.clips.length === 1) return toast('Cần giữ ít nhất một clip.'); P.clips.splice(P.clips.indexOf(c), 1); cur = null; } commit(); panel(); draw(); }
function copy() { const x = txtSel(), y = oSel(); if (y) { const n = { ...clone(y), id: Auto.uid() }, l = y.len || (y.out - y.in) / (y.speed || 1) || .5; if (other.k === 's') n.t = Math.min(L.T - .1, y.t + l); else n.start = Math.min(L.T - .3, y.start + l); P[POOLS[other.k]].push(n); other = { k: other.k, id: n.id }; } else if (x) { const n = { ...clone(x), id: Auto.uid(), start: Math.min(L.T - .3, x.start + x.len) }; P.texts.push(n); txt = n.id; } else { const c = target(); if (!c) return; const n = { ...clone(c), id: Auto.uid() }; P.clips.splice(P.clips.indexOf(c) + 1, 0, n); cur = n.id; } commit(); panel(); draw(); }
function shift(d) { const c = target(), i = P.clips.indexOf(c); if (!c || i + d < 0 || i + d >= P.clips.length) return; P.clips.splice(i, 1); P.clips.splice(i + d, 0, c); cur = c.id; commit(); seek(L.items[i + d].start + L.items[i + d].tr + .02); panel(); }
{ const b = (id, text, title, fn, icon) => { const n = btn(text, fn); n.id = id; n.title = title; n.replaceChildren(UI.icon(icon), ...(text ? [text] : [])); if (!text) n.ariaLabel = title; return n; }, bar = () => el('i', { className: 'vach' });
  $('#bar').append(b('play', '', 'Phát (phím cách)', () => playing ? pause() : play(), 'play'), el('span', { id: 'clock' }), b('split', 'Cắt đôi', 'Cắt tại vạch trắng (S, C hoặc Ctrl+B)', split, 'split'), b('del', 'Xoá', 'Xoá phần đang chọn (Delete)', remove, 'trash'), b('rip', 'Xoá dồn', 'Xoá clip, kéo cả chữ và tiếng phía sau lên theo (Shift+Delete)', ripple, 'ripple'), bar(), b('copy', 'Nhân đôi', 'Nhân đôi phần đang chọn', copy, 'copy'), b('mark', 'Đánh dấu', 'Đánh dấu tại vạch trắng (M)', () => mark(), 'mark'), bar(), b('ml', 'Lên trước', 'Đưa clip lên trước', () => shift(-1), 'left'), b('mr', 'Ra sau', 'Đưa clip ra sau', () => shift(1), 'right'), el('span', { className: 'gap' }), b('undo', '', 'Hoàn tác (Ctrl+Z)', () => step(hist, redo), 'undo'), b('redo', '', 'Làm lại (Ctrl+Shift+Z)', () => step(redo, hist), 'redo'), bar(), b('zo', '', 'Thu nhỏ dòng thời gian', () => zoom(.7), 'zoomout'), b('zi', '', 'Phóng to dòng thời gian', () => zoom(1.4), 'zoomin')); }

/* ---------- Nạp clip ---------- */
async function addFiles(files, saved) {
  files = files.filter(Boolean); if (!files.length || busy) return []; const got = [];
  for (const [i, f] of files.entries()) {
    const file = f.file || f, id = f.id || Auto.uid(), say = p => { busy = `Đang đọc clip ${i + 1}/${files.length}, ${Math.round(p * 100)}%`; const h = $('#busy'); if (h) h.textContent = busy; else $('#empty span').textContent = busy; }; say(0); if (P.clips.length) panel();
    try { const m = await Media.load(id, file, say); media.set(id, m); got.push(m); if (!saved) await keep(id, file); } catch (e) { console.error(e); toast(e.message); }
  }
  busy = ''; $('#empty span').textContent = 'Chọn nhiều video và ảnh cùng lúc. Mọi thứ ở lại trên máy bạn.'; return got;
}
async function start(files, quiet) {
  if (busy) return toast('Đợi việc đang chạy xong đã.');
  if (P.demo) return leaveDemo(files); const first = !P.clips.length; if (first) await DB.clear('files').catch(() => {});  const got = await addFiles(files); if (!got.length) { panel(); return; }
  if (first) { const land = got.filter(m => m.w > m.h).length > got.length / 2; P.ratio = land ? '16:9' : '9:16'; auto.talk = got.some(m => Media.speech(m).length); }
  for (const m of got) P.clips.push(Auto.clip(m, 0, m.kind === 'photo' ? 3 : m.dur)); show(); commit(); if (first) { hist = []; tab = 'dung'; } panel(); draw();
  if (quiet) return; if (first && idea.open && idea.text.trim()) return makeIdea(); if (first && style) return copyStyle();
  if (first) toast('Đã nạp xong. Chọn một kiểu rồi bấm Tự dựng.');
}
function show() { const on = P.clips.length > 0; $('#empty').hidden = on; for (const s of ['#wrap', '#time', '#tools']) $(s).hidden = !on; $('main').classList.toggle('none', !on); }
$('#files').onchange = e => { start([...e.target.files]); e.target.value = ''; };

/* ---------- Nhạc ---------- */
async function loadSong(file) {
  song = null; const m = P.music;
  try {
    if (m.kind === 'synth') song = await Synth.music(m.id);
    else if (m.kind === 'file') { const f = file || await DB.get('files', 'music:' + m.id); if (!f) throw 0; const c = new OfflineAudioContext(2, 1, 48000), buffer = await c.decodeAudioData(await f.arrayBuffer()); const same = await Sound.stretch(buffer, m.tempo || 1); song = { buffer: same, name: m.id, ...Media.beats(same) }; }
  } catch (e) { console.warn(e); m.kind = null; toast('Không mở được nhạc này. Hãy dùng file MP3, M4A hoặc WAV.'); }
  Render.low = song?.buffer; beatGrid();
}
function beatGrid() { if (!song) { P.beat = null; return; } const bpm = P.music.bpm || song.bpm, b = 60 / bpm; P.beat = { bpm, first: (((song.first - P.music.from) % b) + b) % b }; }
async function setSong(kind, id, file) { pause(); P.music.tempo = 1; if (!(kind === 'synth' && id.includes('~'))) P.music.env = null; P.music.kind = kind; P.music.id = id; P.music.from = 0; P.music.bpm = null; await loadSong(file); if (kind === 'file' && song) { P.music.from = song.first; beatGrid(); await keep('music:' + id, file); } commit(); panel(); }
/* Bài có sẵn, soạn lại theo nhịp, tông và độ to nhỏ của mẫu */
async function likeSong(id) { const q = Studio.Listen.tune(id, P.music.like); toast('Đang soạn theo nhịp của mẫu…'); P.music.env = P.music.like.env; await setSong('synth', q.id); P.music.from = q.from; beatGrid(); commit(); panel(); }

/* ---------- Nhái video mẫu ---------- */
const AUDIO = 'audio/*,.mp3,.m4a,.wav,.aac,.ogg'; let style = null, styles = []; const mim = { dai: 30, nhac: 'mau', voice: false, chu: true, file: null };
/* Chữ đọc được trong mẫu, đặt đúng chỗ, đúng lúc. Dòng bị xoá trắng thì bỏ qua */
const mauTexts = () => (style?.texts || []).filter(x => x.text.trim() && !x.off).map(({ t, len, conf, off, ...o }) => ({ ...Auto.textAt({ line: 115, ...o }, t, Math.max(.2, len)), mau: true }));
const stylesReady = DB.get('kv', 'styles').then(l => { styles = l || []; if (!P.clips.length && !busy) panel(); }).catch(() => {});
const saveStyles = () => DB.put('kv', 'styles', styles).catch(() => toast('Máy không đủ chỗ để lưu mẫu. Bạn vẫn dùng được trong lần này.'));
async function learn(f) {
  if (!f) return; if (busy) return toast('Đợi việc đang chạy xong đã.'); pause(); stopAsk = false; busy = 'Đang mở video mẫu'; panel();
  try {
    const r = await Studio.Mimic[isSong(f) ? 'hear' : 'analyse'](f, (n, p) => { busy = `${n}, ${Math.round(p * 100)}%`; const h = $('#busy'); if (h) h.textContent = busy; }, () => stopAsk); busy = ''; if (!r) { panel(); return toast('Đã dừng.'); }
    await stylesReady; const { music, ...data } = r; style = { id: Auto.uid(), ...data, hasMusic: !!music }; styles.unshift(style); for (const old of styles.splice(20)) DB.del('kv', 'style:' + old.id).catch(() => {}); if (music) await DB.put('kv', 'style:' + style.id, music).catch(() => { style.hasMusic = false; }); saveStyles();
    tab = 'dung'; panel(); $('#panel').scrollTop = 0; toast(P.clips.length ? 'Đã học xong mẫu. Bấm Dựng giống mẫu.' : 'Đã học xong mẫu. Giờ chọn clip và ảnh của bạn.');
  } catch (e) { busy = ''; console.error(e); panel(); toast(e.message || 'Không đọc được video mẫu này.'); }
}
/* Nhái chỉ lấy cách dựng. Màu và lớp phủ cả hình (hạt, tối góc, mềm nét) để riêng ở tab Màu, chỉ khung viền phim là đi cùng cách dựng. */
const DUNG = ['filmborder'], mauFx = (s, mau) => s.effects.filter(e => Studio.findEffect(e.id) && DUNG.includes(e.id) !== mau).map(e => ({ id: e.id, params: defaults(Studio.findEffect(e.id), e.params), [mau ? 'mau' : 'dung']: true }));
/* P.fxTu là dấu của màu do kiểu dựng tự đặt. Còn nguyên thì được thay, bạn đã sửa tay thì giữ. */
const fxSign = () => { const s = JSON.stringify(P.fx); let h = 0; for (let i = 0; i < s.length; i++) h = h * 31 + s.charCodeAt(i) | 0; return s.length + ':' + h; };
const oldMimic = () => P.fx.match.ref && !Object.keys(P.fx.adjust).length && styles.some(q => q.ref && JSON.stringify(q.ref) === JSON.stringify(P.fx.match.ref)) && P.fxTu === undefined;
function takeColour(s) { P.fx.match.ref = clone(s.ref); refFrames = []; P.fx.effects = [...P.fx.effects.filter(e => !e.mau), ...mauFx(s, true).filter(e => !P.fx.effects.some(q => !q.mau && q.id === e.id))]; P.fxTu = null; commit(); panel(); draw(); toast(`Đã lấy màu của "${s.name}". Kéo Độ giống để giảm bớt.`); }
async function copyStyle() {
  if (busy || !style) return; pause(); const all = style; busy = 'Đang lắp clip của bạn vào mẫu…'; Studio.Sua.reset(); panel(); await new Promise(r => setTimeout(r, 30));
  try {
    if (style.sound) style = Studio.Mimic.part(all, mim.dai); const r = Studio.Mimic.plan(style, mine(), { voice: mim.voice }), m = { kind: 'synth', id: null, vol: 55, from: 0, duck: true, bpm: null }, how = mim.nhac === 'mau' && !style.hasMusic || mim.nhac === 'toi' && (!mim.file || style.sound) ? 'giong' : mim.nhac; let file = null, hits = [];
    if (!style.ear && style.hasMusic && how !== 'mau') { const f = await DB.get('kv', 'style:' + style.id).catch(() => null); if (f) { const c = new OfflineAudioContext(1, 2, 44100); style.ear = await Studio.Listen.look(await c.decodeAudioData(await f.arrayBuffer()), style.shots.slice(1).map(s => s.t)); saveStyles(); } } // mẫu học từ trước chưa có phần nghe
    const ear = style.ear; if (ear) m.like = ear;
    if (how === 'mau' && (file = await DB.get('kv', 'style:' + style.id).catch(() => null))) { Object.assign(m, { kind: 'file', id: 'Nhạc của ' + style.name, vol: 100, duck: mim.voice, from: style.from || 0 }); await keep('music:' + m.id, file); }
    else if (how === 'khong') m.kind = null;
    else if (how === 'toi') { file = mim.file; const c = new OfflineAudioContext(2, 1, 48000), own = Media.beats(await c.decodeAudioData(await file.arrayBuffer())), k = ear ? Studio.Listen.octave(ear.bpm, own.bpm) / own.bpm : 1; m.tempo = k > .8 && k < 1.25 ? +k.toFixed(4) : 1; Object.assign(m, { kind: 'file', id: file.name.slice(0, 60), vol: 85 }); await keep('music:' + m.id, file); }
    else if (ear) { const q = Studio.Listen.tune(Studio.Listen.rank(ear)[0].id, ear); Object.assign(m, q, { env: ear.env, vol: 70 }); }
    else m.id = [...Synth.TRACKS].sort((a, b) => Math.abs(a.bpm - (style.bpm || 100)) - Math.abs(b.bpm - (style.bpm || 100)))[0].id;
    if (ear && !(how === 'mau' && file)) hits = await Studio.Listen.place({ hits: [...(ear.hits || []), ...style.shots.filter(s => ['spark', 'flick'].includes(s.tr) && !ear.hits?.some(h => h.kind === 'ret' && Math.abs(h.at - s.t) < .5)).map(s => ({ fx: 'zap', at: s.t - .2, vol: 60, on: true }))] }, Auto.uid);
    P.music = m; await loadSong(file); if (how === 'toi' && song && ear) { const b = 60 / song.bpm; m.from = song.first + Math.ceil(ear.first / b) * b - ear.first; beatGrid(); } P.clips = r.clips; P.texts = [...P.texts.filter(x => x.keep && !x.sub && !x.mau), ...(mim.chu ? mauTexts() : [])]; P.sfx = hits; if (style.ratio) P.ratio = style.ratio; P.fxr = [...P.fxr.filter(f => !f.auto), ...(style.flashes || []).map(f => { const d = Studio.findEffect(f.fx); return { id: Auto.uid(), fx: f.fx, params: { ...defaults(d), ...(d.params.some(q => q.id === 'speed') && { speed: Math.max(3, Math.min(8, Math.round(f.n / f.len / 2))) }), ...f.params }, start: f.t, len: f.len, auto: true }; })]; P.bars = style.bars; P.fade = style.fade; P.pulse = 0; P.voice = 100; P.autoSfx = !(how === 'mau' && file) && !hits.length;
    if (P.fxTu === fxSign() || oldMimic()) { P.fx = blank().fx; refFrames = []; } P.fx.effects = [...P.fx.effects.filter(e => !e.dung), ...mauFx(style, false).filter(e => !P.fx.effects.some(q => !q.dung && q.id === e.id))]; if (P.fxTu !== null) P.fxTu = fxSign();
    relayout(); await holdOk(); cur = txt = null; t = 0; busy = ''; style = all; commit(); follow(); panel(); $('#panel').scrollTop = 0; draw(); toast(`Xong: ${P.clips.length} cảnh, ${fmt(L.T)}, đúng nhịp của mẫu.` + (hits.length ? ` Đã đặt ${hits.length} tiếng động đúng chỗ như mẫu.` : '') + (r.unused ? ` Còn ${r.unused} clip chưa dùng.` : r.repeat ? ' Có clip lặp lại, thêm clip sẽ đẹp hơn.' : ''));
  } catch (e) { busy = ''; style = all; console.error(e); panel(); toast('Không dựng được: ' + e.message); }
}
/* Chuyển cảnh và hiệu ứng quanh chủ thể (hold, chu, who) cần mặt nạ: tìm người trước, không có thì tìm vật nổi bật. Trả về số chỗ không thấy gì (chỗ đó dùng cách thay thế). */
async function holdOk() {
  let miss = 0; if (P.demo) return 0; const jobs = []; for (const o of L.items) { const k = o.i && o.tr && Studio.findTransition(o.c.tr.id); if (k?.hold) jobs.push([L.items[o.i - 1], o.start, Math.min(L.items[o.i - 1].end, o.start + o.tr) - .02, true]); if (k?.chu) jobs.push([o, o.start, o.start + o.tr]); }
  for (const f of P.fxr) if (Studio.findEffect(f.fx)?.who) for (const o of Render.active(L, f.start + f.len / 2)) jobs.push([o, Math.max(o.start, f.start), Math.min(o.end, f.start + f.len) - .01]);
  for (const [n, [o, a, b, hold]] of jobs.entries()) { const m = media.get(o.c.m); if (!m) { miss++; continue; } const s = [Render.srcTime(o, a, m), Render.srcTime(o, b, m)].sort((x, y) => x - y), z = [Math.max(0, s[0]), Math.min(m.dur, s[1] + .05)]; if (Studio.Cut.ready(m, ...s)) continue;
    const put = async id => { const q = await Studio.Cut.pack(id); if (q) DB.put('files', 'cut:' + id, q).catch(() => {}); }, h = $('#busy'); if (h) h.textContent = `Đang tìm chủ thể, ${n + 1}/${jobs.length}`;
    const nguoi = async () => { await Studio.Cut.analyse(m, ...z); await put(m.id); if (m.kind !== 'photo' && Studio.Cut.area(m, ...z) < .012) throw new Error('Người quá nhỏ'); }, vat = async () => { if (m.kind === 'photo') throw new Error('Ảnh đã xem rồi'); await Studio.Cut.thing(m, ...z); await put(Studio.Cut.vat(m)); }, ways = hold || m.kind === 'photo' ? [nguoi, vat] : [vat, nguoi];
    try { await ways[0](); } catch { try { await ways[1](); } catch (e) { console.info('Không thấy chủ thể', e.message); Studio.Cut.blank(m, ...z); miss++; } } }
  return miss;
}
/* Tiếng rẹt đi cùng chữ mở đầu của kiểu "Rẹt rẹt điện" */
async function zapTitle(tpl) { P.sfx = P.sfx.filter(q => !q.zap); if (tpl.zap) P.sfx.push({ id: Auto.uid(), fx: 'zaplong', t: +(P.texts.find(x => !x.sub && !x.keep)?.start ?? .25).toFixed(2), vol: 60, len: +(await Synth.sfx('zaplong')).duration.toFixed(2), auto: true, zap: true }); }
/* Danh sách chữ đọc được: sửa thành lời của mình trước khi dựng */
let chuMo = true;
function chuMau() {
  const l = style.texts; if (!l) return [hint('Mẫu này học từ trước nên chưa đọc chữ. Chọn lại video mẫu để web đọc.')]; if (!l.length) return [hint('Không thấy chữ nào được chèn trong mẫu.')];
  const c = el('input', { type: 'checkbox', checked: mim.chu }), d = el('details', { className: 'fold', open: chuMo }), body = el('div'); c.onchange = () => { mim.chu = c.checked; d.hidden = !mim.chu; }; d.hidden = !mim.chu; d.ontoggle = () => { chuMo = d.open; };
  d.append(el('summary', { textContent: `Chữ trong mẫu (${l.length})` }), body); body.append(hint('Sửa thành lời của bạn. Web giữ nguyên chỗ đứng, lúc hiện, màu và font gần giống. Để trống thì bỏ dòng đó.'));
  for (const x of l) { const i = el('textarea', { value: x.text, rows: x.text.split('\n').length, maxLength: 200, ariaLabel: 'Chữ lúc ' + fmt(x.t) }); i.oninput = () => { x.text = i.value; clearTimeout(chuT); chuT = setTimeout(saveStyles, 600); }; body.append(el('label', { className: 'field' }, el('span', { textContent: `${fmt(x.t)} đến ${fmt(x.t + x.len)}, font ${x.font}` + (x.conf < .85 ? ', có thể đọc sai' : '') }), i)); }
  return [el('label', { className: 'check' }, c, 'Chép cả chữ của mẫu'), d];
}
let chuT = 0;
function mimicPanel(p) {
  p.append(h2('Nhái video mẫu')); const box = el('div', { className: 'mim' });
  if (style) {
    const S = style.sound, zaps = style.ear?.hits?.filter(h => h.kind === 'ret').length || 0, kinds = [...new Set(style.shots.map(q => q.tr))].filter(q => q !== 'none').map(q => Studio.findTransition(q)?.name.toLowerCase()).filter(Boolean), fx = style.effects.filter(e => DUNG.includes(e.id)).map(e => Studio.findEffect(e.id)?.name.toLowerCase()).filter(Boolean), n = style.shots.length;
    box.append(el('b', { textContent: style.name }), el('img', { src: style.strip, alt: S ? 'Sóng âm, chỗ đỏ là tiếng rẹt' : 'Các cảnh trong mẫu' }), hint(S ? `Đoạn tiếng dài ${fmt(style.dur)}, ${Math.round(style.bpm)} nhịp mỗi phút.` + (zaps ? ` Nghe ra ${zaps} tiếng rẹt (chỗ màu đỏ).` : ' Không thấy tiếng rẹt nào, web cắt theo nhịp.') + ' Web cắt cảnh đúng chỗ có tiếng động.' : `${n} cảnh trong ${fmt(style.dur)}, mỗi cảnh khoảng ${(style.dur / n).toFixed(1)} giây. Chuyển cảnh: ${kinds.join(', ') || 'cắt thẳng'}.` + (style.bpm ? ` Nhạc ${Math.round(style.bpm)} nhịp mỗi phút.` : '') + (fx.length ? ` Hiệu ứng: ${fx.join(', ')}.` : '') + (zaps ? ` Có ${zaps} tiếng rẹt.` : '') + [['strobeinv', 'chỗ chớp âm bản'], ['nhayam', 'chỗ chủ thể chớp âm bản'], ['nhaysang', 'chỗ chủ thể loé sáng'], ['loekhung', 'chỗ loé cả hình'], ['dendo', 'chỗ bật đèn màu']].map(([id, n]) => [style.flashes?.filter(f => f.fx === id).length, n]).filter(q => q[0]).map(q => ` Có ${q[0]} ${q[1]}.`).join('') + (style.logo ? ' Đã bỏ đoạn logo ở cuối.' : '') + (style.cut ? ' Mẫu dài nên chỉ lấy 5 phút đầu.' : '')));
    if (S && style.dur > 17) box.append(el('span', { className: 'hint', textContent: 'Video dài bao nhiêu' }), choices([[15, '15 giây'], ...(style.dur > 34 ? [[30, '30 giây']] : []), ...(style.dur > 69 ? [[60, '1 phút']] : []), [0, 'Hết đoạn tiếng']], () => style.dur <= 34 && mim.dai !== 15 || mim.dai > style.dur ? 0 : mim.dai, v => { mim.dai = v; }));
    const ck = (text, k) => { const c = el('input', { type: 'checkbox', checked: mim[k] }); c.onchange = () => { mim[k] = c.checked; }; return el('label', { className: 'check' }, c, text); };
    const how = () => mim.nhac === 'mau' && !style.hasMusic ? 'giong' : mim.nhac; box.append(el('span', { className: 'hint', textContent: 'Phần tiếng' }), choices([...(style.hasMusic ? [['mau', S ? 'Tiếng tôi đưa' : 'Tiếng của mẫu']] : []), ['giong', S ? 'Web soạn giống vậy' : 'Web soạn giống mẫu'], ...(S ? [] : [['toi', 'Nhạc của tôi']]), ['khong', 'Không nhạc']], how, v => { mim.nhac = v; setTimeout(panel); }));
    if (how() === 'giong') { const e = style.ear, top = e && Studio.Listen.rank(e)[0]; box.append(hint(top ? `Gần nhất là "${top.name}". Web soạn lại ở ${Math.round(e.bpm)} nhịp${e.drop != null ? `, bùng nổ ở giây ${e.drop.toFixed(1)}` : ''}${e.hits.length ? `, kèm ${e.hits.length} tiếng động như mẫu` : ''}. Không dính bản quyền.` : 'Web chọn bài có sẵn gần nhịp nhất.')); }
    if (how() === 'toi' && !S) box.append(filePick(mim.file ? 'Đổi bài: ' + mim.file.name.slice(0, 30) : 'Chọn bài nhạc', 'audio/*,.mp3,.m4a,.wav,.aac,.ogg', f => { if (f) { mim.file = f; panel(); } }), hint('Web chỉnh bài của bạn nhanh chậm một chút cho khớp nhịp mẫu, giọng hát không bị méo.'));
    box.append(ck('Giữ tiếng trong clip của tôi', 'voice')); if (style.ref) box.append(hint('Chỉ nhái cách dựng, màu clip của bạn giữ nguyên. Thích màu của mẫu thì vào tab Màu bấm lấy riêng.')); if (!S) box.append(...chuMau());
    box.append(P.clips.length ? btn(S ? 'Dựng theo âm thanh này' : 'Dựng giống mẫu', copyStyle, idea.open || dungRoi() ? '' : 'main big') : filePick('Chọn clip và ảnh của tôi', 'video/*,image/*', start, 'btn main', true)); if (style.hasMusic) box.append(hint('Nhạc trong mẫu thuộc về người khác, đăng lên có thể bị tắt tiếng. Muốn an toàn thì chọn "Web soạn giống mẫu".')); p.append(box, filePick('Đổi video mẫu khác', 'video/*', learn), filePick('Đổi sang âm thanh khác', AUDIO, learn));
  } else p.append(hint('Đưa một video bạn thích vào. Web đo từng chỗ cắt, chuyển cảnh, chữ và nhạc, rồi lắp clip của bạn vào y như vậy. Màu clip giữ nguyên.'), filePick('Chọn video mẫu', 'video/*', learn, 'btn main'), hint('Chỉ thích phần tiếng? Đưa file âm thanh vào, web cắt clip của bạn đúng theo từng tiếng rẹt, tiếng vút và nhịp nhạc.'), filePick('Chọn âm thanh tôi thích', AUDIO, learn));
  const old = styles.filter(q => q !== style); if (old.length) { p.append(h2('Mẫu đã học')); for (const q of old) p.append(el('div', { className: 'item' }, btn(q.sound ? `♪ ${q.name}  (${fmt(q.dur)})` : `${q.name}  (${q.shots.length} cảnh)`, () => { style = q; panel(); $('#panel').scrollTop = 0; }), btn('Xoá', () => { styles = styles.filter(z => z !== q); DB.del('kv', 'style:' + q.id).catch(() => {}); saveStyles(); panel(); }))); }
}

/* ---------- Dựng theo ý tưởng tự tả ---------- */
const idea = { open: false, text: '', song: null }; try { idea.text = localStorage.getItem('kha-y-tuong') || ''; } catch { }
const IDEAS = [['Du lịch', 'Video dọc 30 giây đi Đà Lạt, màu ấm, nhạc nhẹ nhàng. Mở đầu ghi "Đà Lạt 5 giờ sáng". Chuyển cảnh mượt. Cuối video quay chậm, ghi "Hẹn gặp lại".'], ['Tập boxing', 'Video tập boxing 20 giây, đen trắng, nhạc phonk, cắt nhanh, giật theo nhịp. Mở đầu quay chậm rồi nhanh dần. Tiêu đề: KHÔNG BỎ CUỘC'], ['Từng clip', 'Vlog cuối tuần, nhạc lofi, màu phim.\nClip 1: quay chậm, ghi "dậy muộn"\nClip 2: dài 4 giây, zoom vào\nClip 3 ở cuối, ghi "hết ngày rồi"'], ['Nói chuyện', 'Video mình nói chuyện chia sẻ kinh nghiệm, giữ lời nói, có phụ đề, màu sáng, nhạc nhẹ, zoom nhẹ.']];
const isSong = f => /^audio\//.test(f.type) || /\.(mp3|m4a|wav|aac|ogg|flac)$/i.test(f.name);
/* Nhận mọi thứ một lần: clip, ảnh và file nhạc */
async function giveIdea(files) { if (busy) return toast('Đợi việc đang chạy xong đã.'); const s = files.find(isSong), rest = files.filter(f => !isSong(f)); if (s) idea.song = s; if (rest.length) { await start(rest, true); if (!P.clips.length) return; } if (!P.clips.length) { panel(); return toast('Đã nhận bài nhạc. Chọn thêm clip hoặc ảnh nữa.'); } if (idea.text.trim() && !hist.length) return makeIdea(); panel(); }
/* Xem trong từng clip có gì. Lần đầu phải nạp bộ nhận diện. */
let seeOn = false; try { seeOn = localStorage.getItem('kha-nhin') === '1'; } catch { }
async function lookAll() {
  const list = mine().filter(m => !See.has(m)); if (!list.length) return true; const was = busy, say = s => { busy = s; const h = $('#busy'); if (h) h.textContent = s; else panel(); }; stopAsk = false; canStop = true; say(See.ready() ? 'Đang xem trong clip có gì…' : 'Đang tải bộ nhận diện hình, lần đầu khoảng 41 MB…'); await new Promise(r => setTimeout(r, 30));
  try { for (const [i, m] of list.entries()) { if (!await See.look(m, p => say(`Đang xem clip ${i + 1}/${list.length}, ${Math.round(p * 100)}%`), () => stopAsk)) return false; if (stopAsk) return false; DB.put('files', 'nhin:' + m.id, See.pack(m)).catch(() => {}); } seeOn = true; try { localStorage.setItem('kha-nhin', '1'); } catch { } return true; }
  catch (e) { console.error(e); toast('Chưa xem được trong clip: ' + e.message); return false; } finally { busy = was; canStop = false; }
}
async function lookNow() { if (busy) return; pause(); await lookAll(); panel(); }
async function makeIdea() {
  if (busy) return; if (!idea.text.trim()) return toast('Viết vài dòng tả ý tưởng trước đã.'); pause(); const need = See.resolve(idea.text, null).hits.some(h => !h.odd), seen = (need || seeOn) && await lookAll(); busy = 'Đang dựng theo ý tưởng của bạn…'; Studio.Sua.reset(); panel(); await new Promise(r => setTimeout(r, 30));
  try {
    const R = Studio.Idea.read(idea.text, mine()), notes = need && !seen ? ['Web chưa xem được trong clip nên bỏ qua những chỗ tả theo hình. Bạn có thể gọi theo số: clip 1, clip 2.'] : [], voice = R.read && idea.song, own = idea.song && !voice && !R.noMusic, tpl = Studio.Idea.shape(R), had = P.music.kind === 'file' && song && !R.music; if (R.ratio) P.ratio = R.ratio;
    if (own) { P.music = { kind: 'file', id: idea.song.name.slice(0, 60), vol: 80, from: 0, duck: true, bpm: null }; await loadSong(idea.song); if (song) { P.music.from = song.first; beatGrid(); await keep('music:' + P.music.id, idea.song); } } else if (!had || R.noMusic) { P.music = { kind: 'synth', id: tpl.song || 'chill', vol: 60, from: 0, duck: true, bpm: null }; await loadSong(); }
    if (R.mine && !own && !had) notes.push('Bạn nhắc tới nhạc của bạn nhưng chưa tải file nhạc lên.'); const bpm = P.beat?.bpm || 100, r = Studio.Idea.build(R, mine(), { bpm, fw: RATIOS[P.ratio][0], fh: RATIOS[P.ratio][1] });
    P.overs = P.overs.filter(o => !o.idea); if (r.over) P.overs.push({ ...r.over, idea: true }); P.clips = r.clips; P.texts = [...P.texts.filter(x => x.keep && !x.sub), ...r.texts]; P.fxr = [...P.fxr.filter(f => !f.auto), ...r.fxr]; P.pulse = tpl.pulse || 0; P.bars = !!tpl.bars; P.fade = R.fade ?? P.fade; P.fx.adjust = { ...tpl.adjust }; P.fx.match.ref = null; P.fx.effects = lookFx(tpl); P.fxTu = fxSign(); if (R.noMusic) { P.music.kind = null; song = null; beatGrid(); }
    P.sfx = P.sfx.filter(q => !q.auto && !q.idea); P.autoSfx = R.sfx !== false; relayout(); const spot = at => { if (!at) return 0; if (at.a != null) return at.a; if (at.part) return { dau: 0, giua: .35, cao: .55, cuoi: .8 }[at.part] * L.T; const q = L.items.find(o => at.ref?.some(n => mine()[n === 'dau' ? 0 : n === 'cuoi' ? mine().length - 1 : n - 1]?.id === o.c.m)); return q ? q.start : 0; };
    for (const s of R.snd) { const d = (await Synth.sfx(s.id)).duration, from = spot(s.at), to = s.bed ? s.at ? Math.min(L.T, from + 6) : L.T : from + .01; for (let a = from; a < to - (a > from ? 1 : .005) && a < L.T; a += Math.max(.5, d - .05)) P.sfx.push({ id: Auto.uid(), fx: s.id, t: +a.toFixed(2), vol: s.bed ? 35 : 75, len: +(s.bed ? Math.min(d, to - a) : d).toFixed(2), idea: true }); }
    if (voice) { const id = 'f:' + Auto.uid(); await DB.put('files', id, idea.song); const b = await Synth.sfx(id); P.sfx.push({ id: Auto.uid(), fx: id, name: idea.song.name.slice(0, 40), t: 0, vol: 100, len: +b.duration.toFixed(2), voice: true, idea: true }); }
    if (R.sfx !== false) await zapTitle(tpl); else P.sfx = P.sfx.filter(q => !q.zap); await holdOk(); refFrames = []; cur = txt = null; other = null; t = 0; busy = ''; commit(); notes.push(...R.see.filter(h => (R.seeing || h.odd) && !h.nums.length).map(h => `Không thấy “${h.label}” trong clip nào nên bỏ qua câu đó.`)); if (R.sfx) await scatter(); follow(); idea.notes = [...r.notes, ...notes]; panel(); $('#panel').scrollTop = 0; draw(); toast(`Xong: ${P.clips.length} cảnh, ${fmt(L.T)}. Bấm phát để xem.`); if (R.sub) await captions();
  } catch (e) { busy = ''; console.error(e); panel(); toast('Không dựng được: ' + e.message); }
}
function ideaPanel(p) {
  if (!idea.open) { p.append(btn('Tả ý tưởng của tôi', () => { idea.open = true; panel(); $('#panel').scrollTop = 0; $('#ytuong')?.focus(); }, 'big ytuong')); return; }
  const box = el('div', { className: 'mim ytuong' }), list = P.clips.length ? mine() : [], ta = el('textarea', { id: 'ytuong', rows: 6, value: idea.text, maxLength: 4000, placeholder: 'Ví dụ: video dọc 30 giây đi biển, nhạc vui, cắt nhanh. Mở đầu ghi "Vũng Tàu". Cảnh hoàng hôn quay chậm.', ariaLabel: 'Ý tưởng của bạn' }), out = el('div', { className: 'hieu' }), go = P.clips.length ? btn('Dựng theo ý tưởng', makeIdea, dungRoi() ? 'main' : 'main big') : filePick('Chọn clip, ảnh và nhạc của tôi', 'video/*,image/*,audio/*,.mp3,.m4a,.wav,.aac,.ogg', giveIdea, 'btn main', true);
  const show = () => { const has = idea.text.trim(); out.replaceChildren(); if (!has) return; const R = Studio.Idea.read(idea.text, list), dl = el('dl'); for (const [k, v] of Studio.Idea.tell(R)) dl.append(el('dt', { textContent: k }), el('dd', { textContent: k === 'Nhạc' && idea.song && !R.noMusic && !R.read ? idea.song.name.slice(0, 40) : v })); out.append(el('b', { textContent: 'Web hiểu là' }), dl); const warn = [...R.cant, ...(idea.notes || [])]; if (R.unknown.length) out.append(el('b', { textContent: 'Chưa hiểu, sẽ bỏ qua' }), ...R.unknown.slice(0, 5).map(s => hint(`“${s}”`))); if (warn.length) out.append(el('b', { textContent: 'Lưu ý' }), ...warn.map(hint)); };
  const put = s => { const a = ta.selectionStart ?? ta.value.length, b = ta.selectionEnd ?? a, pre = a && !/\s$/.test(ta.value.slice(0, a)) ? ' ' : ''; ta.setRangeText(pre + s, a, b, 'end'); ta.oninput(); ta.focus(); }; let wait = 0;
  ta.oninput = () => { idea.text = ta.value; idea.notes = null; clearTimeout(wait); wait = setTimeout(() => { try { localStorage.setItem('kha-y-tuong', idea.text); } catch { } show(); }, 250); };
  box.append(el('b', { textContent: 'Ý tưởng của tôi' }), hint('Tả như đang nhắn cho người dựng: kiểu gì, dài bao lâu, nhạc, màu, chữ. Chữ muốn hiện thì để trong ngoặc kép.'), ta);
  if (!idea.text.trim()) { const ex = el('div', { className: 'row' }); for (const [n, s] of IDEAS) ex.append(btn(n, () => { ta.value = s; ta.oninput(); ex.remove(); exh.remove(); })); const exh = hint('Hoặc lấy một ví dụ rồi sửa lại:'); box.append(exh, ex); }
  if (list.length) { const g = el('div', { className: 'media' }); list.forEach((m, i) => { const s = m.thumbs[m.thumbs.length >> 1], c = el('canvas', { width: s.width, height: s.height }); c.getContext('2d').drawImage(s, 0, 0); const b = btn('', () => put(`clip ${i + 1} `)); b.title = m.name; b.ariaLabel = `Nhắc tới clip ${i + 1}`; b.append(c, el('small', { textContent: i + 1 })); const tg = See.tags(m); g.append(el('div', { className: 'thay' }, b, ...(tg ? [el('span', { className: 'hint', textContent: tg.join(', ') || 'chưa rõ' })] : []))); }); const all = list.every(m => See.has(m)); box.append(hint(all ? 'Web thấy trong clip có những thứ ghi dưới mỗi hình, có thể nhầm. Viết "cảnh con mèo" hay bấm vào hình để gọi theo số đều được.' : 'Bấm vào hình để nhắc tới clip theo số.'), g); if (!all) box.append(btn('Xem trong clip có gì', lookNow), hint(See.ready() || seeOn ? 'Xem xong, bạn viết "cảnh con mèo" là web tự tìm.' : 'Lần đầu tải bộ nhận diện khoảng 41 MB. Clip vẫn ở lại trên máy bạn. Xem xong, bạn viết "cảnh con mèo" là web tự tìm.')); }
  box.append(out, go, ...(P.clips.length ? [filePick('Thêm clip, ảnh hoặc nhạc', 'video/*,image/*,audio/*,.mp3,.m4a,.wav,.aac,.ogg', giveIdea, 'btn', true)] : []), ...(idea.song ? [el('div', { className: 'item' }, el('span', { className: 'hint', textContent: 'Nhạc: ' + idea.song.name.slice(0, 40) }), btn('Bỏ', () => { idea.song = null; panel(); }))] : []), btn('Đóng', () => { idea.open = false; panel(); })); p.append(box); show();
}

const dungRoi = () => !P.demo && P.clips.length > 0 && P.fxTu !== undefined; // đã dựng một lần: hiện mục Chưa vừa ý, các nút dựng lại nhường chỗ
const mine = () => { const l = [...media.values()].filter(m => !P.lay.includes(m.id)); return l.length ? l : [...media.values()]; }; // clip chính, không tính hình chèn thêm
/* ---------- Tự dựng ---------- */
async function build() {
  if (busy) return; pause(); const tpl = Auto.TEMPLATES.find(x => x.id === auto.tpl), list = mine(); busy = 'Đang chọn đoạn đẹp và cắt theo nhạc…'; Studio.Sua.reset(); panel(); await new Promise(r => setTimeout(r, 30));
  try {
    if (P.music.kind !== 'file' || !song) { P.music.kind = 'synth'; P.music.id = tpl.music; P.music.from = 0; P.music.bpm = null; await loadSong(); }
    const keepTx = P.texts.filter(x => x.keep), r = Auto.build({ tpl, media: list, bpm: P.beat.bpm, target: auto.target, talk: auto.talk, title: auto.title ?? tpl.title, end: auto.end ?? tpl.end, fw: RATIOS[P.ratio][0], fh: RATIOS[P.ratio][1] });
    P.clips = r.clips; P.texts = [...r.texts, ...keepTx]; P.fxr = [...P.fxr.filter(f => !f.auto), ...r.fxr]; P.pulse = tpl.pulse; P.bars = !!tpl.bars; P.autoSfx = true; P.fx.adjust = { ...tpl.adjust }; P.fx.effects = lookFx(tpl); P.fxTu = fxSign();
    await zapTitle(tpl); relayout(); await holdOk(); cur = txt = null; t = 0; busy = ''; commit(); follow(); panel(); draw(); toast(`Xong: ${P.clips.length} cảnh, ${fmt(L.T)}. Bấm phát để xem.`); if (auto.sub) await captions();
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
    for (const o of L.items) { let g = null, prev = -9; if (!o.c.vol) continue; for (const q of res.get(o.c.m) || []) { if (q.t < o.c.in - .05 || q.t > o.c.out - .1) continue; const t = Math.max(o.start, Render.outOf(o, q.t)), pauseGap = t - prev > (g?.w.length === 1 ? 1.4 : .75);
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
  let spans = []; for (const o of L.items) { const m = media.get(o.c.m); if (m.kind !== 'video' || o.c.vol < 30) continue; for (const [a, b] of Media.speech(m)) { const s = Math.max(a, o.c.in), e = Math.min(b, o.c.out); if (e - s > .2) spans.push([Render.outOf(o, s), Render.outOf(o, e)]); } }
  if (!spans.length) spans = [[.2, L.T - .3]]; const total = spans.reduce((s, [a, b]) => s + b - a, 0), chars = lines.reduce((s, l) => s + l.length + 6, 0);
  const pos = k => { for (const [a, b] of spans) { if (k <= b - a + 1e-6) return a + k; k -= b - a; } return spans[spans.length - 1][1]; };
  P.texts = P.texts.filter(x => !x.sub); let k = 0; for (const l of lines) { const a = pos(k + .001), n = (l.length + 6) / chars * total; k += n; const b = Math.max(a + .5, pos(k)), w = l.split(/\s+/); addSub(l, a, b - a, w.map((_, i) => (b - a) * i / w.length)); }
  commit(); panel(); draw(); toast(`Đã rải ${lines.length} câu phụ đề. Kéo trên dòng thời gian nếu lệch.`);
}
function srt() { const f = s => new Date(Math.round(s * 1000)).toISOString().slice(11, 23).replace('.', ','); download(new Blob([P.texts.filter(x => x.sub).sort((a, b) => a.start - b.start).map((x, i) => `${i + 1}\n${f(x.start)} --> ${f(x.start + x.len)}\n${x.text}\n`).join('\n')], { type: 'text/plain' }), 'phu-de.srt'); }
const wrapLine = s => { // ngắt thành các dòng dài gần bằng nhau
  const w = s.trim().split(/\s+/), size = w.join(' ').length, max = RATIOS[P.ratio][0] > RATIOS[P.ratio][1] ? 44 : 24, k = Math.ceil(size / max), out = []; let c = 0;
  for (const q of w) { const at = Math.min(k - 1, Math.floor((c + q.length / 2) / size * k)); out[at] = out[at] ? out[at] + ' ' + q : q; c += q.length + 1; } return out.filter(Boolean).join('\n'); };

/* ---------- Việc chạy lâu, và công cụ nâng cao ở js/pro.js ---------- */
let canStop = false;
async function work(name, fn) { // fn(báo tiến độ, đã bấm dừng chưa). Trả về null khi lỗi
  if (busy) { toast('Đợi việc đang chạy xong đã.'); return null; } pause(); stopAsk = false; canStop = true; busy = name; panel(); let r = null;
  try { r = await fn(p => { busy = `${name}, ${Math.round(p * 100)}%`; const h = $('#busy'); if (h) h.textContent = busy; }, () => stopAsk); if (stopAsk) toast('Đã dừng.'); } catch (e) { console.warn(e); toast(e.message || 'Không làm được.'); }
  busy = ''; canStop = false; panel(); draw(); return r;
}
const ctx = { get P() { return P; }, get L() { return L; }, get t() { return t; }, media, DB, fmt, size, work, commit, pause, draw: () => draw(), panel: () => panel(), seek: x => seek(x), timeline, choose, remove: () => remove(), at: () => at(), frame: o => frame(o), addFiles: f => addFiles(f), still: () => { pause(); clearTimeout(saveT); }, keys: (q, f) => Plus.keys(q, f), addSound: (...a) => addSound(...a), fresh: id => pool.forEach(s => { if (s.m === id) { s.m = s.id = null; s.v.pause(); } }), quality: v => { if (v) { quality = v; level = 0; try { localStorage.setItem('kha-net', v); } catch { } draw(); } return quality; } }; const Pro = Studio.Pro(ctx); try { quality = localStorage.getItem('kha-net') || 'auto'; } catch { }
const Plus = Studio.Plus(ctx, Pro);
const suaCtx = Object.create(ctx, Object.getOwnPropertyDescriptors({ get busy() { return !!busy; }, mine: () => mine(), lookAll: () => lookAll(), loadSong: () => loadSong(), relayout: () => relayout(), holdOk: () => holdOk(), scatter: () => scatter(), captions: () => captions(), undo: () => step(hist, redo), restore: q => { P = q; relayout(); }, pick: id => { cur = id; txt = other = null; }, open: (to, id) => { tab = to; cur = id; txt = other = null; timeline(); panel(); $('#panel').scrollTop = 0; } })); // js/sua.js
/* ---------- Các bảng ---------- */
const small = () => { const o = at(), m = o && media.get(o.c.m); if (!m) return null; const s = m.thumbs[clamp(Render.srcTime(o, t, m) / m.gap | 0, 0, m.thumbs.length - 1)], c = Media.canvas(140, 140); const k = Math.max(140 / s.width, 140 / s.height); c.getContext('2d').drawImage(s, (140 - s.width * k) / 2, (140 - s.height * k) / 2, s.width * k, s.height * k); return c; };
const rec = extra => { const o = at(), f = P.fx, m = o && media.get(o.c.m), a = {}; for (const k in f.adjust) a[k] = f.adjust[k] / 100; return { match: { lut: f.match.ref && m ? Match.lut(m.stats, f.match.ref) : null, strength: f.match.strength / 100, skin: f.match.skin / 100 }, adjust: a, effects: [], ...extra }; };
const check = (text, get, set) => { const c = el('input', { type: 'checkbox', checked: get() }); c.onchange = () => { set(c.checked); commit(); draw(); }; return el('label', { className: 'check' }, c, text); };
const field = (label, value, set, ph = '') => { const i = el('input', { type: 'text', value, placeholder: ph, maxLength: 80 }); i.oninput = () => set(i.value); return el('label', { className: 'field' }, el('span', { textContent: label }), i); };
/* ---------- Lớp chèn, tiếng động, thu âm ---------- */
let songCat = '', tempoT = 0; let sfxCat = 'chuyen', mic = null, auditing = null; const sfxName = q => q.name || Synth.sfxName(q.fx) || 'Tiếng', soundLen = new Map();
Studio.soundFile = async id => { const f = await DB.get('files', id); if (!f) throw new Error('Mất file tiếng'); return new OfflineAudioContext(2, 1, 48000).decodeAudioData(await f.arrayBuffer()); };
async function hear(id, vol = 80) { audio(); try { auditing?.stop(); } catch { } const s = ac.createBufferSource(), g = ac.createGain(); auditing = s; try { s.buffer = await Synth.sfx(id); } catch (e) { return toast('Không nghe được tiếng này.'); } g.gain.value = vol / 100; s.connect(g); g.connect(ac.destination); s.start(); }
async function addSfx(fx, o = {}) { const b = await Synth.sfx(fx), n = { id: Auto.uid(), fx, t: +t.toFixed(2), vol: 70, len: +Math.min(b.duration, 60).toFixed(2), ...o }; P.sfx.push(n); commit(); panel(); if (!o.quiet) hear(fx, n.vol); return n; }
async function addSound(f, name, vol, voice, at) { const id = 'f:' + Auto.uid(); try { await DB.put('files', id, f); const b = await Synth.sfx(id); const n = { id: Auto.uid(), fx: id, name, t: at ?? +t.toFixed(2), vol, len: +b.duration.toFixed(2), ...(voice && { voice: true }) }; P.sfx.push(n); commit(); panel(); toast(`Đã thêm "${name}".`); } catch (e) { console.warn(e); DB.del('files', id).catch(() => {}); toast('Không mở được file tiếng này.'); } }
async function record() {
  if (mic) { mic.stop(); return; } if (!navigator.mediaDevices?.getUserMedia || !self.MediaRecorder) return toast('Trình duyệt này không thu âm được.');
  let st; try { st = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); } catch { return toast('Bạn chưa cho phép dùng micro.'); }
  pause(); if (t > L.T - .3) t = 0; const at = +t.toFixed(2), parts = []; mic = new MediaRecorder(st); mic.ondataavailable = e => e.data.size && parts.push(e.data);
  mic.onstop = async () => { const type = mic.mimeType; mic = null; hush = false; st.getTracks().forEach(q => q.stop()); pause(); panel(); if (parts.length) await addSound(new Blob(parts, { type }), 'Thu âm ' + (P.sfx.filter(q => q.voice).length + 1), 100, true, at); };
  hush = true; mic.start(); panel(); await play();
}
/* Rải tiếng: bụp khi chữ hiện, trầm ở cảnh đầu, dồn lên trước đoạn kết */
async function scatter() {
  const put = [], kind = { pop: 'pop', slam: 'impact', type: 'typing', glitch: 'static', bounce: 'bubble', words: 'pop2', wipe: 'air', reveal: 'air', track: 'whooshdeep', blur: 'air' }; const seen = new Set();
  for (const x of P.texts) if (!x.sub) { const k = Math.round(x.start * 5); if (!seen.has(k)) { seen.add(k); put.push([kind[x.ain] || 'pop2', x.start, 45]); } } for (const o of P.overs) put.push(['pop', o.start, 45]); for (const f of P.fxr) if (f.len < 1 && !f.auto) put.push(['whooshfast', Math.max(0, f.start - .1), 35]);
  if (L.T > 9) put.push(['riser', Math.max(0, L.T - 2.6 - 1.4), 28]); P.sfx = P.sfx.filter(q => !q.auto); for (const [fx, at, vol] of put) if (at < L.T) P.sfx.push({ id: Auto.uid(), fx, t: +at.toFixed(2), vol, len: +(await Synth.sfx(fx)).duration.toFixed(2), auto: true }); P.autoSfx = true; commit(); panel(); toast(`Đã rải ${put.length} tiếng động, thêm tiếng ở các chuyển cảnh.`);
}
function beatFx() { const b = 60 / P.beat.bpm, ids = ['zoompunch', 'rgbsplit', 'flashbeat', 'shake']; P.fxr = P.fxr.filter(f => !f.auto); let i = 0; for (let s = P.beat.first; s < L.T - .3 && i < 80; s += b * 4) if (s > .5) { const d = Studio.findEffect(ids[i % ids.length]) || Studio.findEffect('shake'); P.fxr.push({ id: Auto.uid(), fx: d.id, params: defaults(d), start: +s.toFixed(3), len: Math.min(.45, b), auto: true }); i++; } commit(); panel(); draw(); toast(`Đã rải ${i} hiệu ứng vào đầu mỗi ô nhịp.`); }
async function insert(f, kind, at) {
  if (!f) return; const [m] = await addFiles([f]) || []; if (!m) return panel(); P.lay.push(m.id); const photo = m.kind === 'photo', len = Math.max(.5, Math.min(photo ? 3 : m.dur, L.T - at, kind === 'logo' ? 1e9 : 8));
  const o = { id: Auto.uid(), m: m.id, in: 0, out: kind === 'logo' ? Math.max(.5, L.T - at) : len, start: at, speed: 1, vol: kind === 'pip' ? 100 : 0, x: .5, y: .5, size: 45, rot: 0, round: 14, border: 0, borderColor: '#ffffff', shadow: 45, opacity: 100, shape: 'rect', full: false, key: null, flip: false, ain: 'pop', aout: 'fade', move: 'none', effects: [], voice: '' };
  const tall = RATIOS[P.ratio][1] > RATIOS[P.ratio][0]; if (kind === 'pip') Object.assign(o, { size: tall ? 42 : 28, x: tall ? .74 : .82, y: tall ? .2 : .24 }); if (kind === 'full') Object.assign(o, { full: true, ain: 'none', aout: 'none', move: photo ? 'in' : 'none' }); if (kind === 'logo') Object.assign(o, { size: tall ? 24 : 14, x: tall ? .82 : .9, y: .1, round: 0, shadow: m.alpha ? 0 : 30, ain: 'fade' }); if (kind === 'key') { const [a, b] = RATIOS[P.ratio]; Object.assign(o, { size: Math.min(100, Math.round(100 * (b / a) * (m.w / m.h))), round: 0, shadow: 0, ain: 'none', aout: 'none', key: { color: keyColor(m), tol: 40, soft: 25, spill: 80 } }); if (o.size < 100) o.size = Math.max(o.size, 60); }
  if (photo && kind !== 'logo') o.out = len; P.overs.push(o); choose('o', o.id); tab = 'chen'; commit(); seek(Math.min(L.T - .02, at + .4)); timeline(); panel();
}
function keyColor(m) { const c = m.thumbs[0], d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let r = 0, g = 0, b = 0, n = 0; for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (x < 4 || x > c.width - 5 || y < 4) { const i = (y * c.width + x) * 4; if (Math.max(d[i + 1], d[i + 2]) > d[i] * 1.25 + 12) { r += d[i]; g += d[i + 1]; b += d[i + 2]; n++; } } return n > 40 ? '#' + [r, g, b].map(v => Math.round(v / n).toString(16).padStart(2, '0')).join('') : '#00d040'; }
function layer(p, q) {
  const m = media.get(q.m), s = (n, k, min, max, o = {}) => slider(n, () => q[k], v => q[k] = v, { min, max, ...o }), video = m?.kind === 'video';
  p.append(el('div', { className: 'row' }, btn('‹ Xong', () => { other = null; timeline(); panel(); }), btn('Nhân đôi', copy), btn('Xoá', remove)), h2((m?.name || '').slice(0, 30)), check('Phủ cả khung hình', () => q.full, v => { q.full = v; setTimeout(panel); }));
  if (!q.full) p.append(hint('Kéo hình trên màn xem để dời, kéo nút góc để đổi cỡ và xoay.'), s('Cỡ', 'size', 5, 200, { def: 45 }), el('div', { className: 'row' }, ...[['↖', .24, .18], ['↗', .76, .18], ['Giữa', .5, .5], ['↙', .24, .82], ['↘', .76, .82]].map(([n, x, y]) => btn(n, () => { q.x = x; q.y = y; commit(); draw(); }))));
  if (video) p.append(slider('Tốc độ', () => q.speed, v => q.speed = v, { min: .25, max: 4, step: .05, def: 1, unit: 'x' }), s('Âm lượng', 'vol', 0, 200, { def: 100 }));
  p.append(s('Độ rõ', 'opacity', 0, 100, { def: 100 })); if (!q.full && !q.key) p.append(h2('Khung'), choices([['rect', 'Chữ nhật'], ['circle', 'Tròn']], () => q.shape, v => q.shape = v), s('Bo góc', 'round', 0, 100), s('Viền', 'border', 0, 40), UI.color('Màu viền', () => q.borderColor, v => q.borderColor = v), s('Bóng đổ', 'shadow', 0, 100));
  p.append(h2('Hiện ra'), choices([['none', 'Ngay lập tức'], ['fade', 'Mờ dần'], ['pop', 'Bật ra'], ['up', 'Trồi lên'], ['side', 'Lướt từ cạnh']], () => q.ain, v => { q.ain = v; seek(q.start); setTimeout(play, 60); }), h2('Biến mất'), choices([['none', 'Ngay lập tức'], ['fade', 'Mờ dần'], ['pop', 'Thu nhỏ'], ['up', 'Tụt xuống'], ['side', 'Lướt ra cạnh']], () => q.aout, v => q.aout = v));
  p.append(...Plus.keys(q, true)); Plus.mix(p, q); Pro.people(p, q, true); if (!q.full) p.append(el('div', { className: 'row' }, ...Pro.track(q))); Plus.sound(p, q);
  if (q.full) p.append(h2('Máy quay chuyển động'), choices(MOVES, () => q.move, v => q.move = v)); p.append(check('Lật ngang', () => q.flip, v => q.flip = v), h2('Xoá phông một màu'), check('Bật xoá phông', () => !!q.key, v => { q.key = v ? { color: keyColor(m), tol: 40, soft: 25, spill: 80 } : null; setTimeout(panel); }));
  if (q.key) { const k = (n, z, def) => slider(n, () => q.key[z], v => q.key[z] = v, { min: 0, def }); p.append(UI.color('Màu phông', () => q.key.color, v => q.key.color = v), k('Độ mạnh', 'tol', 40), k('Mềm viền', 'soft', 25), k('Khử ám xanh', 'spill', 80)); }
}
const MOVES = [['none', 'Đứng yên'], ['in', 'Tiến vào'], ['out', 'Lùi ra'], ['left', 'Lia trái'], ['right', 'Lia phải'], ['up', 'Lia lên'], ['down', 'Lia xuống'], ['deep', 'Tiến sâu'], ['snap', 'Giật vào'], ['punch', 'Phóng giữa câu'], ['step', 'Phóng từng nấc'], ['hand', 'Cầm tay'], ['swing', 'Đung đưa'], ['roll', 'Nghiêng dần']];
/* Đóng băng: chụp khung hình đang xem thành ảnh rồi chen vào giữa clip */
async function freeze() {
  pause(); const o = at(), m = o && media.get(o.c.m); if (m?.kind !== 'video') return toast('Đưa vạch trắng vào một clip video trước.'); const s = Render.srcTime(o, t, m), v = el('video', { muted: true, playsInline: true, preload: 'auto', src: m.url }); toast('Đang chụp khung hình…');
  try { await new Promise((ok, no) => { v.onloadeddata = () => { v.onseeked = ok; v.currentTime = Math.max(.001, s); }; v.onerror = no; setTimeout(no, 15000); }); } catch { return toast('Không chụp được khung hình này.'); }
  const c = Media.canvas(m.w, m.h); c.getContext('2d').drawImage(v, 0, 0, c.width, c.height); v.removeAttribute('src'); const f = new File([await new Promise(r => c.toBlob(r, 'image/jpeg', .95))], 'Khung đóng băng.jpg', { type: 'image/jpeg' }), [n] = await addFiles([f]) || []; if (!n) return panel(); P.lay.push(n.id);
  const pic = Auto.clip(n, 0, 1.2, { zoom: o.c.zoom, x: o.c.x, y: o.c.y, rot: o.c.rot || 0, flip: o.c.flip, fit: o.c.fit, move: 'none', effects: clone(o.c.effects) }), i = P.clips.indexOf(o.c); if (s - o.c.in > .1 && o.c.out - s > .1) { split(); P.clips.splice(i + 1, 0, pic); } else P.clips.splice(s - o.c.in > .1 ? i + 1 : i, 0, pic);
  cur = pic.id; commit(); panel(); draw(); toast('Đã đóng băng 1,2 giây. Kéo mép để đổi độ dài.');
}
async function reverse() {
  const c = target(), m = media.get(c.m); if (c.orig) { Object.assign(c, c.orig); delete c.orig; commit(); panel(); return draw(); } if (m.kind !== 'video') return; if (c.out - c.in > 30) return toast('Chỉ tua ngược được đoạn tới 30 giây. Hãy cắt ngắn clip trước.');
  pause(); busy = 'Đang tạo bản tua ngược'; panel(); try { const f = await Studio.Export.reverse(m, c.in, c.out, p => { busy = `Đang tạo bản tua ngược, ${Math.round(p * 100)}%`; const h = $('#busy'); if (h) h.textContent = busy; }); busy = ''; const [n] = await addFiles([f]) || []; if (!n) throw new Error('không đọc lại được'); P.lay.push(n.id); c.orig = { m: c.m, in: c.in, out: c.out }; c.m = n.id; c.in = 0; c.out = n.dur; commit(); toast('Đã tua ngược clip này.'); } catch (e) { console.error(e); toast('Không tua ngược được: ' + e.message); } busy = ''; panel(); draw();
}
async function loadCube(q) { try { const f = await DB.get('kv', 'cube:' + q.id); if (f) Studio.Cubes.set(q.id, Studio.readCube(f)); } catch (e) { console.warn(e); } }

const PANELS = {
  dung(p) {
    const tpl = Auto.TEMPLATES.find(x => x.id === auto.tpl), g = el('div', { className: 'tpl' }), md = el('div', { className: 'media' });
    for (const m of mine()) { const s = m.thumbs[m.thumbs.length >> 1], c = el('canvas', { width: s.width, height: s.height, title: m.name }); c.getContext('2d').drawImage(s, 0, 0); md.append(c); }
    for (const x of Auto.TEMPLATES) g.append(el('button', { type: 'button', className: x.id === auto.tpl ? 'on' : '', onclick: () => { auto.tpl = x.id; auto.title = auto.end = null; panel(); } }, el('b', { textContent: x.name }), el('small', { textContent: x.about })));
    const tg = el('select'); for (const [v, n] of [[0, 'Tự chọn cho vừa'], [15, 'Khoảng 15 giây'], [30, 'Khoảng 30 giây'], [60, 'Khoảng 1 phút'], [180, 'Khoảng 3 phút']]) tg.append(el('option', { value: v, textContent: n, selected: v === auto.target })); tg.onchange = () => auto.target = +tg.value;
    if (dungRoi()) Studio.Sua.panel(p, suaCtx); ideaPanel(p); if (style) mimicPanel(p); p.append(h2(`${mine().length} clip và ảnh`), md, filePick('Thêm clip hoặc ảnh', 'video/*,image/*', start, 'btn', true)); if (!style) mimicPanel(p); p.append(h2(style ? 'Hoặc dựng theo kiểu có sẵn' : 'Hoặc chọn kiểu có sẵn'), g,
      field('Chữ mở đầu', auto.title ?? tpl.title, v => auto.title = v, 'Để trống nếu không cần'), field('Chữ kết thúc', auto.end ?? tpl.end, v => auto.end = v, 'Để trống nếu không cần'), el('label', { className: 'field' }, el('span', { textContent: 'Độ dài' }), tg));
    const talk = el('input', { type: 'checkbox', checked: auto.talk }); talk.onchange = () => auto.talk = talk.checked; const sb = el('input', { type: 'checkbox', checked: auto.sub }); sb.onchange = () => auto.sub = sb.checked;
    p.append(el('label', { className: 'check' }, talk, 'Giữ lời nói, tự cắt khoảng lặng'), el('label', { className: 'check' }, sb, 'Tự làm phụ đề tiếng Việt'), btn(P.texts.length || hist.length ? 'Tự dựng lại' : 'Tự dựng', build, style || idea.open || dungRoi() ? '' : 'main big'), hint('Web tự chọn đoạn nét và có chuyển động, cắt theo nhịp nhạc, thêm chuyển cảnh, màu và chữ. Dựng lại sẽ thay bản hiện tại, bấm hoàn tác để quay về. Muốn dùng nhạc của bạn thì chọn ở tab Nhạc trước.'),
      h2('Khung hình'), choices(Object.keys(RATIOS).map(k => [k, k]), () => P.ratio, v => P.ratio = v), check('Viền đen kiểu phim', () => P.bars, v => P.bars = v), check('Kết thúc mờ dần', () => P.fade, v => P.fade = v), slider('Giật theo nhịp', () => P.pulse * 100, v => P.pulse = v / 100, { min: 0 }),
      ''); Plus.perf(p); Pro.extra(p); p.append(btn('Xem phím tắt', phim), btn('Bắt đầu dự án mới', function () { if (!this.dataset.sure) { this.dataset.sure = 1; this.textContent = 'Bấm lần nữa để xoá dự án này'; return; } pause(); DB.clear('files').catch(() => {}); DB.del('kv', 'project').catch(() => {}); clearTimeout(saveT); location.reload(); }));
  },
  clip(p) {
    const c = target(); if (!c) return; const m = media.get(c.m), i = P.clips.indexOf(c), s = (n, k, min, max, o = {}) => slider(n, () => c[k], v => c[k] = v, { min, max, ...o });
    p.append(h2(`Clip ${i + 1}: ${m.name.slice(0, 28)}`), hint('Kéo hai mép trắng trên dòng thời gian để cắt ngắn hoặc kéo dài.'));
    const o0 = L.items[i], u = () => clamp((t - o0.start) / o0.len, 0, 1), key = (n, k, min, max) => slider(n, () => +(c.kf?.length ? Render.pose(c, u())[k] : c[k] || 0).toFixed(1), v => { if (c.kf?.length) { const p0 = u(); let q = c.kf.find(z => Math.abs(z.p - p0) < .02); if (!q) { q = { p: p0, ...Render.pose(c, p0) }; c.kf.push(q); c.kf.sort((a, b) => a.p - b.p); } q[k] = v; } else c[k] = v; }, { min, max });
    if (m.kind === 'video') p.append(slider('Tốc độ', () => c.speed, v => c.speed = v, { min: .25, max: 4, step: .05, def: 1, unit: 'x' }), s('Âm lượng', 'vol', 0, 200, { def: 100 }), h2('Tốc độ lên xuống'), choices([['', 'Đều'], ...Object.entries(Render.RAMPS).map(([id, q]) => [id, q[0]]), ['tay', 'Tự vẽ']], () => c.ramp || '', v => { c.ramp = v || null; if (v === 'tay') { c.rv ||= [1, 2.5, .5, 2.5, 1]; } setTimeout(panel); relayout(); t = L.items[i].start; setTimeout(() => { follow(); play(); }, 60); }),
      el('div', { className: 'row' }, btn('Đóng băng khung này', freeze), btn(c.orig ? 'Bỏ tua ngược' : 'Tua ngược', reverse), btn('Tách từng cảnh', () => Plus.scenes(c))));
    if (m.kind === 'video') { Plus.speed(p, c); Plus.sound(p, c); } p.append(h2('Khung hình')); Plus.follow(p, c); p.append(key('Phóng to', 'zoom', 0, 100), key('Trái / phải', 'x', -100, 100), key('Lên / xuống', 'y', -100, 100), key('Xoay', 'rot', -45, 45), check('Lật ngang', () => c.flip, v => c.flip = v),
      c.kf?.length ? el('div', { className: 'row chips' }, ...c.kf.map((q, k) => btn(`Mốc ${k + 1}`, () => { seek(o0.start + q.p * o0.len * .999); setTimeout(panel, 60); }, Math.abs(q.p - u()) < .02 ? 'on' : '')), btn('Bỏ các mốc', () => { const q = Render.pose(c, u()); Object.assign(c, { zoom: q.zoom, x: q.x, y: q.y, rot: q.rot, kf: null }); commit(); panel(); draw(); })) : btn('Tự đặt chuyển động bằng mốc', () => { const q = { zoom: c.zoom, x: c.x, y: c.y, rot: c.rot || 0 }; c.kf = [{ p: 0, ...q }, { p: 1, ...q, zoom: q.zoom + 15 }]; c.move = 'none'; commit(); seek(o0.start + o0.len * .999); panel(); toast('Đã đặt mốc đầu và mốc cuối. Đưa vạch trắng tới đâu rồi kéo thanh trượt, web tự thêm mốc ở đó.'); }), h2('Kiểu khung'), choices([['cover', 'Đầy khung'], ['blur', 'Giữ nguyên, nền mờ'], ['contain', 'Nền đen']], () => c.fit, v => c.fit = v)); { const k0 = c.kf && [...c.kf].reverse().find(z => z.p <= u() + .001); if (k0) p.append(el('span', { className: 'hint', textContent: 'Kiểu đi từ mốc này sang mốc sau' }), ...Plus.easing(k0)); } Pro.people(p, c); Plus.aura(p, c); Pro.steady(p, c); Pro.colour(p, c); Plus.clipColour(p, c); p.append(
      h2('Máy quay chuyển động'), choices(MOVES, () => c.move, v => { c.move = v; relayout(); t = L.items[i].start + L.items[i].tr; setTimeout(() => { follow(); play(); }, 60); }));
    const talk = m.kind === 'video' ? Media.speech(m).filter(([a, b]) => b > c.in + .1 && a < c.out - .1) : [];
    if (talk.length > 1) p.append(btn('Cắt khoảng lặng trong clip này', () => { const parts = talk.map(([a, b], k) => ({ ...clone(c), id: Auto.uid(), in: Math.max(a, c.in), out: Math.min(b, c.out), zoom: c.zoom + (k % 2 ? 8 : 0), tr: k ? { id: 'none', d: .4 } : c.tr })); P.clips.splice(i, 1, ...parts); cur = parts[0].id; commit(); panel(); draw(); toast(`Đã cắt thành ${parts.length} đoạn có tiếng nói.`); }));
    if (i) { const h = h2('Chuyển cảnh vào clip này'); h.id = 'trs'; const at2 = (q, s) => { const m = media.get(q.m); return m.thumbs[clamp(s / m.gap | 0, 0, m.thumbs.length - 1)]; }, pv = P.clips[i - 1], [w, h2_] = RATIOS[P.ratio];
      p.append(h); UI.transitions(p, { get: () => c.tr.id, set: v => { c.tr = { id: v, d: Studio.findTransition(v).d || .4 }; relayout(); const k = Studio.findTransition(v); if (k.hold || k.chu) holdOk().then(n => { draw(); if (n) toast(k.hold ? 'Không thấy chủ thể ở cuối cảnh trước, nên chỗ này chỉ tối dần rồi bừng cảnh mới.' : 'Không thấy chủ thể rõ trong cảnh này, nên web dùng mảng cắt chéo thay vào.'); }); const o = L.items[i]; t = Math.max(0, o.start - .3); setTimeout(() => { follow(); play(); }, 60); }, a: at2(pv, pv.out - .2), b: at2(c, c.in + .2), w, h: h2_ }); if (Studio.findTransition(c.tr.id)?.color) p.append(UI.color('Màu ở giữa', () => c.tr.color || Studio.findTransition(c.tr.id).color, v => c.tr.color = v)); p.append(slider('Thời lượng', () => c.tr.d, v => c.tr.d = v, { min: .1, max: 2, def: .5, unit: 's' }),
      btn('Đổi chuyển cảnh khác cho mỗi chỗ nối', () => { const hop = { co: ['fade', 'none', 'blurfade'], may: ['whip', 'warpin', 'elastic', 'whipup', 'roll'], truot: ['slide', 'cover', 'stack', 'strips', 'slideup'], hinh: ['circle', 'brush', 'paper', 'diamond'], sang: ['leak', 'bloom', 'sweep', 'burn'], nhieu: ['rgb', 'slices', 'glitch', 'pixelate'], bachieu: ['cube', 'page', 'doors', 'cubeup'], phim: ['smoke', 'luma', 'double', 'shutter'] }[Studio.findTransition(c.tr.id)?.cat || 'co']; let z = 0; P.clips.forEach((q, k) => { if (!k) return; const v = hop[z++ % hop.length]; q.tr = { id: v, d: Studio.findTransition(v).d || .4 }; }); commit(); panel(); draw(); toast('Đã xoay vòng các kiểu cùng nhóm cho cả video.'); }), btn('Dùng cho mọi chỗ nối', () => { P.clips.forEach((q, k) => { if (k) q.tr = { ...c.tr }; }); commit(); draw(); toast('Đã áp cho mọi chỗ nối.'); })); }
  },
  chu(p) {
    const x = txtSel(), place = (list, len = 3) => { const t0 = Math.min(t, Math.max(0, L.T - .5)), g = list.length > 1 ? Auto.uid() : null, made = list.map(({ at = 0, ...o }) => { const q = Auto.textAt({ ain: 'pop', ...o }, Math.min(t0 + at, Math.max(0, L.T - .4)), 1); q.len = Math.max(.4, Math.min(len - at, L.T - q.start)); q.keep = true; if (g) q.g = g; P.texts.push(q); return q; }); txt = made[made.length > 1 ? made.findIndex(q => q.size === Math.max(...made.map(z => z.size))) : 0].id; cur = null; commit(); seek(Math.min(L.T - .05, t0 + Math.min(1.4, len / 2))); panel(); $('#panel').scrollTop = 0; };
    if (x) {
      const an = (n, k, list) => [h2(n), choices(list, () => x[k], v => { x[k] = v; t = k === 'aout' ? Math.max(x.start, x.start + x.len - 1.6) : x.start; setTimeout(() => { follow(); play(); const end = Math.min(L.T, x.start + x.len) - (k === 'aout' ? 0 : Math.max(0, x.len - 2.4)); const w = () => { if (playing) t >= end - .03 ? pause() : requestAnimationFrame(w); }; requestAnimationFrame(w); }, 60); })];
      const mates = x.g ? P.texts.filter(q => q.g === x.g) : [], all = P.texts.filter(q => q.sub), open = q => { txt = q.id; if (t < q.start || t >= q.start + q.len) seek(q.start + Math.min(.6, q.len / 2)); timeline(); panel(); draw(); };
      const top = [el('div', { className: 'row' }, btn('‹ Xong', () => { txt = null; timeline(); panel(); draw(); }), btn('Xoá', remove), ...(mates.length > 1 ? [btn('Xoá cả cụm', () => { P.texts = P.texts.filter(q => q.g !== x.g); txt = null; commit(); panel(); draw(); })] : [])), el('div', { className: 'row chips' }, Pro.behind(x), ...Pro.track(x))];
      if (mates.length > 1) { const r = el('div', { className: 'row chips' }); for (const q of mates) r.append(btn(q.text.split('\n')[0].slice(0, 18) || '(trống)', () => open(q), q === x ? 'on' : '')); top.push(hint('Cụm chữ này gồm:'), r); }
      if (x.sub && all.length > 1) top.push(btn('Dùng kiểu này cho mọi phụ đề', () => { const { text, id, start, len, m, s, sl, wt, times, acc, g, ...st } = x; all.forEach(q => Object.assign(q, clone(st))); commit(); draw(); toast('Đã áp cho mọi phụ đề.'); }));
      if (x.hi) top.push(UI.color('Màu từ đang nói', () => x.hi, v => x.hi = v));
      UI.textControls(p, x, { top, motion: () => [slider('Bắt đầu', () => x.start, v => x.start = v, { min: 0, max: Math.max(1, L.T), step: .1, unit: 's' }), slider('Hiện trong', () => x.len, v => x.len = v, { min: .2, max: Math.max(5, L.T), step: .1, def: 3, unit: 's' }), slider('Tốc độ hiện', () => x.ad || 0, v => x.ad = v, { min: 0, max: 3, step: .1, unit: 's' }), hint('Tốc độ hiện để 0 thì web tự chọn.'), ...(x.sub ? [] : Plus.keys(x)), ...an('Lúc hiện ra', 'ain', Motion.ins), ...an('Trong lúc hiện', 'loop', Motion.loops), ...an('Lúc biến mất', 'aout', Motion.outs)] });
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
    const nav = el('div', { className: 'seg' }); for (const [id, n] of [['nhac', 'Nhạc nền'], ['tieng', 'Tiếng động'], ['thu', 'Thu âm']]) nav.append(btn(n, () => { nhacTab = id; other = null; timeline(); panel(); $('#panel').scrollTop = 0; }, nhacTab === id ? 'on' : '')); p.append(nav);
    const q = oSel('s'); if (q) { p.append(el('div', { className: 'row' }, btn('‹ Xong', () => { other = null; timeline(); panel(); }), btn('Nghe', () => hear(q.fx, q.vol)), btn('Xoá', remove)), h2(sfxName(q)), slider('Âm lượng', () => q.vol, v => q.vol = v, { min: 0, max: 200, def: 70 }), slider('Bắt đầu lúc', () => q.t, v => q.t = v, { min: 0, max: Math.max(1, L.T), step: .01, unit: 's' }), hint('Kéo thanh vàng trên dòng thời gian để dời tiếng.')); return; }
    if (nhacTab === 'nhac') {
      const m = P.music, g = el('div', { className: 'tpl' }), cats = el('div', { className: 'row chips' }), now = m.kind === 'synth' && m.id ? Synth.parse(m.id) : {}, card = (x, go, sub, on) => el('button', { type: 'button', className: on ? 'on' : '', onclick: async () => { await go(); play(); } }, el('b', { textContent: x.name }), el('small', { textContent: sub }));
      const fill = () => { g.replaceChildren(...Synth.TRACKS.filter(x => !songCat || x.cats.includes(songCat)).map(x => card(x, async () => { toast('Đang soạn nhạc…'); await setSong('synth', x.id); }, `${x.mood}. ${x.bpm} nhịp`, now.id === x.id && !now.bpm))); [...cats.children].forEach((b, i) => { b.className = Synth.musicCats[i][0] === songCat ? 'on' : ''; }); }; for (const [id, n] of Synth.musicCats) cats.append(btn(n, () => { songCat = id; fill(); })); fill();
      p.append(filePick('Chọn nhạc của bạn', 'audio/*,.mp3,.m4a,.wav,.aac,.ogg', async f => { if (!f) return; toast('Đang tìm nhịp của bài…'); await setSong('file', f.name.slice(0, 60), f); if (song) toast(`Bài này khoảng ${Math.round(song.bpm)} nhịp mỗi phút. Bấm Tự dựng để cắt lại theo nhạc.`); }, 'btn main'));
      if (song) p.append(slider('Âm lượng nhạc', () => m.vol, v => m.vol = v, { min: 0, def: 55 }), m.kind === 'file' ? slider('Bắt đầu từ', () => m.from, v => { m.from = v; beatGrid(); }, { min: 0, max: Math.max(1, song.buffer.duration - 2), step: .1, unit: 's' }) : '', m.kind === 'file' ? slider('Nhịp mỗi phút', () => m.bpm || song.bpm, v => { m.bpm = v; beatGrid(); }, { min: 60, max: 180, step: .5, def: song.bpm }) : '', m.kind === 'file' ? slider('Nhanh / chậm, giữ giọng', () => Math.round((m.tempo || 1) * 100), v => { clearTimeout(tempoT); tempoT = setTimeout(async () => { pause(); const k = v / 100 / (m.tempo || 1); m.tempo = v / 100; m.from /= k; m.bpm = null; toast('Đang chỉnh tốc độ nhạc…'); await loadSong(); commit(); timeline(); panel(); toast('Đã chỉnh xong.'); }, 500); }, { min: 70, max: 140, def: 100, unit: '%' }) : '', m.env ? check('Nhạc to nhỏ theo mẫu', () => !m.flat, v => m.flat = !v) : '', check('Nhạc tự nhỏ lại khi có tiếng nói', () => m.duck, v => m.duck = v), check('Lúc xuất, đưa âm lượng về chuẩn mạng xã hội', () => P.loud, v => P.loud = v), slider('Hình đập theo nhịp', () => Math.round(P.pulse * 100), v => P.pulse = v / 100, { min: 0 }), btn('Bỏ nhạc', () => setSong(null, null)));
      if (song) Plus.music(p); p.append(slider('Tiếng trong clip', () => P.voice, v => P.voice = v, { min: 0, max: 200, def: 100 }), ...(m.like ? [h2('Gần nhạc của mẫu nhất'), el('div', { className: 'tpl' }, ...Studio.Listen.rank(m.like).slice(0, 6).map(x => card(x, () => likeSong(x.id), `Theo mẫu, ${Math.round(m.like.bpm)} nhịp`, now.id === x.id && now.bpm)))] : []), h2(`Nhạc có sẵn (${Synth.TRACKS.length} bài)`), cats, g, hint('Nhạc có sẵn do web tự tạo nên không dính bản quyền. Nhạc của bạn thì bạn tự lo phần bản quyền khi đăng.'));
    } else if (nhacTab === 'tieng') {
      const chips = el('div', { className: 'row chips' }), list = el('div', { className: 'sfxs' }), fill = () => { list.replaceChildren(...Synth.SFX.filter(x => x[2] === sfxCat).map(([id, n]) => el('div', { className: 'item' }, btn('▶  ' + n, () => hear(id, 80)), btn('Chèn', () => addSfx(id, { vol: sfxCat === 'nen' ? 30 : 70 }))))); [...chips.children].forEach((b, i) => b.className = Synth.sfxCats[i][0] === sfxCat ? 'on' : ''); };
      for (const [id, n] of Synth.sfxCats) chips.append(btn(n, () => { sfxCat = id; fill(); })); fill();
      p.append(check('Tự thêm tiếng cho chuyển cảnh', () => P.autoSfx, v => P.autoSfx = v), btn('Tự rải tiếng động cho cả video', scatter), chips, list, filePick('Tải tiếng động của bạn', 'audio/*,.mp3,.m4a,.wav,.aac,.ogg', async f => { if (f) await addSound(f, f.name.replace(/\.[^.]+$/, '').slice(0, 40), 80); }, 'btn'), hint('Bấm tên để nghe thử, bấm Chèn để đặt tại vạch trắng.'));
      const mineS = P.sfx.filter(x => !x.voice).sort((a, b) => a.t - b.t); if (mineS.length) { p.append(h2(`Đã chèn (${mineS.length})`)); for (const x of mineS) p.append(el('div', { className: 'item' }, btn(`${fmt(x.t)}  ${sfxName(x)}`, () => { choose('s', x.id); seek(x.t); timeline(); panel(); }), btn('Xoá', () => { P.sfx = P.sfx.filter(z => z !== x); commit(); panel(); }))); }
    } else {
      p.append(btn(mic ? '■  Dừng thu' : '●  Thu âm từ vạch trắng', record, 'main big'), hint(mic ? 'Đang thu. Nói vào micro, video chạy theo để bạn khớp lời.' : 'Nên đeo tai nghe. Video sẽ chạy không tiếng trong lúc bạn đọc lời, thu xong lời nằm đúng chỗ đó.'));
      p.append(filePick('Tải file lời đọc có sẵn', 'audio/*,.mp3,.m4a,.wav,.aac,.ogg', async f => { if (f) await addSound(f, f.name.replace(/\.[^.]+$/, '').slice(0, 40), 100, true); }, 'btn'));
      const l = P.sfx.filter(x => x.voice); if (l.length) { p.append(h2('Lời đọc')); for (const x of l) p.append(el('div', { className: 'item' }, btn(`${fmt(x.t)}  ${sfxName(x)}`, () => { choose('s', x.id); seek(x.t); timeline(); panel(); }), btn('Xoá', () => { P.sfx = P.sfx.filter(z => z !== x); commit(); panel(); }))); }
      const c = target(); if (c && media.get(c.m)?.kind === 'video') p.append(h2('Đổi giọng trong clip đang chọn'), choices(Studio.Voice.LIST, () => c.voice || '', v => { c.voice = v; setTimeout(() => { const o = L.items.find(o => o.c === c); if (o) { t = o.start + o.tr; follow(); play(); } }, 60); }), btn('Dùng giọng này cho mọi clip', () => { P.clips.forEach(q => q.voice = c.voice || ''); commit(); toast('Đã đổi giọng cho mọi clip.'); }));
    }
  },
  fx(p) {
    const c = target(); p.append(choices([['all', 'Cả video'], ['clip', 'Clip đang chọn'], ['doan', 'Một đoạn']], () => scope, v => { scope = v; if (v !== 'doan') other = null; setTimeout(() => { timeline(); panel(); }); }, 'row')); if (scope === 'clip' && c && cur !== c.id) { cur = c.id; timeline(); }
    if (scope !== 'doan') return UI.effects(p, scope === 'clip' && c ? c.effects : P.fx.effects, small(), rec, true);
    const q = oSel('f'), def = q && Studio.findEffect(q.fx);
    if (def) { p.append(el('div', { className: 'row' }, btn('‹ Xong', () => { other = null; timeline(); panel(); }), btn('Nhân đôi', copy), btn('Xoá', remove)), h2(def.name)); for (const z of def.params) p.append(z.type === 'color' ? UI.color(z.name, () => q.params[z.id], v => q.params[z.id] = v) : slider(z.name, () => q.params[z.id], v => q.params[z.id] = v, z)); p.append(slider('Bắt đầu', () => q.start, v => q.start = v, { min: 0, max: Math.max(1, L.T), step: .01, unit: 's' }), slider('Kéo dài', () => q.len, v => q.len = v, { min: .1, max: Math.max(2, L.T), step: .05, def: 1.5, unit: 's' })); }
    else p.append(hint('Chọn một hiệu ứng bên dưới. Nó chỉ chạy một đoạn từ vạch trắng, rồi bạn kéo thanh xanh trên dòng thời gian để đổi chỗ và độ dài.'), btn('Thêm lớp điều chỉnh màu', () => { const d = Studio.findEffect('lopmau'), n = { id: Auto.uid(), fx: 'lopmau', params: defaults(d), start: +t.toFixed(2), len: +Math.max(.3, L.T - t).toFixed(2) }; P.fxr.push(n); choose('f', n.id); commit(); panel(); $('#panel').scrollTop = 0; draw(); toast('Lớp này đổi màu mọi thứ nằm dưới nó. Kéo thanh xanh để đổi chỗ và độ dài.'); }), P.beat ? btn('Rải chớp nháy theo nhịp nhạc', beatFx) : '');
    if (!def && P.fxr.length) for (const f of [...P.fxr].sort((a, b) => a.start - b.start)) p.append(el('div', { className: 'item' }, btn(`${fmt(f.start)}  ${Studio.findEffect(f.fx)?.name}`, () => { choose('f', f.id); seek(f.start + .1); timeline(); panel(); }), btn('Xoá', () => { P.fxr = P.fxr.filter(z => z !== f); commit(); panel(); draw(); })));
    UI.effects(p, [], small(), rec, true, d => { const n = { id: Auto.uid(), fx: d.id, params: defaults(d), start: +t.toFixed(2), len: Math.max(.3, Math.min(1.5, L.T - t)) }; P.fxr.push(n); choose('f', n.id); t = Math.min(L.T - .02, n.start + .2); commit(); follow(); panel(); $('#panel').scrollTop = 0; draw(); });
  },
  chen(p) {
    const q = oSel('o'); if (q) return layer(p, q); if (oSel('h')) return Pro.mask(p, oSel('h')); const at0 = () => +t.toFixed(2);
    p.append(h2('Chèn chồng lên video, tại vạch trắng'), filePick('Khung nhỏ ở góc', 'video/*,image/*', f => insert(f, 'pip', at0()), 'btn main'), hint('Video hoặc ảnh nhỏ nằm trên hình chính, ví dụ mặt bạn đang nói.'),
      filePick('Phủ cả khung (cảnh minh hoạ)', 'video/*,image/*', f => insert(f, 'full', at0()), 'btn'), hint('Hình đổi sang cảnh khác mà tiếng nói bên dưới vẫn chạy.'), filePick('Logo hoặc nhãn dán', 'image/*', f => insert(f, 'logo', at0()), 'btn'), hint('Ảnh PNG nền trong sẽ giữ nguyên phần trong suốt.'), filePick('Clip phông xanh', 'video/*,image/*', f => insert(f, 'key', at0()), 'btn'), hint('Web tự xoá nền xanh lá, bạn chỉnh thêm nếu còn viền.'));
    Pro.masks(p); if (P.overs.length) { p.append(h2(`Đã chèn (${P.overs.length})`)); for (const o of [...P.overs].sort((a, b) => a.start - b.start)) p.append(el('div', { className: 'item' }, btn(`${fmt(o.start)}  ${media.get(o.m)?.name || ''}`, () => { choose('o', o.id); seek(o.start + .4); timeline(); panel(); }), btn('Xoá', () => { P.overs = P.overs.filter(z => z !== o); commit(); panel(); draw(); }))); }
  },
  mau(p) {
    const f = P.fx; p.append(h2('Lấy màu theo mẫu'), filePick(refFrames.length ? 'Đổi mẫu khác' : 'Chọn video hoặc ảnh mẫu', 'video/*,image/*', sample, 'btn main')); for (const s of [...new Set([style, ...styles])].filter(s => s?.ref).slice(0, 3)) p.append(btn(`Lấy màu của "${s.name.slice(0, 28)}"`, () => takeColour(s)));
    if (refFrames.length > 1) { const g = el('div', { className: 'grid frames' }); g.append(btn('Cả video', () => pick(-1), 'all')); refFrames.forEach((q, i) => { const c = el('canvas', { width: q.width, height: q.height }); c.getContext('2d').drawImage(q, 0, 0); const b = btn('', () => pick(i)); b.ariaLabel = 'Khung hình ' + (i + 1); b.append(c); g.append(b); }); p.append(g); }
    if (f.match.ref) p.append(slider('Độ giống', () => f.match.strength, v => f.match.strength = v, { min: 0, def: 85 }), slider('Giữ màu da', () => f.match.skin, v => f.match.skin = v, { min: 0, def: 65 }), refFrames.length ? el('div', { className: 'row' }, btn('Dò hiệu ứng', () => { const { found } = Detect.run(refFrames); for (const q of found) if (!f.effects.some(e => e.id === q.id)) f.effects.push({ id: q.id, params: defaults(Studio.findEffect(q.id), q.params) }); commit(); draw(); toast(found.length ? 'Đã bật: ' + found.map(q => Studio.findEffect(q.id).name).join(', ') : 'Không thấy hiệu ứng quen thuộc nào.'); }), btn('Xuất phiếu mẫu', () => Detect.sheet(refFrames, Detect.run(refFrames)).toBlob(b => download(b, 'phieu-mau.jpg'), 'image/jpeg', .9))) : '', btn('Bỏ mẫu', () => { f.match.ref = null; f.effects = f.effects.filter(e => !e.mau); refFrames = []; commit(); panel(); draw(); }));
    else p.append(hint('Mỗi clip được chỉnh riêng để cả video cùng một tông màu với mẫu.'));
    Plus.scopes(p); p.append(h2('Chỉnh màu cả video'), btn('Tự cân sáng và màu từng clip', Pro.autoAll)); UI.adjust(p, () => f.adjust); p.append(h2('Đường cong')); UI.curves(p, () => f.curve ||= {}, small()); UI.grade(p, f); Plus.fold(p, 'banhxeall', 'Bánh xe màu, chỉnh riêng một màu', b => Studio.Grade.panel(b, () => f, Plus.dropper), f.pro && Studio.Grade.active(f.pro));
    p.append(h2('Bảng màu .cube'), f.cube ? el('div', { className: 'item' }, btn(f.cube.name, () => {}), btn('Bỏ', () => { f.cube = null; commit(); panel(); draw(); })) : hint('Dùng được file LUT .cube của Premiere, DaVinci, CapCut.'), f.cube ? slider('Độ mạnh', () => f.cube.k, v => f.cube.k = v, { min: 0, def: 100 }) : '', filePick(f.cube ? 'Đổi file khác' : 'Mở file .cube', '.cube,text/plain', async x => { if (!x) return; try { const tx = await x.text(), id = Auto.uid(); Studio.Cubes.set(id, Studio.readCube(tx)); await DB.put('kv', 'cube:' + id, tx).catch(() => {}); f.cube = { id, name: x.name.replace(/\.cube$/i, '').slice(0, 40), k: 100 }; commit(); panel(); draw(); } catch (e) { toast(e.message); } }));
    const m = media.get(at()?.c.m); UI.presets(p, { small: small(), recipe: rec, stats: m?.stats, applyLook: l => { f.adjust = { ...l.adjust }; f.pro = null; f.effects = lookFx(l); if (l.match) f.match.ref = l.match; }, applyMine: d => { f.match = d.match; f.adjust = d.adjust; f.hsl = d.hsl || {}; f.curve = d.curve || {}; f.tone = d.tone || blank().fx.tone; f.pro = d.pro || null; f.effects = d.effects; refFrames = []; }, current: () => ({ match: f.match, adjust: f.adjust, hsl: f.hsl, tone: f.tone, curve: f.curve, pro: f.pro, effects: f.effects, texts: [] }) });
  },
};
/* ---------- Khi chưa có clip: vẫn cho xem hết công cụ, chạy trên cảnh mẫu ---------- */
const demoSmall = (i = 0) => demoSmall[i] ||= Studio.Demo.draw(i, 90, 160);
async function tryDemo(then) { if (busy) return; const to = tab; await start(await Studio.Demo.files(), true); if (!P.clips.length) return; P.demo = true; tab = to; panel(); if (then) await then(); if (L.T) { t = Math.min(1, L.T / 3); } commit(); hist = []; follow(); panel(); $('#panel').scrollTop = 0; draw(); }
/* Bỏ cảnh mẫu, giữ lại hiệu ứng, màu, nhạc, chữ đã chọn thử */
async function leaveDemo(files) { files = files.filter(Boolean); if (!files.length || busy) return; pause(); const own = P.music.kind === 'file' && await DB.get('files', 'music:' + P.music.id).catch(() => null); P.clips = []; P.overs = []; P.lay = []; delete P.demo; media.clear(); cur = other = null; const back = tab; await start(files, true); if (own) await keep('music:' + P.music.id, own); if (P.clips.length) { tab = back; panel(); toast('Đã thay cảnh mẫu bằng clip của bạn.'); } else { show(); commit(); panel(); } }
const demoBar = () => el('div', { className: 'mim demo' }, hint('Đang mở thử bằng cảnh mẫu. Chọn clip của bạn, những gì đã thử vẫn giữ nguyên.'), filePick('Thay bằng clip của tôi', 'video/*,image/*', leaveDemo, 'btn main', true));
const emptyTop = (p, s) => p.append(el('div', { className: 'mim demo' }, hint(s), filePick('Chọn clip, ảnh của tôi', 'video/*,image/*', f => start(f), 'btn main', true), btn('Mở thử bằng cảnh mẫu', () => tryDemo())));
const names = (p, title, l, go) => { const g = el('div', { className: 'row chips' }); for (const [n, f] of l) g.append(btn(n, () => tryDemo(f || go))); p.append(h2(title), g); };
const EMPTY = {
  clip(p) { emptyTop(p, 'Công cụ chỉnh từng clip. Bấm thử món nào, web mở món đó trên cảnh mẫu.'); names(p, 'Chỉnh clip', ['Cắt ngắn', 'Tốc độ', 'Máy quay', 'Đảo ngược', 'Màu riêng', 'Tách người', 'Chống rung'].map(n => [n]), () => { cur = P.clips[0].id; }); p.append(h2(`Chuyển cảnh (${Studio.transitions.length} kiểu)`)); const pickT = {}; UI.transitions(p, { get: () => 'none', set: id => { pickT.id = id; tryDemo(() => { for (const c of P.clips.slice(1)) c.tr = { id, d: Studio.findTransition(id).d || .4 }; cur = P.clips[1].id; }).then(() => { t = Math.max(0, L.items[1].start - .4); follow(); draw(); }); }, a: Studio.Demo.draw(0, 160, 160), b: Studio.Demo.draw(1, 160, 160), w: 112, h: 112 }); },
  chu(p) { emptyTop(p, 'Mẫu chữ, phụ đề và font. Bấm một mẫu để xem ngay trên cảnh mẫu.'); p.append(h2('Mẫu tiêu đề')); UI.titles(p, q => tryDemo(() => { t = .2; for (const { at = 0, ...o } of Studio.Titles.parts(q, ...size(720))) { const x = Auto.textAt({ ain: 'pop', ...o }, .2 + at, (q.len || 3) - at); x.keep = true; P.texts.push(x); } }), .8); },
  chen(p) { emptyTop(p, 'Chèn thêm hình, video hay logo chồng lên clip chính.'); names(p, 'Chèn được', ['Khung nhỏ ở góc', 'Phủ cả khung', 'Logo, nhãn dán', 'Clip phông xanh', 'Che mặt, làm mờ'].map(n => [n])); },
  nhac(p) { emptyTop(p, 'Nhạc, tiếng động, giọng nói. Bấm một bài để nghe thử với cảnh mẫu.'); names(p, `Nhạc có sẵn (${Synth.TRACKS.length} bài)`, Synth.TRACKS.map(x => [x.name, () => setSong('synth', x.id)])); },
  fx(p) { emptyTop(p, 'Bấm một hiệu ứng để xem ngay trên cảnh mẫu.'); UI.effects(p, [], demoSmall(), rec, true, d => tryDemo(() => { P.fx.effects = [{ id: d.id, params: defaults(d) }]; })); },
  mau(p) { emptyTop(p, 'Chỉnh màu, lấy màu theo mẫu và các bộ phối sẵn.'); UI.presets(p, { small: demoSmall(1), recipe: rec, stats: Match.stats([demoSmall(1)]), applyLook: l => tryDemo(() => { P.fx.adjust = { ...l.adjust }; P.fx.effects = lookFx(l); if (l.match) P.fx.match.ref = l.match; }), applyMine: () => tryDemo(), current: () => null }); },
};
function pick(i) { P.fx.match.ref = Match.stats(Detect.trim(i < 0 ? refFrames : [refFrames[i]])); commit(); draw(); }
async function sample(f) { if (!f) return; pause(); toast('Đang đọc mẫu…'); try { if (Media.isPhoto(f)) { const b = await createImageBitmap(f), c = Media.canvas(480, 480 * b.height / b.width); c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); refFrames = [c]; } else refFrames = await Match.frames(f, 11); pick(-1); panel(); } catch (e) { toast(e.message || 'Không mở được mẫu này.'); } }
function panel() { Pro.calm(); Pro.showGuide();
  UI.stopThumbs(); const p = $('#panel'), y = p.scrollTop, key = tab + (tab === 'chu' ? txt : '') + (other?.id || ''), same = p.dataset.tab === key; p.dataset.tab = key; p.replaceChildren();
  if (busy) p.append(el('p', { id: 'busy', className: 'hint', textContent: busy }), ...(canStop || /nghe|khung hình/.test(busy) ? [btn('Dừng', () => { stopAsk = true; })] : [])); else if (!P.clips.length) { if (resumeBtn) p.append(resumeBtn); if (tab === 'dung') { ideaPanel(p); mimicPanel(p); p.append(Pro.opener()); } else EMPTY[tab](p); $('#empty strong').textContent = style ? 'Giờ chọn clip của bạn' : 'Chọn clip để bắt đầu'; } else { if (P.demo) p.append(demoBar()); PANELS[tab](p); }
  p.scrollTop = same ? y : 0; for (const b of $('#tabs').children) b.setAttribute('aria-selected', b.dataset.t === tab); stageText.selection();
}
for (const [id, name, ic] of TABS) { const b = btn(name, () => { tab = id; panel(); }); b.replaceChildren(UI.icon(ic), name); b.dataset.t = id; b.setAttribute('role', 'tab'); $('#tabs').append(b); }
const live = x => x && t >= x.start && t < x.start + (x.len || (x.out - x.in) / x.speed), stageSel = () => tab === 'chen' ? oSel('o') || oSel('h') : txtSel();
const stageText = UI.textStage({ key: x => x.kf?.length ? Fuse.keyAt(x, t) : null, live: x => { if (x) x = Fuse.keyed(x, t); if (!x?.track) return x; const [W, H] = [$('#view').width, $('#view').height], d = Render.drift(L, t, x, W, H, media); return d ? { ...x, x: x.x + d[0], y: x.y + d[1], size: x.size * (x.track.grow ? d[2] : 1) } : x; }, texts: () => [...P.masks.filter(live), ...P.overs.filter(x => live(x) && !x.full), ...P.texts.filter(live)], all: () => P.texts, sel: stageSel, max: x => x.m || x.mode ? 300 : 50, shown: () => (tab === 'chu' || tab === 'chen') && !playing && live(stageSel()) && !stageSel().full,
  box: (x, q, W, H) => { if (q.mode) { const b = Render.maskBox(q, W, H); return { x: -b.w / 2, y: -b.h / 2, w: b.w, h: b.h }; } if (!q.m) return Text.box(x, q, W, H); const m = media.get(q.m), b = Render.box(q, m?.w || 1, m?.h || 1, W, H); return { x: -b.w / 2, y: -b.h / 2, w: b.w, h: b.h }; },
  pick: x => { pause(); other = null; txt = null; if (x?.m || x?.mode) { choose(x.m ? 'o' : 'h', x.id); tab = 'chen'; } else if (x) { txt = x.id; tab = 'chu'; cur = null; } timeline(); panel(); } });

/* ---------- Xuất ---------- */
/* Hộp xuất tự chọn cỡ và độ mượt ngang với clip gốc, trừ khi bạn đã tự chọn */
const goc = { tay: new Set(), nets: 0, w: 0, h: 0, fps: 0, max: 0 }; for (const id of ['dim', 'fps', 'rich', 'kieu']) $('#' + id).addEventListener('change', () => { goc.tay.add(id); info(); });
function info() {
  const s = L.T, [W, H] = size(+$('#dim').value), dim = +$('#dim').value, out = [`Video dài ${fmt(s)}, xuất ra ${W}×${H}.`]; if ($('#kieu').value === 'wav') { $('#info').textContent = `Dài ${fmt(s)}, chỉ lấy tiếng.`; return; }
  if (goc.nets) out.push(dim >= goc.nets * .9 ? `Clip gốc của bạn ${goc.w}×${goc.h}, cỡ này giữ đủ nét.` : `Clip gốc ${goc.w}×${goc.h} nét hơn cỡ đang chọn. Muốn giữ đủ nét thì chọn ${goc.nets > 1500 ? '4K' : goc.nets > 1150 ? '2K' : '1080p'}.`); if (goc.max && dim > goc.max) out.push('Máy hoặc trình duyệt này có thể không xuất được cỡ này.');
  const mb = Studio.Export.weigh({ P, media, W, H, fps: +$('#fps').value, rich: +$('#rich').value, hevc: $('#kieu').value === 'hevc' }) * s / 8e6; out.push(`File khoảng ${mb > 950 ? (mb / 1000).toFixed(1) + ' GB' : Math.max(1, Math.round(mb)) + ' MB'}. Giữ trang này mở trong lúc xuất.`, 'Lúc xem thử web vẽ nhỏ cho mượt, file xuất mới là bản nét.'); $('#info').textContent = out.join(' ');
}
$('#save').onclick = async () => {
  pause(); goc.nets = goc.w = goc.h = goc.fps = goc.max = 0; const [w, h] = size(1080), list = new Set(); for (const o of L.items) { const m = media.get(o.c.m); if (m?.kind !== 'video') continue; list.add(m); const n = 1080 / Math.max(w / m.w, h / m.h); if (n > goc.nets) Object.assign(goc, { nets: n, w: m.w, h: m.h }); }
  const auto = (id, v) => { if (!goc.tay.has(id)) $('#' + id).value = v; }, dims = [1080, 1440, 2160]; auto('dim', dims.find(d => d >= goc.nets * .9) || 2160); info(); $('#dlg').returnValue = ''; $('#dlg').showModal(); if (!self.VideoEncoder) return;
  const fp = await Promise.all([...list].map(async m => { try { m.fps ??= (await (await Media.open(m.file).getPrimaryVideoTrack()).computePacketStats(60)).averagePacketRate; } catch { m.fps ??= 30; } return m.fps; })); if (fp.length) { const a = Math.max(...fp); goc.fps = a; auto('fps', a > 48 ? 60 : fp.every(f => f < 24.4) ? 24 : fp.every(f => f > 24.4 && f < 25.6) ? 25 : 30); }
  for (const d of [2160, 1440, 1080]) { const [W, H] = size(d); if (await Mediabunny.getFirstEncodableVideoCodec(['avc', 'hevc'], { width: W, height: H, bitrate: Studio.Export.weigh({ P, media, W, H, fps: 30, rich: .55 }) }).catch(() => null)) { goc.max = d; break; } } if (goc.max && +$('#dim').value > goc.max) auto('dim', goc.max); info();
};
let lastUrl = null;
$('#dlg').onclose = async () => {
  if ($('#dlg').returnValue !== 'ok') return; const need = Pro.missing(); if (need.length && !await Pro.cutOut(need)) return toast('Chưa xuất, vì phần tách người chưa xong.'); const [W, H] = size(+$('#dim').value), ctl = new AbortController(), d = $('#run'), acts = $('#runa'), v = $('#done');
  $('#runt').textContent = 'Đang xuất'; v.hidden = true; $('#prog').hidden = false; $('#prog').value = 0; $('#runm').textContent = ''; acts.replaceChildren(btn('Huỷ', () => ctl.abort())); d.oncancel = e => { e.preventDefault(); ctl.abort(); }; d.showModal(); pool.forEach(s => { s.v.pause(); s.id = null; });
  try {
    const r = await Studio.Export.run({ P: clone(P), media, music: song, W, H, fps: +$('#fps').value, rich: +$('#rich').value, hevc: $('#kieu').value === 'hevc', onlySound: $('#kieu').value === 'wav', signal: ctl.signal, onProgress: (p, m) => { $('#prog').value = p; $('#runm').textContent = `${Math.round(p * 100)}%  ${m}`; } });
    if (r.wav) { d.close(); download(r.wav, `kha-studio-${new Date().toLocaleDateString('sv')}.wav`); toast('Đã xuất phần tiếng.'); return draw(); }
    const name = `kha-studio-${new Date().toLocaleDateString('sv')}.mp4`, file = new File([r.blob], name, { type: 'video/mp4' }); if (lastUrl) URL.revokeObjectURL(lastUrl); lastUrl = URL.createObjectURL(r.blob);
    $('#runt').textContent = 'Video đã xong'; $('#prog').hidden = true; v.src = lastUrl; v.hidden = false; $('#runm').textContent = `${W}×${H}, ${fmt(r.seconds)}, ${r.blob.size > 9.5e8 ? (r.blob.size / 1e9).toFixed(2) + ' GB' : (r.blob.size / 1e6).toFixed(1) + ' MB'}.` + (r.loud ? ` Âm lượng ${r.loud[1].toFixed(1)} LUFS, đúng chuẩn mạng xã hội là khoảng -14.` : '') + (r.codec === 'hevc' ? ' File H.265 nhẹ hơn, nhưng máy cũ có thể không mở được.' : r.codec !== 'avc' || (r.audio && r.audio !== 'aac') ? ' Trình duyệt này không xuất được chuẩn phổ biến nhất nên vài app có thể không mở được. Hãy thử Chrome hoặc Edge.' : '');
    acts.replaceChildren(btn('Đóng', () => { v.pause(); d.close(); }), ...(coarse && navigator.canShare?.({ files: [file] }) ? [btn('Chia sẻ', () => navigator.share({ files: [file] }).catch(() => {}))] : []), btn('Lưu về máy', () => download(r.blob, name), 'main'));
  } catch (e) { d.close(); if (e.name === 'AbortError') toast('Đã huỷ xuất.'); else { console.error(e); toast('Xuất lỗi: ' + e.message); } }
  draw();
};

/* ---------- Phím tắt, kéo thả, mở lại dự án ---------- */
const PHIM = [['Phím cách', 'Phát, dừng'], ['J  K  L', 'Tua ngược, dừng, phát. Bấm J hoặc L thêm để nhanh 2x, 4x'], ['C, S hoặc Ctrl+B', 'Cắt đôi tại vạch trắng'], ['V hoặc Esc', 'Bỏ chọn'], ['Delete', 'Xoá phần đang chọn'], ['Shift+Delete', 'Xoá dồn, kéo cả chữ và tiếng lên theo'], ['Ctrl+Z, Ctrl+Shift+Z', 'Hoàn tác, làm lại'], ['← →', 'Nhích một khung hình, giữ Shift là một giây'], ['Home, End', 'Về đầu, tới cuối'], ['M', 'Đánh dấu'], ['Ctrl+lăn chuột, + −', 'Phóng to, thu nhỏ dòng thời gian'], ['Giữ Alt khi kéo', 'Tắt hút dính'], ['?', 'Mở bảng này']];
function phim() { let d = $('#phim'); if (!d) { const l = el('dl'); for (const [k, v] of PHIM) l.append(el('dt', { textContent: k }), el('dd', { textContent: v })); d = el('dialog', { id: 'phim' }, h2('Phím tắt'), l, el('div', { className: 'acts' }, btn('Đóng', () => d.close(), 'main'))); document.body.append(d); } d.showModal(); }
/* Đóng hoặc tải lại trang ngay sau khi sửa: lưu liền, không đợi */
const saveNow = () => { if (P.clips.length && !P.demo && last !== saved) { saved = last; clearTimeout(saveT); DB.put('kv', 'project', { P, order: [...media.keys()], at: Date.now() }).catch(() => {}); } }; let saved = last; addEventListener('pagehide', saveNow); document.addEventListener('visibilitychange', () => { if (document.hidden) saveNow(); });
addEventListener('keydown', e => {
  if (/TEXTAREA|SELECT/.test(e.target.tagName) || e.target.type === 'text' || !P.clips.length || document.querySelector('dialog[open]')) return; const k = e.key.toLowerCase();
  if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); e.shiftKey ? step(redo, hist) : step(hist, redo); }
  else if ((e.ctrlKey || e.metaKey) && k === 'y') { e.preventDefault(); step(redo, hist); } else if ((e.ctrlKey || e.metaKey) && k === 'b') { e.preventDefault(); split(); } else if ((e.ctrlKey || e.metaKey || e.altKey) && !k.startsWith('arrow')) return;
  else if (k === ' ' && !e.target.closest('button,label,a')) { e.preventDefault(); playing || back ? pause() : play(); } else if (k === 's' || k === 'c') split(); else if (k === 'm') mark(); else if (k === 'k') pause(); else if (k === 'l') forward(); else if (k === 'j') rewind(); else if (k === 'v' || k === 'escape') { choose(null); cur = txt = null; timeline(); panel(); draw(); } else if (k === 'home' || k === 'end') { e.preventDefault(); pause(); seek(k === 'home' ? 0 : L.T); } else if (k === '+' || k === '=') zoom(1.4); else if (k === '-') zoom(.7); else if (k === '?') phim(); else if (k === 'delete' || k === 'backspace') { e.preventDefault(); e.shiftKey ? ripple() : remove(); }
  else if ((k === 'arrowleft' || k === 'arrowright') && e.target.type !== 'range') { e.preventDefault(); pause(); seek(t + (k === 'arrowleft' ? -1 : 1) * (e.shiftKey ? 1 : 1 / 30)); }
});
const stage = $('#stage'); addEventListener('dragover', e => { e.preventDefault(); stage.classList.add('drop'); }); addEventListener('dragleave', e => { if (!e.relatedTarget) stage.classList.remove('drop'); });
addEventListener('drop', e => { e.preventDefault(); stage.classList.remove('drop'); const f = [...e.dataTransfer.files], a = f.filter(x => /^audio\//.test(x.type)), v = f.filter(x => /^(video|image)\//.test(x.type)); if (v.length) start(v); else if (a[0] && P.clips.length) setSong('file', a[0].name.slice(0, 60), a[0]); });
new ResizeObserver(() => { draw(); if (P.clips.length) { timeline(); follow(); } }).observe(stage); Studio.onRestore = draw;
async function resume() {
  const s = await DB.get('kv', 'project').catch(() => null); if (!s?.P?.clips?.length || P.clips.length) return;
  const b = btn(`Mở lại dự án dở (${s.P.clips.length} cảnh)`, async () => {
    b.disabled = true; const files = []; for (const id of s.order) { const f = await DB.get('files', id); if (f) files.push({ id, file: f }); } await addFiles(files, true); await Pro.restore(); await Plus.restore(); for (const m of media.values()) { const o = await DB.get('files', 'nhin:' + m.id).catch(() => null); if (o) try { See.unpack(m, o); } catch { } }
    { const z = blank(); P = { ...z, ...s.P, fx: { ...z.fx, ...s.P.fx } }; } P.clips = P.clips.filter(c => media.has(c.m)); if (!P.clips.length) { P = blank(); panel(); return toast('Clip của dự án cũ không còn trên máy.'); } P.overs = P.overs.filter(o => media.has(o.m)); P.sfx.forEach(q => { if (!q.fx) { q.fx = q.id; q.id = Auto.uid(); } }); if (P.fx.cube) await loadCube(P.fx.cube); await loadSong(); relayout(); sig = signature(); last = JSON.stringify(P); show(); timeline(); panel(); draw();
  }, style ? '' : 'main'); resumeBtn = b; panel(); if (sessionStorage.getItem('kha-mo')) { sessionStorage.removeItem('kha-mo'); b.click(); }
}
show(); icon(); panel(); resume();
/* Cho nút Hỏi Claude biết đang làm gì. Không gồm tên file hay nội dung chữ. */
if (Studio.Hoi) {
  Studio.Hoi.info = () => { const n = x => Studio.findEffect(x)?.name || x, uniq = a => [...new Set(a)]; if (!P.clips.length) return 'Trang Video, chưa mở clip nào.';
    const l = [`Trang Video, tab "${TABS.find(x => x[0] === tab)?.[1] || tab}", khung ${P.ratio}, dài ${L.T.toFixed(1)}s, ${P.clips.length} cảnh, đang ở giây ${t.toFixed(1)}`, `Chuyển cảnh: ${uniq(P.clips.map(c => c.tr?.id).filter(x => x && x !== 'none')).join(', ') || 'không'}`, `Hiệu ứng: ${uniq([...P.fx.effects.map(e => n(e.id)), ...P.clips.flatMap(c => c.effects.map(e => n(e.id))), ...P.fxr.map(f => n(f.fx))]).join(', ') || 'không'}`, `Chữ: ${P.texts.length} dòng, lớp chèn: ${P.overs.length}, tiếng động: ${P.sfx.length}, nhạc: ${P.music.kind === 'synth' ? P.music.id : P.music.kind ? 'nhạc riêng' : 'không'}`];
    if (style?.cuts) l.push(`Mẫu đang nhái: ${JSON.stringify(style, (k, v) => typeof v === 'number' ? +v.toFixed(2) : k === 'name' || v instanceof Blob || ArrayBuffer.isView(v) || Array.isArray(v) && v.length > 40 ? undefined : v).slice(0, 1800)}`); l.push(`Trình duyệt: ${navigator.userAgent.slice(0, 120)}`); return l.join('\n'); };
  Studio.Hoi.shot = async () => { if (!P.clips.length) return null; draw(); const v = $('#view'), c = Media.canvas(v.width, v.height); c.getContext('2d').drawImage(v, 0, 0); return c; };
}
})();
