/* Vẽ chữ: viền, bóng, neon, nền, cong. Toạ độ và cỡ chữ tính theo tỉ lệ nên ảnh xuất giống ảnh xem trước. */
Studio.Text = (() => {
  const make = o => ({ text: 'Chữ của bạn', font: 'Montserrat', size: 11, x: .5, y: .5, rot: 0, color: '#ffffff', align: 'center', spacing: 0, line: 115, curve: 0, opacity: 100,
    stroke: 0, strokeColor: '#000000', shadow: 0, shadowColor: '#000000', glow: 0, glowColor: '#ff3b8d', bg: 0, bgColor: '#000000', bgRound: 25, ...o });
  const styles = [
    { name: 'Trơn', set: {} },
    { name: 'Viền đen', set: { stroke: 16 } },
    { name: 'Viền trắng', set: { color: '#e5392b', stroke: 18, strokeColor: '#ffffff' } },
    { name: 'Bóng đổ', set: { shadow: 45 } },
    { name: 'Neon hồng', set: { color: '#fff0f7', glow: 70, glowColor: '#ff2d87' } },
    { name: 'Neon xanh', set: { color: '#eefcff', glow: 70, glowColor: '#1fb6ff' } },
    { name: 'Nhãn đen', set: { bg: 100, bgRound: 20 } },
    { name: 'Nhãn vàng', set: { color: '#191919', bg: 100, bgColor: '#ffd83d', bgRound: 0 } },
    { name: 'Phụ đề', set: { bg: 55, bgRound: 12 } },
    { name: 'Nổi khối', set: { color: '#ffe14a', stroke: 12, strokeColor: '#1a1a1a', shadow: 70, shadowColor: '#1a1a1a' } }];
  const plain = { color: '#ffffff', stroke: 0, strokeColor: '#000000', shadow: 0, shadowColor: '#000000', glow: 0, bg: 0, bgColor: '#000000', bgRound: 25 };

  const weight = f => (Studio.fonts.find(x => x[0] === f) || [0, 400])[1];
  const seg = window.Intl && Intl.Segmenter ? new Intl.Segmenter('vi', { granularity: 'grapheme' }) : null;
  const split = s => seg ? [...seg.segment(s)].map(x => x.segment) : [...s];
  const loaded = new Map();
  function load(t) { // phải nạp font trước khi vẽ lên canvas
    const text = t.text.normalize('NFC'), key = t.font + '|' + text;
    if (!loaded.has(key)) loaded.set(key, document.fonts.load(`${weight(t.font)} 40px "${t.font}"`, text || 'a').catch(() => {}));
    return loaded.get(key);
  }

  function layout(ctx, t, W, H) {
    const fs = t.size / 100 * Math.min(W, H), sp = t.spacing / 100 * fs, lh = t.line / 100 * fs;
    ctx.font = `${weight(t.font)} ${fs}px "${t.font}", "Be Vietnam Pro", sans-serif`;
    const lines = t.text.normalize('NFC').split('\n').map(s => {
      const ch = split(s), gl = []; let pre = '';
      ch.forEach((c, i) => { gl.push({ c, x: ctx.measureText(pre).width + i * sp }); pre += c; });
      return { s, gl, w: ctx.measureText(s).width + Math.max(0, ch.length - 1) * sp };
    });
    const w = Math.max(fs * .3, ...lines.map(l => l.w)), h = lines.length * lh;
    const ang = t.curve / 100 * 5.2, R = ang ? w / ang : 0;
    lines.forEach((l, i) => {
      l.y = -h / 2 + lh * (i + .5);
      l.x = t.align === 'left' ? -w / 2 : t.align === 'right' ? w / 2 - l.w : -l.w / 2;
      l.gl.forEach((g, k) => { g.w = (k + 1 < l.gl.length ? l.gl[k + 1].x - sp : l.w) - g.x; });
    });
    let box = { x: -w / 2, y: -h / 2, w, h };
    if (R) { // tính lại khung bao cho chữ cong
      let a = 1e9, b = 1e9, c = -1e9, d = -1e9;
      for (const l of lines) for (const g of l.gl) { const th = (l.x + g.x + g.w / 2) / R, r = R - l.y, x = Math.sin(th) * r, y = R - Math.cos(th) * r; Object.assign(g, { th, cx: x, cy: y }); a = Math.min(a, x); c = Math.max(c, x); b = Math.min(b, y); d = Math.max(d, y); }
      if (a > c) a = b = c = d = 0;
      const my = (b + d) / 2; for (const l of lines) for (const g of l.gl) g.cy -= my;
      box = { x: a - fs * .5, y: b - my - fs * .6, w: c - a + fs, h: d - b + fs * 1.2 };
    }
    return { fs, sp, lines, box, R };
  }

  function wordAt(m, n) {
    for (const l of m.lines) for (const w of l.s.matchAll(/\S+/g)) if (n-- === 0) { const a = split(l.s.slice(0, w.index)).length, k = split(w[0]).length, g = l.gl[a], z = l.gl[a + k - 1]; return { gl: m.sp ? l.gl.slice(a, a + k).map(q => ({ s: q.c, x: l.x + q.x, y: l.y, w: q.w })) : [{ s: w[0], x: l.x + g.x, y: l.y, w: z.x + z.w - g.x }] }; }
    return null;
  }
  const rgba = (h, a) => `rgba(${[1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)).join(',')},${a})`;
  function draw(ctx, t, W, H) {
    const m = layout(ctx, t, W, H), { fs } = m;
    ctx.save(); ctx.translate(t.x * W, t.y * H); ctx.rotate(t.rot * Math.PI / 180); ctx.globalAlpha = t.opacity / 100;
    ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.lineJoin = 'round';
    if (t.bg && t.show !== 0) {
      const p = fs * .32, b = m.box, w = b.w + p * 2, h = b.h + p; ctx.fillStyle = rgba(t.bgColor, t.bg / 100);
      ctx.beginPath(); const r = Math.min(w, h) / 2 * t.bgRound / 100;
      ctx.roundRect ? ctx.roundRect(b.x - p, b.y - p / 2, w, h, r) : ctx.rect(b.x - p, b.y - p / 2, w, h); ctx.fill();
    }
    const on = t.on >= 0 && !m.R && t.show == null ? wordAt(m, t.on) : null; // từ đang nói trong phụ đề
    if (on && t.hiBox) { ctx.fillStyle = t.hi; for (const g of on.gl) { ctx.beginPath(); const q = [g.x - fs * .16, g.y - fs * .6, g.w + fs * .32, fs * 1.2]; ctx.roundRect ? ctx.roundRect(...q, fs * .22) : ctx.rect(...q); ctx.fill(); } }
    let left = t.show == null ? Infinity : Math.round(t.show * m.lines.reduce((n, l) => n + l.gl.length, 0)); const quota = left;
    const each = op => { left = quota; for (const l of m.lines) {
      if (!m.R && left < l.gl.length) { const n = left; left = 0; if (n) { const s = l.gl.slice(0, n).map(g => g.c).join(''); if (m.sp) l.gl.slice(0, n).forEach(g => op(g.c, l.x + g.x, l.y)); else op(s, l.x, l.y); } continue; }
      if (!m.R) left -= l.gl.length;
      if (!m.R && !m.sp) { op(l.s, l.x, l.y); continue; }
      for (const g of l.gl) {
        if (!m.R) { op(g.c, l.x + g.x, l.y); continue; }
        if (left-- <= 0) return;
        ctx.save(); ctx.translate(g.cx, g.cy); ctx.rotate(g.th); op(g.c, -g.w / 2, 0); ctx.restore();
      } } };
    const fill = () => each((s, x, y) => ctx.fillText(s, x, y)), stroke = () => each((s, x, y) => ctx.strokeText(s, x, y));
    const sw = t.stroke / 100 * fs; ctx.lineWidth = sw;
    if (t.shadow) {
      ctx.save(); const o = t.shadow / 100 * fs * .16; ctx.shadowColor = t.shadowColor; ctx.shadowOffsetX = o; ctx.shadowOffsetY = o; ctx.shadowBlur = fs * .06;
      ctx.fillStyle = t.color; ctx.strokeStyle = t.strokeColor; if (sw) stroke(); fill(); ctx.restore();
    }
    if (t.glow) {
      ctx.save(); ctx.shadowColor = t.glowColor; ctx.fillStyle = t.glowColor;
      for (const b of [1.1, .55, .22]) { ctx.shadowBlur = fs * b * t.glow / 100; fill(); } ctx.restore();
    }
    if (sw) { ctx.strokeStyle = t.strokeColor; stroke(); }
    ctx.fillStyle = t.color; fill(); if (on && !t.hiBox) { ctx.fillStyle = t.hi; for (const g of on.gl) ctx.fillText(g.s, g.x, g.y); }
    ctx.restore(); return m.box;
  }
  function box(ctx, t, W, H) { ctx.save(); const b = layout(ctx, t, W, H).box; ctx.restore(); return b; }
  return { make, styles, plain, load, draw, box, weight };
})();
