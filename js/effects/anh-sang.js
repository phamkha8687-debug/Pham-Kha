/* Hiệu ứng ánh sáng và làm mờ */
Studio.effect({ id: 'glow', name: 'Phát sáng', params: [
  { id: 'amount', name: 'Độ mạnh', min: 0, max: 1, def: .5 }, { id: 'radius', name: 'Độ lan', min: 5, max: 120, def: 50 }, { id: 'from', name: 'Từ vùng sáng', min: 0, max: .9, def: .45 }],
  glsl: `vec3 fx(vec2 uv){ vec3 c=src(uv), s=vec3(0.); float w=0.;
    for(int i=0;i<64;i++){ float t=sqrt((float(i)+.5)/64.),a=float(i)*2.39996,k=exp(-2.*t*t);
      vec3 q=src(uv+vec2(cos(a),sin(a))*t*p_radius*px/res); s+=q*smoothstep(p_from,min(1.,p_from+.35),luma(q))*k; w+=k; }
    s=s/w*p_amount*1.4; return 1.-(1.-c)*(1.-clamp(s,0.,1.)); }` });

Studio.effect({ id: 'soft', name: 'Mơ màng', params: [
  { id: 'amount', name: 'Độ mạnh', min: 0, max: 1, def: .5 }, { id: 'radius', name: 'Độ mềm', min: 3, max: 60, def: 22 }],
  glsl: `vec3 fx(vec2 uv){ vec3 c=src(uv), b=blurAt(uv,p_radius); return mix(c, 1.-(1.-c*.92)*(1.-b*.45), p_amount); }` });

Studio.effect({ id: 'lightleak', name: 'Rò sáng', params: [
  { id: 'amount', name: 'Độ mạnh', min: 0, max: 1, def: .6 }, { id: 'angle', name: 'Hướng', min: 0, max: 360, step: 1, def: 25 }, { id: 'size', name: 'Độ rộng', min: .1, max: 1, def: .45 },
  { id: 'c1', name: 'Màu 1', type: 'color', def: '#ff5a1f' }, { id: 'c2', name: 'Màu 2', type: 'color', def: '#ffd27a' }],
  glsl: `vec3 fx(vec2 uv){ vec3 c=src(uv); float a=radians(p_angle); vec2 d=vec2(cos(a),sin(a));
    float t=dot(uv-.5,d)/(abs(d.x)+abs(d.y))+.5; t+=(noise(uv*2.3+p_angle+time*.35)-.5)*.35+.07*sin(time*1.1);
    float k=smoothstep(1.-p_size,1.05,t); vec3 l=mix(p_c1,p_c2,smoothstep(.45,1.,k))*k*p_amount*1.2;
    return 1.-(1.-c)*(1.-clamp(l,0.,1.)); }` });

Studio.effect({ id: 'vignette', name: 'Tối góc', params: [
  { id: 'amount', name: 'Độ mạnh', min: -1, max: 1, def: .5 }, { id: 'size', name: 'Vùng giữa', min: 0, max: 1, def: .45 }],
  glsl: `vec3 fx(vec2 uv){ vec3 c=src(uv); float k=smoothstep(p_size*.8,1.15,length(uv-.5)*1.414);
    return p_amount>0. ? c*(1.-k*p_amount*.9) : mix(c,vec3(1.),-k*p_amount*.85); }` });

Studio.effect({ id: 'blur', name: 'Làm mờ', params: [
  { id: 'radius', name: 'Độ mờ', min: 0, max: 80, def: 18 }, { id: 'keep', name: 'Giữ nét ở giữa', min: 0, max: 1, def: 0 }],
  glsl: `vec3 fx(vec2 uv){ vec2 d=(uv-.5)*res/min(res.x,res.y); float k=p_keep<=0. ? 1. : smoothstep(p_keep*.5,p_keep*.5+.3,length(d)); return blurAt(uv,p_radius*k); }` });

Studio.effect({ id: 'zoomblur', name: 'Lao tới', params: [
  { id: 'amount', name: 'Độ mạnh', min: 0, max: 1, def: .4 }, { id: 'keep', name: 'Giữ nét ở giữa', min: 0, max: 1, def: .3 }],
  glsl: `vec3 fx(vec2 uv){ vec2 d=uv-.5; float k=smoothstep(p_keep*.5,p_keep*.5+.35,length(d)); vec3 s=vec3(0.); float j=hash(gl_FragCoord.xy);
    for(int i=0;i<40;i++) s+=src(uv-d*(float(i)+j)/40.*p_amount*.5*k); return s/40.; }` });
