/* Đọc clip: thông tin, ảnh xem trước, độ nét, độ động và âm lượng. Tất cả chạy trên máy. */
Studio.Media = (() => {
  const RATE = 20; // số mẫu âm lượng mỗi giây
  const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.max(2, Math.round(w)), height: Math.max(2, Math.round(h)) });
  const once = (v, ev, ms, go) => new Promise((ok, no) => { const end = f => () => { clearTimeout(t); v.removeEventListener(ev, yes); v.removeEventListener('error', bad); f(); }, yes = end(ok), bad = end(() => no(new Error('đọc không được'))), t = setTimeout(bad, ms); v.addEventListener(ev, yes); v.addEventListener('error', bad); go(); });
  const isPhoto = f => /^image\//.test(f.type) || /\.(jpe?g|png|webp|gif|avif)$/i.test(f.name);

  function measure(c) { // độ nét, sáng và bản xám nhỏ để so chuyển động
    const s = canvas(48, 48 * c.height / c.width), x = s.getContext('2d', { willReadFrequently: true }); x.drawImage(c, 0, 0, s.width, s.height);
    const d = x.getImageData(0, 0, s.width, s.height).data, n = s.width * s.height, g = new Float32Array(n); let m = 0, e = 0;
    for (let i = 0; i < n; i++) { g[i] = (d[i * 4] * .3 + d[i * 4 + 1] * .59 + d[i * 4 + 2] * .11) / 255; m += g[i]; }
    for (let i = s.width; i < n - 1; i++) e += Math.abs(g[i] - g[i + 1]) + Math.abs(g[i] - g[i - s.width]);
    return { g, light: m / n, sharp: e / n };
  }

  async function load(id, file, step = () => {}) {
    const m = { id, file, name: file.name || 'clip', url: URL.createObjectURL(file), thumbs: [], loud: null };
    try {
      if (isPhoto(file)) {
        m.kind = 'photo'; let b; try { b = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { throw new Error(`Không mở được ảnh "${m.name}". Ảnh HEIC cần đổi sang JPG.`); }
        const k = Math.min(1, (matchMedia('(pointer: coarse)').matches ? 3072 : 4096) / Math.max(b.width, b.height)); m.img = canvas(b.width * k, b.height * k); m.img.getContext('2d').drawImage(b, 0, 0, m.img.width, m.img.height); b.close();
        m.alpha = /png|webp|gif/i.test(file.type || file.name); m.w = m.img.width; m.h = m.img.height; m.dur = 30; m.gap = 30; const t = canvas(96 * m.w / m.h, 96); t.getContext('2d').drawImage(m.img, 0, 0, t.width, t.height); t.info = measure(t); t.move = 0; m.thumbs = [t]; m.stats = Studio.Match.stats([m.img]); return m;
      }
      m.kind = 'video'; const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'auto';
      try {
        await once(v, 'loadeddata', 25000, () => { v.src = m.url; v.load(); }); if (!v.videoWidth) throw 0;
        if (!isFinite(v.duration)) { await once(v, 'seeked', 20000, () => { v.currentTime = 1e7; }); m.dur = v.currentTime; } else m.dur = v.duration;
      } catch { throw new Error(`Trình duyệt không đọc được "${m.name}". Hãy đổi sang MP4 (H.264), hoặc trên iPhone chọn quay kiểu "Tương thích nhất".`); }
      m.w = v.videoWidth; m.h = v.videoHeight; const n = Math.max(3, Math.min(60, Math.ceil(m.dur / .8))); m.gap = m.dur / n; let prev = null; const big = [];
      for (let i = 0; i < n; i++) {
        await once(v, 'seeked', 15000, () => { v.currentTime = Math.min(m.dur - .02, (i + .5) * m.gap); });
        const t = canvas(96 * m.w / m.h, 96); t.getContext('2d').drawImage(v, 0, 0, t.width, t.height); t.info = measure(t);
        t.move = prev ? t.info.g.reduce((s, a, k) => s + Math.abs(a - prev[k]), 0) / prev.length : 0; prev = t.info.g; m.thumbs.push(t);
        if (i % Math.ceil(n / 6) === 0) { const c = canvas(240, 240 * m.h / m.w); c.getContext('2d').drawImage(v, 0, 0, c.width, c.height); big.push(c); }
        step(i / n);
      }
      m.thumbs[0].move = m.thumbs[1].move; m.stats = Studio.Match.stats(big); v.removeAttribute('src'); v.load();
      try { m.loud = await loudness(file, m.dur); } catch (e) { console.warn('Không đọc được tiếng', m.name, e); }
      return m;
    } catch (e) { URL.revokeObjectURL(m.url); throw e; }
  }

  const open = file => new Mediabunny.Input({ source: new Mediabunny.BlobSource(file), formats: Mediabunny.ALL_FORMATS });
  async function loudness(file, dur) {
    const a = await open(file).getPrimaryAudioTrack(); if (!a || !await a.canDecode()) return null;
    const n = Math.ceil(dur * RATE) + 1, sum = new Float64Array(n), cnt = new Uint32Array(n);
    for await (const { buffer: b, timestamp: t0 } of new Mediabunny.AudioBufferSink(a).buffers()) { const d = b.getChannelData(0); for (let i = 0; i < d.length; i += 8) { const k = (t0 + i / b.sampleRate) * RATE | 0; if (k >= 0 && k < n) { sum[k] += d[i] * d[i]; cnt[k]++; } } }
    return Float32Array.from(sum, (s, i) => cnt[i] ? Math.sqrt(s / cnt[i]) : 0);
  }

  /* Các đoạn có tiếng nói (hoặc tiếng lớn rõ rệt). Không có thì trả về []. */
  function speech(m) {
    if (!m.loud) return []; if (m._speech) return m._speech;
    const s = Float32Array.from(m.loud).sort(), floor = s[s.length * .15 | 0], top = s[s.length * .95 | 0]; let out = [];
    if (top > .02) { const thr = top > floor * 2.2 ? Math.max(.008, floor + (top - floor) * .18) : 0; let a = -1;
      for (let i = 0; i <= m.loud.length; i++) { const on = i < m.loud.length && m.loud[i] > thr; if (on && a < 0) a = i; if (!on && a >= 0) { out.push([a / RATE, i / RATE]); a = -1; } } }
    const j = []; for (const [a, b] of out) { const l = j[j.length - 1]; if (l && a - l[1] < .4) l[1] = b; else j.push([a, b]); }
    return m._speech = j.filter(([a, b]) => b - a > .22).map(([a, b]) => [Math.max(0, a - .12), Math.min(m.dur, b + .18)]);
  }

  /* Tìm nhịp của bài nhạc: {bpm, first} */
  function beats(buf) {
    const sr = buf.sampleRate, hop = Math.round(sr / 100), d = buf.getChannelData(0), N = Math.min(d.length, sr * 90), n = N / hop | 0, e = new Float32Array(n); let lp = 0; const k = 1 - Math.exp(-2 * Math.PI * 160 / sr);
    for (let i = 0; i < n; i++) { let s = 0; for (let j = i * hop; j < (i + 1) * hop; j++) { lp += k * (d[j] - lp); s += lp * lp * 3 + (d[j] - lp) ** 2 * .35; } e[i] = Math.log(1e-6 + s / hop); }
    const f = new Float32Array(n); for (let i = 2; i < n; i++) f[i] = Math.max(0, e[i] - e[i - 2] - .15);
    let best = [0, 50]; for (let bpm = 70; bpm <= 170; bpm += .5) { const L = 6000 / bpm; let s = 0; for (const mul of [1, 2, 4]) for (let i = 0; i + L * mul < n - 1; i++) { const p = i + L * mul, q = p | 0; s += f[i] * (f[q] + (f[q + 1] - f[q]) * (p - q)) / mul; } s *= Math.exp(-.5 * (Math.log2(bpm / 115) / .7) ** 2); if (s > best[0]) best = [s, bpm]; }
    const bpm = best[0] ? best[1] : 110, L = 6000 / bpm; let ph = [-1, 0]; for (let o = 0; o < L; o++) { let s = 0; for (let p = o; p < n - 1; p += L) s += f[p | 0] + .5 * f[(p | 0) + 1]; if (s > ph[0]) ph = [s, o]; }
    return { bpm, first: Math.max(0, ph[1] / 100 - .01) };
  }
  return { load, speech, beats, open, canvas, isPhoto, RATE };
})();
