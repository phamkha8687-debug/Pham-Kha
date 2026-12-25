/* Chuyển cảnh và chuyển động chữ */
Studio.transitions = [];
Studio.transition = d => Studio.transitions.push(d);
Studio.findTransition = id => Studio.transitions.find(t => t.id === id);
(() => {
  const ease = p => p < .5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2, T = Studio.transition;
  const at = (x, img, W, H, { dx = 0, dy = 0, s = 1, r = 0, a = 1 } = {}) => { x.save(); x.globalAlpha = Math.max(0, Math.min(1, a)); x.translate(W / 2 + dx * W, H / 2 + dy * H); x.rotate(r); x.scale(s, s); x.drawImage(img, -W / 2, -H / 2, W, H); x.restore(); };
  const fill = (x, W, H, c, a) => { x.save(); x.globalAlpha = Math.max(0, a); x.fillStyle = c; x.fillRect(0, 0, W, H); x.restore(); };
  /* draw(x, A, B, p, W, H): A cảnh cũ, B cảnh mới, p từ 0 đến 1. sfx: tiếng đi kèm. fx(p): hiệu ứng phủ thêm. */
  T({ id: 'none', name: 'Cắt thẳng' });
  T({ id: 'fade', name: 'Mờ chồng', d: .6, draw(x, A, B, p, W, H) { at(x, A, W, H); at(x, B, W, H, { a: p }); } });
  T({ id: 'black', name: 'Qua đen', d: .8, draw(x, A, B, p, W, H) { at(x, p < .5 ? A : B, W, H); fill(x, W, H, '#000', 1 - Math.abs(2 * p - 1)); } });
  T({ id: 'flash', name: 'Chớp trắng', d: .35, sfx: 'click', draw(x, A, B, p, W, H) { at(x, p < .4 ? A : B, W, H); fill(x, W, H, '#fff', p < .4 ? p / .4 : (1 - p) / .6); } });
  T({ id: 'slide', name: 'Trượt ngang', d: .45, sfx: 'swish', draw(x, A, B, p, W, H) { p = ease(p); at(x, A, W, H, { dx: -p }); at(x, B, W, H, { dx: 1 - p }); } });
  T({ id: 'slideup', name: 'Trượt lên', d: .45, sfx: 'swish', draw(x, A, B, p, W, H) { p = ease(p); at(x, A, W, H, { dy: -p }); at(x, B, W, H, { dy: 1 - p }); } });
  const whip = (ax, ay) => (x, A, B, p, W, H) => { const e = ease(p), v = Math.sin(p * Math.PI) * .16; for (let i = 0; i < 9; i++) { const o = (i / 8 - .5) * v, a = 1 / (i + 1); at(x, A, W, H, { dx: ax * (-e + o), dy: ay * (-e + o), a }); at(x, B, W, H, { dx: ax * (1 - e + o), dy: ay * (1 - e + o), a }); } };
  T({ id: 'whip', name: 'Quất máy', d: .4, sfx: 'whoosh', draw: whip(1, 0) });
  T({ id: 'whipup', name: 'Quất lên', d: .4, sfx: 'whoosh', draw: whip(0, 1) });
  T({ id: 'slideright', name: 'Trượt sang phải', d: .45, sfx: 'swish', draw(x, A, B, p, W, H) { p = ease(p); at(x, A, W, H, { dx: p }); at(x, B, W, H, { dx: p - 1 }); } });
  T({ id: 'slidedown', name: 'Trượt xuống', d: .45, sfx: 'swish', draw(x, A, B, p, W, H) { p = ease(p); at(x, A, W, H, { dy: p }); at(x, B, W, H, { dy: p - 1 }); } });
  T({ id: 'whipright', name: 'Quất ngược', d: .4, sfx: 'whoosh', draw: whip(-1, 0) });
  T({ id: 'whipdown', name: 'Quất xuống', d: .4, sfx: 'whoosh', draw: whip(0, -1) });
  T({ id: 'zoom', name: 'Phóng tới', d: .45, sfx: 'whoosh', draw(x, A, B, p, W, H) { const e = ease(p); if (p < .5) for (let i = 0; i < 6; i++) at(x, A, W, H, { s: 1 + e * 2 * (1 + i * .07), a: 1 / (i + 1) }); else for (let i = 0; i < 6; i++) at(x, B, W, H, { s: 1 + (1 - e) * .8 * (1 + i * .07), a: 1 / (i + 1) }); } });
  T({ id: 'spin', name: 'Xoay', d: .5, sfx: 'whoosh', draw(x, A, B, p, W, H) { const e = ease(p), k = 1 + Math.sin(p * Math.PI) * 1.1; for (let i = 0; i < 6; i++) { const o = i * .035 * Math.sin(p * Math.PI); at(x, p < .5 ? A : B, W, H, { r: (p < .5 ? e : e - 1) * Math.PI + o, s: k, a: 1 / (i + 1) }); } } });
  T({ id: 'wipe', name: 'Quét', d: .5, sfx: 'swish', draw(x, A, B, p, W, H) { at(x, A, W, H); const e = ease(p) * (W + H * .3); x.save(); x.beginPath(); x.moveTo(0, 0); x.lineTo(e, 0); x.lineTo(e - H * .3, H); x.lineTo(0, H); x.clip(); at(x, B, W, H); x.restore(); } });
  T({ id: 'wipeleft', name: 'Quét ngược', d: .5, sfx: 'swish', draw(x, A, B, p, W, H) { at(x, A, W, H); const e = W - ease(p) * (W + H * .3); x.save(); x.beginPath(); x.moveTo(W, 0); x.lineTo(e + H * .3, 0); x.lineTo(e, H); x.lineTo(W, H); x.clip(); at(x, B, W, H); x.restore(); } });
  T({ id: 'circle', name: 'Mở tròn', d: .55, sfx: 'pop', draw(x, A, B, p, W, H) { at(x, A, W, H); x.save(); x.beginPath(); x.arc(W / 2, H / 2, ease(p) * Math.hypot(W, H) / 2, 0, 7); x.clip(); at(x, B, W, H); x.restore(); } });
  T({ id: 'glitch', name: 'Nhiễu sóng', d: .4, sfx: 'glitch', draw(x, A, B, p, W, H) { at(x, (p * 7 | 0) % 2 ^ p > .5 ? B : A, W, H); }, fx: p => [{ id: 'glitch', params: { amount: Math.sin(p * Math.PI), seed: 7 } }, { id: 'rgbsplit', params: { amount: 18 * Math.sin(p * Math.PI), angle: 0, edge: 0 } }] });
  T({ id: 'burn', name: 'Cháy phim', d: .7, draw(x, A, B, p, W, H) { at(x, A, W, H); at(x, B, W, H, { a: (p - .3) / .4 }); x.save(); x.globalCompositeOperation = 'lighter'; const k = Math.sin(p * Math.PI), g = x.createRadialGradient(W * (1.2 - 1.4 * p), H * .4, 0, W * (1.2 - 1.4 * p), H * .4, Math.max(W, H) * .8); g.addColorStop(0, `rgba(255,190,90,${k})`); g.addColorStop(.5, `rgba(255,80,20,${k * .7})`); g.addColorStop(1, 'rgba(120,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, W, H); x.restore(); } });

  const back = p => 1 + 2.2 * (p - 1) ** 3 + 1.2 * (p - 1) ** 2, out = p => 1 - (1 - p) ** 3;
  const A = {
    none: () => ({}), fade: p => ({ a: p }), pop: p => ({ a: p * 3, s: Math.max(.01, back(p)) }), zoom: p => ({ a: p, s: 1.6 - .6 * out(p) }),
    up: p => ({ a: p, dy: .07 * (1 - out(p)) }), down: p => ({ a: p, dy: -.07 * (1 - out(p)) }), left: p => ({ a: p, dx: -.25 * (1 - out(p)) }), spin: p => ({ a: p * 2, s: .3 + .7 * out(p), r: -90 * (1 - out(p)) }), type: p => ({ show: p }) };
  Studio.Motion = {
    ins: [['none', 'Không'], ['fade', 'Hiện dần'], ['pop', 'Bật ra'], ['up', 'Trồi lên'], ['down', 'Rơi xuống'], ['left', 'Lướt vào'], ['zoom', 'Thu vào'], ['spin', 'Xoay vào'], ['type', 'Gõ chữ']],
    outs: [['none', 'Không'], ['fade', 'Mờ dần'], ['pop', 'Thu nhỏ'], ['up', 'Trôi đi'], ['zoom', 'Phóng to']],
    loops: [['none', 'Đứng yên'], ['float', 'Bồng bềnh'], ['beat', 'Đập nhịp'], ['shake', 'Rung'], ['wave', 'Lắc lư']],
    /* Trả về bản sao của chữ tại thời điểm local (giây từ lúc chữ hiện), len là thời lượng */
    text(t, local, len) {
      const d = Math.min(t.ain === 'type' ? Math.min(1.8, .06 * t.text.length + .2) : .45, len / 2), o = { ...t }; let m = {};
      if (local < d) m = A[t.ain]?.(Math.max(0, local / d)) || {}; else if (len - local < d) m = A[t.aout]?.(Math.max(0, (len - local) / d)) || {};
      let dy = m.dy || 0, r = m.r || 0, s = m.s ?? 1; const k = local * Math.PI * 2;
      if (t.loop === 'float') dy += Math.sin(k * .5) * .008; else if (t.loop === 'beat') s *= 1 + .07 * Math.exp(-5 * (local * 2 % 1)); else if (t.loop === 'shake') r += Math.sin(k * 9) * 1.6; else if (t.loop === 'wave') r += Math.sin(k * .7) * 4;
      o.x += m.dx || 0; o.y += dy; o.rot += r; o.size *= s; o.opacity *= Math.max(0, Math.min(1, m.a ?? 1)); if (m.show != null) o.show = m.show;
      if (t.hi && t.times?.length) { let i = t.times.length - 1; while (i > 0 && t.times[i] > local) i--; const n = t.text.split(/\s+/).filter(Boolean).length; o.on = n === t.times.length ? i : Math.min(n - 1, i * n / t.times.length | 0); } // chữ đã sửa thì chia đều
      return o;
    },
  };
})();
