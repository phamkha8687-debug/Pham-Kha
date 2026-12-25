/* Vẽ chữ: màu chuyển, viền đôi, khối 3D, bóng, neon, nền, trang trí, chữ cong, chuyển động từng chữ. Toạ độ và cỡ chữ tính theo tỉ lệ nên ảnh xuất giống ảnh xem trước. */
Studio.Text = (() => {
  /* plain: mọi thuộc tính thuộc về "kiểu". Áp kiểu mới thì đưa hết về đây trước. */
  const plain = { color: '#ffffff', grad: '', color2: '#ff3b8d', stroke: 0, strokeColor: '#000000', stroke2: 0, stroke2Color: '#ffffff', shadow: 0, shadowColor: '#000000', depth: 0, depthColor: '#1a1a1a', glow: 0, glowColor: '#ff3b8d', bg: 0, bgColor: '#000000', bgRound: 25, bgLine: false, deco: '', decoColor: '#e5392b' };
  const make = o => ({ text: 'Chữ của bạn', font: 'Montserrat', size: 11, x: .5, y: .5, rot: 0, align: 'center', anchor: '', spacing: 0, line: 115, curve: 0, slant: 0, caps: false, wrap: 0, fit: 0, opacity: 100, acc: [], accColor: '#ffd83d', ...plain, ...o });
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
    { name: 'Nổi khối', set: { color: '#ffe14a', stroke: 12, strokeColor: '#1a1a1a', shadow: 70, shadowColor: '#1a1a1a' } },
    { name: 'Vàng kim', set: { color: '#fff3b8', grad: 'v', color2: '#c98a1b', stroke: 6, strokeColor: '#4a2c05', shadow: 40 } },
    { name: 'Bạc', set: { color: '#ffffff', grad: 'v', color2: '#8d97a5', stroke: 5, strokeColor: '#2a2e35', shadow: 35 } },
    { name: 'Hoàng hôn', set: { color: '#ffd35c', grad: 'v', color2: '#ff3d6e', shadow: 30 } },
    { name: 'Đại dương', set: { color: '#7df3ff', grad: 'v', color2: '#2563ff', stroke: 10, strokeColor: '#06163a' } },
    { name: 'Lửa', set: { color: '#fff04a', grad: 'v', color2: '#ff2a00', stroke: 12, strokeColor: '#3a0500', glow: 35, glowColor: '#ff5a00' } },
    { name: 'Kẹo ngọt', set: { color: '#ff8ac9', grad: 'h', color2: '#8a7bff', stroke: 16, strokeColor: '#ffffff', shadow: 25 } },
    { name: 'Viền đôi', set: { color: '#ffffff', stroke: 14, strokeColor: '#e5392b', stroke2: 14, stroke2Color: '#ffffff' } },
    { name: 'Nhãn dán', set: { color: '#222222', stroke: 24, strokeColor: '#ffffff', shadow: 40 } },
    { name: 'Truyện tranh', set: { color: '#ffe100', stroke: 12, strokeColor: '#000000', stroke2: 10, stroke2Color: '#ffffff', depth: 30, depthColor: '#e5392b' } },
    { name: '3D đỏ', set: { color: '#ffffff', depth: 45, depthColor: '#e5392b' } },
    { name: '3D xanh', set: { color: '#fff7d6', stroke: 6, strokeColor: '#0b2b4f', depth: 55, depthColor: '#1577d4' } },
    { name: '3D đen', set: { color: '#ffd83d', stroke: 8, strokeColor: '#141414', depth: 50, depthColor: '#141414' } },
    { name: 'Rỗng', set: { color: '#ffffff', hollow: true, stroke: 7, strokeColor: '#ffffff' } },
    { name: 'Rỗng neon', set: { hollow: true, stroke: 6, strokeColor: '#eafff2', glow: 65, glowColor: '#1dff8f' } },
    { name: 'Nền từng dòng', set: { color: '#111111', bg: 100, bgColor: '#ffffff', bgRound: 35, bgLine: true } },
    { name: 'Nền đỏ dòng', set: { bg: 100, bgColor: '#e5392b', bgRound: 10, bgLine: true } },
    { name: 'Gạch chân', set: { shadow: 25, deco: 'under' } },
    { name: 'Vạch bên', set: { shadow: 25, deco: 'side' } },
    { name: 'Hai vạch', set: { shadow: 25, deco: 'lines', decoColor: '#ffffff' } },
    { name: 'Khung', set: { shadow: 25, deco: 'frame', decoColor: '#ffffff' } },
    { name: 'Góc máy', set: { shadow: 25, deco: 'corner', decoColor: '#ffffff' } },
    { name: 'Bút dạ', set: { color: '#191919', deco: 'mark', decoColor: '#ffe14a' } }];
  plain.hollow = false;
  const decos = [['', 'Không'], ['under', 'Gạch chân'], ['mark', 'Bút dạ'], ['side', 'Vạch bên'], ['lines', 'Hai vạch'], ['frame', 'Khung'], ['corner', 'Góc máy']];

  const weight = f => (Studio.fonts.find(x => x[0] === f) || [0, 400])[1];
  const seg = window.Intl && Intl.Segmenter ? new Intl.Segmenter('vi', { granularity: 'grapheme' }) : null;
  const split = s => seg ? [...seg.segment(s)].map(x => x.segment) : [...s];
  const read = t => { const s = t.text.normalize('NFC'); return t.caps ? s.toLocaleUpperCase('vi') : s; };
  const words = t => t.text.split(/\s+/).filter(Boolean);
  const loaded = new Map();
  function load(t) { // phải nạp font trước khi vẽ lên canvas
    const text = read(t), key = t.font + '|' + text;
    if (!loaded.has(key)) loaded.set(key, Studio.MyFonts.ready.then(() => document.fonts.load(`${weight(t.font)} 40px "${t.font}"`, text || 'a')).catch(() => {}));
    return loaded.get(key);
  }

  function layout(ctx, t, W, H, shrink = 1) {
    const fs = t.size / 100 * Math.min(W, H) * shrink, sp0 = (t.spacing || 0) / 100 * fs, sp = sp0 + (t.sx || 0) * fs, lh = t.line / 100 * fs, ang = (t.curve || 0) / 100 * 5.2;
    ctx.font = `${weight(t.font)} ${fs}px "${t.font}", "Be Vietnam Pro", sans-serif`;
    let src = read(t).split('\n');
    if (t.wrap && !ang) { // tự xuống dòng khi quá rộng; k giữ chỗ ngắt đứng yên lúc chữ phóng to thu nhỏ
      const max = W * t.wrap / 100 * (t.k || 1), wide = s => ctx.measureText(s).width + Math.max(0, split(s).length - 1) * sp0;
      src = src.flatMap(s => { if (wide(s) <= max) return [s]; const out = []; let l = ''; for (const w of s.split(' ')) { const n = l ? l + ' ' + w : w; if (l && wide(n) > max) { out.push(l); l = w; } else l = n; } out.push(l); return out; });
    }
    let wi = 0;
    const lines = src.map(s => {
      const ch = split(s), gl = [], ws = []; let pre = '', open = null;
      ch.forEach((c, i) => { const blank = !c.trim(); if (blank) open = null; else { if (!open) ws.push(open = { wi: wi++, a: i, b: i + 1 }); open.b = i + 1; } gl.push({ c, x: ctx.measureText(pre).width + i * sp, wi: blank ? -1 : open.wi }); pre += c; });
      return { s, gl, ws, w: ctx.measureText(s).width + Math.max(0, ch.length - 1) * sp };
    });
    const wide0 = Math.max(...lines.map(l => l.w)) - (sp - sp0) * Math.max(...lines.map(l => l.gl.length)), room = W * t.fit / 100 * (t.k || 1); if (t.fit && shrink === 1 && wide0 > room) return layout(ctx, t, W, H, room / wide0); // co chữ cho vừa khung
    const w = Math.max(fs * .3, ...lines.map(l => l.w)), h = lines.length * lh, R = ang ? w / ang : 0;
    const off = R || !t.anchor ? 0 : t.anchor === 'left' ? w / 2 : -w / 2; // neo mép trái hoặc phải vào toạ độ x
    lines.forEach((l, i) => {
      l.y = -h / 2 + lh * (i + .5);
      l.x = off + (t.align === 'left' ? -w / 2 : t.align === 'right' ? w / 2 - l.w : -l.w / 2);
      l.gl.forEach((g, k) => { g.w = (k + 1 < l.gl.length ? l.gl[k + 1].x - sp : l.w) - g.x; });
    });
    let box = { x: off - w / 2, y: -h / 2, w, h };
    if (R) { // tính lại khung bao cho chữ cong
      let a = 1e9, b = 1e9, c = -1e9, d = -1e9;
      for (const l of lines) for (const g of l.gl) { const th = (l.x + g.x + g.w / 2) / R, r = R - l.y, x = Math.sin(th) * r, y = R - Math.cos(th) * r; Object.assign(g, { th, cx: x, cy: y }); a = Math.min(a, x); c = Math.max(c, x); b = Math.min(b, y); d = Math.max(d, y); }
      if (a > c) a = b = c = d = 0;
      const my = (b + d) / 2; for (const l of lines) for (const g of l.gl) g.cy -= my;
      box = { x: a - fs * .5, y: b - my - fs * .6, w: c - a + fs, h: d - b + fs * 1.2 };
    }
    return { fs, sp, lh, lines, box, R, words: wi };
  }

  /* Chia chữ thành mảnh để vẽ: cả dòng (nhanh, đúng nét nối), từng từ, hoặc từng chữ cái */
  function pieces(m, t) {
    const by = t.unit?.by, fine = m.R || m.sp || by === 'char' ? 'char' : t.acc?.length || t.on >= 0 || by === 'word' ? 'word' : 'line', out = []; let n = 0, ci = 0, left = t.show == null ? Infinity : Math.round(t.show * m.lines.reduce((k, l) => k + l.gl.length, 0));
    m.lines.forEach((l, li) => {
      const add = (a, b, wi) => { const cut = Math.min(b - a, left - a - n); if (cut <= 0) return; const g = l.gl[a], z = l.gl[b - 1], w = z.x + z.w - g.x, wd = wi >= 0 ? l.ws.find(q => q.wi === wi) : null; let ux = l.x + g.x + w / 2, ui = ci;
        if (by === 'line') { ux = l.x + l.w / 2; ui = li; } else if (by === 'word' && wd) { const p = l.gl[wd.a], q = l.gl[wd.b - 1]; ux = l.x + (p.x + q.x + q.w) / 2; ui = wi; }
        out.push({ s: cut < b - a ? l.gl.slice(a, a + cut).map(q => q.c).join('') : fine === 'line' ? l.s : l.gl.slice(a, b).map(q => q.c).join(''), x: l.x + g.x, y: l.y, w, wi, g, ux, ui, l }); ci++; };
      if (fine === 'line') { if (l.gl.length) add(0, l.gl.length, -1); } else if (fine === 'word') for (const w of l.ws) add(w.a, w.b, w.wi); else l.gl.forEach((g, i) => { if (g.wi >= 0) add(i, i + 1, g.wi); });
      n += l.gl.length;
    });
    out.units = by === 'line' ? m.lines.length : by === 'word' ? m.words : ci; return out;
  }

  const rgba = (h, a) => `rgba(${[1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)).join(',')},${a})`;
  const rect = (c, x, y, w, h, r) => c.roundRect && r > 0 ? c.roundRect(x, y, w, h, r) : c.rect(x, y, w, h);
  function decorate(ctx, t, m) {
    const { fs, box: b } = m, p = t.dp ?? 1, k = Math.max(1, fs * .075), gap = fs * .28; if (p <= 0) return; ctx.save(); ctx.fillStyle = ctx.strokeStyle = t.decoColor; ctx.lineWidth = k; ctx.lineCap = 'butt'; const cx = b.x + b.w / 2;
    if (t.deco === 'under') { const w = b.w * p; ctx.fillRect(t.anchor === 'left' || t.align === 'left' ? b.x : cx - w / 2, b.y + b.h + fs * .02, w, k); }
    else if (t.deco === 'side') ctx.fillRect(b.x - gap - k, b.y + b.h / 2 - b.h / 2 * p, k * 1.5, b.h * p);
    else if (t.deco === 'lines') { const w = fs * 1.4 * p, y = b.y + b.h / 2 - k / 3; ctx.fillRect(b.x - gap - w, y, w, k * .7); ctx.fillRect(b.x + b.w + gap, y, w, k * .7); }
    else if (t.deco === 'mark') { ctx.globalAlpha *= .92; let left = m.lines.reduce((n, l) => n + l.w, 0) * p; for (const l of m.lines) { const w = Math.min(left, l.w); left -= l.w; if (w <= 0) break; const f = w / l.w, x = l.x - fs * .14, e = x + (l.w + fs * .28) * f; ctx.beginPath(); ctx.moveTo(x + fs * .05, l.y - fs * .5); ctx.lineTo(e, l.y - fs * .44); ctx.lineTo(e - fs * .07, l.y + fs * .5); ctx.lineTo(x, l.y + fs * .45); ctx.fill(); } }
    else { const x = b.x - gap * 1.4, y = b.y - gap * .6, w = b.w + gap * 2.8, h = b.h + gap * 1.2;
      if (t.deco === 'frame') { const n = 2 * (w + h); ctx.setLineDash([n * p, n]); ctx.strokeRect(x, y, w, h); }
      else { const q = Math.min(w, h) * .32 * p; ctx.beginPath(); for (const [X, Y, i, j] of [[x, y, 1, 1], [x + w, y, -1, 1], [x, y + h, 1, -1], [x + w, y + h, -1, -1]]) { ctx.moveTo(X + i * q, Y); ctx.lineTo(X, Y); ctx.lineTo(X, Y + j * q); } ctx.stroke(); } }
    ctx.restore();
  }

  function draw(ctx, t, W, H) {
    if (!(t.opacity > 0) || !(t.size > 0)) return null;
    const m = layout(ctx, t, W, H), { fs, box: b } = m, on = t.on >= 0 && !m.R ? t.on : -1, one = on >= 0 && t.hiMode === 'one';
    ctx.save(); ctx.translate(t.x * W, t.y * H); ctx.rotate(t.rot * Math.PI / 180); ctx.globalAlpha = Math.min(1, t.opacity / 100);
    ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.lineJoin = 'round';
    if (t.wipe != null) { const pad = fs * .8; ctx.beginPath(); ctx.rect(b.x - pad, b.y - pad, (b.w + pad * 2) * t.wipe, b.h + pad * 2); ctx.clip(); }
    if (t.bg && t.show !== 0 && !one) {
      const p = fs * .32, z = t.bgp ?? 1; ctx.fillStyle = rgba(t.bgColor, t.bg / 100); ctx.beginPath();
      if (t.bgLine && !m.R) for (const l of m.lines) { if (l.s.trim()) { const h = Math.max(m.lh, fs * 1.1) + fs * .06, w = l.w + p * 2; rect(ctx, l.x - p, l.y - h / 2, w * z, h, Math.min(w * z, h) / 2 * t.bgRound / 100); } }
      else { const w = b.w + p * 2, h = b.h + p; rect(ctx, b.x - p, b.y - p / 2, w * z, h, Math.min(w * z, h) / 2 * t.bgRound / 100); }
      ctx.fill();
    }
    if (t.deco) decorate(ctx, t, m);
    let ps = pieces(m, t); if (one) ps = Object.assign(ps.filter(p => p.wi === on), { units: 1 }); else if (on >= 0 && t.hiMode === 'reveal') ps = Object.assign(ps.filter(p => p.wi <= on), { units: ps.units });
    const mid = one && ps.length ? (ps[0].x + ps[ps.length - 1].x + ps[ps.length - 1].w) / 2 : 0, base = ctx.globalAlpha, slant = Math.tan((t.slant || 0) * Math.PI / 180);
    /* Chạy một lượt vẽ qua mọi mảnh, mỗi mảnh mang chuyển động riêng */
    const each = op => { for (const p of ps) {
      const u = t.unit?.f(p.ui, ps.units) || null, a = u?.a ?? 1; if (a <= 0) continue; ctx.save();
      if (one) ctx.translate(-mid, -p.y);
      if (u?.clip) { ctx.beginPath(); ctx.rect(b.x - fs, p.y - m.lh / 2, b.w + fs * 2, m.lh); ctx.clip(); }
      let x = p.x, y = p.y, ux = p.ux; if (m.R) { ctx.translate(p.g.cx, p.g.cy); ctx.rotate(p.g.th); x = -p.w / 2; y = ux = 0; }
      const k = (u?.s ?? 1) * (p.wi === on && t.hiPop ? 1.14 : 1);
      if (u || k !== 1) { const X = p.wi === on && t.hiPop && !u ? p.x + p.w / 2 : ux; ctx.translate(X + (u?.dx || 0) * fs, y + (u?.dy || 0) * fs); if (u?.r) ctx.rotate(u.r * Math.PI / 180); ctx.scale(k, k); ctx.translate(-X, -y); }
      if (slant) { ctx.translate(x, y); ctx.transform(1, 0, -slant, 1, 0, 0); ctx.translate(-x, -y); }
      ctx.globalAlpha = base * Math.min(1, a); const bl = (u?.blur || 0) + (t.blur || 0); if (bl > .005) ctx.filter = `blur(${(bl * fs).toFixed(2)}px)`;
      op(p, x, y); ctx.restore(); } };
    const fill = () => each((p, x, y) => ctx.fillText(p.s, x, y)), stroke = () => each((p, x, y) => ctx.strokeText(p.s, x, y));
    if (on >= 0 && t.hiBox) { ctx.fillStyle = t.hi; const q = ps.filter(p => p.wi === on); if (q.length) { const x0 = q[0].x, x1 = q[q.length - 1].x + q[q.length - 1].w; ctx.save(); if (one) ctx.translate(-mid, -q[0].y); ctx.beginPath(); rect(ctx, x0 - fs * .16, q[0].y - fs * .6, x1 - x0 + fs * .32, fs * 1.2, fs * .22); ctx.fill(); ctx.restore(); } }
    const sw = t.stroke / 100 * fs, sw2 = sw + (t.stroke2 || 0) / 100 * fs, out = t.stroke2 ? sw2 : sw, solid = !t.hollow;
    if (t.shadow) {
      ctx.save(); const o = t.shadow / 100 * fs * .16; ctx.shadowColor = t.shadowColor; ctx.shadowOffsetX = o; ctx.shadowOffsetY = o; ctx.shadowBlur = fs * .06;
      ctx.fillStyle = t.color; ctx.strokeStyle = t.stroke2 ? t.stroke2Color : t.strokeColor; ctx.lineWidth = out; if (out) stroke(); if (solid) fill(); ctx.restore();
    }
    if (t.glow) {
      ctx.save(); ctx.shadowColor = t.glowColor; ctx.fillStyle = ctx.strokeStyle = t.glowColor; ctx.lineWidth = sw || 1;
      for (const q of [1.1, .55, .22]) { ctx.shadowBlur = fs * q * t.glow / 100; solid ? fill() : stroke(); } ctx.restore();
    }
    if (t.depth) { // khối 3D: chồng nhiều lớp lệch dần
      const d = t.depth / 100 * fs * .28, n = Math.min(28, Math.max(2, Math.ceil(d / Math.max(1, fs * .012)))); ctx.save(); ctx.fillStyle = ctx.strokeStyle = t.depthColor; ctx.lineWidth = out;
      for (let i = n; i > 0; i--) { ctx.save(); ctx.translate(d * .62 * i / n, d * i / n); if (out) stroke(); if (solid) fill(); ctx.restore(); } ctx.restore();
    }
    if (t.stroke2) { ctx.lineWidth = sw2; ctx.strokeStyle = t.stroke2Color; stroke(); }
    if (sw) { ctx.lineWidth = sw; ctx.strokeStyle = t.strokeColor; stroke(); }
    if (t.glitch > 0) for (const [c, k] of [['#00eaff', -1], ['#ff0050', 1]]) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = ctx.strokeStyle = c; ctx.translate(k * t.glitch * fs * .12, k * t.glitch * fs * .03); solid ? fill() : stroke(); ctx.restore(); }
    if (solid) { const paint = y => { if (!t.grad) return t.color; const g = t.grad === 'h' && !m.R ? ctx.createLinearGradient(b.x, 0, b.x + b.w, 0) : ctx.createLinearGradient(0, y - fs * .42, 0, y + fs * .42); g.addColorStop(0, t.color); g.addColorStop(1, t.color2); return g; }, acc = t.acc || [];
      each((p, x, y) => { ctx.fillStyle = p.wi === on && on >= 0 && !t.hiBox ? t.hi : acc.includes(p.wi) && p.wi >= 0 ? t.accColor : paint(y); ctx.fillText(p.s, x, y); }); }
    ctx.restore(); return b;
  }
  function box(ctx, t, W, H) { ctx.save(); const b = layout(ctx, t, W, H).box; ctx.restore(); return b; }
  return { make, styles, plain, decos, words, load, draw, box, weight };
})();
