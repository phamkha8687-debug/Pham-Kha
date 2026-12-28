/* Hiệu ứng giọng nói: chuỗi nút WebAudio, chạy được cả lúc xem thử lẫn lúc xuất. make(ctx, id) -> { in, out } */
Studio.Voice = (() => {
  const LIST = [['', 'Gốc'], ['clean', 'Rõ giọng'], ['warm', 'Ấm, radio đêm'], ['studio', 'Phòng thu'], ['deep', 'Giọng trầm'], ['chip', 'Sóc chuột'], ['robot', 'Robot'], ['phone', 'Điện thoại'], ['mega', 'Loa tay'], ['room', 'Phòng vang'], ['hall', 'Hội trường'], ['echo', 'Vọng'], ['under', 'Dưới nước']];
  const eq = (c, type, f, gain = 0, q = .8) => { const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.gain.value = gain; b.Q.value = q; return b; };
  const comp = (c, th, ratio, makeup) => { const k = c.createDynamicsCompressor(), g = c.createGain(); k.threshold.value = th; k.ratio.value = ratio; k.attack.value = .006; k.release.value = .18; g.gain.value = makeup; k.connect(g); return [k, g]; };
  const seq = (...parts) => { for (let i = 1; i < parts.length; i++) parts[i - 1].out.connect(parts[i].in); return { in: parts[0].in, out: parts[parts.length - 1].out }; };
  const one = n => ({ in: n, out: n });
  const press = (c, th, ratio, makeup) => { const [k, g] = comp(c, th, ratio, makeup); return { in: k, out: g }; };
  const shape = (c, k) => { const w = c.createWaveShaper(), a = new Float32Array(1025); for (let i = 0; i < 1025; i++) a[i] = Math.tanh((i / 512 - 1) * k) / Math.tanh(k); w.curve = a; return one(w); };
  const reverb = (c, len, wet, dry = 1) => { const n = Math.ceil(len * c.sampleRate), b = c.createBuffer(2, n, c.sampleRate); let s = 7; for (let q = 0; q < 2; q++) { const d = b.getChannelData(q); for (let i = 0; i < n; i++) { s = s * 16807 % 2147483647; d[i] = (s / 1073741823 - 1) * (1 - i / n) ** 3; } } const into = c.createGain(), out = c.createGain(), v = c.createConvolver(), w = c.createGain(), y = c.createGain(); v.buffer = b; w.gain.value = wet; y.gain.value = dry; into.connect(v); v.connect(w); w.connect(out); into.connect(y); y.connect(out); return { in: into, out }; };
  /* Đổi cao độ, giữ tốc độ: hai đường trễ quét luân phiên và hoà vào nhau */
  function pitch(c, ratio) {
    const into = c.createGain(), out = c.createGain(), W = .09, k = 1 - ratio, n = Math.round(W / Math.abs(k) * c.sampleRate);
    const ramp = c.createBuffer(1, n, c.sampleRate), fade = c.createBuffer(1, n, c.sampleRate), r = ramp.getChannelData(0), f = fade.getChannelData(0); for (let i = 0; i < n; i++) { const u = i / n; r[i] = (k > 0 ? u : 1 - u) * W; f[i] = Math.sin(Math.PI * u) ** 2; }
    for (const off of [0, .5]) { const d = c.createDelay(.2), g = c.createGain(), a = c.createBufferSource(), b = c.createBufferSource(); d.delayTime.value = .002; g.gain.value = 0; a.buffer = ramp; b.buffer = fade; a.loop = b.loop = true; a.connect(d.delayTime); b.connect(g.gain); into.connect(d); d.connect(g); g.connect(out); const t = c.currentTime; a.start(t, off * n / c.sampleRate); b.start(t, off * n / c.sampleRate); }
    return { in: into, out };
  }
  const MAKE = {
    clean: c => seq(one(eq(c, 'highpass', 95)), one(eq(c, 'peaking', 260, -3, 1)), one(eq(c, 'peaking', 3200, 4.5, .8)), one(eq(c, 'highshelf', 8500, 2)), press(c, -26, 3.2, 1.45)),
    warm: c => seq(one(eq(c, 'highpass', 60)), one(eq(c, 'lowshelf', 180, 5)), one(eq(c, 'peaking', 2800, 2)), one(eq(c, 'highshelf', 7000, -4)), press(c, -28, 4, 1.5)),
    studio: c => seq(one(eq(c, 'highpass', 85)), one(eq(c, 'peaking', 320, -3.5, 1)), one(eq(c, 'peaking', 4200, 4, .7)), press(c, -30, 4, 1.7), reverb(c, .35, .1)),
    deep: c => seq(pitch(c, .78), one(eq(c, 'lowshelf', 200, 4))), chip: c => seq(pitch(c, 1.55), one(eq(c, 'highpass', 200))),
    robot: c => { const into = c.createGain(), out = c.createGain(), ring = c.createGain(), o = c.createOscillator(), dl = c.createDelay(.1), fb = c.createGain(); o.type = 'square'; o.frequency.value = 58; ring.gain.value = 0; o.connect(ring.gain); o.start(); dl.delayTime.value = .011; fb.gain.value = .62; into.connect(ring); ring.connect(out); into.connect(dl); dl.connect(fb); fb.connect(dl); dl.connect(out); out.gain.value = .75; return { in: into, out }; },
    phone: c => seq(one(eq(c, 'highpass', 420, 0, 1)), one(eq(c, 'lowpass', 3100, 0, 1)), one(eq(c, 'peaking', 1700, 6)), shape(c, 2.2), press(c, -20, 4, 1)),
    mega: c => seq(one(eq(c, 'highpass', 550, 0, 1.4)), one(eq(c, 'lowpass', 4200)), one(eq(c, 'peaking', 1500, 10, 1.4)), shape(c, 7), reverb(c, .5, .12, .55)),
    room: c => reverb(c, .9, .28), hall: c => reverb(c, 2.8, .42, .85),
    echo: c => { const into = c.createGain(), out = c.createGain(), d = c.createDelay(1), f = c.createGain(), w = c.createGain(); d.delayTime.value = .29; f.gain.value = .42; w.gain.value = .5; into.connect(out); into.connect(d); d.connect(f); f.connect(d); d.connect(w); w.connect(out); return { in: into, out }; },
    under: c => seq(one(eq(c, 'lowpass', 480, 0, 3)), one(eq(c, 'lowpass', 700)), reverb(c, .6, .25)) };
  /* Vọng lại: k từ 0 đến 1 */
  const echo = (c, k) => { const into = c.createGain(), out = c.createGain(), d = c.createDelay(1), f = c.createGain(), w = c.createGain(); d.delayTime.value = .27; f.gain.value = .25 + .35 * k; w.gain.value = .75 * k; into.connect(out); into.connect(d); d.connect(f); f.connect(d); d.connect(w); w.connect(out); return { in: into, out }; };
  return { LIST, pitch, reverb, echo, make: (c, id) => MAKE[id]?.(c) || null };
})();
