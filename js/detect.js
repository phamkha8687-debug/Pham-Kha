/* Đo hiệu ứng có trong mẫu (không phải AI) và xuất "phiếu mẫu" để gửi cho Claude. */
Studio.Detect = (() => {
  const med = a => a.slice().sort((x, y) => x - y)[a.length >> 1], clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const pixels = c => c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height);
  function gray({ data, width: w, height: h }) { const g = new Float32Array(w * h); for (let i = 0; i < g.length; i++) g[i] = (data[i * 4] * .2126 + data[i * 4 + 1] * .7152 + data[i * 4 + 2] * .0722) / 255; return { g, w, h }; }

  /* Bề dày viền đen, theo tỉ lệ khung. Chỉ tính khi mọi khung hình đều có. */
  function bars(frames) {
    const all = frames.map(f => {
      const { g, w, h } = gray(pixels(f));
      const dark = (n, at) => { let k = 0; for (let i = 0; i < n; i++) if (g[at(i)] < .075) k++; return k > n * .97; };
      const run = (max, n, at) => { let i = 0; while (i < max && dark(n, k => at(i, k))) i++; return i; };
      return [run(h * .3 | 0, w, (y, x) => y * w + x) / h, run(h * .3 | 0, w, (y, x) => (h - 1 - y) * w + x) / h, run(w * .3 | 0, h, (x, y) => y * w + x) / w, run(w * .3 | 0, h, (x, y) => y * w + w - 1 - x) / w];
    });
    const [t, b, l, r] = [0, 1, 2, 3].map(i => Math.min(...all.map(a => a[i]))), ok = (a, b) => Math.min(a, b) > .012 && Math.abs(a - b) < .04;
    return { tb: ok(t, b) ? Math.max(t, b) : 0, lr: ok(l, r) ? Math.max(l, r) : 0 };
  }
  /* Bỏ viền đen để nó không làm sai phép đo màu. */
  function trim(frames) {
    const { tb, lr } = bars(frames); if (!tb && !lr) return frames;
    return frames.map(f => { const x = Math.ceil(f.width * (lr && lr + .015)), y = Math.ceil(f.height * (tb && tb + .015)), c = document.createElement('canvas'); c.width = Math.max(2, f.width - 2 * x); c.height = Math.max(2, f.height - 2 * y); c.getContext('2d').drawImage(f, -x, -y); return c; });
  }

  function vignette(frames) { // góc và rìa so với vùng giữa, phải tối đều cả bốn góc
    return med(frames.map(f => {
      const { g, w, h } = gray(pixels(f)), s = Array.from({ length: 8 }, () => [0, 0]);
      for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) {
        const u = x / w - .5, v = y / h - .5, r = Math.hypot(u, v) * 1.414, q = (u > 0) + 2 * (v > 0), k = r > .82 ? q : r > .4 && r < .62 ? 4 + q : -1;
        if (k >= 0) { s[k][0] += g[y * w + x]; s[k][1]++; }
      }
      const m = s.map(a => a[0] / Math.max(1, a[1])); return Math.min(...[0, 1, 2, 3].map(q => 1 - m[q] / Math.max(.02, m[4 + q])));
    }));
  }
  function grain(crops) { // độ rung li ti ở những ô phẳng nhất
    return med(crops.map(c => {
      const { g, w, h } = gray(pixels(c)), out = [];
      for (let by = 1; by + 9 < h; by += 8) for (let bx = 1; bx + 9 < w; bx += 8) {
        let s = 0, mean = 0;
        for (let y = by; y < by + 8; y++) for (let x = bx; x < bx + 8; x++) { const i = y * w + x; mean += g[i]; s += (g[i] - (g[i - 1] + g[i + 1] + g[i - w] + g[i + w]) / 4) ** 2; }
        mean /= 64; if (mean > .08 && mean < .92) out.push(Math.sqrt(s / 64));
      }
      return out.length < 20 ? 0 : out.sort((a, b) => a - b)[out.length * .25 | 0];
    }));
  }
  function split(crops) { // kênh đỏ và xanh dương lệch nhau bao nhiêu điểm ảnh
    const R = 24, res = crops.map(c => {
      const { data: d, width: w, height: h } = pixels(c), e = new Float64Array(2 * R + 1); if (w < 100) return [0, 0];
      for (let y = 2; y < h; y += 3) for (let x = R + 1; x < w - R - 1; x += 1) {
        const i = (y * w + x) * 4, a = d[i + 4] - d[i - 4]; if (Math.abs(a) < 24) continue;
        for (let s = -R; s <= R; s++) { const j = i + s * 4 + 2; e[s + R] += Math.abs(a * (d[j + 4] - d[j - 4])); }
      }
      let k = 0; for (let i = 1; i <= 2 * R; i++) if (e[i] > e[k]) k = i; if (e[k] < e[R] * 1.25) k = R;
      return [k - R, e[k]];
    }).filter(r => r[1] > 0);
    if (res.length < crops.length / 2) return 0;
    const m = med(res.map(r => r[0])); return res.filter(r => Math.abs(r[0] - m) <= 1).length > res.length * .6 ? m : 0;
  }
  function soft(frames) { // chi tiết nhỏ nhất so với chi tiết cỡ gấp bốn: ảnh mờ thì tỉ lệ này rất thấp
    return med(frames.map(f => {
      const e = k => { const c = document.createElement('canvas'); c.width = f.width / k | 0; c.height = f.height / k | 0; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(f, 0, 0, c.width, c.height); const { g, w, h } = gray(pixels(c)), v = []; for (let y = 1; y < h - 1; y++) for (let i = y * w + 1; i < y * w + w - 1; i++) v.push(Math.max(Math.abs(g[i + 1] - g[i]), Math.abs(g[i + w] - g[i]))); v.sort((a, b) => a - b); return v[v.length * .995 | 0]; };
      return e(1) / Math.max(.01, e(4));
    }));
  }

  /* Trả về [{id, params, note}]. frames gốc (chưa cắt viền). */
  function run(frames) {
    const found = [], b = bars(frames), fr = trim(frames), crops = frames.map(f => f.crop || f), native = frames[0].native || Math.min(frames[0].width, frames[0].height), px = native / 1000;
    const g = grain(crops), s = split(crops), v = vignette(fr), so = soft(fr);
    const size = Math.min(frames[0].width, frames[0].height) / 1000, thick = Math.min(b.tb * frames[0].height, b.lr * frames[0].width) / size;
    if (so < .3) found.push({ id: 'soft', params: { amount: clamp((.42 - so) * 1.8, .2, .7) } });
    if (Math.abs(s) >= 2) found.push({ id: 'rgbsplit', params: { amount: clamp(Math.abs(s) / 2 / px, 1, 40), angle: s > 0 ? 0 : 180 } });
    if (g > .012) found.push({ id: 'grain', params: { amount: clamp(g * 16.5, .1, .9) } });
    if (v > .22) found.push({ id: 'vignette', params: { amount: clamp(v * 1.85, .2, .9) } });
    if (thick > 5) found.push({ id: 'filmborder', params: { size: clamp(thick, 5, 120) } });
    return { found, bars: b, raw: { grain: g, split: s, vignette: v, soft: so } };
  }

  function sheet(frames, info) {
    const f0 = frames[0], tall = f0.height > f0.width, n = frames.length + 1, cols = n < 4 ? n : tall ? 6 : 3, W = 1500, cw = W / cols, ch = Math.max(cw * f0.height / f0.width, 230), rows = Math.ceil(n / cols), c = document.createElement('canvas');
    c.width = W; c.height = Math.round(rows * ch); const x = c.getContext('2d'); x.fillStyle = '#121213'; x.fillRect(0, 0, W, c.height);
    const font = (s, w = 500) => x.font = `${w} ${s}px "Be Vietnam Pro", sans-serif`;
    frames.forEach((f, i) => { const X = i % cols * cw, Y = (i / cols | 0) * ch, k = Math.min((cw - 6) / f.width, (ch - 6) / f.height); x.drawImage(f, X + 3, Y + 3, f.width * k, f.height * k); if (f.time != null) { font(17, 700); x.fillStyle = '#000a'; x.fillRect(X + 3, Y + 3, 62, 25); x.fillStyle = '#fff'; x.fillText(f.time.toFixed(1) + 's', X + 9, Y + 21); } });
    const X = (n - 1) % cols * cw + 14, Y = ((n - 1) / cols | 0) * ch + 28; x.fillStyle = '#fff'; font(19, 700); x.fillText('Phiếu mẫu Kha Studio', X, Y);
    const r = info.raw, lines = [`Cỡ gốc: ${f0.size || f0.width + '×' + f0.height}`, `Hạt ${r.grain.toFixed(3)}  Lệch màu ${r.split}`, `Tối góc ${r.vignette.toFixed(2)}  Nét ${r.soft.toFixed(2)}`, `Viền ${info.bars.tb.toFixed(3)} / ${info.bars.lr.toFixed(3)}`, 'Đoán: ' + (info.found.map(e => Studio.findEffect(e.id).name).join(', ') || 'không có')];
    font(15); lines.forEach((l, i) => x.fillText(l, X, Y + 30 + i * 24, cw - 24));
    const p = document.createElement('canvas'); p.width = 5; p.height = 1; const px = p.getContext('2d'); // năm màu theo vùng tối đến sáng
    const all = frames.flatMap(f => { const t = document.createElement('canvas'); t.width = t.height = 24; t.getContext('2d').drawImage(f, 0, 0, 24, 24); const d = pixels(t).data; return Array.from({ length: 576 }, (_, i) => [d[i * 4], d[i * 4 + 1], d[i * 4 + 2]]); }).sort((a, b) => a[0] * .2 + a[1] * .7 + a[2] * .1 - b[0] * .2 - b[1] * .7 - b[2] * .1);
    for (let i = 0; i < 5; i++) { const q = all.slice(i * all.length / 5 | 0, (i + 1) * all.length / 5 | 0), m = [0, 1, 2].map(k => Math.round(q.reduce((s, v) => s + v[k], 0) / q.length)); x.fillStyle = `rgb(${m})`; x.fillRect(X + i * (cw - 28) / 5, Y + 150, (cw - 28) / 5, 40); }
    return c;
  }
  return { run, trim, sheet };
})();
