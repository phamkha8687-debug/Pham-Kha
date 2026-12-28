/* Ghép hình: mốc chuyển động, mặt nạ hình, hiệu ứng theo thời gian (nhớ khung cũ), hiệu ứng quanh người, quay chậm mượt. */
Studio.Fuse = (() => {
  const { GL, Track } = Studio, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), pads = {};
  function pad(k, W, H, clear) { const c = pads[k] ||= document.createElement('canvas'); if (c.width !== W || c.height !== H) { c.width = W; c.height = H; } else if (clear) { const x = c.getContext('2d'); x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1; x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, W, H); } return c; }
  const copy = (k, img, W, H) => { const c = pad(k, W, H, true); c.getContext('2d').drawImage(img, 0, 0, W, H); return c; };

  /* ---------- Mốc: mỗi mốc {p 0..1, x, y lệch thêm, s nhân cỡ, r xoay thêm, o nhân độ rõ, e kiểu nối} ---------- */
  const EASES = [['', 'Mượt'], ['line', 'Đều'], ['out', 'Nhanh rồi chậm'], ['in', 'Chậm rồi nhanh'], ['back', 'Quá đà rồi về'], ['hold', 'Nhảy liền']];
  /* Đường tự vẽ: 'b' rồi bốn số x1,y1,x2,y2 như cubic-bezier của CSS */
  const BZ = /^b-?[\d.]/, bez = (s, u) => { const [a, b, c, d] = s.slice(1).split(',').map(Number), f = (p, q, v) => 3 * p * v * (1 - v) ** 2 + 3 * q * v * v * (1 - v) + v ** 3; let lo = 0, hi = 1; for (let i = 0; i < 22; i++) { const m = (lo + hi) / 2; f(a, c, m) < u ? lo = m : hi = m; } return f(b, d, (lo + hi) / 2); };
  const ease = (e, u) => BZ.test(e) ? bez(e, clamp(u, 0, 1)) : e === 'line' ? u : e === 'out' ? 1 - (1 - u) ** 3 : e === 'in' ? u ** 3 : e === 'back' ? 1 + 2.7 * (u - 1) ** 3 + 1.7 * (u - 1) ** 2 : e === 'hold' ? 0 : u * u * (3 - 2 * u);
  const K0 = { x: 0, y: 0, s: 1, r: 0, o: 1 }, lenOf = q => q.len || (q.out - q.in) / (q.speed || 1), pos = (q, t) => clamp((t - q.start) / Math.max(.01, lenOf(q)), 0, 1);
  function now(q, p) { const f = q.kf; if (!f?.length) return K0; if (p <= f[0].p) return f[0]; const l = f[f.length - 1]; if (p >= l.p) return l; const i = f.findIndex(z => z.p > p), a = f[i - 1], b = f[i], e = ease(a.e, (p - a.p) / Math.max(1e-6, b.p - a.p)), o = {}; for (const k in K0) o[k] = a[k] + (b[k] - a[k]) * e; return o; }
  function keyed(q, t) { if (!q.kf?.length) return q; const z = now(q, pos(q, t)); return { ...q, x: q.x + z.x, y: q.y + z.y, size: q.size * z.s, rot: (q.rot || 0) + z.r, ...(q.opacity != null && { opacity: q.opacity * z.o }) }; }
  /* Mốc ở đúng chỗ vạch trắng, chưa có thì thêm */
  function keyAt(q, t) { const p = pos(q, t); let k = q.kf.find(z => Math.abs(z.p - p) * lenOf(q) < .06); if (!k) { k = { ...now(q, p), p, e: '' }; q.kf.push(k); q.kf.sort((a, b) => a.p - b.p); } return k; }

  /* ---------- Mặt nạ hình ---------- */
  const SHAPES = [['', 'Không'], ['thang', 'Cắt thẳng'], ['guong', 'Dải giữa'], ['tron', 'Tròn'], ['vuong', 'Chữ nhật'], ['bo', 'Chữ nhật bo góc'], ['tim', 'Trái tim'], ['sao', 'Ngôi sao']], SH = { thang: 0, guong: 1, tron: 2, vuong: 3, tim: 4, sao: 5, bo: 6 };
  const SHAPE = `uniform sampler2D img; uniform float k_,x_,y_,z_,a_,r_,f_,i_;
  float d2(vec2 v){ return dot(v,v); }
  void main(){ vec2 p=(vUv-vec2(x_,1.-y_))*res/min(res.x,res.y); float s=sin(r_),c=cos(r_); p=mat2(c,s,-s,c)*p; float d;
    if(k_<.5) d=p.y; else if(k_<1.5) d=abs(p.y)-z_*.5; else { p.y/=a_; vec2 q=p/z_; if(k_<2.5) d=length(q)-.5; else if(k_<3.5){ vec2 e=abs(q)-.5; d=length(max(e,0.))+min(max(e.x,e.y),0.); }
      else if(k_>5.5){ vec2 g=vec2(1.,a_)*.5, e=abs(q)*vec2(1.,a_)-g; float R=.16*min(1.,a_); d=length(max(e+R,0.))+min(max(e.x,e.y)+R,0.)-R; } else if(k_<4.5){ q=vec2(abs(q.x),q.y+.5); d=q.y+q.x>1.?sqrt(d2(q-vec2(.25,.75)))-.35355:sqrt(min(d2(q-vec2(0.,1.)),d2(q-.5*max(q.x+q.y,0.))))*sign(q.x-q.y); }
      else { float an=.628318,en=1.2566; vec2 e=vec2(cos(en),sin(en)); float b=mod(atan(q.x,q.y),2.*an)-an; q=length(q)*vec2(cos(b),abs(sin(b))); q-=.5*vec2(cos(an),sin(an)); q+=e*clamp(-dot(q,e),0.,.5*sin(an)/e.y); d=length(q)*sign(q.x); } d*=z_; }
    float w=.0015+f_*.35, m=1.-smoothstep(-w,w,d); if(i_>.5) m=1.-m; vec4 t=texture(img,vUv); outColor=vec4(t.rgb*t.a*m,t.a*m); }`;
  function shape(img, k, W, H) { const c = img === GL.view() ? copy('mask', img, W, H) : img; return GL.run('#mask', SHAPE, W, H, { img: c }, { k_: SH[k.shape] ?? 2, x_: k.x, y_: k.y, z_: k.size / 100, a_: (k.ar ?? 100) / 100, r_: (k.rot || 0) * Math.PI / 180, f_: (k.soft || 0) / 100, i_: +!!k.inv }) || img; }

  /* ---------- Trí nhớ khung hình ---------- */
  const rings = new Map(); let turn = 0;
  function remember(key, t, img, W, H, keep = .7) {
    let r = rings.get(key); const k = Math.min(1, 1080 / Math.min(W, H)), w = Math.round(W * k), h = Math.round(H * k); if (!r || r.w !== w || r.h !== h) rings.set(key, r = { w, h, l: [], free: [] }); r.used = ++turn; const l = r.l, z = l[l.length - 1];
    if (z && (t < z.t - .001 || t - z.t > .3)) { r.free.push(...l.splice(0).map(q => q.c)); }
    const y = l[l.length - 1]; if (!y || t - y.t > .025) { while (l.length && (l.length > 22 || t - l[0].t > keep)) r.free.push(l.shift().c); const c = r.free.pop() || Object.assign(document.createElement('canvas'), { width: w, height: h }), x = c.getContext('2d'); x.globalCompositeOperation = 'copy'; x.drawImage(img, 0, 0, w, h); l.push({ t, c }); }
    if (rings.size > 6) { let old = null; for (const [a, b] of rings) if (!old || b.used < rings.get(old).used) old = a; rings.delete(old); }
    return ago => { let b = l[0]; for (const q of l) { if (q.t <= t - ago + .004) b = q; else break; } return b.c; };
  }
  /* "Giật từng khung" chỉ cần đúng một khung đang giữ, nên giữ nguyên cỡ, xuất 4K vẫn nét */
  const held = new Map(); function hold(key, t, fps, img, W, H) {
    let h = held.get(key); if (!h || h.c.width !== W || h.c.height !== H) held.set(key, h = { n: null, t: 0, c: Object.assign(document.createElement('canvas'), { width: W, height: H }) }); const n = Math.floor(t * fps + .001);
    if (n !== h.n || t < h.t - .001 || t - h.t > .5) { const x = h.c.getContext('2d'); x.globalCompositeOperation = 'copy'; x.drawImage(img, 0, 0, W, H); h.n = n; } h.t = t; if (held.size > 3) held.delete(held.keys().next().value === key ? [...held.keys()][1] : held.keys().next().value); return h.c;
  }
  const forget = () => { rings.clear(); held.clear(); };

  /* ---------- Hiệu ứng theo thời gian ---------- */
  const A = (def = .6, name = 'Độ mạnh') => ({ id: 'amount', name, min: 0, max: 1, def }), N = (id, name, min, max, def, step) => ({ id, name, min, max, def, ...(step && { step }) }), SCR = 'vec3 scr(vec3 a,vec3 b){ return 1.-(1.-a)*(1.-clamp(b,0.,1.)); }';
  const HIST = 'uniform sampler2D img,h0,h1,h2,h3,h4; vec3 I(vec2 u){ return texture(img,u).rgb; } vec3 T0(vec2 u){ return texture(h0,u).rgb; } vec3 T1(vec2 u){ return texture(h1,u).rgb; } vec3 T2(vec2 u){ return texture(h2,u).rgb; } vec3 T3(vec2 u){ return texture(h3,u).rgb; } vec3 T4(vec2 u){ return texture(h4,u).rgb; } ';
  const P = (id, name, params, ago, code, still) => Studio.effect({ id, name, cat: 'gian', video: true, params, glsl: still, past: { ago, code: HIST + params.map(p => `uniform ${p.type === 'color' ? 'vec3' : 'float'} p_${p.id};`).join('') + code } });
  if (Studio.fxCats) Studio.fxCats.push(['gian', 'Thời gian']);
  P('echo', 'Bóng đuổi', [A(.7)], [.06, .13, .21, .3, .4], 'void main(){ vec2 u=vUv; vec3 c=I(u); c=max(c,T0(u)*.8*p_amount); c=max(c,T1(u)*.64*p_amount); c=max(c,T2(u)*.5*p_amount); c=max(c,T3(u)*.36*p_amount); c=max(c,T4(u)*.24*p_amount); outColor=vec4(c,1.); }', 'vec3 fx(vec2 u){ vec3 c=src(u); for(int i=1;i<5;i++) c=max(c,src(u+vec2(float(i)*.05,0.))*(1.-float(i)*.2)*p_amount); return c; }');
  P('motionblur', 'Nhoè chuyển động', [A(.6)], [.033, .066, .1, .133, .166], 'void main(){ vec2 u=vUv; float a=p_amount; vec3 c=I(u)+T0(u)*a+T1(u)*a*.85+T2(u)*a*.65+T3(u)*a*.45+T4(u)*a*.3; outColor=vec4(c/(1.+a*3.25),1.); }', 'vec3 fx(vec2 u){ vec3 s=vec3(0.); for(int i=0;i<16;i++) s+=src(u+vec2((float(i)/15.-.5)*.14*p_amount,0.)); return s/16.; }');
  P('rgbtime', 'Lệch màu theo thời gian', [A(.8)], [.08, .17, .2, .2, .2], 'void main(){ vec3 c=I(vUv); outColor=vec4(mix(c.r,T1(vUv).r,p_amount),mix(c.g,T0(vUv).g,p_amount),c.b,1.); }', 'vec3 fx(vec2 u){ return vec3(src(u+vec2(.05*p_amount,0.)).r,src(u).g,src(u-vec2(.05*p_amount,0.)).b); }');
  P('lighttrail', 'Vệt đèn đêm', [A(.7), N('level', 'Chỉ lấy chỗ sáng', 0, 1, .55)], [.07, .15, .25, .37, .5], SCR + 'vec3 L(vec3 c){ return c*smoothstep(p_level,p_level+.3,luma(c)); } void main(){ vec2 u=vUv; vec3 s=max(max(L(T0(u)),L(T1(u))*.85),max(L(T2(u))*.7,max(L(T3(u))*.5,L(T4(u))*.35))); outColor=vec4(mix(I(u),max(I(u),s),p_amount),1.); }', 'vec3 fx(vec2 u){ vec3 c=src(u); for(int i=1;i<9;i++){ vec3 q=src(u+vec2(float(i)*.03,0.)); c=max(c,q*smoothstep(p_level,p_level+.3,luma(q))*(1.-float(i)*.1)*p_amount); } return c; }');
  P('soulout', 'Hồn lìa khỏi xác', [A(.6)], [.08, .16, .25, .34, .45], 'vec2 z(vec2 u,float k){ return clamp((u-.5)/k+.5,0.,1.); } void main(){ vec2 u=vUv; float a=p_amount*.42; vec3 c=I(u); c=mix(c,T1(z(u,1.08)),a); c=mix(c,T3(z(u,1.2)),a*.75); c=mix(c,T4(z(u,1.34)),a*.5); outColor=vec4(c,1.); }', 'vec3 fx(vec2 u){ vec3 c=src(u); for(int i=1;i<4;i++) c=mix(c,src((u-.5)/(1.+float(i)*.12)+.5),p_amount*.45); return c; }');
  P('slitscan', 'Quét thời gian', [A(1)], [.1, .2, .32, .45, .6], 'void main(){ vec2 u=vUv; float k=(1.-u.y)*5.*p_amount; vec3 c=I(u); c=mix(c,T0(u),clamp(k,0.,1.)); c=mix(c,T1(u),clamp(k-1.,0.,1.)); c=mix(c,T2(u),clamp(k-2.,0.,1.)); c=mix(c,T3(u),clamp(k-3.,0.,1.)); c=mix(c,T4(u),clamp(k-4.,0.,1.)); outColor=vec4(c,1.); }', 'vec3 fx(vec2 u){ return src(u+vec2(sin(u.y*5.)*.12*p_amount,0.)); }');
  P('neontrail', 'Vệt neon', [A(.8), { id: 'color', name: 'Màu', type: 'color', def: '#ff3df0' }, { id: 'color2', name: 'Màu hai', type: 'color', def: '#3df0ff' }], [.07, .15, .24, .34, .45], SCR + '\n#define G(T) (length(vec2(luma(T(u+d.xz))-luma(T(u-d.xz)),luma(T(u+d.zy))-luma(T(u-d.zy))))*3.)\nvoid main(){ vec2 u=vUv; vec3 d=vec3(2.*px/res,0.); vec3 c=I(u); c=scr(c,(p_color*G(T0)+mix(p_color,p_color2,.33)*G(T1)*.85+mix(p_color,p_color2,.66)*G(T2)*.7+p_color2*G(T3)*.5+p_color2*G(T4)*.35)*p_amount); outColor=vec4(c,1.); }', SCR + 'vec3 fx(vec2 u){ vec3 c=src(u); vec3 d=vec3(2.*px/res,0.); for(int i=1;i<5;i++){ vec2 q=u+vec2(float(i)*.045,0.); float g=length(vec2(luma(src(q+d.xz))-luma(src(q-d.xz)),luma(src(q+d.zy))-luma(src(q-d.zy))))*3.; c=scr(c,mix(p_color,p_color2,float(i)/4.)*g*p_amount); } return c; }');
  P('onlymove', 'Chỉ hiện chỗ động', [A(.9)], [.08, .16, .16, .16, .16], 'void main(){ vec2 u=vUv; vec3 c=I(u); float m=smoothstep(.04,.18,length(c-T0(u))+length(c-T1(u))*.6); outColor=vec4(mix(c,mix(vec3(luma(c))*.35,c*1.15,m),p_amount),1.); }', 'vec3 fx(vec2 u){ vec3 c=src(u); return mix(c,mix(vec3(luma(c))*.35,c,smoothstep(.45,.2,length(u-.5))),p_amount); }');
  P('stopmotion', 'Giật từng khung', [N('fps', 'Khung mỗi giây', 3, 15, 8, 1)], [0, 0, 0, 0, 0], 'void main(){ outColor=vec4(T0(vUv),1.); }', 'vec3 fx(vec2 u){ return src(u+vec2(step(.5,fract(u.y*4.))*.02,0.)); }');
  P('flashback', 'Nhảy lùi khung', [A(.7), N('speed', 'Nhịp mỗi giây', 1, 12, 6)], [.16, .3, .45, .45, .45], 'void main(){ float n=floor(time*p_speed), h=hash(vec2(n,3.)); vec3 c=I(vUv); if(h<p_amount*.7) c=h<p_amount*.23?T2(vUv):h<p_amount*.46?T1(vUv):T0(vUv); outColor=vec4(c,1.); }', 'vec3 fx(vec2 u){ return u.x>.5?src(u+vec2(.08,0.)):src(u); }');
  const isPast = e => !!Studio.findEffect(e.id)?.past;
  function past(img, e, key, t, W, H, at = t) {
    const d = Studio.findEffect(e.id); if (!d?.past || e.off) return img; if (e.id === 'stopmotion') return hold(key + e.id, t, e.params.fps || 8, img, W, H); const src = copy('past', img, W, H), get = remember(key + e.id, t, src, W, H), ago = d.past.ago, u = { time: at }; for (const p of d.params) u['p_' + p.id] = e.params[p.id] ?? p.def; const tx = { img: src }; for (let i = 0; i < 5; i++) tx['h' + i] = get(ago[i] ?? ago[ago.length - 1]);
    return GL.run('#past-' + e.id, d.past.code, W, H, tx, u) || src;
  }

  /* ---------- Hiệu ứng quanh người. man: hình người, độ trong là mặt nạ ---------- */
  const AURAS = [['', 'Không'], ['sang', 'Viền sáng'], ['neon', 'Viền neon chạy'], ['lua', 'Lửa'], ['dien', 'Tia điện'], ['khoi', 'Khói màu'], ['phan', 'Phân thân'], ['vet', 'Vệt màu theo người'], ['bong', 'Bóng màu lệch'], ['tia', 'Hào quang sau lưng'], ['hat', 'Tan thành hạt'], ['loi', 'Người nhiễu sóng'], ['den', 'Đèn rọi vào người'], ['truyen', 'Nền truyện tranh']], AT = Object.fromEntries(AURAS.map((q, i) => [q[0], i]));
  const AURA = SCR + `uniform sampler2D img,man,m1,m2,m3; uniform float id_,k_; uniform vec3 c1_,c2_;
  float M(vec2 u){ return texture(man,u).a; } vec2 asp(vec2 u){ return u*res/min(res.x,res.y); }
  float near(vec2 u,float r){ float s=0.,w=0.; for(int i=0;i<40;i++){ float q=sqrt((float(i)+.5)/40.),a=float(i)*2.39996; float g=1.-q*.7; s+=M(u+vec2(cos(a),sin(a))*q*r*px/res)*g; w+=g; } return s/w; }
  float fbm(vec2 p){ return noise(p)*.55+noise(p*2.1+5.)*.3+noise(p*4.3+9.)*.15; }
  void main(){ vec2 u=vUv; vec3 c=texture(img,u).rgb,b=c,o; float m=M(u),k=k_; vec2 q=asp(u);
    if(id_<1.5){ float g=near(u,20.+60.*k)*1.5+near(u,14.)*.8; b=scr(b,mix(c1_,vec3(1.),smoothstep(1.,1.8,g)*.7)*g*(.5+k)); }
    else if(id_<2.5){ float e=near(u,16.+10.*k), l=smoothstep(.03,.3,e)*(1.-smoothstep(.55,.95,e)); float a=fract(q.x*.8+q.y*.9-time*.7); vec3 h=mix(c1_,c2_,.5+.5*sin(a*6.283)); b=scr(b,h*(l*1.5+near(u,70.)*.9*k)+vec3(l*l*.7)); c=scr(c,h*l*1.1); }
    else if(id_<3.5){ float s=0.; for(int i=0;i<16;i++){ float f=float(i)/15.; vec2 v=u-vec2((fbm(vec2(q.x*7.,q.y*5.-time*3.)+f)-.5)*.13*f,f*(.1+.22*k)); s=max(s,near(v,8.)*(1.-f)); } float n=fbm(vec2(q.x*9.,q.y*6.-time*4.)); float f=smoothstep(.12,.85,s*(.45+n)); b=scr(b,mix(c1_,c2_,smoothstep(.25,.9,f))*f*1.7); }
    else if(id_<4.5){ float n=floor(time*14.); vec2 w=(vec2(fbm(q*6.+n*3.1),fbm(q*6.+n*5.7+9.))-.5)*.16*(.4+k); float e=near(u+w,12.), l=exp(-pow((e-.4)*11.,2.)), e2=near(u-w*1.4,10.), l2=exp(-pow((e2-.35)*15.,2.))*step(.4,hash(vec2(n,2.))); b=scr(b,c1_*(l+l2)*1.3+vec3(pow(l,4.)+pow(l2,4.))+c1_*near(u,60.)*.6); }
    else if(id_<5.5){ float s=0.; for(int i=0;i<14;i++){ float f=float(i)/13.; vec2 v=u-vec2((fbm(q*3.+vec2(f*2.,-time*.6))-.5)*.4*f,(fbm(q*3.+vec2(7.,f-time*.5))-.4)*.3*f); s+=near(v,16.)*(1.-f*.7); } s/=9.; float n=fbm(q*4.-vec2(0.,time*.5)); b=mix(b,mix(c1_,c2_,n),clamp(s*(.4+n)*1.4*(.4+k),0.,.92)); }
    else if(id_<6.5){ vec2 d=vec2(.13+.12*k,0.); vec4 a3=texture(m3,u-d*2.2),b3=texture(m3,u+d*2.2),a2=texture(m2,u-d*1.1),b2=texture(m2,u+d*1.1); b=mix(b,a3.rgb/max(a3.a,.01),a3.a*.42); b=mix(b,b3.rgb/max(b3.a,.01),b3.a*.42); b=mix(b,a2.rgb/max(a2.a,.01),a2.a*.7); b=mix(b,b2.rgb/max(b2.a,.01),b2.a*.7); }
    else if(id_<7.5){ b=mix(b,mix(b*.3,c2_,.8),texture(m3,u).a*.55*(.5+k)); b=mix(b,mix(c1_,c2_,.5),texture(m2,u).a*.7*(.5+k*.5)); b=mix(b,c1_,texture(m1,u).a*.8*(.5+k*.5)); }
    else if(id_<8.5){ vec2 d=vec2(.03+.05*k,0.); float a=M(u-d),e=M(u+d); b=mix(b,c1_,a*.9); b=mix(b,c2_,e*.9*(1.-a)); }
    else if(id_<9.5){ vec2 d=asp(u-.5); float a=atan(d.y+.05,d.x),r=length(d); float s=pow(.5+.5*sin(a*14.+time*.7),3.)+pow(.5+.5*sin(a*9.-time*.5),4.); b=scr(b*(1.-.35*k),c1_*(s*.55*smoothstep(1.2,.1,r)+exp(-r*3.)*.7+near(u,80.)*.7)*(.5+k)); }
    else if(id_<10.5){ float G=80.; vec2 S=min(res.x,res.y)/res; float w=.5+.35*sin(time*.9), go=0.; for(int i=1;i<9;i++) go+=1.-M(u+vec2(float(i)*.022*(.6+k),0.)); go=clamp(go/8.*(1.+k)*w*1.5,0.,1.); vec2 i0=floor(q*G); float hole=step(hash(i0),go)*M(u);
      vec3 f=vec3(0.); float fw=0.; for(int i=1;i<25;i++){ float r=float(i)/24.,a=float(i)*2.39996; vec2 v=clamp(u+vec2(cos(a),sin(a))*r*vec2(.4,.22),0.,1.); float g=pow(1.-near(v,14.),6.)/(r+.1); f+=texture(img,v).rgb*g; fw+=g; } b=mix(b,f/max(fw,.001),M(u)); m*=1.-hole;
      for(int j=1;j<9;j++){ float d=float(j)*.026*(.5+k); vec2 e=vec2(d,-d*.35+.02*sin(float(j)*2.+time*2.)), gq=(q-e)*G, ce=floor(gq)+.5; vec2 v=ce/G*S; float h=hash(ce+float(j)*7.); vec4 p=texture(man,v); if(p.a>.5&&h>.86-.16*k*w){ float z=1.-smoothstep(.2,.42,length(fract(gq)-.5)+float(j)*.022); b=mix(b,mix(p.rgb/p.a,c1_,.2+.05*float(j)),z); } } }
    else if(id_<11.5){ float n=floor(time*12.), z=floor(u.y*36.), h=hash(vec2(z,n)); vec2 d=vec2((h-.5)*.18*k*step(.55,h),0.); vec2 s=vec2(.012*k+.004,0.); vec4 r=texture(man,u+d+s),g=texture(man,u+d),e=texture(man,u+d-s); vec3 l=vec3(r.r,g.g,e.b)*(.85+.15*sin(u.y*res.y/px*1.2)); float a=max(r.a,max(g.a,e.a)); outColor=vec4(mix(mix(b,c1_*.25,M(u)*.6),l/max(a,.01),a),1.); return; }
    else if(id_<12.5){ float g=near(u,110.); b=b*(1.-.82*k)+c1_*g*.22*k; b=mix(b,vec3(luma(b)),.4*k); c*=1.+.12*k; }
    else { vec2 d=asp(u-.5); float a=atan(d.y,d.x)*30.,r=length(d); float ray=step(.5,fract(a/6.283*1.2+.02*sin(time*3.))); vec2 g=mat2(.707,-.707,.707,.707)*q*46.; float dt=smoothstep(.0,.08,(.28+.5*r)-length(fract(g)-.5)*1.1); b=mix(b,mix(mix(c1_,c2_,ray),c1_*.7,dt*.5),.35+.65*k); float e=near(u,22.); b=mix(b,vec3(1.),smoothstep(.02,.1,e)); b=mix(b,vec3(.05),smoothstep(.45,.6,near(u,9.))); }
    outColor=vec4(mix(b,c,m),1.); }`;
  function aura(img, man, a, t, W, H, key) { const src = copy('aura', img, W, H), id = AT[a.id]; if (!id) return img; const x = man.getContext('2d'); void x; const get = a.id === 'phan' || a.id === 'vet' ? remember('aura' + key, t, man, W, H) : () => man; return GL.run('#aura', AURA, W, H, { img: src, man, m1: get(.1), m2: get(a.id === 'phan' ? .14 : .22), m3: get(a.id === 'phan' ? .3 : .38) }, { id_: id, k_: (a.k ?? 60) / 100, c1_: a.c1, c2_: a.c2, time: t }) || src; }

  /* ---------- Quay chậm mượt: vẽ thêm khung nằm giữa hai khung thật ---------- */
  const WARP = 'uniform sampler2D ia,ib,fl; uniform float k_,w_; void main(){ vec2 f=texture(fl,vUv).xy*w_; vec3 a=texture(ia,clamp(vUv-f*k_,0.,1.)).rgb,b=texture(ib,clamp(vUv+f*(1.-k_),0.,1.)).rgb; float d=smoothstep(.12,.4,length(a-b)); float k=mix(k_,smoothstep(.35,.65,k_),d); outColor=vec4(mix(a,b,k),1.); }';
  let pair = null;
  function field(a, b) {
    const L = 256, k = L / Math.max(a.width, a.height), w = Math.round(a.width * k), h = Math.round(a.height * k), g = (n, c) => { const p = pad(n, w, h); p.getContext('2d', { willReadFrequently: true }).drawImage(c, 0, 0, w, h); return Track.pyramid(p); }, A = g('fa', a), B = g('fb', b); let df = 0; for (let i = 0; i < A[0].g.length; i += 7) df += Math.abs(A[0].g[i] - B[0].g[i]); df /= A[0].g.length / 7; if (df > 55) return { cut: true }; if (df < .15) return { still: true };
    const S = 9, X = Math.ceil(w / S), Y = Math.ceil(h / S), u = new Float32Array(X * Y), v = new Float32Array(X * Y), ok = new Uint8Array(X * Y);
    for (let j = 0; j < Y; j++) for (let i = 0; i < X; i++) { const x = (i + .5) / X * w, y = (j + .5) / Y * h, q = Track.flow(A, B, x, y, 4); if (!q) continue; const r = Track.flow(B, A, q[0], q[1], 4); if (!r || Math.hypot(r[0] - x, r[1] - y) > 2) continue; const n = j * X + i; u[n] = (q[0] - x) / w; v[n] = (q[1] - y) / h; ok[n] = 1; }
    const med = (f, i, j) => { const l = []; for (let y = Math.max(0, j - 1); y <= Math.min(Y - 1, j + 1); y++) for (let x = Math.max(0, i - 1); x <= Math.min(X - 1, i + 1); x++) if (ok[y * X + x]) l.push(f[y * X + x]); if (!l.length) return 0; l.sort((p, q) => p - q); return l[l.length >> 1]; }, d = new Float32Array(X * Y * 4); for (let j = 0; j < Y; j++) for (let i = 0; i < X; i++) { const n = ((Y - 1 - j) * X + i) * 4; d[n] = med(u, i, j); d[n + 1] = -med(v, i, j); d[n + 3] = 1; }
    return { w: X, h: Y, data: d };
  }
  /* Khung nằm ở vị trí k (0..1) giữa hai khung a, b. how: 'tron' trộn, 've' dời theo chuyển động */
  function between(a, b, k, how, id) { if (k < .04) return a; if (k > .96) return b; let f = null; if (how === 've') { if (pair?.id !== id) pair = { id, f: field(a, b) }; f = pair.f; } else { if (pair?.id !== id) pair = { id, f: null }; } if (f?.cut) return k < .5 ? a : b; if (f?.still) return a; const o = GL.run('#warp', WARP, a.width, a.height, { ia: a, ib: b, fl: f || { w: 1, h: 1, data: new Float32Array(4) } }, { k_: k, w_: f ? 1 : 0 }); return o ? copy('mid', o, a.width, a.height) : a; }

  return { pad, copy, EASES, BZ, ease, keyed, keyAt, now, pos, lenOf, K0, SHAPES, shape, isPast, past, forget, AURAS, aura, between };
})();
