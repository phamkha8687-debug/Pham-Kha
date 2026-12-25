/* Nghe tiếng Việt thành chữ, chạy trên máy, không gửi tiếng đi đâu. Bộ nghe (~80 MB) chỉ nạp khi cần. */
Studio.Asr = (() => {
  const DIR = 'vendor/nghe-viet/', SR = 16000, parts = {}; let ready = null;
  const script = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = () => { s.remove(); ok(); }; s.onerror = () => { s.remove(); no(new Error('Chưa tải được bộ nghe. Kiểm tra mạng rồi thử lại.')); }; document.head.append(s); });
  /* File được nén gzip, đổi sang base64 và nạp bằng <script> để mở bằng file:// vẫn chạy. encoder chia đôi vì GitHub không nhận file quá 100 MB. */
  async function bytes(k) {
    const ks = k === 'encoder' ? ['encoder1', 'encoder2'] : [k]; await Promise.all(ks.map(x => script(DIR + x + '.js'))); const t = ks.map(x => parts[x]).join(''); ks.forEach(x => delete parts[x]); const out = new Uint8Array(t.length / 4 * 3); let n = 0;
    for (let i = 0; i < t.length; i += 1 << 20) { const s = atob(t.slice(i, i + (1 << 20))); for (let j = 0; j < s.length; j++) out[n++] = s.charCodeAt(j); }
    return new Uint8Array(await new Response(new Blob([out.subarray(0, n)]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  }
  function load(say = () => {}) {
    return ready ||= (async () => {
      let done = 0; const get = async k => { const b = await bytes(k); say(++done / 5); return b; }; say(0);
      const [enc, dec, joi, wasm, mjs] = await Promise.all([...['encoder', 'decoder', 'joiner', 'wasm', 'mjs'].map(get), script(DIR + 'tokens.js'), script(DIR + 'ort.js')]);
      ort.env.wasm.numThreads = 1; ort.env.wasm.wasmBinary = wasm; ort.env.wasm.wasmPaths = { mjs: URL.createObjectURL(new Blob([mjs], { type: 'text/javascript' })) };
      const open = b => ort.InferenceSession.create(b, { executionProviders: ['wasm'], logSeverityLevel: 3 }); return { enc: await open(enc), dec: await open(dec), joi: await open(joi), tokens: parts.tokens };
    })().catch(e => { ready = null; throw e; });
  }

  /* Phổ âm 80 dải, theo đúng cách bộ nghe được huấn luyện (chuẩn Kaldi) */
  const N = 512, WIN = 400, HOP = 160, win = Float64Array.from({ length: WIN }, (_, i) => (.5 - .5 * Math.cos(2 * Math.PI * i / (WIN - 1))) ** .85);
  const mel = f => 1127 * Math.log(1 + f / 700), lo = mel(20), step = (mel(7600) - lo) / 81;
  const bank = Array.from({ length: 80 }, (_, b) => { const l = lo + b * step, c = l + step, r = c + step, w = []; for (let k = 0; k < N / 2; k++) { const m = mel(k * SR / N); if (m > l && m < r) w.push([k, m <= c ? (m - l) / step : (r - m) / step]); } return w; });
  const cos = Float64Array.from({ length: N / 2 }, (_, i) => Math.cos(2 * Math.PI * i / N)), sin = Float64Array.from({ length: N / 2 }, (_, i) => -Math.sin(2 * Math.PI * i / N));
  function fft(re, im) {
    for (let i = 1, j = 0; i < N; i++) { let b = N >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; } }
    for (let L = 2; L <= N; L <<= 1) for (let h = L >> 1, s = N / L, i = 0; i < N; i += L) for (let j = 0; j < h; j++) { const a = i + j, b = a + h, c = cos[j * s], d = sin[j * s], x = re[b] * c - im[b] * d, y = re[b] * d + im[b] * c; re[b] = re[a] - x; im[b] = im[a] - y; re[a] += x; im[a] += y; }
  }
  function features(x) {
    const T = (x.length + HOP / 2) / HOP | 0, out = new Float32Array(T * 80), re = new Float64Array(N), im = new Float64Array(N), n = x.length;
    for (let t = 0; t < T; t++) {
      re.fill(0); im.fill(0); let m = 0; for (let i = 0; i < WIN; i++) { let k = t * HOP - 120 + i; while (k < 0 || k >= n) k = k < 0 ? -k - 1 : 2 * n - 1 - k; m += re[i] = x[k]; } m /= WIN;
      for (let i = 0; i < WIN; i++) re[i] -= m; for (let i = WIN - 1; i; i--) re[i] -= .97 * re[i - 1]; re[0] *= .03; for (let i = 0; i < WIN; i++) re[i] *= win[i];
      fft(re, im); for (let b = 0; b < 80; b++) { let e = 0; for (const [k, w] of bank[b]) e += w * (re[k] * re[k] + im[k] * im[k]); out[t * 80 + b] = Math.log(Math.max(e, 1.1920929e-7)); }
    }
    return [out, T];
  }

  /* pcm 16 kHz một kênh -> [{w: từ, t: giây, p: độ chắc}] */
  async function decode(R, pcm) {
    if (pcm.length < SR * .25) return []; const [f, T] = features(pcm), I = a => new ort.Tensor('int64', BigInt64Array.from(a, BigInt), a.length > 1 ? [1, a.length] : [1]);
    const e = await R.enc.run({ x: new ort.Tensor('float32', f, [1, T, 80]), x_lens: I([T]) }), E = e.encoder_out.data, D = e.encoder_out.dims[2], n = Number(e.encoder_out_lens.data[0]), hist = [0, 0], out = [], B = 12;
    let d = (await R.dec.run({ y: I(hist) })).decoder_out.data, t = 0;
    while (t < n) { // xét nhiều khung một lượt cho tới khi gặp âm tiết mới
      const b = Math.min(B, n - t), dd = new Float32Array(b * D); for (let i = 0; i < b; i++) dd.set(d, i * D);
      const { logit } = await R.joi.run({ encoder_out: new ort.Tensor('float32', E.slice(t * D, (t + b) * D), [b, D]), decoder_out: new ort.Tensor('float32', dd, [b, D]) }), V = logit.dims[1], g = logit.data; let hit = false;
      for (let i = 0; i < b && !hit; i++) { let k = 0, m = -1e9; for (let v = 0; v < V; v++) if (g[i * V + v] > m) { m = g[i * V + v]; k = v; } if (k > 2) { let s = 0; for (let v = 0; v < V; v++) s += Math.exp(g[i * V + v] - m); out.push({ k, t: (t + i) * .04, p: 1 / s }); hist.push(k); hit = true; t += i + 1; } }
      if (hit) d = (await R.dec.run({ y: I(hist.slice(-2)) })).decoder_out.data; else t += b;
    }
    const words = []; for (const o of out) { const s = R.tokens[o.k], w = words[words.length - 1]; if (s[0] === '▁' || !w) words.push({ w: s.replace('▁', '').toLowerCase(), t: o.t, p: o.p }); else { w.w += s.toLowerCase(); w.p = Math.min(w.p, o.p); } }
    return words.filter(w => w.w);
  }

  /* Lấy tiếng của clip từ giây a đến b */
  async function pcm(m, a, b) {
    const tr = await Studio.Media.open(m.file).getPrimaryAudioTrack(); if (!tr || !await tr.canDecode()) return null; const c = new OfflineAudioContext(1, Math.ceil((b - a + .5) * SR), SR) /* thêm nửa giây im để không rơi chữ cuối */;
    for await (const { buffer, timestamp } of new Mediabunny.AudioBufferSink(tr).buffers(a, b)) { const s = c.createBufferSource(); s.buffer = buffer; s.connect(c.destination); const at = timestamp - a; s.start(Math.max(0, at), Math.max(0, -at)); }
    return (await c.startRendering()).getChannelData(0);
  }
  /* Chia ở chỗ ngừng nói, khúc nào còn dài quá 14 giây thì chia tiếp ở chỗ nhỏ tiếng nhất */
  function chunks(m, a, b) {
    const R = Studio.Media.RATE, sp = Studio.Media.speech(m), out = []; let from = a;
    const long = (a, b) => { while (b - a > 14) { let best = [9, a + 12]; for (let i = Math.ceil((a + 6) * R); i < (a + 14) * R; i++) { const v = (m.loud[i - 1] || 0) + (m.loud[i] || 0) + (m.loud[i + 1] || 0); if (v < best[0]) best = [v, (i + .5) / R]; } out.push([a, best[1]]); a = best[1]; } out.push([a, b]); };
    sp.forEach(([, e], i) => { const n = sp[i + 1]; if (!n || n[0] - e < .15) return; const c = (e + n[0]) / 2; if (c - from > 1.2 && b - c > .6) { long(from, c); from = c; } }); long(from, b);
    return out.filter(([a, b]) => { for (let i = a * R | 0; i < b * R; i++) if (m.loud[i] > .006) return true; });
  }
  /* list = [{m, a, b}] -> Map(id clip -> các từ, mốc giây tính theo clip gốc) */
  async function listen(list, say = () => {}, stopped = () => false) {
    const R = await load(p => say('Đang tải bộ nghe', p)), jobs = list.flatMap(({ m, a, b }) => chunks(m, a, b).map(c => [m, ...c])), res = new Map(); let i = 0;
    for (const [m, a, b] of jobs) {
      say('Đang nghe', i++ / jobs.length); await new Promise(r => setTimeout(r)); if (stopped()) return null; const x = await pcm(m, a, b); if (!x) continue;
      const w = await decode(R, x), sure = w.reduce((s, q) => s + q.p, 0) / (w.length || 1); if (sure < .5) continue; // toàn nhạc hoặc tiếng ồn
      if (!res.has(m.id)) res.set(m.id, []); res.get(m.id).push(...w.map(q => ({ ...q, t: q.t + a })));
    }
    return res;
  }
  return { part: (k, v) => parts[k] = v, load, decode, listen };
})();
