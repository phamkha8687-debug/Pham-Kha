/* Chỉnh màu kiểu bàn dựng phim: bánh xe màu, chỉnh riêng một màu hoặc một vùng, biểu đồ đo màu.
   pro = {w: {l, g, h, o: [đỏ, lục, lam, sáng]}, sec: {...}}. core.js gọi passes(), ba bảng màu gọi panel(). */
Studio.Grade = (() => {
  const WHEEL = `uniform vec3 lift_,gam_,gain_,off_;
  void main(){ vec3 c=clamp(src(vUv)+off_,0.,1.); c=c*(1.+gain_)+lift_*(1.-c); c=pow(max(c,0.),exp2(-gam_*1.6)); outColor=vec4(clamp(c,0.,1.),1.); }`;
  const SEC = `uniform vec3 pick_; uniform float tol_,soft_,hue_,sat_,lig_,temp_,show_,all_,win_,wx_,wy_,wz_,wa_,wr_,ws_,inv_;
  void main(){ vec3 c=src(vUv), o=toLab(c), k=toLab(pick_); float m=1.;
    if(all_<.5){ float a=length(o.yz), b=length(k.yz), d=b<.035?length(o.yz-k.yz)*2.+abs(o.x-k.x):length(o.yz/max(a,.02)-k.yz/b)*.2*smoothstep(0.,.05,a)+(1.-smoothstep(.01,.05,a))*.4+abs(a-b)*.35+abs(o.x-k.x)*.12; m=1.-smoothstep(tol_*.4,tol_*.4+.004+soft_*.16,d); }
    if(win_>.5){ vec2 p=(vUv-vec2(wx_,1.-wy_))*res/min(res.x,res.y); float s=sin(wr_),q=cos(wr_); p=mat2(q,s,-s,q)*p; p.y/=wa_; float w=1.-smoothstep(wz_*(1.-ws_),wz_*(1.+ws_*.6)+.002,length(p)); m*=inv_>.5?1.-w:w; }
    if(show_>.5){ outColor=vec4(mix(vec3(luma(c)*.25),c,m),1.); return; }
    float h=hue_*3.14159, s=sin(h), q=cos(h); vec3 n=vec3(o.x+lig_*.3*(1.-abs(2.*o.x-1.)*.5),mat2(q,s,-s,q)*o.yz*(1.+sat_)+vec2(.012,.05)*temp_); outColor=vec4(fromLab(mix(o,n,m)),1.); }`;
  const Z = () => ({ l: [0, 0, 0, 0], g: [0, 0, 0, 0], h: [0, 0, 0, 0], o: [0, 0, 0, 0] }), S0 = { on: false, all: false, c: '#c98a6a', tol: 14, soft: 15, hue: 0, sat: 0, lig: 0, temp: 0, show: false, win: false, x: .5, y: .5, size: 35, ar: 100, rot: 0, ws: 40, inv: false };
  const mix = (v, k) => [0, 1, 2].map(i => (v[i] + v[3]) * k), any = w => w && Object.values(w).some(v => v.some(q => Math.abs(q) > .001));
  function passes(p) {
    const out = []; for (const q of Array.isArray(p) ? p : [p]) { if (!q) continue; if (any(q.w)) out.push(['#wheel', WHEEL, { lift_: mix(q.w.l, .25), gam_: mix(q.w.g, .6), gain_: mix(q.w.h, .5), off_: mix(q.w.o, .2) }]);
      const s = q.sec; if (s?.on && (s.show || s.hue || s.sat || s.lig || s.temp)) out.push(['#sec', SEC, { pick_: [1, 3, 5].map(i => parseInt(s.c.slice(i, i + 2), 16) / 255), tol_: s.tol / 100, soft_: s.soft / 100, hue_: s.hue / 100, sat_: s.sat / 100, lig_: s.lig / 100, temp_: s.temp / 100, show_: +s.show, all_: +s.all, win_: +s.win, wx_: s.x, wy_: s.y, wz_: s.size / 100, wa_: s.ar / 100, wr_: s.rot * Math.PI / 180, ws_: s.ws / 100, inv_: +s.inv }]); } return out;
  }
  const active = p => passes(p).length > 0;

  /* ---------- Bảng điều khiển. get() trả về đối tượng giữ .pro; dropper(cb) để bấm lấy màu trên hình ---------- */
  function panel(p, get, dropper) {
    const { el, h2, hint, btn, slider, color, hooks } = Studio.UI, pro = () => get().pro ||= { w: Z(), sec: { ...S0 } }, W = () => (get().pro?.w || Z()), row = el('div', { className: 'wheels' });
    for (const [k, n] of [['l', 'Vùng tối'], ['g', 'Vùng giữa'], ['h', 'Vùng sáng'], ['o', 'Toàn hình']]) {
      const N = 180, c = el('canvas', { width: N, height: N }), x = c.getContext('2d'), R = N / 2 - 8, m = el('input', { type: 'range', min: -100, max: 100, value: W()[k][3] * 100, ariaLabel: n + ', độ sáng' });
      c.tabIndex = 0; c.ariaLabel = n + ', hướng màu'; const pos = () => { const [r, g, b] = W()[k]; return [(2 * r - g - b) / 3, (g - b) / Math.sqrt(3)]; }, put = (u, v) => { const l = Math.hypot(u, v), q = l > 1 ? 1 / l : 1; u *= q; v *= q; const o = pro().w[k]; o[0] = u; o[1] = -u / 2 + v * Math.sqrt(3) / 2; o[2] = -u / 2 - v * Math.sqrt(3) / 2; };
      const paint = () => { x.clearRect(0, 0, N, N); const g = x.createConicGradient(0, N / 2, N / 2); for (let i = 0; i <= 12; i++) g.addColorStop(i / 12, `hsl(${-i * 30 + 360} 75% 50%)`); x.fillStyle = g; x.beginPath(); x.arc(N / 2, N / 2, R, 0, 7); x.fill(); const d = x.createRadialGradient(N / 2, N / 2, R * .1, N / 2, N / 2, R); d.addColorStop(0, '#2a2a2dff'); d.addColorStop(.8, '#2a2a2dd0'); d.addColorStop(1, '#2a2a2d30'); x.fillStyle = d; x.fill(); const [u, v] = pos(), l = u, X = N / 2 + l * R, Y = N / 2 - v * R; x.strokeStyle = '#ffffff40'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(N / 2, N / 2); x.lineTo(X, Y); x.stroke(); x.fillStyle = '#fff'; x.strokeStyle = '#111'; x.lineWidth = 3; x.beginPath(); x.arc(X, Y, 10, 0, 7); x.fill(); x.stroke(); };
      let hold = null; c.onpointerdown = e => { hold = [e.clientX, e.clientY, ...pos()]; c.setPointerCapture(e.pointerId); }; c.onpointermove = e => { if (!hold) return; const r = c.getBoundingClientRect().width * .42; put(hold[2] + (e.clientX - hold[0]) / r * .7, hold[3] - (e.clientY - hold[1]) / r * .7); paint(); hooks.draw(); }; c.onpointerup = c.onpointercancel = () => { if (hold) { hold = null; hooks.commit(); } };
      c.ondblclick = () => { pro().w[k] = [0, 0, 0, 0]; m.value = 0; Studio.UI.track(m, 0); paint(); hooks.draw(); hooks.commit(); }; c.onkeydown = e => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; if (!d) return; e.preventDefault(); e.stopPropagation(); const [u, v] = pos(); put(u + d[0] * .04, v + d[1] * .04); paint(); hooks.draw(); hooks.commit(); };
      Studio.UI.track(m, 0); m.oninput = () => { Studio.UI.track(m, 0); pro().w[k][3] = +m.value / 100; hooks.draw(); }; m.onchange = () => hooks.commit(); m.ondblclick = () => { m.value = 0; m.oninput(); hooks.commit(); }; paint(); c.dataset.wheel = k; row.append(el('div', {}, el('span', { textContent: n }), c, m));
    }
    p.append(h2('Bánh xe màu'), row, hint('Kéo chấm trắng về phía màu muốn thêm, thanh dưới chỉnh sáng tối. Bấm đúp để về 0.'));
    const s = () => (get().pro?.sec || S0), tick = (t, k) => { const c = el('input', { type: 'checkbox', checked: !!s()[k] }); c.onchange = () => { pro().sec[k] = c.checked; hooks.commit(); hooks.panel(); hooks.draw(); }; return el('label', { className: 'check' }, c, t); }, sl = (n, k, min = -100, def = 0, o = {}) => slider(n, () => s()[k], v => pro().sec[k] = v, { min, def, ...o });
    p.append(h2('Chỉnh riêng một màu hoặc một vùng'), tick('Bật', 'on')); if (!s().on) return;
    if (!s().all) p.append(el('div', { className: 'row' }, color('Màu cần chỉnh', () => s().c, v => pro().sec.c = v), dropper ? btn('Lấy màu trên hình', () => dropper(v => { pro().sec.c = v; pro().sec.show = true; hooks.commit(); hooks.panel(); hooks.draw(); })) : ''), sl('Độ rộng màu', 'tol', 0, 14), sl('Mềm mép', 'soft', 0, 15)); p.append(tick('Mọi màu, chỉ theo vùng', 'all'), tick('Chỉ xem phần được chọn', 'show'), sl('Đổi sắc', 'hue'), sl('Độ đậm', 'sat'), sl('Độ sáng', 'lig'), sl('Ấm / lạnh', 'temp'), tick('Giới hạn trong một vùng bầu dục', 'win'));
    if (s().win) p.append(sl('Vị trí ngang', 'x', 0, .5, { max: 1, step: .01 }), sl('Vị trí dọc', 'y', 0, .5, { max: 1, step: .01 }), sl('Cỡ vùng', 'size', 5, 35, { max: 120 }), sl('Cao / rộng', 'ar', 20, 100, { max: 400 }), sl('Xoay vùng', 'rot', -90, 0, { max: 90 }), sl('Mềm vùng', 'ws', 0, 40), tick('Đảo: chỉnh phần bên ngoài', 'inv'));
  }

  /* ---------- Biểu đồ đo màu ---------- */
  const KINDS = [['song', 'Sóng sáng'], ['rgb', 'Sóng RGB'], ['vector', 'Vòng màu'], ['cot', 'Biểu đồ cột']];
  function scope(out, view, kind) {
    const w = 200, h = Math.max(2, Math.round(200 * view.height / view.width)), s = scope.s ||= document.createElement('canvas'); s.width = w; s.height = Math.min(h, 360); const y = s.getContext('2d', { willReadFrequently: true }); y.drawImage(view, 0, 0, s.width, s.height); const d = y.getImageData(0, 0, s.width, s.height).data, W = out.width, H = out.height, x = out.getContext('2d'), im = x.createImageData(W, H), q = im.data; for (let i = 3; i < q.length; i += 4) q[i] = 255;
    const dot = (X, Y, r, g, b) => { X |= 0; Y |= 0; if (X < 0 || Y < 0 || X >= W || Y >= H) return; const i = (Y * W + X) * 4; q[i] = Math.min(255, q[i] + r); q[i + 1] = Math.min(255, q[i + 1] + g); q[i + 2] = Math.min(255, q[i + 2] + b); };
    if (kind === 'cot') { const n = [0, 1, 2].map(() => new Float32Array(64)); for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) n[k][d[i + k] >> 2]++; const top = Math.max(1, ...n.map(a => [...a].sort((p, r) => r - p)[2])); for (let X = 0; X < W; X++) for (let k = 0; k < 3; k++) { const v = Math.min(1, n[k][Math.min(63, X / W * 64 | 0)] / top) * H * .95; for (let Y = H - v | 0; Y < H; Y++) dot(X, Y, k === 0 ? 170 : 12, k === 1 ? 170 : 12, k === 2 ? 190 : 12); } }
    else for (let i = 0, j = 0; i < d.length; i += 4, j++) { const X = j % w, r = d[i], g = d[i + 1], b = d[i + 2]; if (kind === 'song') { const l = r * .2126 + g * .7152 + b * .0722; dot(X / w * W, H - 1 - l / 255 * (H - 1), 26, 34, 28); } else if (kind === 'rgb') { const a = W / 3; dot(X / w * a, H - 1 - r / 255 * (H - 1), 60, 12, 10); dot(a + X / w * a, H - 1 - g / 255 * (H - 1), 10, 55, 14); dot(2 * a + X / w * a, H - 1 - b / 255 * (H - 1), 14, 26, 70); } else { const u = -.169 * r - .331 * g + .5 * b, v = .5 * r - .419 * g - .081 * b, k = H / 2 / 135; dot(W / 2 + u * k, H / 2 - v * k, 14 + r / 7, 14 + g / 7, 14 + b / 7); } }
    x.putImageData(im, 0, 0); x.strokeStyle = '#ffffff30'; x.lineWidth = 1; if (kind === 'vector') { x.beginPath(); x.arc(W / 2, H / 2, H / 2 - 3, 0, 7); x.stroke(); x.strokeStyle = '#f0b48c90'; x.beginPath(); x.moveTo(W / 2, H / 2); x.lineTo(W / 2 - H * .19, H / 2 - H * .3); x.stroke(); } else for (const k of [.25, .5, .75]) { x.beginPath(); x.moveTo(0, H * k); x.lineTo(W, H * k); x.stroke(); }
  }
  return { passes, active, panel, scope, KINDS };
})();
