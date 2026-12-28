/* Tách người trong video: xem trước từng đoạn, cất mặt nạ nhỏ, lúc dựng hình thì kéo mặt nạ về đúng mép thật.
   Mặt nạ: byte xen kẽ [người, da], lưới cạnh dài 256, 10 hình mỗi giây. Ảnh thì chỉ có một mặt nạ. */
Studio.Cut = (() => {
  const { GL, Ai, Face } = Studio, FPS = 10, data = new Map(), clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  /* Đọc các khung hình nhỏ của clip m từ giây a tới b */
  async function* frames(m, a, b, fps, long) {
    const k = Math.min(1, long / Math.max(m.w, m.h)), w = Math.round(m.w * k), h = Math.round(m.h * k), times = []; for (let i = Math.floor(a * fps); i <= Math.ceil(b * fps); i++) times.push(clamp(i / fps + .002, 0, Math.max(0, m.dur - .02)));
    let it = null; try { const v = await Studio.Media.open(m.file).getPrimaryVideoTrack(); if (v && await v.canDecode()) { const first = await v.getFirstTimestamp?.() || 0; it = new Mediabunny.CanvasSink(v, { width: w, height: h, fit: 'fill', poolSize: 2 }).canvasesAtTimestamps(times.map(t => Math.max(t, first))); } } catch { it = null; }
    if (it) { let i = 0, last = null; for await (const r of it) { last = r?.canvas || last; if (last) yield [last, times[i], (i + 1) / times.length]; i++; } return; }
    const v = document.createElement('video'), c = Ai.canvas(w, h), x = c.getContext('2d'); v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = m.url; await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = () => no(new Error('Không đọc được clip này.')); v.load(); });
    try { for (let i = 0; i < times.length; i++) { await new Promise(r => { const z = setTimeout(r, 4000); v.onseeked = () => { clearTimeout(z); r(); }; v.currentTime = times[i] + .001; }); x.drawImage(v, 0, 0, w, h); yield [c, times[i], (i + 1) / times.length]; } } finally { v.removeAttribute('src'); v.load(); }
  }
  const grid = m => { const k = 256 / Math.max(m.w, m.h); return [Math.max(2, Math.round(m.w * k)), Math.max(2, Math.round(m.h * k))]; };
  const has = (m, a, b) => { const d = data.get(m.id); if (!d) return false; if (!d.fps) return true; for (let i = Math.ceil(a * FPS) + 1; i < b * FPS - 1; i++) if (!d.at.has(i)) return false; return true; };
  async function analyse(m, a, b, say = () => {}, stop = () => false) {
    if (m.kind === 'photo') { say(.2); const s = await Ai.subject(m.img, { max: 512 }), p = await Ai.part(m.img, 'da', { max: 512 }).catch(() => null); if (!s) throw new Error('Không thấy người hoặc vật nổi bật trong ảnh.'); const o = new Uint8Array(s.w * s.h * 2); for (let i = 0; i < s.a.length; i++) { o[i * 2] = s.a[i]; o[i * 2 + 1] = p ? p.a[i] : 0; } data.set(m.id, { w: s.w, h: s.h, fps: 0, at: new Map([[0, o]]) }); return true; }
    const [w, h] = grid(m), d = data.get(m.id) || { w, h, fps: FPS, at: new Map() }; let roi = null, n = 0, prev = null, seen = 0; await Studio.Ort.model('nguoi');
    for await (const [c, t, p] of frames(m, a, b, FPS, 640)) {
      if (stop()) break; const i = Math.round(t * FPS); if (n++ % 15 === 0) roi = null; let r = roi || [0, 0, c.width, c.height], s = await Ai.segment(c, r); const body = s => { const f = new Float32Array(65536); for (let i = 0; i < 65536; i++) f[i] = 1 - s.f[i * 6]; return f; }; let f = body(s), q = Ai.bounds(f, 256, r, .12);
      if (!roi && q && q[2] * q[3] < c.width * c.height * .6) { r = q; s = await Ai.segment(c, r); f = body(s); q = Ai.bounds(f, 256, r, .12) || q; } roi = q; if (q) seen++;
      const o = new Uint8Array(w * h * 2), X = r[0] / c.width * w, Y = r[1] / c.height * h, W = r[2] / c.width * w, H = r[3] / c.height * h; if (q) for (let y = Math.max(0, Math.floor(Y)); y < Math.min(h, Y + H); y++) for (let x = Math.max(0, Math.floor(X)); x < Math.min(w, X + W); x++) { const u = clamp((x + .5 - X) / W * 256 - .5, 0, 254.99), v = clamp((y + .5 - Y) / H * 256 - .5, 0, 254.99), e = u | 0, g = v | 0, j = u - e, z = v - g, B = z => (z(g * 256 + e) * (1 - j) + z(g * 256 + e + 1) * j), at = z => B(z) * (1 - (v - g)) + B(i => z(i + 256)) * (v - g), k = (y * w + x) * 2; o[k] = clamp((at(i => f[i]) - .2) / .6, 0, 1) * 255; o[k + 1] = clamp(at(i => s.f[i * 6 + 2] + s.f[i * 6 + 3]), 0, 1) * 255; }
      if (prev) for (let k = 0; k < o.length; k++) o[k] = o[k] * .75 + prev[k] * .25; prev = o; d.at.set(i, o); data.set(m.id, d); say(p); await new Promise(r => setTimeout(r));
    }
    if (!seen && !stop()) throw new Error('Không thấy người trong đoạn này.'); return !stop();
  }
  /* Không có người thì lấy vật nổi bật nhất. Cất riêng ở khoá "<id>#vat", chỉ dùng cho chuyển cảnh và hiệu ứng quanh chủ thể */
  const vat = m => m.id + '#vat';
  async function thing(m, a, b) {
    const at = []; for await (const [c, t] of frames(m, a, b, 1 / Math.max(.45, b - a), 480)) { const s = await Ai.subject(c, { max: 256 }).catch(() => null); if (s) { let n = 0; for (const v of s.a) if (v > 127) n++; n /= s.a.length; if (n > .012 && n < .62) { const o = new Uint8Array(s.a.length * 2); for (let i = 0; i < s.a.length; i++) o[i * 2] = s.a[i]; at.push([t, o, s.w, s.h]); } } if (at.length > 1) break; }
    if (!at.length) throw new Error('Không thấy vật nào nổi bật.'); const [, , w, h] = at[0], d = data.get(vat(m)) || { w, h, fps: FPS, at: new Map() }; for (let i = Math.floor(a * FPS); i <= Math.ceil(b * FPS); i++) { const q = [...at].sort((x, y) => Math.abs(x[0] * FPS - i) - Math.abs(y[0] * FPS - i))[0]; d.at.set(i, q[1]); } data.set(vat(m), d);
  }
  /* Mặt nạ người trong đoạn chiếm bao nhiêu phần khung hình (lấy lúc lớn nhất) */
  const area = (m, a, b) => { const d = data.get(m.id); let top = 0; if (d) for (const [i, o] of d.at) if (!d.fps || i >= a * FPS - 1 && i <= b * FPS + 1) { let n = 0; for (let k = 0; k < o.length; k += 2) if (o[k] > 127) n++; top = Math.max(top, n / (o.length / 2)); } return top; };
  /* Đoạn này đã xem rồi mà không có gì để tách */
  const blank = (m, a, b) => { const d = data.get(m.id); if (d?.fps) { d.none ||= new Set(); for (let i = Math.floor(a * FPS) - 1; i <= Math.ceil(b * FPS) + 1; i++) d.none.add(i); } };
  const ready = (m, a, b) => [m.id, vat(m)].some(id => { const d = data.get(id); return d && (!d.fps || [a, (a + b) / 2, b].every(t => [0, 1, -1].some(k => d.at.has(Math.round(t * FPS) + k)))); }), who = (m, t) => { const d = data.get(vat(m)), i = Math.round(t * FPS); if (d && [0, -1, 1].some(k => d.at.has(i + k))) return find({ id: vat(m) }, t); return data.get(m.id)?.none?.has(i) ? null : find(m, t); };
  function find(m, t) { const d = data.get(m.id); if (!d) return null; if (!d.fps) { const o = d.at.get(0); return [d, o, o, 0]; } const p = t * d.fps, i = Math.floor(p), near = i => { for (let k = 0; k < 7; k++) { const q = d.at.get(i - k) || d.at.get(i + k); if (q) return q; } return null; }, a = near(i), b = near(i + 1); return a && b ? [d, a, b, p - i] : null; }

  const CODE = `
  uniform sampler2D img,ma,mb,pic; uniform vec2 gs_,ps_; uniform float f_,mode_,blur_,bw_,dim_,line_,skin_,soft_; uniform vec3 col_,lc_;
  float M(vec2 u){ return mix(texture(ma,u).r,texture(mb,u).r,f_); } ${Face.SKIN}
  float edge(vec2 uv){ vec3 c=texture(img,uv).rgb; float s=0.,w=0.; for(int y=-2;y<=2;y++) for(int x=-2;x<=2;x++){ vec2 u=uv+vec2(x,y)/gs_*.75; vec3 d=texture(img,clamp(u,0.,1.)).rgb-c; float g=exp(-dot(d,d)*55.-float(x*x+y*y)*.2); s+=M(clamp(u,0.,1.))*g; w+=g; } return smoothstep(.32-soft_*.3,.68+soft_*.3,s/w); }
  void main(){ vec2 uv=vUv; vec4 t=texture(img,uv); vec3 c=t.rgb; float u=min(res.x,res.y);
    if(skin_>0.){ float m=mix(texture(ma,uv).g,texture(mb,uv).g,f_); if(m>.02){ vec3 s=soft(img,uv,u*.022,16.), n=soft(img,uv,u*.005,16.); vec3 q=s+(c-n)*.4; q=1.-(1.-q)*(1.-q*.1); c=mix(c,q,m*skin_*(1.-smoothstep(.16,.4,abs(luma(c)-luma(s))))); } }
    if(mode_<0.){ outColor=vec4(c*t.a,t.a); return; }
    float a=edge(uv); vec3 b=texture(img,uv).rgb;
    if(mode_<.5){ if(blur_>0.){ vec3 s=vec3(0.); float w=0., j=hash(uv*res)*6.283; for(int i=0;i<64;i++){ float q=sqrt((float(i)+.5)/64.),an=float(i)*2.39996+j; vec2 v=clamp(uv+vec2(cos(an),sin(an))*q*blur_*u*.06/res,0.,1.); vec3 k=texture(img,v).rgb; float g=(pow(1.-M(v),3.)+.0005)*(1.+pow(luma(k),6.)*4.); s+=k*g; w+=g; } b=s/w; } b=mix(b,vec3(luma(b)),bw_)*(1.-dim_); }
    else if(mode_<1.5) b=col_; else if(mode_<2.5) b=texture(pic,(uv-.5)*ps_+.5).rgb;
    if(mode_>.5&&a>.01&&a<.99){ vec3 s=vec3(0.); float w=0.; for(int i=1;i<20;i++){ float q=sqrt(float(i)/20.),an=float(i)*2.39996; vec2 v=clamp(uv+vec2(cos(an),sin(an))*q*u*.012/res,0.,1.); float g=pow(M(v),6.); s+=texture(img,v).rgb*g; w+=g; } if(w>.3) c=mix(s/w,c,a*a); }
    float al=mode_>2.5?a:1.; if(line_>0.){ float d=0.; for(int i=0;i<24;i++){ float an=float(i)*.2618; d=max(d,M(clamp(uv+vec2(cos(an),sin(an))*line_*u*.03/res,0.,1.))); d=max(d,M(clamp(uv+vec2(cos(an),sin(an))*line_*u*.015/res,0.,1.))); } d=smoothstep(.42,.58,d); b=mix(b,lc_,d); al=max(al,d); }
    if(mode_>2.5){ vec3 o=line_>0.?mix(lc_,c,a):c; outColor=vec4(o*al,al); return; } outColor=vec4(mix(b,c,a),1.); }`;
  const MODE = { nen: 0, mau: 1, anh: 2, trong: 3 }, pads = {}, dot = Ai.canvas(2, 2);
  /* Xử lý hình của một clip trước khi đặt vào khung. f = [hình, rộng, cao]; c.cut = {mode, blur, bw, dim, color, pic, line, lineColor, soft}, c.skin 0..100 */
  function apply(f, c, m, t, media, key, W, H, only) {
    const q = only ? { mode: 'trong' } : c.cut; if (!f?.[0] || !m || !(q || c.skin)) return f; const s = only ? who(m, t) : find(m, t); if (!s) return only ? null : f;
    const [img, iw, ih] = f, k = Math.min(1, Math.max(W / iw, H / ih) * 1.2), w = Math.max(2, Math.round(iw * k)), h = Math.max(2, Math.round(ih * k)), P = n => { const c = pads[n] ||= Ai.canvas(w, h); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } return c; }, src = P(key + '0'), x = src.getContext('2d'); x.clearRect(0, 0, w, h); x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, w, h);
    const [d, a, b, mix] = s, pm = q?.pic && media.get(q.pic), pic = pm?.img || pm?.thumbs?.[0] || dot, r = (w / h) / (pic.width / pic.height), mode = !q ? -1 : q.mode === 'anh' && pic === dot ? 0 : MODE[q.mode] ?? 0;
    const o = GL.run('#nguoi', CODE, w, h, { img: src, ma: { w: d.w, h: d.h, two: a }, mb: { w: d.w, h: d.h, two: b }, pic }, { gs_: [d.w, d.h], ps_: r > 1 ? [1, 1 / r] : [r, 1], f_: mix, mode_: mode, blur_: (q?.blur || 0) / 100, bw_: (q?.bw || 0) / 100, dim_: (q?.dim || 0) / 100, line_: (q?.line || 0) / 100, skin_: only ? 0 : (c.skin || 0) / 100, soft_: (q?.soft || 0) / 100, col_: q?.color || '#1fb35a', lc_: q?.lineColor || '#ffffff' });
    if (!o) return f; const z = P(key + '1'), y = z.getContext('2d'); y.clearRect(0, 0, w, h); y.drawImage(o, 0, 0); return [z, iw, ih];
  }
  /* Cất vào máy và mở lại */
  async function pack(id) { const d = data.get(id); if (!d) return null; const ks = [...d.at.keys()], head = new TextEncoder().encode(JSON.stringify({ w: d.w, h: d.h, fps: d.fps, ks })), n = new Uint32Array([head.length]); return new Response(new Blob([n, head, ...d.at.values()]).stream().pipeThrough(new CompressionStream('gzip'))).blob(); }
  async function unpack(id, blob) { const b = new Uint8Array(await new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()), n = new DataView(b.buffer).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + n))), z = h.w * h.h * 2, at = new Map(); h.ks.forEach((k, i) => at.set(k, b.slice(4 + n + i * z, 4 + n + (i + 1) * z))); data.set(id, { w: h.w, h: h.h, fps: h.fps, at }); }
  return { frames, analyse, has, thing, area, blank, ready, vat, apply, pack, unpack, data, FPS };
})();
