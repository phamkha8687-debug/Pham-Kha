/* Nhìn ảnh: tách chủ thể, tách người và từng phần (tóc, da, quần áo), tìm mặt. Chạy trên máy, không gửi ảnh đi đâu.
   Mặt nạ trả về là {w, h, a: Uint8Array} (255 = giữ). */
Studio.Ai = (() => {
  const { Ort } = Studio, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
  /* Cắt phần b = [x, y, w, h] của ảnh, đưa về W x H, lấy điểm màu. Thu nhỏ từng nửa một để không răng cưa. */
  function grab(img, W, H, b = [0, 0, img.width, img.height]) {
    let [x, y, w, h] = b, s = img; while (w > W * 2 && h > H * 2) { const c = canvas(w / 2, h / 2), q = c.getContext('2d'); q.imageSmoothingQuality = 'high'; q.drawImage(s, x, y, w, h, 0, 0, c.width, c.height); s = c; x = y = 0; w = c.width; h = c.height; }
    const c = canvas(W, H), q = c.getContext('2d', { willReadFrequently: true }); q.imageSmoothingQuality = 'high'; q.fillStyle = '#808080'; q.fillRect(0, 0, W, H); q.drawImage(s, x, y, w, h, 0, 0, W, H); return q.getImageData(0, 0, W, H).data;
  }
  const run = async (id, name, x, dims) => { const m = await Ort.model(id); return m.run({ [name]: new ort.Tensor('float32', x, dims) }); };

  /* Chủ thể nổi bật trong khung b, 320 x 320, giá trị 0..1 */
  async function salient(img, b) {
    const N = 320, d = grab(img, N, N, b), x = new Float32Array(3 * N * N); let top = 1; for (let i = 0; i < d.length; i += 4) top = Math.max(top, d[i], d[i + 1], d[i + 2]);
    const M = [.485, .456, .406], S = [.229, .224, .225]; for (let i = 0; i < N * N; i++) for (let c = 0; c < 3; c++) x[c * N * N + i] = (d[i * 4 + c] / top - M[c]) / S[c];
    const r = await run('vat', 'input.1', x, [1, 3, N, N]), o = Object.values(r)[0].data; let lo = 1e9, hi = -1e9; for (const v of o) { if (v < lo) lo = v; if (v > hi) hi = v; } const f = new Float32Array(N * N); if (hi < .3) return { n: N, f }; for (let i = 0; i < f.length; i++) f[i] = (o[i] - lo) / (hi - lo || 1); return { n: N, f };
  }
  /* Từng phần của người, 256 x 256 x 6: nền, tóc, da người, da mặt, quần áo, đồ đeo */
  async function segment(img, b) {
    const N = 256, d = grab(img, N, N, b), x = new Float32Array(3 * N * N); for (let i = 0; i < N * N; i++) for (let c = 0; c < 3; c++) x[i * 3 + c] = d[i * 4 + c] / 255;
    const o = Object.values(await run('nguoi', 'input_29', x, [1, N, N, 3]))[0].data, f = new Float32Array(N * N * 6);
    for (let i = 0; i < N * N; i++) { let m = -1e9, s = 0; for (let c = 0; c < 6; c++) m = Math.max(m, o[i * 6 + c]); for (let c = 0; c < 6; c++) s += f[i * 6 + c] = Math.exp(o[i * 6 + c] - m); for (let c = 0; c < 6; c++) f[i * 6 + c] /= s; } return { n: N, f };
  }
  /* Khung bao vùng > .5 trong lưới n x n, nới thêm, tính theo điểm ảnh của khung b */
  function bounds(f, n, b, pad = .08) { let x0 = n, y0 = n, x1 = -1, y1 = -1; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (f[y * n + x] > .5) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } if (x1 < 0) return null; const px = (x1 - x0 + 1) * pad + 2, py = (y1 - y0 + 1) * pad + 2; x0 = Math.max(0, x0 - px); y0 = Math.max(0, y0 - py); x1 = Math.min(n, x1 + 1 + px); y1 = Math.min(n, y1 + 1 + py); return [b[0] + x0 / n * b[2], b[1] + y0 / n * b[3], (x1 - x0) / n * b[2], (y1 - y0) / n * b[3]]; }

  /* Làm mịn nhanh theo ô vuông bán kính r */
  function box(a, w, h, r) { const t = new Float32Array(a.length), o = new Float32Array(a.length);
    for (let y = 0; y < h; y++) { let s = 0; const q = y * w; for (let x = -r; x <= r; x++) s += a[q + clamp(x, 0, w - 1)]; for (let x = 0; x < w; x++) { t[q + x] = s; s += a[q + Math.min(w - 1, x + r + 1)] - a[q + Math.max(0, x - r)]; } }
    const k = 1 / (2 * r + 1) ** 2; for (let x = 0; x < w; x++) { let s = 0; for (let y = -r; y <= r; y++) s += t[clamp(y, 0, h - 1) * w + x]; for (let y = 0; y < h; y++) { o[y * w + x] = s * k; s += t[Math.min(h - 1, y + r + 1) * w + x] - t[Math.max(0, y - r) * w + x]; } } return o; }
  /* Kéo mép mặt nạ thô về đúng mép thật trong ảnh (guided filter màu). f: lưới n x n phủ khung b. Trả về mặt nạ W x H của cả ảnh. */
  function refine(img, f, n, b, W, H, soft = 0) {
    const [bx, by, bw, bh] = [b[0] / img.width * W, b[1] / img.height * H, b[2] / img.width * W, b[3] / img.height * H], k = Math.min(1, 640 / Math.max(bw, bh)), w = Math.max(8, Math.round(bw * k)), h = Math.max(8, Math.round(bh * k)), N = w * h;
    const d = grab(img, w, h, b), I = [0, 1, 2].map(c => { const a = new Float32Array(N); for (let i = 0; i < N; i++) a[i] = d[i * 4 + c] / 255; return a; }), p = new Float32Array(N), at = (g, u, v) => { u = clamp(u, 0, n - 1.001); v = clamp(v, 0, n - 1.001); const x = u | 0, y = v | 0, s = u - x, t = v - y, q = y * n + x; return (g[q] * (1 - s) + g[q + 1] * s) * (1 - t) + (g[q + n] * (1 - s) + g[q + n + 1] * s) * t; };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) p[y * w + x] = at(f, (x + .5) / w * n - .5, (y + .5) / h * n - .5);
    const r = Math.max(3, Math.round(Math.max(w, h) / 70)), eps = 2e-4, mul = (a, c) => { const o = new Float32Array(N); for (let i = 0; i < N; i++) o[i] = a[i] * c[i]; return o; }, B = a => box(a, w, h, r);
    const m = I.map(B), mp = B(p), cp = I.map(a => B(mul(a, p))), S = [[0, 0], [0, 1], [0, 2], [1, 1], [1, 2], [2, 2]].map(([i, j]) => B(mul(I[i], I[j]))), A = [0, 1, 2, 3].map(() => new Float32Array(N));
    for (let i = 0; i < N; i++) { const [r0, g0, b0] = [m[0][i], m[1][i], m[2][i]], rr = S[0][i] - r0 * r0 + eps, rg = S[1][i] - r0 * g0, rb = S[2][i] - r0 * b0, gg = S[3][i] - g0 * g0 + eps, gb = S[4][i] - g0 * b0, bb = S[5][i] - b0 * b0 + eps, c0 = cp[0][i] - r0 * mp[i], c1 = cp[1][i] - g0 * mp[i], c2 = cp[2][i] - b0 * mp[i];
      const i0 = gg * bb - gb * gb, i1 = gb * rb - rg * bb, i2 = rg * gb - gg * rb, det = rr * i0 + rg * i1 + rb * i2, x = (i0 * c0 + i1 * c1 + i2 * c2) / det, y = (i1 * c0 + (rr * bb - rb * rb) * c1 + (rb * rg - rr * gb) * c2) / det, z = (i2 * c0 + (rb * rg - rr * gb) * c1 + (rr * gg - rg * rg) * c2) / det; A[0][i] = x; A[1][i] = y; A[2][i] = z; A[3][i] = mp[i] - x * r0 - y * g0 - z * b0; }
    const G = A.map(B), core = box(p, w, h, Math.max(2, r)), out = new Uint8Array(W * H), X0 = Math.max(0, Math.floor(bx)), Y0 = Math.max(0, Math.floor(by)), X1 = Math.min(W, Math.ceil(bx + bw)), Y1 = Math.min(H, Math.ceil(by + bh)), cw = X1 - X0, ch = Y1 - Y0; if (cw < 1 || ch < 1) return { w: W, h: H, a: out };
    const D = grab(img, cw, ch, [X0 / W * img.width, Y0 / H * img.height, cw / W * img.width, ch / H * img.height]), lo = .12 - soft * .1, hi = .88 + soft * .1;
    for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) { // hệ số tính ở cỡ nhỏ, áp vào ảnh nét
      const u = clamp((X0 + x + .5 - bx) / bw * w - .5, 0, w - 1.001), v = clamp((Y0 + y + .5 - by) / bh * h - .5, 0, h - 1.001), xi = u | 0, yi = v | 0, s = u - xi, t = v - yi, q = yi * w + xi, L = g => (g[q] * (1 - s) + g[q + 1] * s) * (1 - t) + (g[q + w] * (1 - s) + g[q + w + 1] * s) * t, c = L(core); let a;
      if (c > .985) a = 1; else if (c < .015) a = 0; else { const e = (y * cw + x) * 4; a = (L(G[0]) * D[e] + L(G[1]) * D[e + 1] + L(G[2]) * D[e + 2]) / 255 + L(G[3]); a = clamp((a - lo) / (hi - lo), 0, 1); a = a * a * (3 - 2 * a); }
      out[(Y0 + y) * W + X0 + x] = Math.round(a * 255); }
    return { w: W, h: H, a: out };
  }
  const size = (img, max) => { const k = Math.min(1, max / Math.max(img.width, img.height)); return [Math.round(img.width * k), Math.round(img.height * k)]; };
  const nap = () => new Promise(r => setTimeout(r, 20));

  /* Tách chủ thể. area = [x, y, w, h] nếu người dùng khoanh vùng. */
  async function subject(img, { area, max = 2400 } = {}) {
    await nap(); let b = area || [0, 0, img.width, img.height], s = await salient(img, b); const c = bounds(s.f, s.n, b, .1); if (!c) return null;
    if (c[2] * c[3] < b[2] * b[3] * .72) { await nap(); const s2 = await salient(img, c), again = bounds(s2.f, s2.n, c, 0); if (again && again[2] * again[3] > c[2] * c[3] * .45) { s = s2; b = c; } }
    return refine(img, s.f, s.n, b, ...size(img, max));
  }
  /* Tách theo phần: who = 'nguoi' | 'toc' | 'da' | 'mat' | 'ao' */
  const PART = { nguoi: [1, 2, 3, 4, 5], toc: [1], da: [2, 3], mat: [3], ao: [4], do: [5] };
  async function part(img, who, { max = 2400 } = {}) {
    await nap(); let b = [0, 0, img.width, img.height], s = await segment(img, b); const sum = (s, l) => { const o = new Float32Array(s.n * s.n); for (let i = 0; i < o.length; i++) for (const c of l) o[i] += s.f[i * 6 + c]; return o; };
    const c = bounds(sum(s, PART.nguoi), s.n, b, .06); if (!c) return null; if (c[2] * c[3] < b[2] * b[3] * .8) { await nap(); const s2 = await segment(img, c); if (bounds(sum(s2, PART.nguoi), s2.n, c)) { s = s2; b = c; } }
    const f = sum(s, PART[who]); if (!bounds(f, s.n, b)) return null; return refine(img, f, s.n, b, ...size(img, max));
  }

  /* ---------- Mặt ---------- */
  const anchors = (() => { const o = []; for (const [n, k] of [[16, 2], [8, 6]]) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) for (let i = 0; i < k; i++) o.push([(x + .5) / n, (y + .5) / n]); return o; })();
  const sig = v => 1 / (1 + Math.exp(-clamp(v, -50, 50)));
  /* Khung mặt trong ô vuông s = [x, y, cạnh] */
  async function detect(img, [sx, sy, sz]) {
    const N = 128, d = grab(pad(img, sx, sy, sz), N, N), x = new Float32Array(3 * N * N); for (let i = 0; i < N * N; i++) for (let c = 0; c < 3; c++) x[i * 3 + c] = d[i * 4 + c] / 127.5 - 1;
    const r = await run('mat', 'input', x, [1, N, N, 3]), g = r.regressors.data, p = r.classificators.data, out = [];
    for (let i = 0; i < 896; i++) { const q = sig(p[i]); if (q < .55) continue; const [ax, ay] = anchors[i], e = i * 16, P = j => [sx + (g[e + 4 + j * 2] / N + ax) * sz, sy + (g[e + 5 + j * 2] / N + ay) * sz], w = g[e + 2] / N * sz; out.push({ q, x: sx + (g[e] / N + ax) * sz, y: sy + (g[e + 1] / N + ay) * sz, w, a: P(0), b: P(1) }); } return out;
  }
  function pad(img, x, y, s) { const k = Math.min(1, 512 / s), c = canvas(s * k, s * k), q = c.getContext('2d'); q.imageSmoothingQuality = 'high'; q.drawImage(img, -x * k, -y * k, img.width * k, img.height * k); return c; }
  /* Tìm mọi khuôn mặt: xem cả ảnh rồi xem từng ô nhỏ hơn để thấy mặt ở xa. deep = 0 chỉ xem cả ảnh. */
  async function faces(img, deep = 1) {
    const W = img.width, H = img.height, S = Math.max(W, H), m = Math.min(W, H), all = await detect(img, [(W - S) / 2, (H - S) / 2, S]);
    for (const k of deep ? [m, m / 2] : []) { const s = Math.min(k, S), nx = Math.max(1, Math.ceil((W - s) / (s * .7)) + 1), ny = Math.max(1, Math.ceil((H - s) / (s * .7)) + 1); if (nx * ny > 24) continue; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { all.push(...await detect(img, [nx > 1 ? (W - s) * i / (nx - 1) : (W - s) / 2, ny > 1 ? (H - s) * j / (ny - 1) : (H - s) / 2, s])); } await nap(); }
    const out = []; for (const f of all.sort((a, b) => b.q - a.q)) if (f.w > 8 && !out.some(o => Math.hypot(o.x - f.x, o.y - f.y) < Math.max(o.w, f.w) * .55)) out.push(f); return out.slice(0, 30);
  }
  /* 478 điểm trên một khuôn mặt, tính theo điểm ảnh. Trả về null nếu không chắc là mặt. */
  async function mesh(img, f) {
    let cx = f.x, cy = f.y, rot = Math.atan2(f.b[1] - f.a[1], f.b[0] - f.a[0]), s = f.w * 1.5, pts = null; const N = 256;
    for (let turn = 0; turn < 2; turn++) { // lần hai cắt lại theo điểm vừa tìm được cho chuẩn
      const c = canvas(N, N), q = c.getContext('2d', { willReadFrequently: true }), k = N / s; q.imageSmoothingQuality = 'high'; const small = k < .5 ? size(img, Math.max(img.width, img.height) * k * 2) : null, src = small ? (() => { const z = canvas(...small), y = z.getContext('2d'); y.imageSmoothingQuality = 'high'; y.drawImage(img, 0, 0, z.width, z.height); return z; })() : img, r = src.width / img.width;
      q.translate(N / 2, N / 2); q.scale(k / r, k / r); q.rotate(-rot); q.translate(-cx * r, -cy * r); q.drawImage(src, 0, 0); const d = q.getImageData(0, 0, N, N).data, x = new Float32Array(3 * N * N); for (let i = 0; i < N * N; i++) for (let e = 0; e < 3; e++) x[i * 3 + e] = d[i * 4 + e] / 255;
      const o = await run('luoimat', 'input_12', x, [1, N, N, 3]); if (sig(o.Identity_1.data[0]) < .5 && o.Identity_1.data[0] < .5) return null; const v = o.Identity.data, co = Math.cos(rot), si = Math.sin(rot); pts = []; for (let i = 0; i < 478; i++) { const X = (v[i * 3] - N / 2) / k, Y = (v[i * 3 + 1] - N / 2) / k; pts.push([cx + X * co - Y * si, cy + X * si + Y * co]); }
      const a = pts[33], b = pts[263]; rot = Math.atan2(b[1] - a[1], b[0] - a[0]); const C = Math.cos(-rot), D = Math.sin(-rot); let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const [X, Y] of pts) { const u = X * C - Y * D, w = X * D + Y * C; x0 = Math.min(x0, u); x1 = Math.max(x1, u); y0 = Math.min(y0, w); y1 = Math.max(y1, w); } const u = (x0 + x1) / 2, w = (y0 + y1) / 2; cx = u * C + w * D; cy = -u * D + w * C; s = Math.max(x1 - x0, y1 - y0) * 1.45; }
    return pts;
  }
  const toCanvas = m => { const c = canvas(m.w, m.h), q = c.getContext('2d'), d = q.createImageData(m.w, m.h); for (let i = 0; i < m.a.length; i++) { d.data[i * 4] = d.data[i * 4 + 1] = d.data[i * 4 + 2] = 255; d.data[i * 4 + 3] = m.a[i]; } q.putImageData(d, 0, 0); return c; };
  return { subject, part, segment, faces, mesh, refine, box, grab, canvas, toCanvas, bounds };
})();
