/* Lấy màu theo mẫu: đo phân bố sáng và màu của mẫu, rồi tính bảng chuyển màu cho ảnh. Không gọi AI. */
Studio.Match = (() => {
  const ZONES = 5, Q = 64;
  const lin = Float32Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; });

  function toLab(r, g, b) {
    r = lin[r]; g = lin[g]; b = lin[b];
    const l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b), m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b), s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b);
    return [.2104542553 * l + .793617785 * m - .0040720468 * s, 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, .0259040371 * l + .7827717662 * m - .808675766 * s];
  }

  /* sources: một hoặc nhiều canvas/ảnh. Kết quả nhỏ gọn nên lưu được vào preset. */
  function stats(sources) {
    const px = [], c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true });
    for (const s of sources) {
      const k = 160 / Math.max(s.width, s.height); c.width = Math.max(1, s.width * k | 0); c.height = Math.max(1, s.height * k | 0);
      x.drawImage(s, 0, 0, c.width, c.height);
      const d = x.getImageData(0, 0, c.width, c.height).data;
      for (let i = 0; i < d.length; i += 4) px.push(toLab(d[i], d[i + 1], d[i + 2]));
    }
    px.sort((a, b) => a[0] - b[0]);
    const n = px.length, at = r => px[Math.min(n - 1, Math.round(r * (n - 1)))][0], round = v => Math.round(v * 1e5) / 1e5;
    const q = Array.from({ length: Q + 1 }, (_, i) => round(at(i / Q))), zones = [];
    for (let z = 0; z < ZONES; z++) {
      const part = px.slice(Math.floor(z * n / ZONES), Math.max(1, Math.floor((z + 1) * n / ZONES)));
      let a = 0, b = 0, v = 0; for (const p of part) { a += p[1]; b += p[2]; } a /= part.length; b /= part.length;
      for (const p of part) v += (p[1] - a) ** 2 + (p[2] - b) ** 2;
      zones.push([round(a), round(b), round(Math.sqrt(v / part.length))]);
    }
    return { q, zones };
  }

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  function rank(q, L) {
    if (L <= q[0]) return 0; if (L >= q[Q]) return 1;
    let i = 0; while (q[i + 1] < L) i++;
    return (i + (L - q[i]) / Math.max(1e-6, q[i + 1] - q[i])) / Q;
  }
  const qAt = (q, r) => { const x = r * Q, i = Math.min(Q - 1, x | 0); return q[i] + (q[i + 1] - q[i]) * (x - i); };
  function zoneAt(z, r) {
    const x = clamp(r * ZONES - .5, 0, ZONES - 1), i = Math.min(ZONES - 2, x | 0), f = x - i;
    return z[i].map((v, k) => v + (z[i + 1][k] - v) * f);
  }

  function lut(src, ref) {
    const N = 256, L = new Float32Array(N), out = new Float32Array(N * 4);
    // Đường cong sáng, giới hạn độ dốc để không vỡ hạt hoặc bệt màu.
    const raw = Array.from({ length: N }, (_, i) => {
      const l = i / 255; if (l < src.q[0]) return ref.q[0] * l / Math.max(1e-4, src.q[0]);
      if (l > src.q[Q]) return ref.q[Q] + (1 - ref.q[Q]) * (l - src.q[Q]) / Math.max(1e-4, 1 - src.q[Q]);
      return qAt(ref.q, rank(src.q, l));
    });
    const mid = clamp(Math.round(qAt(src.q, .5) * 255), 1, 254), lo = .35 / 255, hi = 2.4 / 255;
    L[mid] = raw[mid];
    for (let i = mid + 1; i < N; i++) L[i] = L[i - 1] + clamp(raw[i] - L[i - 1], lo, hi);
    for (let i = mid - 1; i >= 0; i--) L[i] = L[i + 1] - clamp(L[i + 1] - raw[i], lo, hi);
    for (let pass = 0; pass < 3; pass++) { const t = L.slice(); for (let i = 4; i < N - 4; i++) { let s = 0; for (let k = -4; k <= 4; k++) s += t[i + k]; L[i] = s / 9; } }
    for (let i = 0; i < N; i++) {
      const r = rank(src.q, i / 255), s = zoneAt(src.zones, r), t = zoneAt(ref.zones, r);
      const k = clamp((t[2] + .008) / (s[2] + .008), .5, 1.7);
      out.set([clamp(L[i], 0, 1), clamp(t[0] - s[0] * k, -.13, .13), clamp(t[1] - s[1] * k, -.13, .13), k], i * 4);
    }
    return out;
  }

  /* Tách khung hình từ video ngay trên máy, không gửi đi đâu. */
  async function frames(file, count = 12, onProgress) {
    const url = URL.createObjectURL(file), v = document.createElement('video');
    v.muted = true; v.playsInline = true; v.preload = 'auto';
    const wait = (ev, ms, go) => new Promise((ok, no) => {
      const done = f => () => { clearTimeout(t); v.removeEventListener(ev, yes); v.removeEventListener('error', bad); f(); };
      const yes = done(ok), bad = done(() => no(new Error('Trình duyệt không đọc được video này. Hãy đổi sang MP4 (H.264) rồi thử lại.')));
      const t = setTimeout(bad, ms); v.addEventListener(ev, yes); v.addEventListener('error', bad); go();
    });
    try {
      await wait('loadeddata', 20000, () => { v.src = url; v.load(); });
      if (!v.videoWidth) throw new Error('File này không có hình, chỉ có tiếng.');
      if (!isFinite(v.duration)) await wait('seeked', 20000, () => { v.currentTime = 1e7; });
      const D = v.duration, out = [], k = Math.min(1, 480 / Math.max(v.videoWidth, v.videoHeight));
      for (let i = 0; i < count; i++) {
        const at = D * (i + .5) / count;
        await wait('seeked', 20000, () => { v.currentTime = at; });
        const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(v.videoWidth * k)); c.height = Math.max(1, Math.round(v.videoHeight * k));
        c.getContext('2d').drawImage(v, 0, 0, c.width, c.height); c.time = at; c.native = Math.min(v.videoWidth, v.videoHeight); c.size = v.videoWidth + '×' + v.videoHeight;
        const z = document.createElement('canvas'); z.width = Math.min(480, v.videoWidth); z.height = Math.min(480, v.videoHeight); // mảnh giữa, giữ nguyên độ nét để đo hạt
        z.getContext('2d').drawImage(v, (z.width - v.videoWidth) / 2 | 0, (z.height - v.videoHeight) / 2 | 0); c.crop = z; out.push(c); onProgress?.(i + 1, count);
      }
      return out;
    } finally { v.removeAttribute('src'); v.load(); URL.revokeObjectURL(url); }
  }
  return { stats, lut, frames };
})();
