/* Phần bổ sung cho đủ bộ như CapCut, DaVinci: chuyển cảnh, uốn sóng, lớp điều chỉnh màu, rung theo tiếng bass. */
(() => {
  const T = (id, name, cat, d, sfx, glsl, o = {}) => Studio.transition({ id, name, cat, d, sfx, shutter: 0, glsl, ...o });
  T('wipeup', 'Quét lên', 'hinh', .5, 'swish', 'vec3 tr(vec2 uv,float p){ return mix(b(uv),a(uv),smoothstep(-.01,.01,uv.y-io(p)*1.04+.02)); }');
  T('wipedown', 'Quét xuống', 'hinh', .5, 'swish', 'vec3 tr(vec2 uv,float p){ return mix(b(uv),a(uv),smoothstep(-.01,.01,1.-uv.y-io(p)*1.04+.02)); }');
  T('wipediag', 'Quét chéo', 'hinh', .55, 'swish', 'vec3 tr(vec2 uv,float p){ return mix(b(uv),a(uv),smoothstep(-.015,.015,(uv.x+1.-uv.y)*.5-io(p)*1.06+.03)); }');
  T('flarecut', 'Loé ống kính', 'sang', .7, 'shimmer', `vec3 tr(vec2 uv,float p){ float k=bell(p); k*=k; vec2 r=vec2(asp,1.), c=vec2(1.15-1.3*p,.62), q=(uv-c)*r; float d=length(q); vec3 s=mix(a(uv),b(uv),smoothstep(.42,.58,p));
    vec3 l=vec3(1.,.9,.72)*exp(-d*d*(9.-7.5*k))*2.2*k+vec3(.5,.7,1.)*exp(-abs(q.y)*(60.-30.*k))*exp(-abs(q.x)*1.1)*k; for(int i=1;i<6;i++){ float f=float(i); vec2 g=(uv-mix(c,vec2(1.)-c,f*.24))*r; float z=.025+.028*mod(f*1.7,2.); l+=mix(vec3(1.,.5,.2),vec3(.3,.7,1.),fract(f*.37))*smoothstep(z,z*.8,length(g))*.32*k; } return 1.-(1.-s)*(1.-clamp(l,0.,1.)); }`);
  T('scanline', 'Sọc quét tivi', 'nhieu', .6, 'static', `vec3 tr(vec2 uv,float p){ float k=smoothstep(0.,.25,p)*smoothstep(1.,.75,p), y=1.2*p-.1, n=floor(p*24.), on=step(1.-uv.y,y), h=exp(-abs(1.-uv.y-y)*22.)*k; float j=(hash(vec2(floor(uv.y*res.y/px/5.),n))-.5)*(.02*k+.28*h); vec2 u=uv+vec2(j,0.), o=vec2(.012*k,0.);
    vec3 A=vec3(ma(u+o).r,ma(u).g,ma(u-o).b), B=vec3(mb(u+o).r,mb(u).g,mb(u-o).b), c=mix(A,B,on); c*=1.-.32*k*step(.5,fract(uv.y*res.y/px/6.)); return c+(hash(uv*res+n)-.5)*.35*h+h*vec3(.55,.7,.75); }`);
  /* Màu lấy từ clip: c.tr.color */
  Studio.transition({ id: 'dipcolor', name: 'Qua màu tự chọn', cat: 'co', d: .8, color: '#e5392b', draw(x, A, B, p, W, H) { x.drawImage(p < .5 ? A : B, 0, 0, W, H); const k = Math.max(0, 1 - Math.abs(2 * p - 1)); x.globalAlpha = k * k * (3 - 2 * k); x.fillStyle = this.color; x.fillRect(0, 0, W, H); x.globalAlpha = 1; } });

  const E = (id, name, cat, params, glsl) => Studio.effect({ id, name, cat, params, glsl, video: true }), N = (id, name, min = -1, max = 1, def = 0) => ({ id, name, min, max, def });
  E('wavewarp', 'Uốn sóng', 'bien', [N('amount', 'Độ uốn', 0, 1, .5), N('size', 'Số gợn', 1, 12, 4), N('speed', 'Tốc độ', 0, 4, 1)], 'vec3 fx(vec2 uv){ float k=.035*p_amount; vec2 q=uv+k*vec2(sin(uv.y*p_size*6.28+time*p_speed*4.),.6*sin(uv.x*p_size*5.+time*p_speed*3.+1.)); return src(clamp((q-.5)*(1.-2.2*k)+.5,0.,1.)); }');
  /* Đặt vào P.fxr thì thành lớp điều chỉnh: đổi màu mọi thứ nằm dưới nó trong đoạn đó */
  E('lopmau', 'Lớp điều chỉnh màu', 'phim', [N('amount', 'Độ mạnh', 0, 1, 1), N('sang', 'Ánh sáng'), N('tuong', 'Tương phản'), N('trang', 'Vùng sáng'), N('den', 'Vùng tối'), N('am', 'Lạnh / ấm'), N('hong', 'Xanh lá / hồng'), N('dam', 'Độ đậm màu'), N('goc', 'Tối góc', 0, 1, 0)], `vec3 fx(vec2 uv){ vec3 o=src(uv), c=pow(max(o,0.),vec3(2.2))*exp2(p_sang*1.6); c*=vec3(1.+.22*p_am+.06*p_hong,1.-.12*p_hong,1.-.26*p_am+.06*p_hong); c=pow(c,vec3(1./2.2)); float l=luma(c); c+=p_trang*.35*smoothstep(.45,1.,l)*(1.-.4*l)+p_den*.3*(1.-smoothstep(0.,.5,l))*(.25+l); c=(c-.5)*(1.+p_tuong*.8)+.5; c=mix(vec3(luma(c)),c,1.+p_dam); vec2 d=(uv-.5)*1.42; c*=1.-p_goc*.85*smoothstep(.35,1.25,length(d)); return mix(o,clamp(c,0.,1.),p_amount); }`);

  /* Độ mạnh của tiếng bass (dưới 120 Hz) mỗi 1/50 giây, chỉ giữ lúc vừa đập xuống */
  const kept = new WeakMap();
  Studio.Bass = { at(b, t) {
    if (!b) return 0; let e = kept.get(b);
    if (!e) {
      const d = b.getChannelData(0), R = b.sampleRate, hop = R / 50 | 0, n = Math.floor(d.length / hop), a = 1 - Math.exp(-2 * Math.PI * 120 / R), v = new Float32Array(n); let y = 0, z = 0; for (let k = 0; k < n; k++) { let s = 0; for (let i = k * hop, q = i + hop; i < q; i++) { y += a * (d[i] - y); z += a * (y - z); s += z * z; } v[k] = Math.sqrt(s / hop); }
      const top = Float32Array.from(v).sort()[Math.floor(n * .97)] || 1; e = new Float32Array(n); let slow = 0, now = 0; for (let k = 0; k < n; k++) { const q = Math.min(1.3, v[k] / Math.max(.004, top)); now = Math.max(now * .8, q > .35 ? Math.max(0, q - slow) * 1.6 : 0); slow += (q - slow) * .12; e[k] = Math.min(1, now); } kept.set(b, e);
    }
    return e[Math.floor((t % b.duration) * 50)] || 0;
  } };
})();
