/* Hiệu ứng nhiễu, biến dạng và đồ hoạ */
Studio.effect({ id: 'glitch', name: 'Nhiễu sóng', params: [
  { id: 'amount', name: 'Độ mạnh', min: 0, max: 1, def: .5 }, { id: 'seed', name: 'Kiểu nhiễu', min: 0, max: 50, step: 1, def: 7 }],
  glsl: `vec3 fx(vec2 uv){ float s=p_seed*13.7+tick(8.)*5.3, o=0.;
    for(int i=1;i<=3;i++){ float b=floor(uv.y*float(i)*9.+s); if(hash(vec2(b,s+float(i)))>.72) o+=(hash(vec2(b,s+8.))-.5)*.22*p_amount; }
    float k=(.004+abs(o)*.18)*p_amount*2.; vec2 u=uv+vec2(o,0.); vec3 c=vec3(src(u+vec2(k,0.)).r,src(u).g,src(u-vec2(k,0.)).b);
    vec2 g=floor(uv*vec2(14.,34.)+s); if(hash(g)>1.-.035*p_amount) c=c.gbr*1.15; return c; }` });

Studio.effect({ id: 'rgbsplit', name: 'Tách màu', params: [
  { id: 'amount', name: 'Khoảng cách', min: 0, max: 40, def: 8 }, { id: 'angle', name: 'Hướng', min: 0, max: 360, step: 1, def: 0 }, { id: 'edge', name: 'Chỉ ở rìa', min: 0, max: 1, def: 0 }],
  glsl: `vec3 fx(vec2 uv){ float a=radians(p_angle); vec2 d=vec2(cos(a),sin(a)); vec2 r=(uv-.5)*2.; d=mix(d,r,p_edge)*p_amount*px/res;
    return vec3(src(uv+d).r,src(uv).g,src(uv-d).b); }` });

Studio.effect({ id: 'pixel', name: 'Điểm ảnh', params: [
  { id: 'size', name: 'Cỡ ô', min: 4, max: 80, def: 16 }, { id: 'levels', name: 'Số bậc màu', min: 3, max: 32, step: 1, def: 32 }],
  glsl: `vec3 fx(vec2 uv){ vec2 s=p_size*px/res, g=floor(uv/s); vec3 c=vec3(0.); for(int i=0;i<9;i++) c+=src((g+(vec2(float(i%3),float(i/3))+.5)/3.)*s); return floor(c/9.*(p_levels-1.)+.5)/(p_levels-1.); }` });

Studio.effect({ id: 'halftone', name: 'Chấm truyện tranh', params: [
  { id: 'size', name: 'Cỡ chấm', min: 4, max: 40, def: 11 }, { id: 'mix', name: 'Giữ màu gốc', min: 0, max: 1, def: .6 }, { id: 'ink', name: 'Màu mực', type: 'color', def: '#1b1a2e' }, { id: 'paper', name: 'Màu giấy', type: 'color', def: '#fff4dc' }],
  glsl: `vec3 fx(vec2 uv){ mat2 m=mat2(.7071,-.7071,.7071,.7071); vec2 p=m*(uv*res/px)/p_size, g=floor(p)+.5; vec2 u=(g*p_size*m)*px/res; vec3 s=src(u);
    float r=sqrt(1.-luma(s))*.72, k=smoothstep(r-.07,r+.07,length(p-g)); vec3 paper=mix(p_paper,clamp(s*1.35+.08,0.,1.),p_mix); return mix(p_ink,paper,k); }` });

Studio.effect({ id: 'duotone', name: 'Hai tông màu', params: [
  { id: 'amount', name: 'Độ mạnh', min: 0, max: 1, def: 1 }, { id: 'dark', name: 'Màu tối', type: 'color', def: '#1a1147' }, { id: 'light', name: 'Màu sáng', type: 'color', def: '#ffb38a' }],
  glsl: `vec3 fx(vec2 uv){ vec3 c=src(uv); return mix(c,mix(p_dark,p_light,smoothstep(.02,.95,pow(luma(c),.75))),p_amount); }` });

Studio.effect({ id: 'mirror', name: 'Gương', params: [
  { id: 'mode', name: 'Kiểu (ngang, dọc, bốn góc)', min: 0, max: 2, step: 1, def: 0 }, { id: 'pos', name: 'Vị trí', min: .2, max: .8, def: .5 }],
  glsl: `vec3 fx(vec2 uv){ vec2 m=p_pos-abs(uv-.5); vec2 q=uv; if(p_mode<.5||p_mode>1.5) q.x=m.x; if(p_mode>.5) q.y=m.y; return src(1.-abs(1.-abs(q))); }` });

Studio.effect({ id: 'sketch', name: 'Nét vẽ', params: [
  { id: 'amount', name: 'Độ đậm nét', min: .5, max: 6, def: 2.5 }, { id: 'width', name: 'Bề rộng nét', min: .8, max: 5, def: 1.6 }, { id: 'keep', name: 'Giữ màu gốc', min: 0, max: 1, def: 0 }],
  glsl: `float L(vec2 u){ return sqrt(luma(src(u))); }
  vec3 fx(vec2 uv){ vec2 d=p_width*px/res; d=max(d,1./res); float gx=L(uv+vec2(d.x,0.))-L(uv-vec2(d.x,0.)), gy=L(uv+vec2(0.,d.y))-L(uv-vec2(0.,d.y));
    float e=clamp(length(vec2(gx,gy))*p_amount*1.6-.05,0.,1.); return mix(vec3(.97,.96,.93),src(uv),p_keep)*(1.-e*.9); }` });
