/* Nhạc nền và tiếng động tự tạo bằng code: không bản quyền, không cần tải file. */
Studio.Synth = (() => {
  const SR = 44100, hz = n => 440 * 2 ** ((n - 69) / 12), cache = new Map();
  const TRACKS = [
    { id: 'chill', name: 'Chill lofi', bpm: 82, kit: 'lofi', prog: [[57, 60, 64, 67], [53, 57, 60, 64], [48, 55, 59, 64], [55, 59, 62, 65]], lead: 'bell', scale: [69, 72, 74, 76, 79, 81], swing: .1, seed: 3 },
    { id: 'happy', name: 'Vui tươi', bpm: 112, kit: 'clap', prog: [[60, 64, 67], [55, 59, 62], [57, 60, 64], [53, 57, 60]], lead: 'pluck', scale: [72, 74, 76, 79, 81, 84], seed: 8 },
    { id: 'house', name: 'Năng động', bpm: 124, kit: 'house', prog: [[57, 60, 64], [53, 57, 60], [60, 64, 67], [55, 59, 62]], lead: 'stab', scale: [69, 72, 74, 76, 79], seed: 5 },
    { id: 'trap', name: 'Trap cứng', bpm: 140, kit: 'trap', prog: [[50, 57], [50, 57], [46, 53], [48, 55]], lead: 'dark', scale: [74, 77, 79, 81, 82], seed: 11 },
    { id: 'cinema', name: 'Điện ảnh', bpm: 72, kit: 'none', prog: [[45, 57, 60, 64], [41, 53, 57, 60], [48, 55, 60, 64], [43, 55, 59, 62]], lead: 'pad', scale: [76, 72, 79, 74], seed: 2 },
    { id: 'travel', name: 'Du lịch', bpm: 104, kit: 'soft', prog: [[62, 66, 69], [57, 61, 64], [59, 62, 66], [55, 59, 62]], lead: 'pluck', scale: [74, 76, 78, 81, 83, 86], seed: 6 }];
  const SFX = [['whoosh', 'Vút'], ['swish', 'Lướt'], ['pop', 'Bụp'], ['ding', 'Ting'], ['click', 'Chụp ảnh'], ['boom', 'Bùm'], ['riser', 'Dồn lên'], ['punch', 'Đấm'], ['glitch', 'Rè'], ['laugh', 'Tạch tạch']];

  function rig(sec) {
    const c = new OfflineAudioContext(2, Math.ceil(sec * SR), SR), noise = c.createBuffer(1, SR * 2, SR), d = noise.getChannelData(0); let s = 1;
    for (let i = 0; i < d.length; i++) { s = s * 16807 % 2147483647; d[i] = s / 1073741823 - 1; }
    const env = (t, a, peak, dec, out) => { const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + a + dec); g.connect(out); return g; };
    const filt = (type, f, q, out) => { const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.connect(out); return b; };
    const osc = (type, f, t, len, out) => { const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.connect(out); o.start(t); o.stop(t + len); return o; };
    const nz = (t, len, out) => { const n = c.createBufferSource(); n.buffer = noise; n.loop = true; n.connect(out); n.start(t, t * 1.37 % 1.9); n.stop(t + len); return n; };
    /* Vang: trả về cổng vào, trộn sẵn tiếng gốc và tiếng vang ra out */
    const rev = (len, mix, out) => { const n = Math.ceil(len * SR), b = c.createBuffer(2, n, SR); for (let q = 0; q < 2; q++) { const h = b.getChannelData(q); for (let i = 0; i < n; i++) h[i] = d[(i * (q + 1) + 977 * q) % d.length] * (1 - i / n) ** 2.6; } const v = c.createConvolver(), g = c.createGain(), into = c.createGain(); v.buffer = b; g.gain.value = mix; into.connect(out); into.connect(v); v.connect(g); g.connect(out); return into; };
    return { c, env, filt, osc, nz, rev };
  }
  const D = { // trống
    kick(r, t, out, v = .9, f = 48) { const o = r.osc('sine', f * 3.2, t, .4, r.env(t, .002, v, .3, out)); o.frequency.exponentialRampToValueAtTime(f, t + .07); },
    snare(r, t, out, v = .5) { r.nz(t, .25, r.filt('highpass', 1400, .5, r.env(t, .001, v * .7, .16, out))); r.osc('triangle', 190, t, .15, r.env(t, .001, v * .7, .1, out)); },
    clap(r, t, out, v = .45) { for (const k of [0, .011, .024]) r.nz(t + k, .2, r.filt('bandpass', 1500, 1.1, r.env(t + k, .001, v, .11, out))); },
    hat(r, t, out, v = .16, len = .045) { r.nz(t, len + .05, r.filt('highpass', 7800, .7, r.env(t, .001, v, len, out))); } };

  async function music(id) {
    if (cache.has(id)) return cache.get(id);
    const job = (async () => {
      const [bid, tempo, up] = id.split('~'), k0 = TRACKS.find(t => t.id === bid), sh = +up || 0, k = { ...k0, bpm: +tempo || k0.bpm, prog: k0.prog.map(c => c.map(n => n + sh)), scale: k0.scale.map(n => n + sh) }, beat = 60 / k.bpm, bars = 8, len = bars * 4 * beat, r = rig(len * 2 + .1), { c } = r; // dựng 2 vòng, lấy vòng sau để đuôi âm nối liền
      const master = c.createDynamicsCompressor(); master.connect(c.destination); const drum = c.createGain(); drum.connect(master); const mus = c.createGain(); mus.connect(master);
      const dl = c.createDelay(1), fb = c.createGain(), wet = c.createGain(); dl.delayTime.value = beat * .75; fb.gain.value = .32; wet.gain.value = .22; mus.connect(dl); dl.connect(fb); fb.connect(dl); dl.connect(wet); wet.connect(master);
      let rnd = 0; const R = () => (rnd = rnd * 16807 % 2147483647) / 2147483647;
      for (let loop = 0; loop < 2; loop++) { rnd = k.seed * 7919; for (let bar = 0; bar < bars; bar++) {
        const t0 = loop * len + bar * 4 * beat, ch = k.prog[bar % 4], at = b => t0 + (b + (b % 1 === .5 ? k.swing || 0 : 0)) * beat, full = bar > 0 || k.kit === 'house';
        if (k.kit === 'lofi') { D.kick(r, at(0), drum, .75); D.kick(r, at(2.5), drum, .6); D.snare(r, at(1), drum, .32); D.snare(r, at(3), drum, .34); for (let b = 0; b < 4; b += .5) D.hat(r, at(b), drum, b % 1 ? .06 : .09); }
        if (k.kit === 'clap') { D.kick(r, at(0), drum); D.kick(r, at(2), drum); if (bar % 2) D.kick(r, at(2.5), drum, .7); D.clap(r, at(1), drum); D.clap(r, at(3), drum); for (let b = .5; b < 4; b++) D.hat(r, at(b), drum, .13); }
        if (k.kit === 'house') for (let b = 0; b < 4; b++) { D.kick(r, at(b), drum); D.hat(r, at(b + .5), drum, .2, .09); if (b % 2) D.clap(r, at(b), drum, .4); D.hat(r, at(b + .25), drum, .06); D.hat(r, at(b + .75), drum, .06); }
        if (k.kit === 'trap') { D.kick(r, at(0), drum, 1); if (bar % 2) D.kick(r, at(1.5), drum, .9); D.kick(r, at(2.75), drum, .8); D.clap(r, at(2), drum, .6); D.snare(r, at(2), drum, .4); for (let b = 0; b < 4; b += .5) D.hat(r, at(b), drum, .13); const f = bar % 4 === 3 ? 3 : bar % 2 ? 1.5 : 3.5; for (let i = 0; i < 6; i++) D.hat(r, at(f) + i * beat / 12, drum, .06 + i * .012); }
        if (k.kit === 'soft') { D.kick(r, at(0), drum, .7); D.kick(r, at(2), drum, .7); D.snare(r, at(1), drum, .22); D.snare(r, at(3), drum, .25); for (let b = 0; b < 4; b += .25) D.hat(r, at(b), drum, b % 1 ? .035 : .07); }
        // trầm
        const root = ch[0] - (ch[0] > 52 ? 24 : 12), bass = (b, l, v = .42) => r.osc(k.kit === 'trap' ? 'sine' : 'triangle', hz(root), at(b), l + .3, r.filt('lowpass', 500, .5, r.env(at(b), .01, v, l, mus)));
        if (k.kit === 'house') for (const b of [.5, 1.5, 2.5, 3.5]) bass(b, .28, .5); else if (k.kit === 'trap') { bass(0, 1.3, .75); bass(2.75, .6, .6); } else if (k.kit === 'none') bass(0, 3.6, .3); else { bass(0, .7); bass(1.5, .35, .3); bass(2, .7); }
        // hợp âm
        if (k.kit === 'none') for (const n of ch) for (const dt of [-5, 5]) { const g = c.createGain(), t = at(0), L = 4 * beat; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.055, t + L * .45); g.gain.linearRampToValueAtTime(0, t + L * 1.25); g.connect(mus); r.osc('sawtooth', hz(n), t, L * 1.25, r.filt('lowpass', 900 + 500 * (bar % 4), .6, g)).detune.value = dt; }
        else { const hits = k.kit === 'house' ? [.5, 1.5, 2.25, 3.5] : k.kit === 'lofi' ? [0, 2.5] : k.kit === 'trap' ? [0] : [0, 1.5, 3]; for (const b of hits) for (const n of ch) r.osc(k.kit === 'house' ? 'sawtooth' : 'triangle', hz(n + (k.kit === 'trap' ? 12 : 0)), at(b), 1.6, r.filt('lowpass', k.kit === 'lofi' ? 1100 : 2200, .5, r.env(at(b), .008, k.kit === 'house' ? .06 : .1, k.kit === 'house' ? .18 : .9, mus))); }
        // giai điệu: câu hỏi ở ô nhịp chẵn, câu trả lời ở ô lẻ, lặp lại cho dễ nhớ
        if (full && !(k.kit === 'trap' && bar < 2)) { rnd = (k.seed + bar % 2 * 31 + (bar > 5 ? 77 : 0)) * 7919; for (let b = 0; b < 4; b += k.lead === 'pad' ? 2 : .5) if (R() < (k.lead === 'pad' ? .9 : .52)) { const n = k.scale[R() * k.scale.length | 0], t = at(b);
          if (k.lead === 'pad') r.osc('sine', hz(n), t, 2.6, r.env(t, .3, .1, 2, mus)); else if (k.lead === 'bell') { r.osc('sine', hz(n), t, 1.2, r.env(t, .004, .12, .9, mus)); r.osc('sine', hz(n) * 3, t, .4, r.env(t, .002, .025, .25, mus)); } else if (k.lead === 'dark') r.osc('square', hz(n), t, .6, r.filt('lowpass', 1400, 1, r.env(t, .004, .06, .4, mus))); else r.osc('triangle', hz(n), t, .7, r.env(t, .003, .15, k.lead === 'stab' ? .22 : .4, mus)); } }
      } }
      const all = await c.startRendering(), n = Math.round(len * SR), o = new AudioBuffer({ numberOfChannels: 2, length: n, sampleRate: SR }); let peak = .01;
      for (let q = 0; q < 2; q++) { const s = all.getChannelData(q).subarray(n, 2 * n); for (const v of s) peak = Math.max(peak, Math.abs(v)); o.copyToChannel(s, q); }
      for (let q = 0; q < 2; q++) { const s = o.getChannelData(q); for (let i = 0; i < n; i++) s[i] *= .8 / peak; }
      return { buffer: o, bpm: k.bpm, first: 0, name: k.name };
    })();
    cache.set(id, job); return job;
  }

  const makers = {}, level = b => { let m = .001; for (let q = 0; q < b.numberOfChannels; q++) for (const v of b.getChannelData(q)) m = Math.max(m, Math.abs(v)); const k = .85 / m; for (let q = 0; q < b.numberOfChannels; q++) { const d = b.getChannelData(q); for (let i = 0; i < d.length; i++) d[i] *= k; } return b; };
  function sfx(id) {
    const key = 'sfx-' + id; if (cache.has(key)) return cache.get(key);
    if (id.startsWith('f:')) { const job = Promise.resolve(Studio.soundFile?.(id)); cache.set(key, job); job.catch(() => cache.delete(key)); return job; } // tiếng người dùng tải lên hoặc thu âm
    const mk = makers[id]; if (mk) { const r = rig(mk.len), lim = r.c.createDynamicsCompressor(); lim.threshold.value = -4; lim.ratio.value = 12; lim.attack.value = .001; lim.release.value = .08; lim.connect(r.c.destination); mk.make(r, lim); const job = r.c.startRendering().then(level); cache.set(key, job); return job; }
    const r = rig(1.6), o = r.c.destination, sweep = (a, b, c, len, v) => { const g = r.c.createGain(); g.gain.setValueAtTime(.001, 0); g.gain.exponentialRampToValueAtTime(v, len * .45); g.gain.exponentialRampToValueAtTime(.001, len); g.connect(o); const f = r.filt('bandpass', a, 1.2, g); f.frequency.setValueAtTime(a, 0); f.frequency.exponentialRampToValueAtTime(b, len * .5); f.frequency.exponentialRampToValueAtTime(c, len); r.nz(0, len, f); };
    if (id === 'whoosh') sweep(300, 2600, 500, .5, 1.4); if (id === 'swish') sweep(1200, 5200, 2000, .32, .8);
    if (id === 'pop') r.osc('sine', 340, 0, .2, r.env(0, .002, .8, .1, o)).frequency.exponentialRampToValueAtTime(980, .06);
    if (id === 'ding') { r.osc('sine', 1318, 0, 1.4, r.env(0, .002, .45, 1.2, o)); r.osc('sine', 2637, 0, 1, r.env(0, .002, .18, .7, o)); }
    if (id === 'click') { r.nz(0, .05, r.filt('highpass', 3000, .7, r.env(0, .001, .8, .025, o))); r.nz(.09, .06, r.filt('bandpass', 2200, 1, r.env(.09, .001, .9, .035, o))); }
    if (id === 'boom') { r.osc('sine', 110, 0, 1.5, r.env(0, .004, 1, 1.3, o)).frequency.exponentialRampToValueAtTime(32, .7); r.nz(0, .5, r.filt('lowpass', 420, .7, r.env(0, .002, .9, .35, o))); }
    if (id === 'riser') { const g = r.c.createGain(); g.gain.setValueAtTime(.01, 0); g.gain.exponentialRampToValueAtTime(.7, 1.4); g.gain.linearRampToValueAtTime(0, 1.45); g.connect(o); const f = r.filt('bandpass', 400, 2, g); f.frequency.exponentialRampToValueAtTime(6000, 1.4); r.nz(0, 1.45, f); r.osc('sawtooth', 110, 0, 1.45, r.filt('lowpass', 1500, 1, g)).frequency.exponentialRampToValueAtTime(880, 1.4); }
    if (id === 'punch') { D.kick(r, 0, o, 1, 60); r.nz(0, .1, r.filt('bandpass', 900, .8, r.env(0, .001, 1.2, .06, o))); }
    if (id === 'glitch') for (let i = 0; i < 7; i++) r.osc('square', [180, 900, 320, 1500, 90, 640, 240][i], i * .045, .035, r.env(i * .045, .001, .22, .034, o));
    if (id === 'laugh') for (let i = 0; i < 4; i++) D.clap(r, i * .11, o, .6);
    const job = r.c.startRendering(); cache.set(key, job); return job;
  }
  return { TRACKS, SFX, music, sfx, makers, D, rig, cache, SR, level };
})();
