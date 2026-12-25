/* Hiệu ứng động. video: true nghĩa là chỉ hiện ở trang Video, vì ảnh tĩnh không thấy gì. */
Studio.effect({ id: 'bokeh', name: 'Đốm sáng bay', params: [
  { id: 'amount', name: 'Độ mạnh', min: 0, max: 1, def: .55 }, { id: 'size', name: 'Cỡ đốm', min: 20, max: 160, def: 70 }, { id: 'color', name: 'Màu', type: 'color', def: '#ffd9a0' }],
  glsl: `vec3 fx(vec2 uv){ vec3 c=src(uv); vec2 p=uv*res/px; float s=0.;
    for(int k=0;k<3;k++){ float z=p_size*(3.2+float(k)*1.3); vec2 q=p+vec2(float(k)*417.,-time*(30.+18.*float(k))), g=floor(q/z), f=fract(q/z)-.5; float h=hash(g+float(k)*13.); if(h>.45) continue;
      vec2 o=(vec2(hash(g+3.),hash(g+5.))-.5)*.45+.05*sin(time*vec2(.7,.9)+h*30.); float r=.12+.1*hash(g+9.), d=length(f-o);
      s+=(smoothstep(r,r*.8,d)*.5+smoothstep(r*.12,0.,abs(d-r*.9))*.25)*(.55+.45*sin(time*1.7+h*40.)); }
    return 1.-(1.-c)*(1.-clamp(p_color*s*p_amount,0.,1.)); }` });

Studio.effect({ id: 'shake', name: 'Rung máy', video: true, params: [
  { id: 'amount', name: 'Độ mạnh', min: 0, max: 1, def: .35 }, { id: 'speed', name: 'Tốc độ', min: 1, max: 20, def: 7 }],
  glsl: `vec3 fx(vec2 uv){ float t=time*p_speed; vec2 o=vec2(noise(vec2(t,1.))+noise(vec2(t*2.1,5.))*.5-.75,noise(vec2(t,9.))+noise(vec2(t*2.1,13.))*.5-.75)*.05*p_amount;
    float a=(noise(vec2(t*.7,21.))-.5)*.05*p_amount; vec2 d=(uv-.5)*res; d=mat2(cos(a),-sin(a),sin(a),cos(a))*d/res; return src(d*(1.-.11*p_amount)+.5+o*.7); }` });

Studio.effect({ id: 'strobe', name: 'Đèn chớp', video: true, params: [
  { id: 'amount', name: 'Độ mạnh', min: 0, max: 1, def: .45 }, { id: 'speed', name: 'Lần mỗi giây', min: .5, max: 3, def: 2 }, { id: 'color', name: 'Màu', type: 'color', def: '#ffffff' }],
  glsl: `vec3 fx(vec2 uv){ float k=exp(-7.*fract(time*p_speed)); return mix(src(uv),p_color,k*p_amount*.8); }` });

Studio.effect({ id: 'flicker', name: 'Phim giật', video: true, params: [
  { id: 'amount', name: 'Độ mạnh', min: 0, max: 1, def: .4 }],
  glsl: `vec3 fx(vec2 uv){ float n=tick(14.); vec2 o=vec2(0.,(hash(vec2(n,3.))-.5)*.012*p_amount); vec3 c=src((uv-.5)*(1.-.012*p_amount)+.5+o); return c*(1.+(hash(vec2(n,7.))-.5)*.28*p_amount); }` });

Studio.effect({ id: 'heartbeat', name: 'Nhịp phóng', video: true, params: [
  { id: 'amount', name: 'Độ mạnh', min: 0, max: 1, def: .4 }, { id: 'bpm', name: 'Nhịp mỗi phút', min: 50, max: 180, step: 1, def: 120 }],
  glsl: `vec3 fx(vec2 uv){ float k=exp(-6.*fract(time*p_bpm/60.))*p_amount; vec2 d=(uv-.5)*(1.-.12*k); vec2 r=d*.03*k; return vec3(src(d+.5+r).r,src(d+.5).g,src(d+.5-r).b); }` });
