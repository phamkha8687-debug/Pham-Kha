/* Bộ "rẹt rẹt": tiếng nhiễu điện, chuyển cảnh nét điện, cháy màu, nền tối còn người, chớp âm bản, chữ nhiễu đỏ và kiểu dựng đi kèm.
   Mọi thứ tự vẽ, tự tạo tiếng nên không dính bản quyền. */
(() => {
  const Y = Studio.Synth, T = (id, name, cat, d, sfx, glsl, o = {}) => Studio.transition({ id, name, cat, d, sfx, shutter: 0, glsl, ...o });
  /* Nét vẽ nguệch ngoạc phát sáng, đổi hình theo số s */
  const NET = `vec2 pt(float t,float s){ float a=hash(vec2(s,1.)),b=hash(vec2(s,2.)),c=hash(vec2(s,3.)),d=hash(vec2(s,4.)); return vec2(sin(t*(4.+5.*a)+b*6.3)*(.3+.25*c)+(d-.5)*.35,cos(t*(3.+6.*c)+a*6.3)*(.32+.3*b)+(b-.5)*.4); }
  float net(vec2 q,float s){ float d=9.; vec2 u=pt(0.,s); for(int i=1;i<26;i++){ vec2 v=pt(float(i)/26.*(1.2+hash(vec2(s,6.))),s), e=v-u, w=q-u; d=min(d,length(w-e*clamp(dot(w,e)/dot(e,e),0.,1.))); u=v; } return d; }
  vec3 lua(vec3 c,vec2 q,float s,float w){ float d=net(q,s)+(noise(q*26.+s)-.5)*w*1.3, e=net(q.yx*1.1+.07,s+31.); float k=smoothstep(w,w*.45,d), g=exp(-max(d,0.)/(w*1.5+.002)); vec3 l=vec3(1.,.55,.16)*g*.9+vec3(1.,.95,.82)*k+vec3(.25,.85,1.)*exp(-e/(w*.35+.0015))*.75; return 1.-(1.-c)*(1.-clamp(l,0.,1.)); }`;

  /* ---- Chuyển cảnh ---- */
  T('spark', 'Nét điện', 'sang', .45, 'zap', `${NET} vec3 tr(vec2 uv,float p){ vec3 c=p<.5?a(uv):b(uv); float k=bell(p), on=smoothstep(0.,.1,p)*smoothstep(1.,.88,p); vec3 h=p<.5?c*vec3(1.5,.72,.36)+vec3(.12,.02,0.):c*vec3(.45,1.,1.15); c=mix(c,h,smoothstep(.72,.95,k)*.8); vec2 q=(uv-.5)*vec2(asp,1.)/max(.62,min(asp,1.)); c=mix(c,lua(c,q,floor(p*13.)+2.,.006+.05*k*k*k),on); return mix(c,vec3(1.),smoothstep(.09,.035,abs(p-.5))); }`);
  T('glowin', 'Bừng từ giữa', 'sang', .55, 'shimmer', `vec3 tr(vec2 uv,float p){ vec2 d=(uv-.5)*vec2(asp,1.)/max(.62,min(asp,1.)); float g=smoothstep(.05,.8,p), r=dot(d,d), o=1.-smoothstep(.8,1.,p); vec3 x=a(uv), y=b(uv); x=mix(x,vec3(dot(x,vec3(.3,.6,.1))),g*.7)*(1.-.5*g); vec3 c=mix(x,y,smoothstep(.55,.85,p-.25*r*o)); float l=g*exp(-r/(.015+.42*g*g))*o; return 1.-(1.-c)*(1.-vec3(.9,.92,.95)*l*.9); }`);
  T('burnhit', 'Cháy màu', 'sang', .42, 'impact', `vec3 tr(vec2 uv,float p){ vec3 c=p<.42?a(uv):b(uv); float l=dot(c,vec3(.3,.6,.1)), e=p<.42?smoothstep(0.,.4,p):1.-smoothstep(.44,1.,p); vec3 h=mix(vec3(1.,.16,.02),vec3(1.,.62,.04),smoothstep(.25,.7,e)); h=mix(h,vec3(1.,1.,.92),smoothstep(.72,1.,e)); c=mix(c,vec3(l)*vec3(1.7,.62,.25),min(1.,e*1.6)); return 1.-(1.-clamp(c,0.,1.))*(1.-h*min(1.,e*1.1)); }`);
  T('rgbwhip', 'Quất lệch màu', 'may', .42, 'whooshfast', `vec3 tr(vec2 uv,float p){ float k=p<.42?p/.42:1.-(p-.42)/.58; k=k*k; float L=.85*k, s=.16*k; vec3 o=vec3(0.); for(int i=0;i<24;i++){ float t=(float(i)+hash(uv*res)*.9)/24.-.5; vec2 u=uv+vec2(t*L+(p<.42?1.:-1.)*k*.35,0.); if(p<.42) o+=vec3(ma(u+vec2(s,0.)).r,ma(u).g,ma(u-vec2(s,0.)).b); else o+=vec3(mb(u+vec2(s,0.)).r,mb(u).g,mb(u-vec2(s,0.)).b); } o/=24.; return o*(1.+.3*k); }`);
  T('flick', 'Chập điện rồi nhoè', 'nhieu', .6, 'zap', `vec3 disc(vec2 u,float r,float s,bool n){ vec3 o=vec3(0.); for(int i=0;i<20;i++){ float t=sqrt((float(i)+.5)/20.), g=float(i)*2.4; vec2 q=u+vec2(cos(g),sin(g))*t*r*vec2(1./asp,1.)*min(asp,1.); o+=n?vec3(mb(q+vec2(s,0.)).r,mb(q).g,mb(q-vec2(s,0.)).b):vec3(ma(q+vec2(s,0.)).r,ma(q).g,ma(q-vec2(s,0.)).b); } return o/20.; }
  vec3 tr(vec2 uv,float p){ if(p<.55){ float q=p/.55, d=q<.04?1.:q<.2?.27:q<.3?.62:q<.38?.4:1., e=smoothstep(.35,1.,q), n=floor(q*9.); vec2 o=(vec2(hash(vec2(n,1.)),hash(vec2(n,7.)))-.5)*.09*e; return disc(cam(uv,1.+.12*e,0.,o),.07*e,.022*e,false)*d*(1.+.25*e); } float e=pow(1.-(p-.55)/.45,2.); return disc(cam(uv,1.+.3*e,.16*e,vec2(.04*e,0.)),.08*e,.018*e,true)*(1.+.25*e); }`);
  /* hold: người trong cảnh cũ ở lại khi nền đã tắt. Phần người do js/render.js vẽ lên, khi đã có mặt nạ. */
  T('stay', 'Tắt nền, người ở lại', 'phim', .9, 'shimmer', `vec3 tr(vec2 uv,float p){ if(p<.6){ float e=smoothstep(0.,.52,p); vec3 c=a(uv); return mix(c,vec3(dot(c,vec3(.3,.6,.1))),e*.5)*pow(1.-e,1.4); } float e=pow(1.-(p-.6)/.4,2.); vec3 o=vec3(0.); for(int i=0;i<20;i++){ float t=float(i)/20.; o+=mb((uv-.5)*(1.-t*.3*e)+.5); } return o/20.*(1.+.45*e); }`, { hold: .6 });

  /* ---- Hiệu ứng chớp ---- */
  const E = (id, name, cat, params, glsl) => Studio.effect({ id, name, cat, params, glsl, video: true }), A = def => ({ id: 'amount', name: 'Độ mạnh', min: 0, max: 1, def }), N = (id, name, min, max, def) => ({ id, name, min, max, def });
  E('strobeinv', 'Chớp âm bản', 'nhieu', [A(1), N('speed', 'Lần mỗi giây', 1, 8, 5)], 'vec3 fx(vec2 uv){ vec3 c=src(uv); float on=step(fract(time*p_speed),.5); return mix(c,1.-c,on*smoothstep(.1,.6,p_amount)); }');
  E('scribble', 'Nét điện chạy', 'sang', [A(.7), N('speed', 'Tốc độ', 2, 12, 8)], `${NET} vec3 fx(vec2 uv){ float asp=res.x/res.y; vec3 c=src(uv); vec2 q=(uv-.5)*vec2(asp,1.)/max(.62,min(asp,1.)); return mix(c,lua(c,q,floor(time*p_speed)+2.,.004+.012*p_amount),smoothstep(0.,.3,p_amount)); }`);
  E('blackout', 'Đèn chập chờn', 'sang', [A(.8), N('speed', 'Tốc độ', 2, 10, 7)], 'vec3 fx(vec2 uv){ float n=hash(vec2(floor(time*p_speed),5.)); return src(uv)*(1.-p_amount*(n>.55?.8:n>.35?.35:0.)); }');

  /* ---- Tiếng rẹt: tiếng ồn bị bật tắt thất thường vài phần nghìn giây một lần ---- */
  const S = (id, name, cat, len, make) => { Y.SFX.push([id, name, cat]); Y.makers[id] = { len, make }; };
  const zap = (r, o, from, len, vol, seed) => {
    const g = r.c.createGain(), b = r.c.createGain(); let k = seed; const rnd = () => (k = (k * 16807) % 2147483647) / 2147483647; g.gain.setValueAtTime(0, 0); b.gain.setValueAtTime(0, 0);
    for (let t = from; t < from + len;) { const v = rnd() < .3 ? .04 : .35 + .65 * rnd(); g.gain.setValueAtTime(vol * v, t); b.gain.setValueAtTime(vol * v * .5, t); t += .004 + .016 * rnd(); }
    g.gain.setValueAtTime(0, from + len); b.gain.setValueAtTime(0, from + len); g.connect(o); b.connect(o); r.nz(from, len, r.filt('highpass', 900, .5, g)); r.osc('square', 97, from, len, r.filt('bandpass', 1300, .8, b)); r.osc('sawtooth', 146, from, len, r.filt('highpass', 2400, .7, b));
  };
  const tick = (r, o, t, v) => r.nz(t, .012, r.filt('highpass', 1800, .6, r.env(t, .0005, v, .006, o)));
  S('zaplong', 'Rẹt rẹt', 'nhan', .62, (r, o) => { zap(r, o, 0, .045, .9, 11); zap(r, o, .075, .21, 1, 77); zap(r, o, .31, .05, .55, 5); zap(r, o, .385, .075, 1, 41); tick(r, o, .52, .8); tick(r, o, .57, .5); });
  S('zap', 'Rẹt điện', 'nhan', .42, (r, o) => { tick(r, o, 0, .5); tick(r, o, .06, .7); zap(r, o, .11, .14, 1, 23); zap(r, o, .275, .04, .8, 9); tick(r, o, .35, .4); });
  S('zapmini', 'Rẹt ngắn', 'nhan', .16, (r, o) => { zap(r, o, 0, .09, 1, 57); tick(r, o, .12, .5); });
  S('powercut', 'Chập điện tắt', 'nhan', .95, (r, o) => { zap(r, o, 0, .12, 1, 31); zap(r, o, .17, .05, .7, 13); const x = r.osc('sawtooth', 120, .2, .7, r.filt('lowpass', 900, 1, r.env(.2, .01, .5, .6, o))); x.frequency.setValueAtTime(120, .2); x.frequency.exponentialRampToValueAtTime(28, .85); });
  S('shimmer', 'Vút ngân', 'chuyen', 1.3, (r, o) => { const g = r.c.createGain(); g.gain.setValueAtTime(.001, 0); g.gain.exponentialRampToValueAtTime(1, .15); g.gain.exponentialRampToValueAtTime(.001, .4); g.connect(o); const f = r.filt('bandpass', 1500, .6, g); f.frequency.setValueAtTime(1500, 0); f.frequency.exponentialRampToValueAtTime(7000, .16); r.nz(0, .42, f); for (const [q, v] of [[3100, .05], [5220, .045], [6480, .035], [8890, .02]]) r.osc('sine', q, .13, 1.1, r.env(.13, .01, v, 1, o)); });
  Studio.findTransition('slices').sfx = 'zapmini';

  /* ---- Chữ và kiểu dựng ---- */
  Studio.Titles.LIST.push({ id: 'phim-ret', cat: 'phim', name: 'Nhiễu đỏ', y: .42, parts: [{ text: 'SÂN BAY', font: 'Anton', size: 15, color: '#ff1f1f', shadow: 15, ain: 'glitch', aout: 'glitch', ad: .45 }, { text: '📍 | ' + new Date().toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' }), font: 'Be Vietnam Pro', size: 4.4, dy: 12, at: .45, shadow: 35, ain: 'fade' }], len: 3 });
  Studio.Auto.TEMPLATES.push({ id: 'retret', name: 'Rẹt rẹt điện', about: 'Tiếng rẹt, nét điện, cháy màu, tắt nền còn người', music: 'edm', beats: [4, 4, 4, 2, 4, 2], trs: ['glowin', 'stay', 'rgbwhip', 'spark', 'flick', 'burnhit'], zap: true, pulse: 0, adjust: { contrast: 14, vibrance: 14, highlights: -8, sharpen: 22 }, effects: [], hits: ['strobeinv'], each: 24, hold: .5, moves: ['none', 'in', 'hand', 'out'], title: 'CHUYẾN ĐI', tt: 'phim-ret', end: '', text: { font: 'Anton', size: 14, shadow: 35, color: '#ff1f1f' }, ain: 'glitch', aout: 'glitch' });
})();
