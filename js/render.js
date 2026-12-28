/* Dựng một khung hình của dự án tại thời điểm t, và trộn tiếng. Xem trước và xuất file dùng chung phần này. */
Studio.Render = (() => {
  const { GL, Text, Motion, Match, Cut, Track, Fuse, Sound } = Studio, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  /* Vị trí từng clip trên dòng thời gian. Chuyển cảnh làm hai clip chồng lên nhau. */
  function layout(P) {
    let t = 0; const items = P.clips.map((c, i) => {
      const len = (c.out - c.in) / c.speed, p = P.clips[i - 1], tr = i && c.tr.id !== 'none' ? Math.min(c.tr.d, len * .5, (p.out - p.in) / p.speed * .5) : 0;
      const start = t - tr; t = start + len; return { c, i, start, end: t, len, tr };
    });
    const overs = (P.overs || []).filter(c => c.start < t).map(c => { const len = Math.min((c.out - c.in) / c.speed, t - c.start); return { c, i: -1, start: c.start, end: c.start + len, len, tr: 0, ov: true }; });
    return { items, overs, T: t };
  }
  /* Tốc độ lên xuống trong một clip: đường tốc độ được cân lại nên độ dài clip không đổi */
  const RAMPS = { montage: ['Nhanh, chậm, nhanh', [2.4, 2.2, .8, .45, .45, .8, 2.2, 2.4]], bullet: ['Khựng giữa', [3, 3, 3, .3, .22, .22, .3, 3, 3, 3]], slowin: ['Nhanh rồi chậm', [3, 2.8, 1.6, .7, .45, .4, .4]], slowout: ['Chậm rồi nhanh', [.4, .4, .45, .7, 1.6, 2.8, 3]], waves: ['Nhấp nhô', [2.2, .5, 2.2, .5, 2.2, .5, 2.2]], hit: ['Lao tới rồi thường', [4, 3.6, 1, .8, .8, .8, .8, .8]] };
  const curves = {}, sums = k => { const N = 200, f = new Float64Array(N + 1); for (let i = 0; i < N; i++) { const u = (i + .5) / N * (k.length - 1), q = Math.floor(u), w = u - q, z = w * w * (3 - 2 * w); f[i + 1] = f[i] + k[q] + (k[q + 1] - k[q]) * z; } return f.map(v => v / f[N]); }; for (const id in RAMPS) curves[id] = sums(RAMPS[id][1]);
  /* c.ramp = 'tay': đường tốc độ tự vẽ, c.rv là các mức nhanh chậm trải đều trong clip */
  const own = new Map(), curveOf = c => { if (c.ramp !== 'tay') return curves[c.ramp]; if (!(c.rv?.length > 1)) return; const k = c.rv.join(); if (!own.has(k)) { if (own.size > 80) own.clear(); own.set(k, sums(c.rv)); } return own.get(k); };
  const bend = (c, u) => { const f = curveOf(c); if (!f) return u; const q = clamp(u, 0, 1) * 200, i = Math.min(199, q | 0); return f[i] + (f[i + 1] - f[i]) * (q - i); };
  const unbend = (c, v) => { const f = curveOf(c); if (!f) return v; v = clamp(v, 0, 1); let a = 0, b = 200; while (b - a > 1) { const m = a + b >> 1; f[m] <= v ? a = m : b = m; } return (a + (v - f[a]) / Math.max(1e-9, f[b] - f[a])) / 200; };
  const rate = (o, t) => { if (!curveOf(o.c)) return o.c.speed; const u = (t - o.start) / o.len; return o.c.speed * (bend(o.c, u + .005) - bend(o.c, u - .005)) / (clamp(u + .005, 0, 1) - clamp(u - .005, 0, 1)); };
  const outOf = (o, s) => curveOf(o.c) ? o.start + unbend(o.c, (s - o.c.in) / (o.c.out - o.c.in)) * o.len : o.start + (s - o.c.in) / o.c.speed; // giây trong clip gốc -> giây trên dòng thời gian
  const srcOf = (o, t) => curveOf(o.c) ? o.c.in + bend(o.c, (t - o.start) / o.len) * (o.c.out - o.c.in) : o.c.in + (t - o.start) * o.c.speed;
  const active = (L, t) => { const r = L.items.filter(o => t >= o.start && t < o.end); return r.length ? r.slice(-2) : L.items.slice(-1); };
  const overAt = (L, t) => (L.overs || []).filter(o => t >= o.start && t < o.end), shown = (L, t) => [...active(L, t), ...overAt(L, t)];
  const srcTime = (o, t, m) => clamp(srcOf(o, t), 0, Math.max(0, (m?.dur ?? 1e9) - .001));

  const tmp = {}; function pad(k, W, H) { const c = tmp[k] ||= document.createElement('canvas'); if (c.width !== W || c.height !== H) { c.width = W; c.height = H; } return c; }
  function place(key, img, iw, ih, o, t, W, H, punch, m, bare) {
    const c = pad(key, W, H), x = c.getContext('2d'), k = o.c; x.setTransform(1, 0, 0, 1, 0, 0); if (bare) x.clearRect(0, 0, W, H); else { x.fillStyle = '#000'; x.fillRect(0, 0, W, H); } if (!img) return c;
    x.imageSmoothingQuality = 'high';
    if (k.fit === 'blur' && !bare) { const s = pad('tiny', 32, Math.max(2, Math.round(32 * H / W))), y = s.getContext('2d'), q = Math.max(s.width / iw, s.height / ih); y.drawImage(img, (s.width - iw * q) / 2, (s.height - ih * q) / 2, iw * q, ih * q); x.drawImage(s, 0, 0, W, H); x.fillStyle = 'rgba(0,0,0,.35)'; x.fillRect(0, 0, W, H); }
    const g = geom(o, t, iw, ih, W, H, punch, m); x.translate(g.tx, g.ty); if (g.rot) x.rotate(g.rot * Math.PI / 180); if (k.flip) x.scale(-1, 1); x.drawImage(img, g.x, g.y, g.w, g.h); x.setTransform(1, 0, 0, 1, 0, 0); return c;
  }
  /* Hình nằm ở đâu trong khung lúc t: dời tới (tx, ty), xoay, lật, vẽ ở (x, y) cỡ w x h */
  function geom(o, t, iw, ih, W, H, punch = 1, m) {
    const k = o.c, p = clamp((t - o.start) / o.len, 0, 1), q = pose(k, p), sec = t - o.start; let z = 1 + q.zoom / 50, px = q.x / 100, py = q.y / 100, rot = q.rot, sx = 0, sy = 0;
    if (k.move === 'in') z *= 1 + .14 * p; if (k.move === 'out') z *= 1.14 - .14 * p; if (k.move === 'left' || k.move === 'right') { z *= 1.13; px = clamp(px + (k.move === 'left' ? 1 : -1) * (1.6 * p - .8), -1, 1); }
    if (k.move === 'up' || k.move === 'down') { z *= 1.13; py = clamp(py + (k.move === 'up' ? 1 : -1) * (1.6 * p - .8), -1, 1); }
    if (k.move === 'deep') z *= 1 + .4 * p; if (k.move === 'punch') z *= p < .5 ? 1 : 1.22; if (k.move === 'snap') z *= 1 + .5 * (1 - Math.min(1, sec / .45)) ** 3; if (k.move === 'step') z *= 1 + .1 * Math.min(3, Math.floor(p * 4));
    if (k.move === 'hand') { z *= 1.06; sx = (Math.sin(sec * 1.7) + .6 * Math.sin(sec * 3.1 + 1)) * .009; sy = (Math.sin(sec * 1.3 + 2) + .6 * Math.sin(sec * 2.7)) * .009; rot += Math.sin(sec * 1.1) * .5; } if (k.move === 'swing') { z *= 1.14; rot += Math.sin(sec * 1.8) * 3; } if (k.move === 'roll') { z *= 1.12 + .1 * p; rot += -4 + 8 * p; }
    z *= punch; const sd = m && k.steady ? Track.steady(m, k, srcTime(o, t, m)) : null; if (sd) { z *= sd[3]; rot += sd[2] * 180 / Math.PI * (k.flip ? -1 : 1); }
    const s = (k.fit === 'cover' ? Math.max(W / iw, H / ih) : Math.min(W / iw, H / ih)) * z, w = iw * s, h = ih * s;
    if (k.aim) { const a = Track.at(k.aim, srcTime(o, t, m)); if (a) { if (w > W + 1) px = clamp((k.flip ? -1 : 1) * (a[1] - .5) * w * 2 / (w - W), -1, 1); if (h > H + 1) py = clamp((a[2] - .5) * h * 2 / (h - H), -1, 1); } }
    return { tx: W / 2 + sx * W, ty: H / 2 + sy * H, rot, flip: k.flip, x: -w / 2 - (k.flip ? -1 : 1) * px * Math.max(0, w - W) / 2 + (sd ? sd[0] * w : 0), y: -h / 2 - py * Math.max(0, h - H) / 2 + (sd ? sd[1] * h : 0), w, h };
  }
  /* Điểm (u, v) của hình gốc nằm ở đâu trên khung (0..1) */
  const toFrame = (g, u, v, W, H) => { let x = g.x + u * g.w, y = g.y + v * g.h; if (g.flip) x = -x; const a = g.rot * Math.PI / 180; return [(g.tx + x * Math.cos(a) - y * Math.sin(a)) / W, (g.ty + x * Math.sin(a) + y * Math.cos(a)) / H]; };
  const fromFrame = (g, X, Y, W, H) => { const a = -g.rot * Math.PI / 180, x = X * W - g.tx, y = Y * H - g.ty; let u = x * Math.cos(a) - y * Math.sin(a); const v = x * Math.sin(a) + y * Math.cos(a); if (g.flip) u = -u; return [(u - g.x) / g.w, (v - g.y) / g.h]; };
  /* Phần chữ, hình chèn, vùng che đang bám theo vật: lệch bao nhiêu so với chỗ đặt. null khi clip có vật không đang chạy */
  function drift(L, t, q, W, H, media) {
    const k = q.track; if (!k) return [0, 0, 1]; const o = active(L, t).filter(o => o.c.m === k.m).pop(), m = o && media.get(k.m); if (!m) return null; const p = Track.at(k.pts, srcTime(o, t, m)), g = geom(o, t, m.w, m.h, W, H, 1, m), z = toFrame(g, p[1], p[2], W, H); return [z[0] - k.a[0], z[1] - k.a[1], clamp(p[3] * g.w / W / k.a[2], .1, 8)];
  }
  /* Tư thế khung hình tại vị trí p (0..1): lấy thẳng số đã đặt, hoặc nối mượt giữa các mốc k.kf */
  const KEYS = ['zoom', 'x', 'y', 'rot'];
  function pose(k, p) {
    const f = k.kf; if (!f?.length) return { zoom: k.zoom, x: k.x, y: k.y, rot: k.rot || 0 }; if (p <= f[0].p) return f[0]; const l = f[f.length - 1]; if (p >= l.p) return l;
    const i = f.findIndex(q => q.p > p), a = f[i - 1], b = f[i], u = (p - a.p) / Math.max(1e-6, b.p - a.p), e = Fuse.ease(a.e, u), o = {}; for (const q of KEYS) o[q] = a[q] + (b[q] - a[q]) * e; return o;
  }
  const maxZoom = c => (c.steady ? 1.2 : 1) * (1 + Math.max(c.zoom || 0, ...(c.kf || []).map(q => q.zoom)) / 50) * ({ in: 1.14, out: 1.14, deep: 1.4, punch: 1.22, snap: 1.2, step: 1.3 }[c.move] || 1.13);

  /* Lớp chèn: video hoặc ảnh chồng lên trên. x, y là tâm (0..1), size là % bề ngang khung. */
  const soft = v => 1 - (1 - v) ** 3;
  function box(c, iw, ih, W, H) { const round = c.shape === 'circle', w = c.size / 100 * W, h = round ? w : w * ih / iw; return { w, h, x: c.x * W, y: c.y * H }; }
  let mediaOf = new Map();
  /* Giữ lại phần hình nằm trong độ trong của c */
  function clipTo(img, c, w, h) { const e = pad('ovsee', w, h), g = e.getContext('2d'); g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, w, h); g.drawImage(img, 0, 0); g.globalCompositeOperation = 'destination-in'; g.drawImage(c, 0, 0); g.globalCompositeOperation = 'source-over'; return e; }
  function over(P, x, o, f, t, W, H, m) {
    if (!f?.[0]) return; if (o.c.cut || o.c.skin) f = Cut.apply(f, o.c, m, srcTime(o, t, m), mediaOf, 'ov', o.c.full ? W : W * o.c.size / 100, o.c.full ? H : 1); const go = o.go, c0 = Fuse.keyed(o.c, t), k = go ? { ...c0, x: c0.x + go[0], y: c0.y + go[1], size: c0.size * go[2] } : c0, a = clamp((t - o.start) / .35, 0, 1), b = clamp((o.end - t) / .35, 0, 1); let al = k.opacity / 100, s = 1, dx = 0, dy = 0;
    const anim = (id, q) => { const e = soft(q); if (id === 'fade') al *= q; if (id === 'pop') { al *= Math.min(1, q * 3); s *= Math.max(.01, 1 + 2.2 * (q - 1) ** 3 + 1.2 * (q - 1) ** 2); } if (id === 'up') { al *= Math.min(1, q * 2); dy += (1 - e) * .25; } if (id === 'side') { al *= Math.min(1, q * 2); dx += (1 - e) * (k.x < .5 ? -.4 : .4); } }; anim(k.ain, a); anim(k.aout, b);
    let img = f[0]; const [, iw, ih] = f;
    if (k.full) { const see = k.cut?.mode === 'trong'; img = place('ov', img, iw, ih, { ...o, c: { ...k, fit: 'cover', zoom: 0, x: 0, y: 0, rot: 0, move: k.move || 'none' } }, t, W, H, 1, m, see); if (!k.key) { const c = img; const r = recipe(P, m, flat(k.effects || [])); if (!GL.idle(r)) img = GL.render(img, r, t); img = olds(img, k.effects, 'o' + k.id, t, W, H); if (see) img = clipTo(img, c, W, H); } else img = GL.key(img, k.key); if (k.mask) img = Fuse.shape(img, k.mask, W, H); x.save(); x.globalCompositeOperation = k.blend || 'source-over'; x.globalAlpha = clamp(al, 0, 1); x.drawImage(img, 0, 0, W, H); x.restore(); return; }
    const q = box(k, iw, ih, W, H), w = Math.max(2, Math.round(q.w)), h = Math.max(2, Math.round(q.h)), c = pad('ovbox', w, h), y = c.getContext('2d'); y.setTransform(1, 0, 0, 1, 0, 0); y.clearRect(0, 0, w, h); y.imageSmoothingQuality = 'high'; const see = m?.alpha || k.cut?.mode === 'trong', z = Math.max(w / iw, h / ih); y.drawImage(img, (w - iw * z) / 2, (h - ih * z) / 2, iw * z, ih * z); img = k.key ? GL.key(c, k.key) : k.effects?.length ? olds(GL.render(c, { effects: flat(k.effects) }, t), k.effects, 'o' + k.id, t, w, h) : c; if (see && !k.key && k.effects?.length) img = clipTo(img, c, w, h); if (k.mask) img = Fuse.shape(img, k.mask, w, h);
    const R = k.shape === 'circle' ? w / 2 : Math.min(w, h) * (k.round || 0) / 200, path = g => { x.beginPath(); x.roundRect(-w / 2 - g, -h / 2 - g, w + 2 * g, h + 2 * g, R ? R + g : 0); }, bd = (k.border || 0) / 1000 * Math.min(W, H) * 1.5;
    x.save(); x.globalAlpha = clamp(al, 0, 1); x.translate(q.x + dx * W, q.y + dy * H); x.rotate((k.rot || 0) * Math.PI / 180); x.scale(s, s);
    if (k.shadow && !k.key && !k.mask) { x.save(); x.shadowColor = `rgba(0,0,0,${k.shadow / 130})`; x.shadowBlur = Math.min(W, H) * .04; x.shadowOffsetY = Math.min(W, H) * .012; if (see && !bd && !R) x.drawImage(img, -w / 2, -h / 2); else { x.fillStyle = '#000'; path(bd); x.fill(); } x.restore(); }
    if (bd && !k.key && !k.mask) { x.fillStyle = k.borderColor; path(bd); x.fill(); } if (R) { path(0); x.clip(); } if (k.flip) x.scale(-1, 1); x.imageSmoothingQuality = 'high'; x.globalCompositeOperation = k.blend || 'source-over'; x.drawImage(img, -w / 2, -h / 2, w, h); x.restore();
  }
  /* Hiệu ứng chỉ chạy trong một đoạn: tự lớn dần lúc vào và nhỏ dần lúc ra */
  const ranged = (P, t) => (P.fxr || []).filter(f => t >= f.start && t < f.start + f.len).map(f => { const e = Studio.findEffect(f.fx)?.hard ? 1 : clamp(Math.min((t - f.start) / .12, (f.start + f.len - t) / .12), 0, 1), q = f.params; return [{ id: f.fx, params: 'amount' in q ? { ...q, amount: q.amount * e } : q }, t - f.start, f.id]; });

  /* Hiệu ứng nhớ khung cũ chạy riêng, sau các hiệu ứng thường */
  const flat = l => l.filter(e => !Fuse.isPast(e)), olds = (img, l, key, t, W, H, at) => { for (const e of l || []) if (Fuse.isPast(e) && !e.off) img = Fuse.past(img, e, key, t, W, H, at); return img; };
  let luts = new Map(); // bảng màu theo từng clip gốc và từng mẫu
  function recipe(P, m, effects, plain, c) {
    const f = P.fx; let lut = null;
    if (f.match.ref && m?.stats && !plain) { const key = m.id + JSON.stringify(f.match.ref.zones) + f.match.ref.q[32]; if (!luts.has(key)) { if (luts.size > 60) luts = new Map(); luts.set(key, Match.lut(m.stats, f.match.ref)); } lut = luts.get(key); }
    const adjust = {}; if (!plain) for (const k in f.adjust) adjust[k] = f.adjust[k] / 100; if (c?.fix) for (const k in c.fix) adjust[k] = clamp((adjust[k] || 0) + c.fix[k] / 100, -1, 1);
    return { match: { lut, strength: f.match.strength / 100, skin: f.match.skin / 100 }, adjust, ...(!plain && { hsl: f.hsl, tone: f.tone, curve: f.curve, cube: f.cube }), ...((c?.pro || !plain && f.pro) && { pro: [c?.pro, !plain && f.pro] }), effects };
  }

  /* frame(o, srcT) trả về [hình, rộng, cao] hoặc null. */
  const seen = (L, t, q, media) => { const v = q.track.live, o = active(L, t).filter(o => o.c.m === q.track.m).pop(), m = o && media.get(q.track.m); if (!m) return false; const s = srcTime(o, t, m); return s >= v[0] && s <= v[1]; };
  /* Che một vùng: làm mờ, ô vuông hoặc đen */
  const maskBox = (q, W, H) => { const w = q.size / 100 * W; return { w, h: w * (q.ar || 1), x: q.x * W, y: q.y * H }; };
  function hide(x, out, q, go, W, H) {
    const b = maskBox({ ...q, x: q.x + go[0], y: q.y + go[1], size: q.size * go[2] }, W, H), w = Math.ceil(b.w * 1.1), h = Math.ceil(b.h * 1.1); if (w < 2 || h < 2) return; const X = Math.round(b.x - w / 2), Y = Math.round(b.y - h / 2); x.save(); x.translate(b.x, b.y); x.rotate((q.rot || 0) * Math.PI / 180); x.beginPath(); if (q.shape === 'rect') x.rect(-b.w / 2, -b.h / 2, b.w, b.h); else x.ellipse(0, 0, b.w / 2, b.h / 2, 0, 0, 7); x.rotate(-(q.rot || 0) * Math.PI / 180); x.translate(-b.x, -b.y); x.clip();
    if (q.mode === 'den') { x.fillStyle = q.color || '#000'; x.fillRect(X - w, Y - h, w * 3, h * 3); } else { const n = Math.max(2, Math.round((q.mode === 'o' ? 26 : 16) - (q.k ?? 60) * (q.mode === 'o' ? .2 : .13))), s = pad('che', n, Math.max(2, Math.round(n * h / w))), y = s.getContext('2d'), z = pad('che2', Math.max(4, n * 5), Math.max(4, Math.round(n * 5 * h / w))), g = z.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(out, X, Y, w, h, 0, 0, z.width, z.height); y.imageSmoothingQuality = 'high'; y.drawImage(z, 0, 0, s.width, s.height); x.imageSmoothingEnabled = q.mode !== 'o'; x.imageSmoothingQuality = 'high'; x.drawImage(s, X, Y, w, h); x.imageSmoothingEnabled = true; } x.restore();
  }
  function draw(P, L, t, out, W, H, media, frame) {
    mediaOf = media;
    if (out.width !== W || out.height !== H) { out.width = W; out.height = H; } const x = out.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1;
    if (!L.items.length) { x.fillStyle = '#000'; x.fillRect(0, 0, W, H); return; }
    const b = P.beat, punch = P.pulse && b ? 1 + .075 * P.pulse * Math.exp(-6 * ((((t - b.first) * b.bpm / 60) % 1 + 1) % 1)) : 1;
    const act = active(L, t), one = (key, o) => { const m = media.get(o.c.m), s = m && srcTime(o, t, m), f = m && Cut.apply(frame(o, s), o.c, m, s, media, key, W, H); return place(key, f?.[0], f?.[1], f?.[2], o, t, W, H, punch, m); };
    const person = o => { const m = media.get(o.c.m), s = m && srcTime(o, t, m), f = m && Cut.apply(frame(o, s), o.c, m, s, media, 'sau', W, H, true); return f && place('sau', f[0], f[1], f[2], o, t, W, H, punch, m, true); };
    /* Hình của một clip đã xong màu, hiệu ứng riêng và hiệu ứng quanh người */
    const shot = (key, o, more = []) => { const m = media.get(o.c.m), c = o.c, fx = c.effects, hard = c.aura?.id || c.only && fx.length || fx.some(Fuse.isPast), man = c.aura?.id || c.only ? person(o) : null, base = one(key, o); let r = recipe(P, m, [...flat(fx), ...(hard ? [] : more)], false, c);
      if (c.pro?.sec?.track) { const s = c.pro.sec, go = drift(L, t, s, W, H, media); r = { ...r, pro: [{ ...c.pro, sec: go ? { ...s, x: s.x + go[0], y: s.y + go[1], size: s.size * go[2] } : { ...s, on: false } }, P.fx.pro] }; }
      const go = (b, q, at = t) => GL.idle(q) ? b : GL.render(b, q, at); let img = go(base, r); if (!hard) return img;
      if (c.only && man && fx.length) { const full = Fuse.copy('du', olds(img, fx, c.id, t, W, H), W, H), bare = Fuse.copy('tron', go(base, { ...r, effects: [] }), W, H), top = c.only === 'nen' ? bare : full, y = top.getContext('2d'); y.globalCompositeOperation = 'destination-in'; y.drawImage(man, 0, 0); y.globalCompositeOperation = 'source-over'; const under = c.only === 'nen' ? full : bare; under.getContext('2d').drawImage(top, 0, 0); img = under; }
      else img = olds(img, fx, c.id, t, W, H); if (c.aura?.id && man) { const cl = Fuse.copy('nguoi2', img, W, H), y = cl.getContext('2d'); y.globalCompositeOperation = 'destination-in'; y.drawImage(man, 0, 0); y.globalCompositeOperation = 'source-over'; img = Fuse.aura(img, cl, c.aura, t, W, H, c.id); }
      if (more.length) img = GL.render(Fuse.copy('sau2', img, W, H), recipe(P, null, more, true), t); return img; };
    if (act.length === 1) { const o = act[0]; x.drawImage(shot('a', o, flat(P.fx.effects)), 0, 0); }
    else {
      const [A, B] = act, ga = pad('ga', W, H), gb = pad('gb', W, H), mix = pad('mix', W, H), tr0 = Studio.findTransition(B.c.tr.id) || Studio.findTransition('fade'), tr = tr0.color ? { ...tr0, color: B.c.tr.color || tr0.color } : tr0, p = clamp((t - B.start) / Math.max(.001, B.tr), 0, 1);
      ga.getContext('2d').drawImage(shot('a', A), 0, 0); gb.getContext('2d').drawImage(shot('b', B), 0, 0);
      const y = mix.getContext('2d'); y.setTransform(1, 0, 0, 1, 0, 0); y.globalAlpha = 1; y.fillStyle = '#000'; y.fillRect(0, 0, W, H); Studio.drawTransition(tr, y, ga, gb, p, W, H);
      if (tr.hold && p > .02 && p < .97) { const mk = person(A); if (mk) { // nền tắt, người trong cảnh cũ ở lại, viền điện lúc đầu
        const man = pad('giu', W, H), z = man.getContext('2d'); z.setTransform(1, 0, 0, 1, 0, 0); z.globalAlpha = 1; z.globalCompositeOperation = 'source-over'; z.clearRect(0, 0, W, H); z.drawImage(ga, 0, 0); z.globalCompositeOperation = 'destination-in'; z.drawImage(mk, 0, 0); z.globalCompositeOperation = 'source-over';
        const e = Math.sin(Math.PI * clamp((p - .1) / (tr.hold - .1), 0, 1)); if (e > .05) y.drawImage(Fuse.aura(mix, man, { id: 'dien', k: 75 * e, c1: '#ff9a2e', c2: '#fff0b8' }, t, W, H, 'giu'), 0, 0);
        y.globalAlpha = 1 - clamp((p - tr.hold - .08) / .25, 0, 1); y.drawImage(man, 0, 0); y.globalAlpha = 1; } }
      if (tr.chu && p > 0) { const mk = person(B); if (mk) { // chủ thể của cảnh mới vào trước, nền cũ còn nguyên
        const man = pad('giu', W, H), z = man.getContext('2d'); z.setTransform(1, 0, 0, 1, 0, 0); z.globalAlpha = 1; z.globalCompositeOperation = 'source-over'; z.clearRect(0, 0, W, H); z.drawImage(gb, 0, 0); z.globalCompositeOperation = 'destination-in'; z.drawImage(mk, 0, 0); z.globalCompositeOperation = 'source-over';
        y.drawImage(ga, 0, 0); y.drawImage(man, 0, tr.chu === 'len' ? (1 - Math.min(1, p / .5)) ** 2 * H * .9 : 0); } }
      const fx = [...(tr.fx?.(p) || []), ...flat(P.fx.effects)]; x.drawImage(fx.length ? GL.render(mix, recipe(P, null, fx, true), t) : mix, 0, 0);
    }
    if (P.fx.effects.some(Fuse.isPast)) x.drawImage(olds(out, P.fx.effects, 'g', t, W, H), 0, 0);
    for (const q0 of P.masks || []) { const q = Fuse.keyed(q0, t); if (q.track?.live ? seen(L, t, q, media) : t >= q.start && t < q.start + q.len) { const go = drift(L, t, q, W, H, media); if (go) hide(x, out, q, go, W, H); } }
    const on = P.texts.filter(s => t >= s.start && t < s.start + s.len), word = s => { s = Fuse.keyed(s, t); const go = s.track && drift(L, t, s, W, H, media), q = Motion.text(s, t - s.start, s.len); Text.draw(x, go ? { ...q, x: q.x + go[0], y: q.y + go[1], size: q.size * (s.track.grow ? go[2] : 1) } : q, W, H); }, back = on.filter(s => s.behind);
    if (back.length) { // chữ nằm sau người: cất người ra, viết chữ, rồi đặt người lại
      const o = act.length > 1 && clamp((t - act[1].start) / Math.max(.001, act[1].tr), 0, 1) < .5 ? act[0] : act[act.length - 1], m = media.get(o.c.m), s = m && srcTime(o, t, m), f = m && Cut.apply(frame(o, s), o.c, m, s, media, 'sau', W, H, true); let man = null;
      if (f) { const mk = place('sau', f[0], f[1], f[2], o, t, W, H, punch, m, true); man = pad('nguoi', W, H); const y = man.getContext('2d'); y.globalCompositeOperation = 'source-over'; y.clearRect(0, 0, W, H); y.drawImage(out, 0, 0); y.globalCompositeOperation = 'destination-in'; y.drawImage(mk, 0, 0); y.globalCompositeOperation = 'source-over'; }
      back.forEach(word); if (man) x.drawImage(man, 0, 0); }
    for (const o of overAt(L, t)) { const m = media.get(o.c.m); if (o.c.track) { const go = drift(L, t, o.c, W, H, media); if (!go) continue; o.go = o.c.track.grow ? go : [go[0], go[1], 1]; } else o.go = null; if (m) over(P, x, o, frame(o, srcTime(o, t, m)), t, W, H, m); }
    for (const [e, at, id] of ranged(P, t)) { if (Studio.findEffect(e.id)?.who) { const o = act.length > 1 && clamp((t - act[1].start) / Math.max(.001, act[1].tr), 0, 1) < .5 ? act[0] : act[act.length - 1], mk = person(o); if (mk) { // chỉ nháy phần người hoặc vật chính
        const c = pad('nhay', W, H), z = c.getContext('2d'); z.globalCompositeOperation = 'source-over'; z.clearRect(0, 0, W, H); z.drawImage(mk, 0, 0); z.globalCompositeOperation = 'source-in'; z.drawImage(GL.render(out, { effects: [e] }, at), 0, 0); z.globalCompositeOperation = 'source-over'; x.drawImage(c, 0, 0); continue; } }
      x.drawImage(Fuse.isPast(e) ? Fuse.past(out, e, 'f' + id, t, W, H, at) : GL.render(out, { effects: [e] }, at), 0, 0); }
    if (P.bass) { const k = Studio.Bass.at(Studio.Render.low, t + (P.music.from || 0)) * P.bass; if (k > .04) { const c = Fuse.copy('bass', out, W, H), n = Math.floor(t * 30), h = q => { const v = Math.sin(n * 127.1 + q * 311.7) * 43758.5; return (v - Math.floor(v)) * 2 - 1; }, s = 1 + .07 * k, a = h(3) * .012 * k; x.save(); x.translate(W / 2 + h(1) * .02 * k * W, H / 2 + h(2) * .02 * k * W); x.rotate(a); x.scale(s, s); x.drawImage(c, -W / 2, -H / 2, W, H); x.restore(); } }
    if (P.bars) { const h = Math.round(W > H ? (H - W / 2.35) / 2 : H * .09); if (h > 0) { x.fillStyle = '#000'; x.fillRect(0, 0, W, h); x.fillRect(0, H - h, W, h); } }
    for (const s of on) if (!s.behind) word(s);
    if (P.fade) { const k = (L.T - t) / .6; if (k < 1) { x.fillStyle = `rgba(0,0,0,${1 - Math.max(0, k)})`; x.fillRect(0, 0, W, H); } }
  }

  /* ---------- Tiếng ---------- */
  function clipGain(P, o, next, t) { // nhỏ dần ở chỗ chuyển cảnh, và chống tiếng lụp bụp ở chỗ cắt
    let g = o.c.vol / 100 * P.voice / 100; const a = t - o.start, b = o.end - t, fi = Math.max(.015, o.tr, o.c.fi || 0), fo = Math.max(.015, next?.tr || 0, o.c.fo || 0); return Math.max(0, g * clamp(a / fi, 0, 1) * clamp(b / fo, 0, 1));
  }
  /* Âm lượng nhạc theo thời gian (10 điểm mỗi giây): tự nhỏ lại khi có tiếng nói */
  function musicCurve(P, L, media) {
    const n = Math.ceil(L.T * 10) + 2, v = new Float32Array(n), full = P.music.vol / 100; const talk = new Uint8Array(n);
    if (P.music.duck) for (const o of L.items) { const m = media.get(o.c.m); if (!m || o.c.vol < 45 || P.voice < 30) continue; for (const [a, b] of Studio.Media.speech(m)) { const s = Math.max(a, o.c.in), e = Math.min(b, o.c.out); if (e > s) for (let i = Math.floor(outOf(o, s) * 10) - 1; i <= outOf(o, e) * 10 + 2; i++) if (i >= 0 && i < n) talk[i] = 1; } }
    if (P.music.duck) for (const q of P.sfx) if (q.voice) for (let i = Math.max(0, Math.floor(q.t * 10) - 1); i <= (q.t + (q.len || 1)) * 10 + 2 && i < n; i++) talk[i] = 1;
    let g = talk[0] ? .28 : 1; for (let i = 0; i < n; i++) { const to = talk[i] ? .28 : 1; g += (to - g) * (to < g ? .5 : .16); v[i] = full * g * (P.music.env && !P.music.flat ? P.music.env[Math.min(P.music.env.length - 1, Math.round(i / 2.5))] : 1) * clamp((L.T - i / 10) / Math.max(.05, P.music.fo ?? 1.5), 0, 1) * clamp(P.music.fi ? i / 10 / P.music.fi : i / 3 + .2, 0, 1); }
    return v;
  }
  function sounds(P, L) { // tiếng động: tự theo chuyển cảnh + do người dùng thêm
    const a = P.sfx.map(s => ({ ...s })); if (P.autoSfx) for (const o of L.items) { const tr = o.tr && Studio.findTransition(o.c.tr.id); if (tr?.sfx) a.push({ fx: tr.sfx, t: Math.max(0, o.start - .04), vol: 45 }); }
    return a.filter(s => s.t < L.T);
  }
  async function mix(P, L, media, music, progress) {
    const SR = 48000, c = new OfflineAudioContext(2, Math.max(1, Math.ceil(L.T * SR)), SR), master = c.createDynamicsCompressor(); Object.assign(master, {}); master.threshold.value = -8; master.ratio.value = 6; master.connect(c.destination); let any = false; if ([...L.items, ...(L.overs || [])].some(o => o.c.dn)) await Sound.prepare(c);
    const all = [...L.items, ...(L.overs || [])]; for (const o of all) {
      const m = media.get(o.c.m); if (m?.kind !== 'video' || !o.c.vol || !P.voice) continue;
      let tr = null; try { tr = await Studio.Media.open(m.file).getPrimaryAudioTrack(); if (tr && !await tr.canDecode()) tr = null; } catch { } if (!tr) continue;
      const g = c.createGain(), nx = o.ov ? null : L.items[o.i + 1], vx = Sound.chain(c, o.c); if (vx) { g.connect(vx.in); vx.out.connect(master); } else g.connect(master); g.gain.setValueAtTime(clipGain(P, o, nx, o.start), Math.max(0, o.start));
      const fi = Math.max(.015, o.tr, o.c.fi || 0), fo = Math.max(.015, nx?.tr || 0, o.c.fo || 0); for (const k of [...[.25, .5, .75, 1].flatMap(u => [fi * u, o.len - fo * u]), o.len].sort((a, b) => a - b)) if (k > 0 && k <= o.len + 1e-6) g.gain.linearRampToValueAtTime(clipGain(P, o, nx, o.start + k), o.start + k);
      for await (const { buffer, timestamp } of new Mediabunny.AudioBufferSink(tr).buffers(o.c.in, o.c.out)) {
        let at = outOf(o, Math.max(timestamp, o.c.in)), off = 0; if (timestamp < o.c.in) off = o.c.in - timestamp; const left = o.c.out - timestamp - off; if (left <= 0 || off >= buffer.duration) continue;
        const s = c.createBufferSource(); s.buffer = buffer; const take = Math.min(left, buffer.duration - off); s.playbackRate.value = o.c.ramp ? clamp(take / Math.max(1e-4, outOf(o, timestamp + off + take) - at), .05, 16) : o.c.speed; s.connect(g); s.start(Math.max(0, at), off, take); any = true;
      }
      progress?.((all.indexOf(o) + 1) / all.length);
    }
    if (music && P.music.vol) { const s = c.createBufferSource(), g = c.createGain(), v = musicCurve(P, L, media); s.buffer = music.buffer; s.loop = true; g.gain.setValueAtTime(v[0], 0); v.forEach((k, i) => i && g.gain.linearRampToValueAtTime(k, i / 10)); const vx = Sound.chain(c, P.music); s.connect(g); if (vx) { g.connect(vx.in); vx.out.connect(master); } else g.connect(master); s.start(0, (P.music.from || 0) % music.buffer.duration); any = true; }
    for (const q of sounds(P, L)) { const s = c.createBufferSource(), g = c.createGain(); s.buffer = await Promise.resolve(Studio.Synth.sfx(q.fx)).catch(() => null); if (!s.buffer) continue; g.gain.value = q.vol / 100; s.connect(g); g.connect(master); s.start(q.t); any = true; }
    if (!any) return null; const b = await c.startRendering(); if (P.loud) b.kha = Sound.level(b); return b;
  }
  return { layout, active, overAt, shown, srcTime, srcOf, outOf, rate, RAMPS, pose, maxZoom, box, maskBox, geom, toFrame, fromFrame, drift, draw, clipGain, musicCurve, sounds, mix };
})();
