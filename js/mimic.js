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
    const TR = Studio.transitions.filter(t => t.draw && !t.glsl && !t.fx && !['flash', 'black', 'burn'].includes(t.id));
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
      const b = await c.startRendering(); for (const q of b.getChannelData(0)) peak = Math.max(peak, Math.abs(q)); if (peak < .01) return null; return { file: new File([wav(b)], name + '.wav', { type: 'audio/wav' }), ear: await Studio.Listen.look(b, cuts).catch(e => (console.warn(e), null)), ...Media.beats(b) };
    } catch (e) { console.warn('Không đọc được tiếng của mẫu', e); return null; }
  }

  const RATIO = { '9:16': 9 / 16, '16:9': 16 / 9, '1:1': 1, '4:5': 4 / 5 };
  async function analyse(file, say = () => {}, stopped = () => false) {
    const R = await read(file, p => say('Đang xem từng khung hình', p * .7), stopped); if (!R) return null; if (R.F.length < 8) throw new Error('Video mẫu ngắn quá.');
    say('Đang tìm chỗ cắt', .7); await new Promise(r => setTimeout(r, 20)); const cs = cuts(R), end = R.dur, shots = [];
    [{ t: 0, id: 'none', d: 0 }, ...cs].forEach((c, i, all) => { const n = all[i + 1], e = n ? n.t : end; shots.push({ t: +c.t.toFixed(3), len: +(e - c.t).toFixed(3), tr: c.id, d: +c.d.toFixed(3), move: move(R, c.t + c.d / 2 + .03, e - (n?.d || 0) / 2 - .06) }); });
    say('Đang lấy màu', .75); const fr = await Match.frames(file, 11, () => {}), info = Detect.run(fr), ref = Match.stats(Detect.trim(fr)); say('Đang đọc chữ', .8); let texts = null; try { texts = await Studio.Doc.scan(file, cs.map(c => c.t), p => say('Đang đọc chữ', .8 + p * .12), stopped); if (stopped()) return null; } catch (e) { console.warn('Không đọc được chữ của mẫu', e); } say('Đang nghe nhạc', .92); const name = (file.name || 'Mẫu').replace(/\.[^.]+$/, '').slice(0, 40), a = await sound(file, R.dur, name, cs.map(c => c.t)), r = Math.log(R.W / R.H), last = light(R.F[R.F.length - 1]);
    const round = o => JSON.parse(JSON.stringify(o), (_, v) => typeof v === 'number' ? +v.toFixed(4) : v), strip = Media.canvas(Math.min(12, shots.length) * 60, 60 * 1.3), x = strip.getContext('2d'), q = pen(R.w, R.h), many = Math.min(12, shots.length);
    for (let i = 0; i < many; i++) { const s = shots[Math.floor(i * shots.length / many)], k = Math.max(0, R.T.findIndex(t => t >= s.t + s.len / 2)), d = q.x.createImageData(R.w, R.h), f = R.F[k]; for (let a = 0, b = 0; a < f.length; a += 3, b += 4) { d.data[b] = f[a]; d.data[b + 1] = f[a + 1]; d.data[b + 2] = f[a + 2]; d.data[b + 3] = 255; } q.x.putImageData(d, 0, 0); const z = Math.max(58 / R.w, 78 / R.h), W = 58 / z, H = 78 / z; x.drawImage(q.c, (R.w - W) / 2, (R.h - H) / 2, W, H, i * 60, 0, 58, 78); }
    return { name, dur: R.dur, cut: R.dur >= (R.F.length > 10 ? MAX - 1 : 1e9), ratio: Object.keys(RATIO).sort((p, q) => Math.abs(Math.log(RATIO[p]) - r) - Math.abs(Math.log(RATIO[q]) - r))[0], bars: info.bars.tb > .05, effects: info.found.filter(f => f.id !== 'filmborder' || info.bars.tb <= .05), ref: round(ref), shots, texts, fade: last < .04, bpm: a?.ear?.bpm || a?.bpm || null, ear: a?.ear || null, music: a?.file || null, strip: strip.toDataURL('image/jpeg', .8) };
  }

  /* Lắp clip của người dùng vào khuôn: mỗi cảnh dài đúng như mẫu */
  function plan(st, media, { voice = false } = {}) {
    const S = st.shots, N = S.length, M = media.length, tr = S.map((s, i) => !i || s.tr === 'none' ? 0 : Math.min(s.d, .9 * Math.min(S[i - 1].len, s.len))); // chuyển cảnh nằm giữa điểm cắt
    const need = S.map((s, i) => s.len + tr[i] / 2 + (tr[i + 1] || 0) / 2), fits = (m, l) => m.kind === 'photo' || m.dur >= l - .01, pickd = [], used = new Map(media.map(m => [m.id, 0])); let turn = 0;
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
  return { analyse, plan, cuts };
})();
