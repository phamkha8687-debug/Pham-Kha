/* Lấp chỗ trống bằng chính hoạ tiết xung quanh (PatchMatch nhiều cỡ), chạy trong luồng riêng để trang không đứng hình. */
Studio.Heal = (() => {
  function work() {
    const R = 3;
    function down(I, w, h) { const W = w >> 1, H = h >> 1, d = new Float32Array(W * H * 3), m = new Uint8Array(W * H), v = new Uint8Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let n = 0, r = 0, g = 0, b = 0, hole = 0, bad = 0; for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) { const q = (y * 2 + j) * w + x * 2 + i; if (I.v[q]) bad++; if (I.m[q]) { hole++; continue; } r += I.d[q * 3]; g += I.d[q * 3 + 1]; b += I.d[q * 3 + 2]; n++; } const o = y * W + x; if (n) { d[o * 3] = r / n; d[o * 3 + 1] = g / n; d[o * 3 + 2] = b / n; } m[o] = hole >= 2 ? 1 : 0; v[o] = bad >= 2 ? 1 : 0; } return { d, m, v, w: W, h: H }; }
    /* d: màu, m: chỗ cần lấp, v: chỗ không được lấy mẫu */
    function solve(img, prev, iters) {
      const { d, m, v, w, h } = img, ok = new Uint8Array(w * h), T = [], OK = []; // ok: tâm mảnh lấy mẫu được
      const S = new Int32Array((w + 1) * (h + 1)); for (let y = 0; y < h; y++) for (let x = 0, r = 0; x < w; x++) { r += m[y * w + x] || v[y * w + x] ? 1 : 0; S[(y + 1) * (w + 1) + x + 1] = S[y * (w + 1) + x + 1] + r; }
      const cnt = (x0, y0, x1, y1) => S[y1 * (w + 1) + x1] - S[y0 * (w + 1) + x1] - S[y1 * (w + 1) + x0] + S[y0 * (w + 1) + x0];
      for (let y = R; y < h - R; y++) for (let x = R; x < w - R; x++) if (!cnt(x - R, y - R, x + R + 1, y + R + 1)) { ok[y * w + x] = 1; OK.push(y * w + x); }
      if (OK.length < 12) return null; const isT = new Uint8Array(w * h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { if (!m[y * w + x]) continue; for (let j = Math.max(0, y - R); j <= Math.min(h - 1, y + R); j++) for (let i = Math.max(0, x - R); i <= Math.min(w - 1, x + R); i++) isT[j * w + i] = 1; } for (let i = 0; i < w * h; i++) if (isT[i]) T.push(i);
      const nn = new Int32Array(w * h).fill(-1), cost = new Float32Array(w * h), pick = () => OK[Math.random() * OK.length | 0];
      const dist = (a, b, top) => { const ax = a % w, ay = a / w | 0, bx = b % w, by = b / w | 0; let s = 0, n = 0; for (let j = -R; j <= R; j++) { const y = ay + j; if (y < 0 || y >= h) continue; for (let i = -R; i <= R; i++) { const x = ax + i; if (x < 0 || x >= w) continue; const p = (y * w + x) * 3, q = ((by + j) * w + bx + i) * 3, k = m[y * w + x] ? .55 : 1.25, r = d[p] - d[q], g = d[p + 1] - d[q + 1], c = d[p + 2] - d[q + 2]; s += k * (r * r + g * g + c * c); n += k; } if (s > top * 62) return 1e9; } return s / n; };
      if (prev) for (const t of T) { const x = t % w, y = t / w | 0, q = prev.nn[Math.min(prev.h - 1, y >> 1) * prev.w + Math.min(prev.w - 1, x >> 1)]; let s = q >= 0 ? (Math.min(h - R - 1, (q / prev.w | 0) * 2 + (y & 1))) * w + Math.min(w - R - 1, (q % prev.w) * 2 + (x & 1)) : -1; nn[t] = s >= 0 && ok[s] ? s : pick(); }
      else { // cỡ nhỏ nhất: tô loang màu từ mép vào trước
        const left = new Set(); for (let i = 0; i < w * h; i++) if (m[i]) left.add(i); const known = new Uint8Array(w * h); for (let i = 0; i < w * h; i++) known[i] = m[i] ? 0 : 1; let guard = 0; while (left.size && guard++ < 4000) { const ring = []; for (const i of left) { const x = i % w, y = i / w | 0; let r = 0, g = 0, b = 0, n = 0; for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) { const X = x + k, Y = y + j; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const q = Y * w + X; if (known[q]) { r += d[q * 3]; g += d[q * 3 + 1]; b += d[q * 3 + 2]; n++; } } if (n) ring.push([i, r / n, g / n, b / n]); } if (!ring.length) break; for (const [i, r, g, b] of ring) { d[i * 3] = r; d[i * 3 + 1] = g; d[i * 3 + 2] = b; known[i] = 1; left.delete(i); } }
        for (const t of T) nn[t] = pick(); }
      const vote = () => { const s = new Float32Array(w * h * 3), W = new Float32Array(w * h); for (const t of T) { const tx = t % w, ty = t / w | 0, bx = nn[t] % w, by = nn[t] / w | 0, k = Math.exp(-cost[t] / 260) + 1e-4; for (let j = -R; j <= R; j++) { const y = ty + j; if (y < 0 || y >= h) continue; for (let i = -R; i <= R; i++) { const x = tx + i; if (x < 0 || x >= w) continue; const p = y * w + x; if (!m[p]) continue; const q = ((by + j) * w + bx + i) * 3, g = k * (4.5 - Math.max(Math.abs(i), Math.abs(j))); s[p * 3] += d[q] * g; s[p * 3 + 1] += d[q + 1] * g; s[p * 3 + 2] += d[q + 2] * g; W[p] += g; } } } for (let p = 0; p < w * h; p++) if (m[p] && W[p]) { d[p * 3] = s[p * 3] / W[p]; d[p * 3 + 1] = s[p * 3 + 1] / W[p]; d[p * 3 + 2] = s[p * 3 + 2] / W[p]; } };
      if (prev) vote();
      for (let it = 0; it < iters; it++) {
        for (const t of T) cost[t] = dist(t, nn[t], 1e9);
        for (let pass = 0; pass < 3; pass++) { const f = pass % 2 ? -1 : 1; for (let z = f > 0 ? 0 : T.length - 1; z >= 0 && z < T.length; z += f) { const t = T[z], x = t % w, y = t / w | 0; let best = nn[t], c = cost[t];
          for (const [n, o] of [[x - f, -f], [-1, -f * w]]) { const a = o === -f ? (n >= 0 && n < w ? t - f : -1) : (y - f >= 0 && y - f < h ? t - f * w : -1); if (a < 0 || nn[a] < 0) continue; const s = nn[a] - o; if (s < 0 || s >= w * h || !ok[s] || s === best) continue; const e = dist(t, s, c); if (e < c) { c = e; best = s; } }
          for (let r = Math.max(w, h); r >= 1; r >>= 1) { const X = (best % w) + Math.round((Math.random() * 2 - 1) * r), Y = (best / w | 0) + Math.round((Math.random() * 2 - 1) * r); if (X < R || Y < R || X >= w - R || Y >= h - R) continue; const s = Y * w + X; if (!ok[s]) continue; const e = dist(t, s, c); if (e < c) { c = e; best = s; } }
          nn[t] = best; cost[t] = c; } }
        vote();
      }
      return { nn, w, h, ok };
    }
    onmessage = ({ data: { id, w, h, rgba, mask, avoid } }) => { try {
      const d = new Float32Array(w * h * 3), v = new Uint8Array(w * h); for (let i = 0; i < w * h; i++) { d[i * 3] = rgba[i * 4]; d[i * 3 + 1] = rgba[i * 4 + 1]; d[i * 3 + 2] = rgba[i * 4 + 2]; v[i] = avoid && avoid[i] || rgba[i * 4 + 3] < 250 ? 1 : 0; }
      const L = [{ d, m: mask, v, w, h }]; let hole = 0; for (const q of mask) hole += q; while (Math.min(L[L.length - 1].w, L[L.length - 1].h) > 40 && L.length < 8 && hole > 60) { const a = L[L.length - 1]; L.push(down(a, a.w, a.h)); hole /= 4; }
      let prev = null; for (let i = L.length - 1; i >= 0; i--) { const n = solve(L[i], prev, i ? 6 : 3); if (n) prev = n; } if (!prev) throw new Error('Quanh chỗ này không đủ hình để lấp. Hãy chọn vùng nhỏ hơn.');
      const o = new Uint8ClampedArray(w * h * 3); for (let i = 0; i < o.length; i++) o[i] = L[0].d[i]; postMessage({ id, rgb: o, nn: prev.nn }, [o.buffer, prev.nn.buffer]); } catch (e) { postMessage({ id, err: e.message }); } };
  }
  let w = null, n = 0; const wait = new Map();
  function job(m, move) { if (!w) { w = new Worker(URL.createObjectURL(new Blob([`(${work})()`], { type: 'text/javascript' }))); w.onmessage = ({ data }) => { const q = wait.get(data.id); wait.delete(data.id); data.err ? q[1](new Error(data.err)) : q[0](data); }; w.onerror = e => { for (const q of wait.values()) q[1](new Error(e.message || 'Bộ vá ảnh bị lỗi')); wait.clear(); w = null; }; } const id = ++n; return new Promise((ok, no) => { wait.set(id, [ok, no]); w.postMessage({ id, ...m }, move); }); }
  /* c: canvas, m: canvas mặt nạ (độ trong = chỗ cần lấp) cùng cỡ, rect: khung bao chỗ cần lấp. avoid: canvas chỗ không được lấy mẫu.
     Trả về {rect, canvas} là phần đã lấp, mép hoà dần vào ảnh. */
  async function fill(c, m, rect, avoid) {
    const { canvas } = Studio.Ai, [rx, ry, rw, rh] = rect, pad = Math.max(24, Math.round(Math.max(rw, rh) * .9)), x = Math.max(0, rx - pad), y = Math.max(0, ry - pad), W = Math.min(c.width, rx + rw + pad) - x, H = Math.min(c.height, ry + rh + pad) - y, k = Math.min(1, 300 / Math.sqrt(rw * rh), 900 / Math.max(W, H)), w = Math.max(16, Math.round(W * k)), h = Math.max(16, Math.round(H * k));
    const small = s => { const q = canvas(w, h), g = q.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(s, x, y, W, H, 0, 0, w, h); return g.getImageData(0, 0, w, h).data; }, rgba = small(c), md = small(m), mask = new Uint8Array(w * h); for (let i = 0; i < w * h; i++) mask[i] = md[i * 4 + 3] > 20 ? 1 : 0;
    const g0 = mask.slice(); for (let i = 0; i < w * h; i++) if (g0[i]) for (const o of [-1, 1, -w, w]) if (i + o >= 0 && i + o < w * h) mask[i + o] = 1; const ad = avoid && small(avoid), av = ad && Uint8Array.from({ length: w * h }, (_, i) => ad[i * 4 + 3] > 100 ? 1 : 0);
    const keep = mask.slice(), { rgb, nn } = await job({ w, h, rgba, mask, avoid: av }, [rgba.buffer, mask.buffer]);
    const out = canvas(W, H), g = out.getContext('2d', { willReadFrequently: true }), o = g.createImageData(W, H), s = c.getContext('2d').getImageData(x, y, W, H).data;
    if (k > .98) for (let i = 0; i < W * H; i++) { const f = keep[i]; for (let e = 0; e < 3; e++) o.data[i * 4 + e] = f ? rgb[i * 3 + e] : s[i * 4 + e]; o.data[i * 4 + 3] = 255; }
    else for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) { // chép chi tiết nét từ ảnh gốc theo chỗ tương ứng tìm được ở cỡ nhỏ, cân lại độ sáng theo bản lấp
      const u = Math.min(w - 1.001, Math.max(0, (X + .5) * w / W - .5)), v = Math.min(h - 1.001, Math.max(0, (Y + .5) * h / H - .5)), a = u | 0, b = v | 0, fu = u - a, fv = v - b, i = (Y * W + X) * 4; let r = 0, gg = 0, bb = 0, t = 0; if (!keep[Math.round(v) * w + Math.round(u)]) { o.data[i] = s[i]; o.data[i + 1] = s[i + 1]; o.data[i + 2] = s[i + 2]; o.data[i + 3] = 255; continue; }
      for (let j = 0; j < 2; j++) for (let e = 0; e < 2; e++) { const q = (b + j) * w + a + e, z = (e ? fu : 1 - fu) * (j ? fv : 1 - fv), S = nn[q]; if (z < .02 || S < 0) continue; const sx = Math.min(W - 1, Math.max(0, Math.round(((S % w) - a - e) * W / w + X))), sy = Math.min(H - 1, Math.max(0, Math.round(((S / w | 0) - b - j) * H / h + Y))), p = (sy * W + sx) * 4, z2 = z * z; r += s[p] * z2; gg += s[p + 1] * z2; bb += s[p + 2] * z2; t += z2; }
      if (!t) t = 1; o.data[i] = r / t; o.data[i + 1] = gg / t; o.data[i + 2] = bb / t; o.data[i + 3] = 255; }
    g.putImageData(o, 0, 0); const f = canvas(W, H), z = f.getContext('2d'), e = Math.max(1.5, .8 / k); for (let i = 0; i < 12; i++) z.drawImage(m, x, y, W, H, Math.cos(i * .5236) * e, Math.sin(i * .5236) * e, W, H); g.globalCompositeOperation = 'destination-in'; g.drawImage(f, 0, 0); return { rect: [x, y, W, H], canvas: out };
  }
  return { fill };
})();
