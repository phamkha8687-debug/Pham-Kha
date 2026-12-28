/* Nhái video mẫu: đo điểm cắt, chuyển cảnh, chuyển động, màu, nhịp nhạc rồi lắp clip của người dùng vào đúng khuôn đó. Không dùng AI. */
Studio.Mimic = (() => {
  const { Media, Match, Detect } = Studio, med = a => a.length ? [...a].sort((x, y) => x - y)[a.length >> 1] : 0, MAX = 300;
  const mad = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]); return s / a.length / 255; };
  const hist = f => { const h = new Float32Array(64), n = f.length / 3; for (let i = 0; i < f.length; i += 3) h[(f[i] >> 6) * 16 + (f[i + 1] >> 6) * 4 + (f[i + 2] >> 6)] += 1 / n; return h; };
  const far = (a, b) => { let s = 0; for (let i = 0; i < 64; i++) s += Math.abs(a[i] - b[i]); return s / 2; };
  const light = f => { let s = 0; for (let i = 0; i < f.length; i++) s += f[i]; return s / f.length / 255; };
  const pen = (w, h) => { const c = Media.canvas(w, h), x = c.getContext('2d', { willReadFrequently: true }); return { c, x, get() { const d = x.getImageData(0, 0, c.width, c.height).data, o = new Uint8Array(c.width * c.height * 3); for (let i = 0, j = 0; i < d.length; i += 4) { o[j++] = d[i]; o[j++] = d[i + 1]; o[j++] = d[i + 2]; } return o; } }; };

  /* Đọc mọi khung hình ở cỡ rất nhỏ */
  async function read(file, say, stopped) {
    const F = [], T = []; let W, H, p;
    const put = (img, t) => { p.x.drawImage(img, 0, 0, p.c.width, p.c.height); F.push(p.get()); T.push(t); }, size = (a, b) => { W = a; H = b; const k = 40 / Math.min(W, H); p = pen(W * k, H * k); };
    let v = null; try { v = await Media.open(file).getPrimaryVideoTrack(); if (!v || !await v.canDecode()) v = null; } catch { v = null; }
    if (v) {
      size(v.displayWidth, v.displayHeight); const dur = Math.min(MAX, await v.computeDuration()), first = await v.getFirstTimestamp?.() || 0; let last = -1, n = 0;
      for await (const w of new Mediabunny.CanvasSink(v, { width: p.c.width, height: p.c.height, fit: 'fill', poolSize: 2 }).canvases(first, first + dur)) { const t = w.timestamp - first; if (t - last > .031) { put(w.canvas, t); last = t; } if (++n % 24 === 0) { say(t / dur); await new Promise(r => setTimeout(r)); if (stopped()) return null; } }
      return { F, T, W, H, w: p.c.width, h: p.c.height, dur };
    }
    const e = document.createElement('video'), url = URL.createObjectURL(file); e.muted = true; e.playsInline = true; e.preload = 'auto';
    try {
      await new Promise((ok, no) => { e.onloadeddata = ok; e.onerror = () => no(new Error('Không đọc được video mẫu này. Hãy thử file MP4.')); e.src = url; e.load(); }); size(e.videoWidth, e.videoHeight); const dur = Math.min(90, e.duration);
      for (let t = 0; t < dur; t += 1 / 15) { await new Promise(r => { const k = setTimeout(r, 3000); e.onseeked = () => { clearTimeout(k); r(); }; e.currentTime = t; }); put(e, t); say(t / dur); if (stopped()) return null; }
      return { F, T, W, H, w: p.c.width, h: p.c.height, dur };
    } finally { e.removeAttribute('src'); e.load(); URL.revokeObjectURL(url); }
  }

  /* Tìm chỗ đổi cảnh: [{t, id chuyển cảnh, d}] */
  function cuts({ F, T, w, h }) {
    const n = F.length, fps = (n - 1) / Math.max(.1, T[n - 1] - T[0]), at = s => Math.max(1, Math.round(s * fps)), Hs = F.map(hist), Y = F.map(light), d1 = F.map((f, i) => i ? mad(f, F[i - 1]) : 0), cl = i => Math.max(0, Math.min(n - 1, i)), J = Hs.map((h, i) => i ? far(Hs[i - 1], h) : 0);
    const flat = f => { let m = light(f) * 255, v = 0; for (let i = 0; i < f.length; i += 3) v += Math.abs(f[i + 1] - m); return v / (f.length / 3) < 14; }; // khung trắng hoặc đen trơn
    const loc = i => { const a = []; for (let k = -12; k <= 12; k++) if (Math.abs(k) > 1 && i + k > 0 && i + k < n) a.push(d1[i + k]); return med(a); }, cand = [];
    for (let i = 1; i < n; i++) { const l = loc(i), nb = Math.max(d1[i - 1] || 0, d1[i + 1] || 0), jump = J[i], jl = med(Array.from({ length: 13 }, (_, k) => J[cl(i - 6 + k)])); if (d1[i] > .045 && d1[i] > 3 * l + .015 && d1[i] > 1.8 * nb && (jump > .22 || d1[i] > .16 || d1[i] > 8 * l) || jump > .45 && d1[i] > .06 && jump > 3 * jl + .1 && jump > 1.5 * Math.max(J[i - 1], J[i + 1] || 0)) cand.push({ i, hard: true, v: d1[i] + 1 }); }
    const hard = cand.map(c => c.i);
    for (const span of [.3, .6]) { const g = at(span), V = F.map((_, i) => i < 2 || i > n - 3 ? 0 : far(Hs[cl(i - g)], Hs[cl(i + g)]) + mad(F[cl(i - g)], F[cl(i + g)])); // đổi cảnh từ từ
      for (let i = 2; i < n - 2; i++) if (V[i] > .34 && !hard.some(k => Math.abs(k - i) <= at(.12))) { let top = true; for (let k = -at(.2); k <= at(.2) && top; k++) if (V[cl(i + k)] > V[i] || V[cl(i + k)] === V[i] && k < 0) top = false; if (top) cand.push({ i, hard: false, v: V[i] }); } }

    const a = pen(w, h), b = pen(w, h), m = pen(w, h), fill = (q, f) => { const d = q.x.createImageData(w, h); for (let i = 0, j = 0; i < f.length; i += 3, j += 4) { d.data[j] = f[i]; d.data[j + 1] = f[i + 1]; d.data[j + 2] = f[i + 2]; d.data[j + 3] = 255; } q.x.putImageData(d, 0, 0); };
    const TR = Studio.transitions.filter(t => t.draw && !t.glsl && !t.fx && !['flash', 'black', 'burn', 'dipcolor'].includes(t.id));
    /* Cả khung hình cùng dịch đi bao nhiêu trong ba khung quanh i. v = 0: không phải dịch */
    const seen = new Map(), R = 10, drift = i => {
      i = Math.max(2, Math.min(n - 2, i)); if (seen.has(i)) return seen.get(i); const A = F[i - 2], B = F[i + 1]; let best = [1e9, 0, 0], zero = 0;
      for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) { let er = 0, k = 0; for (let y = Math.max(0, -dy); y < h - Math.max(0, dy); y += 3) for (let x = Math.max(0, -dx); x < w - Math.max(0, dx); x += 2) { er += Math.abs(A[(y * w + x) * 3 + 1] - B[((y + dy) * w + x + dx) * 3 + 1]); k++; } er /= k; if (!dx && !dy) zero = er; if (er < best[0]) best = [er, dx, dy]; }
      const o = { v: zero > 2 && best[0] < .6 * zero ? Math.hypot(best[1], best[2]) : 0 }; seen.set(i, o); return o;
    };
    const even = q => q < .5 ? Math.cbrt(q / 4) : 1 - Math.cbrt(2 * (1 - q)) / 2; // mẫu có thể chuyển đều tay, còn web thì chậm ở hai đầu
    /* Dựng thử từng kiểu chuyển cảnh rồi so với mẫu */
    function fit(i, isHard) {
      let best = null, sure = false; for (const d of [.2, .3, .4, .5, .65, 1]) for (const sh of isHard ? [0, -.5, -.25, .25, .5] : [-.25, 0, .25]) {
        const c = i + sh * d * fps, s = Math.round(c - d * fps / 2), e = Math.round(c + d * fps / 2); if (s < 0 || e >= n || e - s < 4) continue; const A = F[s], B = F[e]; if (mad(A, B) < .04) continue;
        const ps = [.2, .35, .5, .65, .8].map(p => Math.round(s + p * (e - s))), real = ps.map(k => (k - s) / (e - s)); const none = ps.reduce((q, k) => q + Math.min(mad(F[k], A), mad(F[k], B)), 0) / 5; if (none < .02) continue; fill(a, A); fill(b, B);
        const side = Math.max(s - (e - s) >= 0 ? mad(F[s - (e - s)], A) : 0, e + (e - s) < n ? mad(B, F[e + (e - s)]) : 0); if (!isHard && mad(A, B) < 1.7 * side) continue; // hình tự đổi liên tục, không phải chuyển cảnh
        if (mad(A, B) > 2.4 * side && far(Hs[s], Hs[e]) > .3) sure = true;
        const mids = [.3, .5, .7].map(q => drift(Math.round(s + q * (e - s)))), pan = mids.filter(q => q.v).length >= 2, speed = med(mids.map(q => q.v)), before = s < 4 ? 99 : drift(s - 2).v, after = e > n - 5 ? 99 : drift(e + 2).v;
        if (pan && Math.max(before, after) > .4 * speed) continue; // máy đang lia sẵn thì không phải chuyển cảnh
        for (const t of TR) for (const warp of [null, even]) { let er = 0; for (let k = 0; k < 5 && er / 5 < none * .9; k++) { m.x.setTransform(1, 0, 0, 1, 0, 0); m.x.globalAlpha = 1; m.x.fillStyle = '#000'; m.x.fillRect(0, 0, w, h); t.draw(m.x, a.c, b.c, warp ? warp(real[k]) : real[k], w, h); er += mad(m.get(), F[ps[k]]); } er /= 5; const gain = (none - er) * (t.id.startsWith('whip') ? .9 : 1); if (!best || gain > best.gain) best = { id: t.id, d: (e - s) / fps, i: (s + e) / 2, gain, ratio: er / none }; }
      }
      return best && { ...best, sure };
    }
    const out = [], add = q => { if (!out.some(o => Math.abs(o.i - q.i) < at(Math.max(.13, o.d / 2, q.d / 2)))) out.push(q); };
    for (const c of cand.sort((x, y) => y.v - x.v)) {
      if (out.some(o => Math.abs(o.i - c.i) < at(Math.max(.13, o.d / 2 + .06)))) continue; const g = at(.7), lo = cl(c.i - g), hi = cl(c.i + g), before = Y[lo], after = Y[hi]; let k1 = lo, k0 = lo; for (let k = lo; k <= hi; k++) { if (Y[k] > Y[k1]) k1 = k; if (Y[k] < Y[k0]) k0 = k; }
      const span = (k, sg, end) => { let s = k, e = k; const near = (y, r) => sg * (y - r) > Math.abs(Y[k] - r) * .12; while (s > lo && near(Y[s], before)) s--; while (e < hi && near(Y[e], after)) e++; return { i: (s + e) / 2, d: Math.max(.15, (e - s) / fps) }; };
      if (Y[k1] > .86 && flat(F[k1]) && Y[k1] - Math.max(before, after) > .2) { const q = span(k1, 1); add({ id: 'flash', ...q }); continue; }
      if (Y[k0] < .045 && flat(F[k0]) && Math.min(before, after) - Y[k0] > .08) { add({ id: 'black', ...span(k0, -1) }); continue; }
      if (!c.hard) { const g = at(.6), base = med(d1.slice(cl(c.i - 2 * g), cl(c.i + 2 * g))); let sw = 0, si = 0; for (let k = cl(c.i - g); k <= cl(c.i + g); k++) { const v = Math.max(0, d1[k] - 1.5 * base); sw += v; si += v * k; } if (sw > .05) { c.alt = c.i; c.i = Math.round(si / sw); } } // dời về giữa đoạn hình đổi nhiều nhất
      const edge = q => Math.max(...[2, 3, 4].map(k => d1[cl(c.i + q * k)])) > 2.2 * med(Array.from({ length: at(.8) }, (_, k) => d1[cl(c.i + q * (at(.4) + k))])) + .012; // cắt thẳng thì hai bên phải yên
      const f = !c.hard || edge(-1) || edge(1) ? [c.i, c.alt].filter(k => k != null).map(k => fit(k, c.hard)).filter(Boolean).sort((x, y) => y.gain - x.gain)[0] : null;
      if (f && f.ratio < (c.hard ? .55 : .62)) add({ id: f.id, i: f.i, d: f.d });
      else if (c.hard) add({ id: 'none', i: c.i, d: 0 });
      else { let k = c.i; for (let q = cl(c.i - at(.25)); q <= cl(c.i + at(.25)); q++) if (d1[q] > d1[k]) k = q; if (d1[k] > 3 * loc(k) + .03) add(f && f.ratio < .8 ? { id: f.id, i: f.i, d: f.d } : { id: 'none', i: k, d: 0 }); else if (f?.sure) add({ id: f.ratio < .9 ? f.id : 'fade', i: f.i, d: f.d }); }
    }
    const time = i => { const k = cl(Math.floor(i)), r = i - k; return T[k] + (T[cl(k + 1)] - T[k]) * r; }; out.sort((x, y) => x.i - y.i); const res = [];
    for (const o of out) { const t = time(o.i) - (o.id === 'none' ? 0 : 0), l = res[res.length - 1]; if (t < .12 || t > T[n - 1] - .12) continue; if (l && l.id === o.id && ['black', 'flash'].includes(o.id) && t - l.t < .45) { l.d = Math.max(l.d, o.d, t - l.t); l.t = (l.t + t) / 2; continue; } if (l && t - l.t < .1) { if (l.id === 'none' && o.id !== 'none') res[res.length - 1] = { id: o.id, t, d: o.d }; continue; } res.push({ id: o.id, t, d: o.d }); }
    return res;
  }

  /* Các chiêu mạnh mà so khuôn không ra: chớp âm bản, nét điện, cháy màu, tắt nền, bừng từ giữa, quất lệch màu, chập điện. Kèm chỗ bắt đầu của đoạn logo cuối video. */
  function tricks({ F, T, w, h }, cs) {
    const n = F.length, px = w * h, Q = F.map((f, i) => {
      let y = 0, hx = 0, hy = 0, sat = 0, red = 0, mid = 0, mn = 0, edge = 0, en = 0, dark = 0, d = 0, inv = 0; const g = new Float32Array(px), p = F[i - 1];
      for (let k = 0, j = 0; k < px; k++, j += 3) { const r = f[j], a = f[j + 1], b = f[j + 2], v = (r + a + b) / 3, X = k % w, Y = k / w | 0; g[k] = v; y += v; sat += Math.max(r, a, b) - Math.min(r, a, b); red += r - b; if (v < 30) dark++; if (X > w * .3 && X < w * .7 && Y > h * .33 && Y < h * .67) { mid += v; mn++; } if (X < 4 || X > w - 5) { edge += v; en++; } if (X) hx += Math.abs(v - g[k - 1]); if (Y) hy += Math.abs(v - g[k - w]); if (p) { d += Math.abs(r - p[j]) + Math.abs(a - p[j + 1]) + Math.abs(b - p[j + 2]); inv += Math.abs(255 - r - p[j]) + Math.abs(255 - a - p[j + 1]) + Math.abs(255 - b - p[j + 2]); } }
      const q = px * 255; return { y: y / q, hx: hx / q, hy: hy / q, sat: sat / q, red: Math.abs(red) / q, gap: (mid / mn - edge / en) / 255, dark: dark / px, d: d / q / 3, inv: p ? inv / q / 3 : 1 };
    });
    const I = t => { let k = T.findIndex(v => v >= t); return k < 0 ? n - 1 : k; }, seg = (a, b) => Q.slice(Math.max(0, I(a)), Math.max(I(a) + 1, I(b) + 1)), top = (l, k) => Math.max(...l.map(q => q[k])), low = (l, k) => Math.min(...l.map(q => q[k])), md = (l, k) => med(l.map(q => q[k]));
    /* Logo cuối: nền gần đen, gần như đứng yên, kéo dài tới hết */
    let e = n; while (e > 0 && Q[e - 1].dark > .7) e--; let end = null; if (e < n && T[n - 1] - T[e] > 1.6 && T[n - 1] - T[e] < 7 && T[e] > 3 && md(Q.slice(e + 5), 'd') < .012 && md(Q.slice(e), 'dark') < .995) end = T[e];
    let list = end == null ? cs : cs.filter(c => c.t < end - .3 && !(c.t > end - 1.1 && ['fade', 'black'].includes(c.id)));
    /* Chớp âm bản: khung sau gần bằng khung trước lộn màu, ít nhất hai lần */
    const flashes = [], H = []; Q.forEach((q, i) => { if (q.inv < .26 && q.d > .15 && q.inv < .8 * q.d) H.push(i); });
    for (let i = 0; i < H.length;) { let j = i; while (j + 1 < H.length && T[H[j + 1]] - T[H[j]] < .3) j++; const a = H[i], b = H[j]; if (j > i) { const t0 = T[a], len = Math.max(.2, T[b] - t0 + .1); flashes.push({ fx: 'strobeinv', t: +t0.toFixed(3), len: +len.toFixed(2), n: j - i + 1 }); const p = F[Math.max(0, a - 1)]; list = list.filter(c => c.t < t0 - .35 || c.t > t0 + len + .25 || Math.min(...[2, 4, 6, 8].map(k => mad(p, F[Math.min(n - 1, b + k)]))) > .2); } i = j + 1; }
    const out = []; for (const [z, c] of list.entries()) {
      const pt = list[z - 1]?.t ?? 0, nt = list[z + 1]?.t ?? T[n - 1], t = c.t, R0 = seg(Math.max(pt + .15, t - 1.3), Math.max(pt + .2, t - .75)), R1 = seg(Math.min(nt - .1, t + .6), Math.min(nt - .05, t + 1)), W = seg(t - .25, t + .25), pre = seg(Math.max(pt + .1, t - .55), t + .05), near = seg(t - .14, t + .1), hx0 = Math.min(md(R0, 'hx'), md(R1, 'hx') * 1.5), hy0 = md(R0, 'hy'), sat0 = Math.max(md(R0, 'sat'), md(R1, 'sat')); let k = I(t - .15), r = null; for (let i = k; i <= I(t + .35); i++) if (Q[i].d > Q[k].d) k = i;
      let wi = I(t - .25); for (let i = wi; i <= I(t + .25); i++) if (Q[i].y > Q[wi].y) wi = i; const white = Q[wi].y > .84, soft = ['none', 'fade', 'zoom', 'blurfade'].includes(c.id), run = (() => { let a = wi, b = wi; while (Q[a - 1]?.y > .84) a--; while (Q[b + 1]?.y > .84) b++; return T[b] - T[a]; })();
      if (white && run < .08 && Q[wi].d > .2 && Q[wi + 1]?.d > .2 && Math.max(Q[wi - 1].hx, Q[wi + 1].hx) > .72 * md(R0, 'hx') && Q[wi + 2]?.d > .08) r = { id: 'spark', t: T[wi], d: .45 };
      else if (white && top(W, 'sat') > Math.max(.3, sat0 + .15) && top(W, 'red') > .28) r = { id: 'burnhit', t: T[wi], d: .42 };
      else if (k > 4 && Q[k - 1].y < .1 && Q[k - 3].y < .13 && Q[Math.min(n - 1, k + 1)].y > .16 && Q[k].d > .1 && seg(T[k] - .7, T[k] - .4).some(q => q.y > 1.8 * Q[k - 1].y)) { let a = k - 1; const y0 = Math.max(...Q.slice(Math.max(0, k - 45), k).map(q => q.y)); while (a > 0 && T[k] - T[a] < 1 && Q[a].y < .8 * y0) a--; const d = Math.max(.6, Math.min(1.1, (T[k] - T[a]) / .6)); r = { id: 'stay', t: T[k] - .1 * d, d }; }
      else if (soft && top(pre, 'gap') > .2 && Math.abs(md(R0, 'gap')) < .15 && low(pre, 'sat') < .8 * md(R0, 'sat') + .01) r = { id: 'glowin', t: t - .06, d: .5 };
      else if (soft && low(near, 'hx') < .42 * hx0 && low(near, 'hy') > .45 * hy0) r = { id: top(near, 'sat') > 1.25 * sat0 || top(near, 'sat') > sat0 + .04 ? 'rgbwhip' : 'whip', t, d: .4 };
      else if (soft) { const L = seg(Math.max(pt + .1, t - .5), t + .12), base = md(R0, 'd'); let blink = false; for (let i = I(Math.max(pt + .1, t - .6)); i < I(t) - 1; i++) if (Q[i].d > .08 && Q[i].y < .6 * Q[i - 1].y && top(seg(T[i], t + .1), 'y') > .8 * Q[i - 1].y) blink = true; if (blink || L.filter(q => q.d > Math.max(.065, 2.2 * base)).length >= 5 && low(L, 'hx') < .85 * hx0) r = { id: 'flick', t: blink ? t - .05 : t, d: .6 }; }
      const l = out[out.length - 1]; if (r && l && !l.sure && l.t > r.t - (r.id === 'flick' ? .4 : .3)) out.pop(); if (l && l === out[out.length - 1] && l.sure && t - l.t < .3) continue; out.push(r ? { ...r, sure: true } : c);
    }
    return { cs: out.map(({ sure, ...c }) => ({ ...c, t: Math.max(.12, c.t) })), flashes, end };
  }

  /* Máy quay trong một cảnh: tiến vào, lùi ra, lia */
  function move({ F, T, w, h }, s, e) {
    const i = T.findIndex(t => t >= s), j0 = T.findIndex(t => t >= Math.min(e, s + 1.6)), j = j0 < 0 ? T.length - 1 : j0; if (i < 0 || j - i < 5) return { id: 'none', amount: 0 }; const A = F[i], B = F[j], base = mad(A, B); if (base < .012) return { id: 'none', amount: 0 }; let best = [base, 1, 0];
    for (const z of [.84, .9, .95, 1, 1.05, 1.1, 1.18]) for (const dx of [-.12, -.06, 0, .06, .12]) { let er = 0, n = 0; for (let y = 1; y < h; y += 2) for (let x = 1; x < w; x += 2) { const u = Math.round(((x / w - .5) * z + .5 + dx) * w), v = Math.round(((y / h - .5) * z + .5) * h); if (u < 0 || v < 0 || u >= w || v >= h) continue; const p = (y * w + x) * 3, q = (v * w + u) * 3; er += Math.abs(A[p] - B[q]) + Math.abs(A[p + 1] - B[q + 1]) + Math.abs(A[p + 2] - B[q + 2]); n += 3; } er /= n * 255; if (er < best[0]) best = [er, z, dx]; }
    const [er, z, dx] = best; if (er > base * .72) return { id: 'none', amount: base }; return { id: z > 1.02 ? 'in' : z < .98 ? 'out' : dx > .03 ? 'left' : dx < -.03 ? 'right' : 'none', amount: base };
  }

  function wav(buf) { const n = buf.length, c = 2, d = new DataView(new ArrayBuffer(44 + n * 4)), s = (o, t) => [...t].forEach((q, i) => d.setUint8(o + i, q.charCodeAt(0))); s(0, 'RIFF'); d.setUint32(4, 36 + n * 4, true); s(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, c, true); d.setUint32(24, buf.sampleRate, true); d.setUint32(28, buf.sampleRate * 4, true); d.setUint16(32, 4, true); d.setUint16(34, 16, true); s(36, 'data'); d.setUint32(40, n * 4, true); const L = buf.getChannelData(0), R = buf.getChannelData(1); for (let i = 0; i < n; i++) { d.setInt16(44 + i * 4, Math.max(-1, Math.min(1, L[i])) * 32767, true); d.setInt16(46 + i * 4, Math.max(-1, Math.min(1, R[i])) * 32767, true); } return d.buffer; }
  async function sound(file, dur, name, cuts) {
    try {
      const inp = Media.open(file), v = await inp.getPrimaryVideoTrack(), a = await inp.getPrimaryAudioTrack(); if (!a || !await a.canDecode()) return null; const t0 = await v?.getFirstTimestamp?.() || 0, c = new OfflineAudioContext(2, Math.ceil(dur * 44100), 44100); let peak = 0;
      for await (const { buffer, timestamp } of new Mediabunny.AudioBufferSink(a).buffers(t0, t0 + dur)) { const s = c.createBufferSource(), at = timestamp - t0; s.buffer = buffer; s.connect(c.destination); s.start(Math.max(0, at), Math.max(0, -at)); }
      const b = await c.startRendering(); for (const q of b.getChannelData(0)) peak = Math.max(peak, Math.abs(q)); if (peak < .01) return null; const ear = await Studio.Listen.look(b, cuts).catch(e => (console.warn(e), null)); return { file: new File([wav(b)], name + '.wav', { type: 'audio/wav' }), ear, ...Media.beats(b) };
    } catch (e) { console.warn('Không đọc được tiếng của mẫu', e); return null; }
  }

  /* Bỏ tên tài khoản đóng dấu trong mẫu (nhỏ, nằm gần hết video) và chữ của đoạn logo cuối */
  function tidy(list, end) {
    if (!list) return list; const bone = s => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, ''), l = list.filter(x => x.t < end - .15).map(x => ({ ...x, len: Math.min(x.len, end - x.t) })), sum = new Map(); for (const x of l) if (x.size < 5) sum.set(bone(x.text), (sum.get(bone(x.text)) || 0) + x.len);
    for (const x of l) if (x.text.includes('/')) x.text = x.text.replace(/(^|\D)(\d{1,2})[/7](\d{1,2})[/7](20\d\d)(?!\d)/g, '$1$2/$3/$4'); // dấu gạch chéo hay bị đọc thành số 7
    /* Cùng một tên mà mỗi lúc đọc sai một kiểu, lại đổi góc giữa chừng: gom các bản đọc gần giống nhau rồi mới tính tổng */
    const off = (a, b) => { let p = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const q = [i]; for (let j = 1; j <= b.length; j++) q[j] = Math.min(q[j - 1] + 1, p[j] + 1, p[j - 1] + (a[i - 1] !== b[j - 1])); p = q; } return p[b.length]; }, kin = (a, b) => a === b || Math.min(a.length, b.length) > 5 && (a.includes(b) || b.includes(a) || off(a, b) <= .3 * Math.max(a.length, b.length));
    const mark = [...sum.keys()].filter(k => k.length > 3 && end > 6 && [...sum].reduce((s, [q, v]) => s + (kin(k, q) ? v : 0), 0) > .7 * end), spots = l.filter(x => mark.includes(bone(x.text))).map(x => [x.x, x.y]); return l.filter(x => !(x.conf < .82 && x.len < 1.5 && x.text.replace(/[\d\s:.,-]/g, '').length < x.text.length * .3) && !(mark.length && x.size < 3 && x.len < 2 && spots.some(p => Math.abs(p[0] - x.x) < .12 && Math.abs(p[1] - x.y) < .05)) && !mark.some(k => { const b = bone(x.text); return b === k || b.length > 4 && k.includes(b); }));
  }

  /* Mẫu chỉ có tiếng: cắt cảnh ngay chỗ có tiếng động, chỗ còn lại cắt theo phách. Tiếng nào thì chuyển cảnh nấy */
  const GO = { ret: ['spark', 'flick', 'slices', 'burnhit', 'rgbwhip'], vut: ['stay', 'rgbwhip', 'glowin', 'warpin'], dap: ['burnhit', 'shakecut', 'flash'], don: ['bloom'], bam: ['none'] }, FILL = ['none', 'glowin', 'none', 'stay', 'none', 'rgbwhip'];
  async function hear(file, say = () => {}) {
    say('Đang nghe', .1); let b; try { b = await new OfflineAudioContext(2, 1, 44100).decodeAudioData(await file.arrayBuffer()); } catch { throw new Error('Không mở được file tiếng này. Hãy dùng MP3, M4A hoặc WAV.'); } if (b.duration < 2) throw new Error('Đoạn tiếng ngắn quá, cần ít nhất 2 giây.');
    if (b.duration > MAX) { const c = new OfflineAudioContext(2, MAX * 44100, 44100), s = c.createBufferSource(); s.buffer = b; s.connect(c.destination); s.start(); b = await c.startRendering(); }
    const e0 = await Studio.Listen.look(b, []), beat = 60 / e0.bpm, D = b.duration, marks = []; say('Đang tìm tiếng động và nhịp', .5); for (let t = e0.first; t < D - .2; t += beat) if (t > .4) marks.push(t); const ear = await Studio.Listen.look(b, marks), acc = [];
    for (const q of [...ear.hits].sort((x, y) => (y.kind === 'ret') - (x.kind === 'ret') || y.vol - x.vol)) if (q.kind !== 'bam' && q.at > .5 && q.at < D - .5 && acc.every(z => Math.abs(z.t - q.at) > Math.max(.6, beat))) acc.push({ t: q.on ? q.at + Math.min(.12, q.len / 2) : q.at, kind: q.kind });
    acc.sort((x, y) => x.t - y.t); const loud = t => ear.env[Math.min(ear.env.length - 1, Math.round(t / .25))] ?? 1, S = [{ t: 0, id: 'none' }], use = {}; let fill = 0;
    const next = t => { let len = loud(t + .3) < .45 ? 4 : loud(t + .3) > .85 ? 2 : 3; while (len * beat < .7) len *= 2; return e0.first + (Math.round((t - e0.first) / beat) + len) * beat; };
    for (let t = 0, g = 0; g++ < 900;) { const a = acc.find(q => q.t > t + .05), n = next(t); if (a && a.t < n + .45 * beat) { const l = GO[a.kind] || ['none'], i = use[a.kind] = (use[a.kind] ?? -1) + 1; S.push({ t: a.t, id: l[i % l.length] }); t = a.t; continue; } if (n > D - .6) break; S.push({ t: n, id: FILL[fill++ % FILL.length] }); t = n; }
    const shots = S.map((c, i) => { const len = (S[i + 1]?.t ?? D) - c.t, d = Studio.findTransition(c.id)?.d || 0; return { t: +c.t.toFixed(3), len: +len.toFixed(3), tr: c.id, d: c.id === 'none' ? 0 : +Math.min(d, .8 * len, .8 * (i ? c.t - S[i - 1].t : 9)).toFixed(3), move: { id: ['in', 'none', 'out'][i % 3], amount: .05 } }; });
    const flashes = ear.hits.filter(q => q.kind === 'ret').filter((_, i) => i % 3 === 1).map(q => ({ fx: 'strobeinv', t: +(q.at + .25).toFixed(3), len: .4, n: 4 })), c = Media.canvas(720, 78), x = c.getContext('2d'), a = b.getChannelData(0); x.fillStyle = '#1b1b1e'; x.fillRect(0, 0, 720, 78); for (let i = 0; i < 720; i += 3) { let m = 0; for (let k = Math.floor(i / 720 * a.length); k < (i + 3) / 720 * a.length; k += 40) m = Math.max(m, Math.abs(a[k])); const t = i / 720 * D; x.fillStyle = ear.hits.some(q => q.kind === 'ret' && t > q.at - D / 240 && t < q.at + q.len + D / 240) ? '#ff5a4a' : '#8d8d96'; x.fillRect(i, 39 - m * 36, 2, Math.max(1, m * 72)); }
    return { name: (file.name || 'Âm thanh').replace(/\.[^.]+$/, '').slice(0, 40), sound: true, dur: D, ratio: null, bars: false, effects: [], ref: null, shots, texts: [], flashes, fade: true, bpm: e0.bpm, ear, music: file, strip: c.toDataURL('image/jpeg', .85) };
  }
  /* Lấy một đoạn dài `want` giây của mẫu tiếng: đoạn to nhất, nhiều tiếng rẹt nhất, bắt đầu đúng ô nhịp */
  function part(st, want) {
    if (!want || st.dur <= want * 1.15) return { ...st, from: 0 }; const bar = 240 / st.bpm, E = st.ear.env; let best = [-1e9, 0];
    for (let a = st.ear.bar || 0; a <= st.dur - want; a += bar) { let s = 0, m = 0; for (let k = Math.round(a / .25); k < (a + want) / .25 && k < E.length; k++) { s += E[k]; m++; } s = s / Math.max(1, m) + .12 * Math.min(8, st.ear.hits.filter(h => h.kind === 'ret' && h.at > a + .3 && h.at < a + want - 1).length) + (st.ear.drop > a + 2 && st.ear.drop < a + want * .7 ? .35 : 0); if (s > best[0]) best = [s, a]; }
    const from = best[1], to = from + want, mv = l => l.filter(h => h.at >= from && h.at < to - .2).map(h => ({ ...h, at: +(h.at - from).toFixed(3) })), sh = st.shots.filter(s => s.t + s.len > from + .35 && s.t < to - .5).map(s => ({ ...s })); sh[0] = { ...sh[0], len: sh[0].t + sh[0].len - from, t: from, tr: 'none', d: 0 }; const l = sh[sh.length - 1]; l.len = to - l.t; for (const s of sh) s.t = +(s.t - from).toFixed(3); const mod = v => ((v - from) % bar + bar) % bar;
    return { ...st, dur: want, from, shots: sh, flashes: st.flashes.filter(f => f.t > from && f.t < to - .5).map(f => ({ ...f, t: f.t - from })), ear: { ...st.ear, first: mod(st.ear.first) % (bar / 4), bar: mod(st.ear.bar || 0), drop: st.ear.drop > from && st.ear.drop < to ? st.ear.drop - from : null, env: E.slice(Math.round(from / .25), Math.ceil(to / .25)), hits: mv(st.ear.hits) } };
  }

  const RATIO = { '9:16': 9 / 16, '16:9': 16 / 9, '1:1': 1, '4:5': 4 / 5 };
  async function analyse(file, say = () => {}, stopped = () => false) {
    const R = await read(file, p => say('Đang xem từng khung hình', p * .7), stopped); if (!R) return null; if (R.F.length < 8) throw new Error('Video mẫu ngắn quá.');
    say('Đang tìm chỗ cắt', .7); await new Promise(r => setTimeout(r, 20)); const K = Studio.Khung.look(R, tricks(R, cuts(R))), cs = K.cs, whole = R.dur, shots = []; if (K.end) { const k = R.T.findIndex(t => t >= K.end); R.F.length = R.T.length = k; R.dur = K.end; } const end = R.dur;
    [{ t: 0, id: 'none', d: 0 }, ...cs].forEach((c, i, all) => { const n = all[i + 1], e = n ? n.t : end; shots.push({ t: +c.t.toFixed(3), len: +(e - c.t).toFixed(3), tr: c.id, d: +c.d.toFixed(3), ...(c.a != null && { a: c.a }), move: move(R, c.t + c.d * (1 - (c.a ?? .5)) + .03, e - (n?.d || 0) * (n?.a ?? .5) - .06) }); });
    say('Đang lấy màu', .75); const fr = (await Match.frames(file, 11, () => {})).slice(0, Math.max(3, Math.floor(11 * end / whole))), info = Detect.run(fr), ref = Match.stats(Detect.trim(fr)); say('Đang đọc chữ', .8); let texts = null; try { texts = await Studio.Doc.scan(file, cs.map(c => c.t), p => say('Đang đọc chữ', .8 + p * .12), stopped); if (stopped()) return null; texts = tidy(texts, end); } catch (e) { console.warn('Không đọc được chữ của mẫu', e); } say('Đang nghe nhạc', .92); const name = (file.name || 'Mẫu').replace(/\.[^.]+$/, '').slice(0, 40), a = await sound(file, R.dur, name, cs.map(c => c.t)), r = Math.log(R.W / R.H), last = light(R.F[R.F.length - 1]);
    const round = o => JSON.parse(JSON.stringify(o), (_, v) => typeof v === 'number' ? +v.toFixed(4) : v), strip = Media.canvas(Math.min(12, shots.length) * 60, 60 * 1.3), x = strip.getContext('2d'), q = pen(R.w, R.h), many = Math.min(12, shots.length);
    for (let i = 0; i < many; i++) { const s = shots[Math.floor(i * shots.length / many)], k = Math.max(0, R.T.findIndex(t => t >= s.t + s.len / 2)), d = q.x.createImageData(R.w, R.h), f = R.F[k]; for (let a = 0, b = 0; a < f.length; a += 3, b += 4) { d.data[b] = f[a]; d.data[b + 1] = f[a + 1]; d.data[b + 2] = f[a + 2]; d.data[b + 3] = 255; } q.x.putImageData(d, 0, 0); const z = Math.max(58 / R.w, 78 / R.h), W = 58 / z, H = 78 / z; x.drawImage(q.c, (R.w - W) / 2, (R.h - H) / 2, W, H, i * 60, 0, 58, 78); }
    return { name, dur: R.dur, cut: R.dur >= (R.F.length > 10 ? MAX - 1 : 1e9), ratio: Object.keys(RATIO).sort((p, q) => Math.abs(Math.log(RATIO[p]) - r) - Math.abs(Math.log(RATIO[q]) - r))[0], bars: info.bars.tb > .05, effects: info.found.filter(f => f.id !== 'filmborder' || info.bars.tb <= .05), ref: round(ref), shots, texts, flashes: K.flashes, logo: K.end != null, fade: last < .04 || K.end != null && light(R.F[Math.max(0, R.F.length - 8)]) < .12, bpm: a?.ear?.bpm || a?.bpm || null, ear: a?.ear || null, music: a?.file || null, strip: strip.toDataURL('image/jpeg', .8) };
  }

  /* Lắp clip của người dùng vào khuôn: mỗi cảnh dài đúng như mẫu */
  function plan(st, media, { voice = false } = {}) {
    const S = st.shots, N = S.length, M = media.length, tr = S.map((s, i) => !i || s.tr === 'none' ? 0 : Math.min(s.d, .9 * Math.min(S[i - 1].len, s.len))); // chuyển cảnh nằm giữa điểm cắt
    /* js/render.js không cho chuyển cảnh dài quá nửa clip, nên rút trước ở đây, không thì các cảnh sau bị trôi */
    for (let k = 0; k < 6; k++) for (let i = 1; i < N; i++) { const q = j => S[j].len + tr[j] * (S[j].a ?? .5) + (tr[j + 1] || 0) * (1 - (S[j + 1]?.a ?? .5)); tr[i] = Math.min(tr[i], q(i - 1) / 2 - .001, q(i) / 2 - .001); }
    const need = S.map((s, i) => s.len + tr[i] * (s.a ?? .5) + (tr[i + 1] || 0) * (1 - (S[i + 1]?.a ?? .5))), fits = (m, l) => m.kind === 'photo' || m.dur >= l - .01, pickd = [], used = new Map(media.map(m => [m.id, 0])); let turn = 0;
    for (let i = 0; i < N; i++) { let m; if (M >= N) m = media[Math.floor(i * M / N)]; else { m = null; for (let k = 0; k < M && !m; k++) { const q = media[(turn + k) % M]; if (fits(q, need[i])) { m = q; turn += k + 1; } } if (!m) m = [...media].sort((a, b) => b.dur - a.dur)[0]; } pickd.push(m); used.set(m.id, used.get(m.id) + 1); }
    const segs = new Map(); for (const m of media) { const k = used.get(m.id); if (!k || m.kind === 'photo') continue; const mine = need.filter((_, i) => pickd[i] === m); let L = Math.min(m.dur, Math.max(...mine)); let b = Studio.Auto.best(m, k, L); while (b.length < k && L > .4) { L *= .8; b = Studio.Auto.best(m, k, L); } segs.set(m.id, b); }
    const seen = new Map(), clips = S.map((s, i) => {
      const m = pickd[i], k = seen.get(m.id) || 0, l = need[i], c = { vol: voice ? 100 : 0, tr: { id: i ? s.tr : 'none', d: tr[i] || .4 } }; seen.set(m.id, k + 1);
      if (m.kind === 'photo') return Studio.Auto.clip(m, 0, Math.min(30, l), { ...c, speed: l > 30 ? 30 / l : 1, move: s.move.id !== 'none' ? s.move.id : ['in', 'out'][k % 2], zoom: Math.min(30, k * 8) });
      const b = segs.get(m.id), [a, e] = b[k % b.length], mid = (a + e) / 2, sp = m.dur < l ? Math.max(.25, m.dur / l) : 1, take = Math.min(m.dur, l * sp), from = Math.max(0, Math.min(m.dur - take, mid - take / 2));
      return Studio.Auto.clip(m, from, from + take, { ...c, speed: sp, move: ['in', 'out'].includes(s.move.id) ? s.move.id : 'none', zoom: k >= b.length ? 12 : 0 });
    });
    return { clips, unused: Math.max(0, M - used.size + [...used.values()].filter(v => !v).length), repeat: N > M };
  }
  return { analyse, plan, cuts, tricks, hear, part, read };
})();
