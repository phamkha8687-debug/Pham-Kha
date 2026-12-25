/* Dựng một khung hình của dự án tại thời điểm t, và trộn tiếng. Xem trước và xuất file dùng chung phần này. */
Studio.Render = (() => {
  const { GL, Text, Motion, Match } = Studio, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  /* Vị trí từng clip trên dòng thời gian. Chuyển cảnh làm hai clip chồng lên nhau. */
  function layout(P) {
    let t = 0; const items = P.clips.map((c, i) => {
      const len = (c.out - c.in) / c.speed, p = P.clips[i - 1], tr = i && c.tr.id !== 'none' ? Math.min(c.tr.d, len * .5, (p.out - p.in) / p.speed * .5) : 0;
      const start = t - tr; t = start + len; return { c, i, start, end: t, len, tr };
    });
    return { items, T: t };
  }
  const active = (L, t) => { const r = L.items.filter(o => t >= o.start && t < o.end); return r.length ? r.slice(-2) : L.items.slice(-1); };
  const srcTime = (o, t, m) => clamp(o.c.in + (t - o.start) * o.c.speed, 0, Math.max(0, (m?.dur ?? 1e9) - .001));

  const tmp = {}; function pad(k, W, H) { const c = tmp[k] ||= document.createElement('canvas'); if (c.width !== W || c.height !== H) { c.width = W; c.height = H; } return c; }
  function place(key, img, iw, ih, o, t, W, H, punch) {
    const c = pad(key, W, H), x = c.getContext('2d'), k = o.c; x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = '#000'; x.fillRect(0, 0, W, H); if (!img) return c;
    x.imageSmoothingQuality = 'high';
    if (k.fit === 'blur') { const s = pad('tiny', 32, Math.max(2, Math.round(32 * H / W))), y = s.getContext('2d'), q = Math.max(s.width / iw, s.height / ih); y.drawImage(img, (s.width - iw * q) / 2, (s.height - ih * q) / 2, iw * q, ih * q); x.drawImage(s, 0, 0, W, H); x.fillStyle = 'rgba(0,0,0,.35)'; x.fillRect(0, 0, W, H); }
    const p = clamp((t - o.start) / o.len, 0, 1); let z = 1 + k.zoom / 50, px = k.x / 100, py = k.y / 100;
    if (k.move === 'in') z *= 1 + .14 * p; if (k.move === 'out') z *= 1.14 - .14 * p; if (k.move === 'left' || k.move === 'right') { z *= 1.13; px = clamp(px + (k.move === 'left' ? 1 : -1) * (1.6 * p - .8), -1, 1); }
    z *= punch; const s = (k.fit === 'cover' ? Math.max(W / iw, H / ih) : Math.min(W / iw, H / ih)) * z, w = iw * s, h = ih * s;
    x.drawImage(img, (W - w) / 2 - px * Math.max(0, w - W) / 2, (H - h) / 2 - py * Math.max(0, h - H) / 2, w, h); return c;
  }

  let luts = new Map(); // bảng màu theo từng clip gốc và từng mẫu
  function recipe(P, m, effects, plain) {
    const f = P.fx; let lut = null;
    if (f.match.ref && m?.stats && !plain) { const key = m.id + JSON.stringify(f.match.ref.zones) + f.match.ref.q[32]; if (!luts.has(key)) { if (luts.size > 60) luts = new Map(); luts.set(key, Match.lut(m.stats, f.match.ref)); } lut = luts.get(key); }
    const adjust = {}; if (!plain) for (const k in f.adjust) adjust[k] = f.adjust[k] / 100;
    return { match: { lut, strength: f.match.strength / 100, skin: f.match.skin / 100 }, adjust, effects };
  }

  /* frame(o, srcT) trả về [hình, rộng, cao] hoặc null. */
  function draw(P, L, t, out, W, H, media, frame) {
    if (out.width !== W || out.height !== H) { out.width = W; out.height = H; } const x = out.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1;
    if (!L.items.length) { x.fillStyle = '#000'; x.fillRect(0, 0, W, H); return; }
    const b = P.beat, punch = P.pulse && b ? 1 + .075 * P.pulse * Math.exp(-6 * ((((t - b.first) * b.bpm / 60) % 1 + 1) % 1)) : 1;
    const act = active(L, t), one = (key, o) => { const m = media.get(o.c.m), f = m && frame(o, srcTime(o, t, m)); return place(key, f?.[0], f?.[1], f?.[2], o, t, W, H, punch); };
    if (act.length === 1) { const o = act[0]; x.drawImage(GL.render(one('a', o), recipe(P, media.get(o.c.m), [...o.c.effects, ...P.fx.effects]), t), 0, 0); }
    else {
      const [A, B] = act, ga = pad('ga', W, H), gb = pad('gb', W, H), mix = pad('mix', W, H), tr = Studio.findTransition(B.c.tr.id) || Studio.findTransition('fade'), p = clamp((t - B.start) / Math.max(.001, B.tr), 0, 1);
      ga.getContext('2d').drawImage(GL.render(one('a', A), recipe(P, media.get(A.c.m), A.c.effects), t), 0, 0); gb.getContext('2d').drawImage(GL.render(one('b', B), recipe(P, media.get(B.c.m), B.c.effects), t), 0, 0);
      const y = mix.getContext('2d'); y.setTransform(1, 0, 0, 1, 0, 0); y.globalAlpha = 1; y.fillStyle = '#000'; y.fillRect(0, 0, W, H); Studio.drawTransition(tr, y, ga, gb, p, W, H);
      const fx = [...(tr.fx?.(p) || []), ...P.fx.effects]; x.drawImage(fx.length ? GL.render(mix, recipe(P, null, fx, true), t) : mix, 0, 0);
    }
    if (P.bars) { const h = Math.round(W > H ? (H - W / 2.35) / 2 : H * .09); if (h > 0) { x.fillStyle = '#000'; x.fillRect(0, 0, W, h); x.fillRect(0, H - h, W, h); } }
    for (const s of P.texts) if (t >= s.start && t < s.start + s.len) Text.draw(x, Motion.text(s, t - s.start, s.len), W, H);
    if (P.fade) { const k = (L.T - t) / .6; if (k < 1) { x.fillStyle = `rgba(0,0,0,${1 - Math.max(0, k)})`; x.fillRect(0, 0, W, H); } }
  }

  /* ---------- Tiếng ---------- */
  function clipGain(P, o, next, t) { // nhỏ dần ở chỗ chuyển cảnh, và chống tiếng lụp bụp ở chỗ cắt
    let g = o.c.vol / 100 * P.voice / 100; const a = t - o.start, b = o.end - t, fi = Math.max(.015, o.tr), fo = Math.max(.015, next?.tr || 0); return Math.max(0, g * clamp(a / fi, 0, 1) * clamp(b / fo, 0, 1));
  }
  /* Âm lượng nhạc theo thời gian (10 điểm mỗi giây): tự nhỏ lại khi có tiếng nói */
  function musicCurve(P, L, media) {
    const n = Math.ceil(L.T * 10) + 2, v = new Float32Array(n), full = P.music.vol / 100; const talk = new Uint8Array(n);
    if (P.music.duck) for (const o of L.items) { const m = media.get(o.c.m); if (!m || o.c.vol < 45 || P.voice < 30) continue; for (const [a, b] of Studio.Media.speech(m)) { const s = Math.max(a, o.c.in), e = Math.min(b, o.c.out); if (e > s) for (let i = Math.floor((o.start + (s - o.c.in) / o.c.speed) * 10) - 1; i <= (o.start + (e - o.c.in) / o.c.speed) * 10 + 2; i++) if (i >= 0 && i < n) talk[i] = 1; } }
    let g = talk[0] ? .28 : 1; for (let i = 0; i < n; i++) { const to = talk[i] ? .28 : 1; g += (to - g) * (to < g ? .5 : .16); v[i] = full * g * clamp((L.T - i / 10) / 1.5, 0, 1) * clamp(i / 3 + .2, 0, 1); }
    return v;
  }
  function sounds(P, L) { // tiếng động: tự theo chuyển cảnh + do người dùng thêm
    const a = P.sfx.map(s => ({ ...s })); if (P.autoSfx) for (const o of L.items) { const tr = o.tr && Studio.findTransition(o.c.tr.id); if (tr?.sfx) a.push({ id: tr.sfx, t: Math.max(0, o.start - .04), vol: 45 }); }
    return a.filter(s => s.t < L.T);
  }
  async function mix(P, L, media, music, progress) {
    const SR = 48000, c = new OfflineAudioContext(2, Math.max(1, Math.ceil(L.T * SR)), SR), master = c.createDynamicsCompressor(); Object.assign(master, {}); master.threshold.value = -8; master.ratio.value = 6; master.connect(c.destination); let any = false;
    for (const o of L.items) {
      const m = media.get(o.c.m); if (m?.kind !== 'video' || !o.c.vol || !P.voice) continue;
      let tr = null; try { tr = await Studio.Media.open(m.file).getPrimaryAudioTrack(); if (tr && !await tr.canDecode()) tr = null; } catch { } if (!tr) continue;
      const g = c.createGain(), nx = L.items[o.i + 1]; g.connect(master); g.gain.setValueAtTime(clipGain(P, o, nx, o.start), Math.max(0, o.start));
      for (const k of [Math.max(.015, o.tr), o.len - Math.max(.015, nx?.tr || 0), o.len]) if (k > 0) g.gain.linearRampToValueAtTime(clipGain(P, o, nx, o.start + k), o.start + k);
      for await (const { buffer, timestamp } of new Mediabunny.AudioBufferSink(tr).buffers(o.c.in, o.c.out)) {
        let at = o.start + (timestamp - o.c.in) / o.c.speed, off = 0; if (timestamp < o.c.in) { off = o.c.in - timestamp; at = o.start; } const left = o.c.out - timestamp - off; if (left <= 0 || off >= buffer.duration) continue;
        const s = c.createBufferSource(); s.buffer = buffer; s.playbackRate.value = o.c.speed; s.connect(g); s.start(Math.max(0, at), off, Math.min(left, buffer.duration - off)); any = true;
      }
      progress?.((o.i + 1) / L.items.length);
    }
    if (music && P.music.vol) { const s = c.createBufferSource(), g = c.createGain(), v = musicCurve(P, L, media); s.buffer = music.buffer; s.loop = true; g.gain.setValueAtTime(v[0], 0); v.forEach((k, i) => i && g.gain.linearRampToValueAtTime(k, i / 10)); s.connect(g); g.connect(master); s.start(0, (P.music.from || 0) % music.buffer.duration); any = true; }
    for (const q of sounds(P, L)) { const s = c.createBufferSource(), g = c.createGain(); s.buffer = await Studio.Synth.sfx(q.id); g.gain.value = q.vol / 100; s.connect(g); g.connect(master); s.start(q.t); any = true; }
    return any ? c.startRendering() : null;
  }
  return { layout, active, srcTime, draw, clipGain, musicCurve, sounds, mix };
})();
