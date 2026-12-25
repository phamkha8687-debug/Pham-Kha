/* Hiệu ứng phim và băng từ */
Studio.effect({ id: 'grain', name: 'Hạt phim', params: [
  { id: 'amount', name: 'Độ mạnh', min: 0, max: 1, def: .35 }, { id: 'size', name: 'Cỡ hạt', min: 1, max: 6, def: 1.6 }, { id: 'color', name: 'Hạt màu', min: 0, max: 1, def: .15 }],
  glsl: `vec3 fx(vec2 uv){ vec3 c=src(uv); vec2 p=uv*res/(px*p_size)+tick(24.)*vec2(37.3,91.7);
    float g=noise(p)+noise(p*1.9+17.)-1.; vec3 n=vec3(g, noise(p+91.)+noise(p*1.9+43.)-1., noise(p+37.)+noise(p*1.9+71.)-1.);
    float l=luma(c); return c+mix(vec3(g),n,p_color)*p_amount*.42*(1.-abs(l-.45)*1.1); }` });

Studio.effect({ id: 'dust', name: 'Bụi xước', params: [
  { id: 'amount', name: 'Độ mạnh', min: 0, max: 1, def: .6 }, { id: 'density', name: 'Mật độ', min: 0, max: 1, def: .4 }],
  glsl: `vec3 fx(vec2 uv){ vec3 c=src(uv); vec2 p=uv*res/px+tick(9.)*vec2(613.,257.); float d=0.;
    for(int i=0;i<2;i++){ float s=i==0?46.:95.; vec2 q=p+float(i)*331., g=floor(q/s), f=fract(q/s); float r=hash(g+7.);
      if(r<p_density*.35){ vec2 o=vec2(hash(g+1.),hash(g+2.))*.6+.2; float a=hash(g+3.)*6.28; vec2 v=mat2(cos(a),-sin(a),sin(a),cos(a))*(f-o); v.x*=mix(.15,1.,hash(g+4.));
        d=max(d,1.-smoothstep(.03,.075,length(v)+.03*noise(q*.3))); } }
    float x=uv.x*res.x/px+tick(5.)*433., col=floor(x/70.); if(hash(vec2(col,5.))<p_density*.3){ float k=abs(fract(x/70.)-.5-.2*(noise(vec2(col,uv.y*3.))-.5));
      d=max(d,(1.-smoothstep(.004,.014,k))*.55*step(.35,noise(vec2(col*9.,uv.y*6.)))); }
    return mix(c,vec3(.96,.93,.87),d*p_amount); }` });

Studio.effect({ id: 'vhs', name: 'Băng VHS', params: [
  { id: 'amount', name: 'Độ mạnh', min: 0, max: 1, def: .6 }, { id: 'lines', name: 'Sọc ngang', min: 0, max: 1, def: .4 }, { id: 'shift', name: 'Lệch màu', min: 0, max: 30, def: 9 }],
  glsl: `vec3 fx(vec2 uv){ float row=floor(uv.y*res.y/(px*3.)); float w=(noise(vec2(row*.13,3.+tick(12.)))-.5)*7.*p_amount;
    float tear=smoothstep(.06,.0,abs(uv.y-.09-.8*fract(time*.17)))*p_amount; w+=tear*(hash(vec2(row,9.+tick(12.)))-.3)*60.;
    vec2 o=vec2(w*px/res.x,0.); vec3 c=src(uv+o); vec3 y=vec3(luma(c)), s=vec3(0.);
    for(int i=-4;i<=4;i++) s+=src(uv+o+vec2((float(i)*2.2+p_shift)*px/res.x,0.)); s/=9.;
    vec3 v=y+(s-vec3(luma(s)))*1.25; v+=(hash(vec2(floor(uv.x*res.x/(px*5.)),row+tick(24.)*7.))-.5)*.13*p_amount;
    v*=1.-p_lines*.35*(.5+.5*cos(uv.y*res.y/(px*3.)*3.14159)); v=v*.93+.045;
    return mix(c,v,min(1.,p_amount*1.6)); }` });

Studio.effect({ id: 'crt', name: 'Màn hình cũ', params: [
  { id: 'curve', name: 'Độ cong', min: 0, max: 1, def: .4 }, { id: 'lines', name: 'Đường quét', min: 0, max: 1, def: .5 }, { id: 'size', name: 'Cỡ điểm', min: 3, max: 14, def: 5 }],
  glsl: `vec3 fx(vec2 uv){ vec2 d=uv*2.-1.; d*=1.+dot(d.yx,d.yx)*p_curve*.09; vec2 q=d*.5+.5;
    vec3 c=src(q); float y=q.y*res.y/(px*p_size), x=q.x*res.x/(px*p_size);
    c*=1.-p_lines*.55*(.5+.5*cos(y*6.28318)); vec3 m=.5+.5*cos(6.28318*(x+vec3(0.,.333,.667))); c*=mix(vec3(1.),.72+.56*m,p_lines); c*=1.+p_lines*.35;
    vec2 e=smoothstep(vec2(0.),vec2(.012),q)*smoothstep(vec2(0.),vec2(.012),1.-q); return c*e.x*e.y; }` });

Studio.effect({ id: 'filmborder', name: 'Viền phim', params: [
  { id: 'size', name: 'Độ dày', min: 5, max: 120, def: 45 }, { id: 'round', name: 'Bo góc', min: 0, max: 100, def: 25 }, { id: 'rough', name: 'Mép sờn', min: 0, max: 1, def: .4 }, { id: 'color', name: 'Màu viền', type: 'color', def: '#0c0b0a' }],
  glsl: `vec3 fx(vec2 uv){ vec2 p=(uv-.5)*res/px, h=.5*res/px-p_size; vec2 q=abs(p)-h+p_round; float d=length(max(q,0.))+min(max(q.x,q.y),0.)-p_round;
    d+=(noise(p*.09)+noise(p*.35)*.5-.75)*p_rough*14.; return mix(src(uv),p_color,smoothstep(-1.,1.5,d)); }` });
