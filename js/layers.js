/* Các lớp của trang Ảnh. Điểm ảnh nằm trong "kho" (buffer), mỗi lần tô hay sửa lưu lại một mảnh trước/sau nên hoàn tác được.
   Trạng thái lớp chỉ là JSON nhỏ: {id, kind, name, on, op, mode, buf, v, mask, mv, x, y, s, rot, flip, b, ...}
   kind: photo | image | paint (có điểm ảnh), fill (một màu hoặc chuyển màu), bg (nền làm từ ảnh gốc), adj (chỉnh màu những gì ở dưới). */
Studio.Layers = (() => {
  const { GL, Ai, Face } = Studio, B = new Map(); let n = 0, D = { width: 1, height: 1 }, cache = new Map(), flatCache = {};
  const MODES = [['source-over', 'Thường'], ['multiply', 'Nhân tối'], ['screen', 'Nhân sáng'], ['overlay', 'Phủ'], ['soft-light', 'Sáng mềm'], ['hard-light', 'Sáng gắt'], ['darken', 'Lấy tối'], ['lighten', 'Lấy sáng'], ['color-dodge', 'Cháy sáng'], ['color-burn', 'Cháy tối'], ['lighter', 'Cộng sáng'], ['difference', 'Hiệu số'], ['exclusion', 'Loại trừ'], ['hue', 'Sắc màu'], ['saturation', 'Độ đậm'], ['color', 'Màu'], ['luminosity', 'Độ sáng']];
  const cv = Ai.canvas, ctx = c => c.getContext('2d'), RASTER = { photo: 1, image: 1, paint: 1 }, raster = L => !!RASTER[L?.kind];

  /* ---------- Kho điểm ảnh ---------- */
  const LIMIT = (navigator.deviceMemory || 4) <= 4 || innerWidth < 820 ? 220e6 : 520e6;
  function make(c) { const id = 'b' + (++n); B.set(id, { id, c, chain: [], cur: 0, min: 0, tick: 0, mip: [] }); return id; }
  const get = id => B.get(id);
  /* Các bản thu nhỏ dần một nửa để vẽ xem trước nhanh mà vẫn mịn */
  function level(b, k) {
    let l = 0; while (k <= .5 && l < 8) { l++; k *= 2; } if (!l) return b.c;
    for (let i = 1; i <= l; i++) if (!b.mip[i]) { const p = b.mip[i - 1] || b.c, c = cv(p.width / 2, p.height / 2), x = ctx(c); x.imageSmoothingQuality = 'high'; x.drawImage(p, 0, 0, c.width, c.height); b.mip[i] = c; } return b.mip[l];
  }
  function touch(b, r) {
    b.tick++; for (let i = 1; i < b.mip.length; i++) { const p = b.mip[i - 1] || b.c, c = b.mip[i], x = ctx(c), fx = c.width / b.c.width, fy = c.height / b.c.height, X = Math.max(0, Math.floor(r[0] * fx) - 2), Y = Math.max(0, Math.floor(r[1] * fy) - 2), W = Math.min(c.width, Math.ceil((r[0] + r[2]) * fx) + 2) - X, H = Math.min(c.height, Math.ceil((r[1] + r[3]) * fy) + 2) - Y; if (W < 1 || H < 1) continue; const gx = p.width / c.width, gy = p.height / c.height; x.imageSmoothingQuality = 'high'; x.clearRect(X, Y, W, H); x.drawImage(p, X * gx, Y * gy, W * gx, H * gy, X, Y, W, H); }
  }
  const cut = (c, [x, y, w, h]) => { const o = cv(w, h); ctx(o).drawImage(c, -x, -y); return o; };
  const clip = (b, [x, y, w, h]) => { const X = Math.max(0, Math.floor(x)), Y = Math.max(0, Math.floor(y)), X1 = Math.min(b.c.width, Math.ceil(x + w)), Y1 = Math.min(b.c.height, Math.ceil(y + h)); return X1 > X && Y1 > Y ? [X, Y, X1 - X, Y1 - Y] : null; };
  /* Ghi nhớ một lần sửa: old là canvas trước khi sửa */
  function patch(b, r, old) { b.chain.length = b.cur; b.chain.push({ r, a: cut(old, r), z: cut(b.c, r) }); return ++b.cur; }
  /* Sửa thẳng một vùng rồi ghi nhớ luôn */
  function edit(b, r, fn) { r = clip(b, r); if (!r) return b.cur; const old = cut(b.c, r); fn(ctx(b.c), r); b.chain.length = b.cur; b.chain.push({ r, a: old, z: cut(b.c, r) }); touch(b, r); return ++b.cur; }
  function go(id, v) { const b = B.get(id); if (!b) return; v = Math.max(b.min, Math.min(v, b.chain.length)); while (b.cur !== v) { const f = b.cur < v, p = b.chain[f ? b.cur : b.cur - 1], x = ctx(b.c); x.clearRect(...p.r); x.drawImage(f ? p.z : p.a, p.r[0], p.r[1]); touch(b, p.r); b.cur += f ? 1 : -1; } }
  const sync = S => { for (const L of S.layers) { if (L.buf) go(L.buf, L.v); if (L.mask) go(L.mask, L.mv); } };
  /* Bỏ kho không còn dùng, bỏ bớt lịch sử cũ khi đầy. hist là danh sách JSON, trả về danh sách còn dùng được */
  function tidy(hist, others) {
    const all = [...hist, ...others].join('\n'); for (const id of [...B.keys()]) if (!all.includes(`"${id}"`)) B.delete(id);
    const cost = () => { let s = 0; for (const b of B.values()) for (const p of b.chain) if (p) s += p.r[2] * p.r[3] * 8; return s; }; let c = cost(), cutAny = false;
    while (c > LIMIT) { let big = null; for (const b of B.values()) { if (b.min >= b.cur - 1) continue; if (!big || b.chain.length - b.min > big.chain.length - big.min) big = b; } if (!big) break; c -= big.chain[big.min].r[2] * big.chain[big.min].r[3] * 8; big.chain[big.min] = null; big.min++; cutAny = true; }
    return cutAny ? hist.filter(j => JSON.parse(j).layers.every(L => (!L.buf || !B.has(L.buf) || L.v >= B.get(L.buf).min) && (!L.mask || !B.has(L.mask) || L.mv >= B.get(L.mask).min))) : hist;
  }
  function reset(doc) { B.clear(); cache.clear(); flatCache = {}; D = { width: doc.width, height: doc.height }; }

  /* ---------- Vị trí ---------- */
  /* Cỡ riêng của lớp và ma trận đổi toạ độ riêng sang toạ độ ảnh */
  const size = L => { const b = raster(L) && B.get(L.buf); return b ? [b.c.width, b.c.height] : [D.width, D.height]; };
  function matrix(L) { const m = new DOMMatrix(); if (!raster(L)) return m; const [w, h] = size(L), s = (L.b || 1) * L.s / 100; return m.translate(L.x * D.width, L.y * D.height).rotate(L.rot).scale(L.flip ? -s : s, s).translate(-w / 2, -h / 2); }
  const use = (x, m, k = 1) => x.setTransform(m.a * k, m.b * k, m.c * k, m.d * k, m.e * k, m.f * k);
  let uid = 0; const fresh = () => 'l' + Date.now().toString(36) + (++uid).toString(36);
  const NAMES = { photo: 'Ảnh gốc', image: 'Ảnh thêm', paint: 'Lớp vẽ', fill: 'Lớp màu', bg: 'Nền', adj: 'Chỉnh màu' };
  const layer = (kind, o = {}) => ({ id: fresh(), kind, name: NAMES[kind], on: true, op: 100, mode: 'source-over', ...(RASTER[kind] ? { x: .5, y: .5, s: 100, rot: 0, flip: false, b: 1, v: 0 } : {}), ...(kind === 'adj' ? { adjust: {}, hsl: {}, tone: { cs: '#1d4f91', cm: '#808080', ch: '#ffb066', ks: 0, km: 0, kh: 0 }, curve: {}, effects: [] } : {}), ...(kind === 'fill' ? { color: '#e5392b', color2: '#1d1d1f', grad: '' } : {}), ...o });
  /* Mặt nạ mới cho lớp L. src: canvas mặt nạ phủ cả ảnh (toạ độ ảnh), hoặc bỏ trống = giữ hết */
  function newMask(L, src, own) {
    const [w, h] = size(L), k = Math.min(1, 2400 / Math.max(w, h)), c = cv(w * k, h * k), x = ctx(c); x.imageSmoothingQuality = 'high';
    if (!src) { x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); } else if (own) x.drawImage(src, 0, 0, c.width, c.height); else { const m = matrix(L).inverse(); x.setTransform(c.width / w, 0, 0, c.height / h, 0, 0); x.transform(m.a, m.b, m.c, m.d, m.e, m.f); x.drawImage(src, 0, 0, D.width, D.height); }
    return make(c);
  }

  /* ---------- Dựng hình ---------- */
  const CUT = `
  uniform sampler2D img,mask; uniform float sof,shift,clean;
  void main(){ float a=texture(mask,vUv).a; float r=max(sof,abs(shift)*.6)*px*2.;
    if(r>.4){ float s=a,w=1.; for(int i=1;i<40;i++){ float q=sqrt(float(i)/40.),t=float(i)*2.39996; float g=1.-.6*q; s+=texture(mask,clamp(vUv+vec2(cos(t),sin(t))*q*r/res,0.,1.)).a*g; w+=g; } a=s/w; if(shift!=0.) a=clamp((a-.5+shift/40.)*(1.+abs(shift)*.12/(1.+sof*.2))+.5,0.,1.); }
    vec4 t=texture(img,vUv); vec3 c=t.rgb;
    if(clean>.5&&a>.01&&a<.985){ vec3 s=vec3(0.); float w=0.; for(int i=1;i<33;i++){ float q=sqrt(float(i)/33.),d=float(i)*2.39996; vec2 u=clamp(vUv+vec2(cos(d),sin(d))*q*px*9./res,0.,1.); float m=pow(texture(mask,u).a,8.); s+=texture(img,u).rgb*m; w+=m; } if(w>.3) c=mix(s/w,c,a*a); }
    a*=t.a; outColor=vec4(c*a,a); }`;
  const BLUR = `
  uniform sampler2D img; uniform float r_,bw_;
  void main(){ vec3 s=vec3(0.); float w=0.; float j=hash(vUv*res)*6.283; for(int i=0;i<90;i++){ float q=sqrt((float(i)+.5)/90.),t=float(i)*2.39996+j; vec3 c=texture(img,clamp(vUv+vec2(cos(t),sin(t))*q*r_*px/res,0.,1.)).rgb; float g=1.+pow(luma(c),6.)*5.; s+=c*g; w+=g; } vec3 c=s/w; c=mix(c,vec3(luma(c)),bw_); outColor=vec4(c,1.); }`;
  const copy = (src, w = src.width, h = src.height) => { const c = cv(w, h); ctx(c).drawImage(src, 0, 0, c.width, c.height); return c; };
  /* Lấp chỗ trong suốt bằng màu xung quanh loang vào (mờ dần), để phần nền sau người không bị quầng */
  function spread(c) { const l = [c], over = (x, s, w, h, n) => { x.imageSmoothingQuality = 'high'; for (let i = 0; i < n; i++) x.drawImage(s, 0, 0, w, h); }; while (Math.max(l[l.length - 1].width, l[l.length - 1].height) > 2) { const p = l[l.length - 1], q = cv(p.width / 2, p.height / 2); over(ctx(q), p, q.width, q.height, l.length > 1 ? 2 : 1); l.push(q); } const o = cv(c.width, c.height), x = ctx(o); for (let i = l.length - 1; i >= 0; i--) over(x, l[i], c.width, c.height, i === l.length - 1 ? 12 : i ? 2 : 1); return o; }
  const live = (L, k) => { const b = B.get(L.buf), m = B.get(L.mask); return [k, b && b.tick, m && m.tick]; };
  const strip = ({ id, name, on, op, mode, ...o }) => o;
  function own(L, S, k) { // điểm ảnh của lớp, đã chỉnh mặt nếu là ảnh gốc
    const b = B.get(L.buf), src = level(b, k * (L.b || 1) * L.s / 100); if (L.kind !== 'photo' || !S.face || !S.pts?.length) return src;
    const key = JSON.stringify([src.width, b.tick, S.face, S.pts.length]); let q = cache.get('face'); if (q?.key !== key) cache.set('face', q = { key, c: Face.apply(src, S.pts, S.face) }); return q.c;
  }
  function maskAt(L, k) { const m = B.get(L.mask), W = Math.round(D.width * k), H = Math.round(D.height * k), c = cv(W, H), x = ctx(c), [w, h] = size(L); x.imageSmoothingQuality = 'high'; use(x, matrix(L), k); x.drawImage(level(m, k * w / m.c.width * (L.b || 1) * (L.s ?? 100) / 100), 0, 0, w, h); return c; }
  function masked(c, L, k) { if (!L.mask || L.moff) return c; const e = L.edge || {}, o = GL.run('#cut', CUT, c.width, c.height, { img: c, mask: maskAt(L, k) }, { sof: e.soft || 0, shift: e.shift || 0, clean: raster(L) ? 1 : 0 }); return copy(o); }
  function styled(c, L) {
    const q = L.st; if (!q || !(q.stroke || q.shadow || q.glow)) return c; const o = cv(c.width, c.height), x = ctx(o), u = Math.min(c.width, c.height) / 1000, tint = col => { const t = copy(c), y = ctx(t); y.globalCompositeOperation = 'source-in'; y.fillStyle = col; y.fillRect(0, 0, t.width, t.height); return t; };
    let body = c; if (q.stroke) { body = cv(c.width, c.height); const y = ctx(body), t = tint(q.strokeColor || '#ffffff'), r = q.stroke * u * .5; for (const f of [1, .5]) for (let i = 0; i < 28; i++) y.drawImage(t, Math.cos(i * .2244) * r * f, Math.sin(i * .2244) * r * f); y.drawImage(c, 0, 0); }
    if (q.glow) { x.shadowColor = q.glowColor || '#ffe08a'; x.shadowBlur = q.glow * u * 1.6; for (let i = 0; i < 3; i++) x.drawImage(body, 0, 0); } if (q.shadow) { x.shadowColor = '#000000' + Math.round(110 + q.shadow * 1.2).toString(16); x.shadowBlur = q.shadow * u * .9; x.shadowOffsetX = x.shadowOffsetY = q.shadow * u * .3; x.drawImage(body, 0, 0); } x.shadowColor = 'transparent'; x.drawImage(body, 0, 0); return o;
  }
  function content(L, S, k) {
    const ref = L.kind === 'bg' && S.layers.find(q => q.id === L.of), key = JSON.stringify([strip(L), live(L, k), L.kind === 'photo' && [S.face, S.pts?.length], ref && [strip(ref), live(ref, k), S.face], D.width]), hit = cache.get(L.id); if (hit?.key === key) return hit.c;
    const W = Math.round(D.width * k), H = Math.round(D.height * k); let c = cv(W, H); const x = ctx(c); x.imageSmoothingQuality = 'high';
    if (raster(L)) { const [w, h] = size(L); use(x, matrix(L), k); x.drawImage(own(L, S, k), 0, 0, w, h); }
    else if (L.kind === 'fill') { if (L.grad) { const g = L.grad === 'r' ? x.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.hypot(W, H) / 2) : L.grad === 'h' ? x.createLinearGradient(0, 0, W, 0) : L.grad === 'd' ? x.createLinearGradient(0, 0, W, H) : x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, L.color); g.addColorStop(1, L.color2); x.fillStyle = g; } else x.fillStyle = L.color; x.fillRect(0, 0, W, H); }
    else if (L.kind === 'bg' && ref) { const src = own(ref, S, k), [w, h] = size(ref), a = cv(W, H), y = ctx(a); use(y, matrix(ref), k); y.drawImage(src, 0, 0, w, h); let full = a; if (ref.mask && L.blur) { const t = 700 / Math.max(W, H), h2 = copy(a, W * t, H * t), z = ctx(h2); z.globalCompositeOperation = 'destination-out'; const mk = maskAt(ref, k); for (let i = 0; i < 3; i++) z.drawImage(mk, i % 2 ? -2 : 2, i - 1, h2.width, h2.height); full = cv(W, H); const f = ctx(full); f.imageSmoothingQuality = 'high'; f.drawImage(spread(h2), 0, 0, W, H); const keep = copy(a), g = ctx(keep); g.globalCompositeOperation = 'destination-out'; g.drawImage(mk, 0, 0); f.drawImage(keep, 0, 0); } c = L.blur || L.bw ? copy(GL.run('#nen', BLUR, W, H, { img: full }, { r_: (L.blur || 0) * .55, bw_: (L.bw || 0) / 100 })) : full; }
    c = styled(masked(c, L, k), L); cache.set(L.id, { key, c }); return c;
  }
  const work = L => { const adjust = {}; for (const k in L.adjust) adjust[k] = L.adjust[k] / 100; return { adjust, hsl: L.hsl, tone: L.tone, curve: L.curve, effects: L.effects || [] }; };
  /* Lớp chỉ có ảnh gốc nguyên vẹn thì không cần ghép gì */
  const plain = S => { const l = S.layers.filter(L => L.on); return l.length === 1 && l[0].kind === 'photo' && l[0].op === 100 && !l[0].mask && !l[0].st && l[0].s === 100 && !l[0].rot && !l[0].flip && l[0].x === .5 && l[0].y === .5 && !(S.face && S.pts?.length) ? l[0] : null; };
  /* Ghép mọi lớp đang bật, thu theo tỉ lệ k của ảnh */
  function flat(S, k) {
    const one = plain(S); if (one) return k > .5 ? B.get(one.buf).c : level(B.get(one.buf), k); const on = S.layers.filter(L => L.on), key = JSON.stringify([k, S.layers.map(L => [L, live(L, 0)]), S.face, S.pts?.length]); if (flatCache.key === key) return flatCache.c;
    const W = Math.round(D.width * k), H = Math.round(D.height * k); let c = cv(W, H), x = ctx(c);
    for (const L of on) {
      if (!L.op) continue; let q; if (L.kind === 'adj') { const t = copy(GL.render(c, work(L), 0)); ctx(t).globalCompositeOperation = 'destination-in'; ctx(t).drawImage(c, 0, 0); q = masked(t, L, k); } else q = content(L, S, k);
      x.globalAlpha = L.op / 100; x.globalCompositeOperation = L.kind === 'adj' && L.mode === 'source-over' ? 'source-atop' : L.mode; x.drawImage(q, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
    }
    for (const id of [...cache.keys()]) if (id !== 'face' && !S.layers.some(L => L.id === id)) cache.delete(id); flatCache = { key, c }; return c;
  }
  const alphaOf = c => { const s = cv(48, 48), x = s.getContext('2d', { willReadFrequently: true }); x.drawImage(c, 0, 0, 48, 48); const d = x.getImageData(0, 0, 48, 48).data; for (let i = 3; i < d.length; i += 4) if (d[i] < 250) return true; return false; };
  const forget = () => { cache.clear(); flatCache = {}; };
  return { MODES, make, get, touch, patch, edit, clip, cut, copy, sync, tidy, reset, size, matrix, use, layer, newMask, maskAt, raster, flat, plain, spread, alphaOf, forget, level, get doc() { return D; } };
})();
