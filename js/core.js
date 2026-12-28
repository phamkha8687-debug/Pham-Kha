/* Lõi: danh sách hiệu ứng + bộ dựng hình WebGL2. Không cần cài gì, chạy thẳng trong trình duyệt. */
window.Studio = { effects: [], looks: [] };
Studio.effect = def => Studio.effects.push(def);
Studio.look = def => Studio.looks.push(def);
Studio.findEffect = id => Studio.effects.find(e => e.id === id);

/* Bảng màu .cube đã nạp: id -> {size, data RGBA}. */
Studio.Cubes = new Map();
Studio.readCube = text => {
  let n = 0, lo = [0, 0, 0], hi = [1, 1, 1]; const v = []; for (const raw of text.split(/\r?\n/)) { const l = raw.trim(); if (!l || l[0] === '#') continue; const p = l.split(/\s+/); if (p[0] === 'LUT_3D_SIZE') n = +p[1]; else if (p[0] === 'DOMAIN_MIN') lo = p.slice(1, 4).map(Number); else if (p[0] === 'DOMAIN_MAX') hi = p.slice(1, 4).map(Number); else if (p[0] === 'LUT_1D_SIZE') throw new Error('File này là bảng màu 1D. Web chỉ đọc được bảng 3D.'); else if (/^[-+.\d]/.test(p[0]) && p.length >= 3) v.push(+p[0], +p[1], +p[2]); }
  if (n < 2 || n > 65 || v.length !== n ** 3 * 3 || v.some(q => !isFinite(q))) throw new Error('File .cube này bị thiếu hoặc sai số liệu.'); if (lo.some(q => q) || hi.some(q => q !== 1)) throw new Error('File .cube này dùng dải màu đặc biệt, web chưa hỗ trợ.');
  const d = new Float32Array(n ** 3 * 4); for (let i = 0; i < n ** 3; i++) { d[i * 4] = v[i * 3]; d[i * 4 + 1] = v[i * 3 + 1]; d[i * 4 + 2] = v[i * 3 + 2]; d[i * 4 + 3] = 1; } return { size: n, data: d };
};

Studio.GL = (() => {
  const VERT = `#version 300 es
  in vec2 p; out vec2 vUv; void main(){ vUv = p*.5+.5; gl_Position = vec4(p,0.,1.); }`;

  // Hàm dùng chung cho mọi hiệu ứng. px = 1/1000 cạnh ngắn, nhờ vậy ảnh xem trước và ảnh xuất giống nhau.
  const HEAD = `#version 300 es
  precision highp float; in vec2 vUv; out vec4 outColor;
  uniform sampler2D tex; uniform vec2 res; uniform float px, time;
  vec3 src(vec2 uv){ return texture(tex, clamp(uv,0.,1.)).rgb; }
  float luma(vec3 c){ return dot(c, vec3(.2126,.7152,.0722)); }
  float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
  float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
  float tick(float fps){ return mod(floor(time*fps),512.); } // số khung nhiễu, ảnh tĩnh luôn là 0
  vec3 blurAt(vec2 uv, float r){ // r tính theo px
    vec3 s=src(uv); float w=1.;
    for(int i=1;i<64;i++){ float t=sqrt(float(i)/64.), a=float(i)*2.39996, k=exp(-2.*t*t);
      s+=src(uv+vec2(cos(a),sin(a))*t*r*px/res)*k; w+=k; }
    return s/w; }
  `;

  const OKLAB = `
  vec3 toLin(vec3 c){ return mix(c/12.92, pow((c+.055)/1.055, vec3(2.4)), step(.04045,c)); }
  vec3 toSrgb(vec3 c){ c=clamp(c,0.,1.); return mix(c*12.92, 1.055*pow(c,vec3(1./2.4))-.055, step(.0031308,c)); }
  vec3 toLab(vec3 c){ c=toLin(c);
    vec3 m=pow(max(vec3(dot(c,vec3(.4122214708,.5363325363,.0514459929)),dot(c,vec3(.2119034982,.6806995451,.1073969566)),dot(c,vec3(.0883024619,.2817188376,.6299787005))),0.),vec3(1./3.));
    return vec3(dot(m,vec3(.2104542553,.7936177850,-.0040720468)),dot(m,vec3(1.9779984951,-2.4285922050,.4505937099)),dot(m,vec3(.0259040371,.7827717662,-.8086757660))); }
  vec3 fromLab(vec3 o){ vec3 m=vec3(o.x+.3963377774*o.y+.2158037573*o.z,o.x-.1055613458*o.y-.0638541728*o.z,o.x-.0894841775*o.y-1.2914855480*o.z); m=m*m*m;
    return toSrgb(vec3(dot(m,vec3(4.0767416621,-3.3077115913,.2309699292)),dot(m,vec3(-1.2684380046,2.6097574011,-.3413193965)),dot(m,vec3(-.0041960863,-.7034186147,1.7076147010)))); }
  `;

  const MATCH = HEAD + OKLAB + `
  uniform sampler2D lut; uniform float strength, skin;
  void main(){ vec3 c=src(vUv), o=toLab(c);
    float x=clamp(o.x,0.,1.)*255.; int i=int(x);
    vec4 l=mix(texelFetch(lut,ivec2(i,0),0),texelFetch(lut,ivec2(min(i+1,255),0),0),fract(x));
    vec3 n=vec3(l.r, o.yz*l.a+l.gb);
    float h=atan(o.z,o.y), ch=length(o.yz);
    float s=smoothstep(.1,.45,h)*(1.-smoothstep(1.25,1.6,h))*smoothstep(.02,.05,ch)*(1.-smoothstep(.16,.22,ch))*smoothstep(.25,.4,o.x);
    // Chặn màu bị cháy, rồi giữ da (cả màu lẫn một phần độ sáng) gần ảnh gốc.
    float nc=length(n.yz), lim=max(ch*1.15,.13); if(nc>lim) n.yz*=(lim+(nc-lim)*.25)/nc;
    n.yz=mix(n.yz,o.yz,s*skin); n.x=mix(n.x,o.x,s*skin*.5);
    outColor=vec4(fromLab(mix(o,n,strength)),1.); }`;

  const ADJUST = HEAD + OKLAB + `
  uniform float exposure,contrast,highlights,shadows,whites,blacks,temp,tint,saturation,vibrance,sharpen,fade;
  void main(){ vec3 c=src(vUv);
    if(sharpen!=0.){ vec2 d=1.6*px/res; d=max(d,1./res);
      vec3 b=(src(vUv+vec2(d.x,0.))+src(vUv-vec2(d.x,0.))+src(vUv+vec2(0.,d.y))+src(vUv-vec2(0.,d.y)))*.25;
      c=clamp(c+(c-b)*sharpen*2.5,0.,1.); }
    vec3 o=toLab(toSrgb(toLin(c)*exp2(exposure*1.6)));
    float L=o.x;
    L+=shadows*.28*L*pow(1.-L,2.)*3.; L+=highlights*.3*L*L*(1.-L)*3.;
    L=mix(L, L+(L-.55)*.9*(1.-abs(2.*L-1.)*.6), contrast);
    L+=whites*.2*smoothstep(.5,1.,L)+blacks*.18*(1.-smoothstep(0.,.45,L));
    o.yz+=vec2(.012,.05)*temp+vec2(.05,-.012)*tint;
    float ch=length(o.yz);
    o.yz*=max(0.,(1.+saturation)*(1.+vibrance*(1.-smoothstep(0.,.2,ch))));
    o.x=mix(L,.16+L*.8,fade);
    outColor=vec4(fromLab(o),1.); }`;

  /* Chỉnh riêng từng dải màu: 8 dải, mỗi dải [đổi sắc, độ đậm, độ sáng] từ -1 đến 1 */
  const HSL = HEAD + `
  uniform vec3 band[8];
  vec3 toHsl(vec3 c){ float a=max(c.r,max(c.g,c.b)), b=min(c.r,min(c.g,c.b)), d=a-b, l=(a+b)*.5, h=0.; if(d>1e-5){ if(a==c.r) h=mod((c.g-c.b)/d,6.); else if(a==c.g) h=(c.b-c.r)/d+2.; else h=(c.r-c.g)/d+4.; } return vec3(h/6., d<1e-5?0.:d/(1.-abs(2.*l-1.)+1e-5), l); }
  vec3 toRgb(vec3 h){ vec3 k=clamp(abs(mod(h.x*6.+vec3(0.,4.,2.),6.)-3.)-1.,0.,1.); return h.z+h.y*(k-.5)*(1.-abs(2.*h.z-1.)); }
  void main(){ vec3 c=src(vUv), h=toHsl(c); float ce[8]=float[8](0.,.083,.166,.333,.5,.625,.764,.889); vec3 s=vec3(0.); float w=0.;
    for(int i=0;i<8;i++){ float d=abs(h.x-ce[i]); d=min(d,1.-d); float g=exp(-pow(d/.055,2.)); s+=band[i]*g; w+=g; } s*=1./max(w,.35)*smoothstep(.04,.2,h.y);
    h.x=fract(h.x+s.x*.09+1.); h.y=clamp(h.y*(1.+s.y),0.,1.); h.z=clamp(h.z+s.z*.28*(1.-abs(2.*h.z-1.))*(.3+h.y),0.,1.); outColor=vec4(clamp(toRgb(h),0.,1.),1.); }`;
  /* Nhuộm màu riêng cho vùng tối, vùng giữa, vùng sáng */
  const TONE = HEAD + `
  uniform vec3 cs,cm,ch; uniform float ks,km,kh;
  void main(){ vec3 c=src(vUv); float l=luma(c), a=(1.-smoothstep(0.,.5,l))*ks, d=smoothstep(.5,1.,l)*kh, m=(1.-abs(2.*l-1.))*km;
    c+=(cs-luma(cs))*a*.55+(cm-luma(cm))*m*.45+(ch-luma(ch))*d*.55; outColor=vec4(clamp(c,0.,1.),1.); }`;
  /* Bảng màu .cube */
  const CUBE = HEAD + `
  uniform highp sampler3D cube; uniform float k_, n_;
  void main(){ vec3 c=src(vUv), q=clamp(c,0.,1.)*(n_-1.)/n_+.5/n_; outColor=vec4(clamp(mix(c,texture(cube,q).rgb,k_),0.,1.),1.); }`;
  /* Xoá phông một màu, khử ám màu ở viền. Ra màu đã nhân độ trong. */
  const KEY = HEAD + `
  uniform vec3 kc; uniform float tol,sof,spill;
  vec2 cc(vec3 c){ return vec2(-.168736*c.r-.331264*c.g+.5*c.b,.5*c.r-.418688*c.g-.081312*c.b); }
  void main(){ vec4 t=texture(tex,vUv); vec3 c=t.a>0.?t.rgb:vec3(0.); float d=0.; vec2 o=1./res, k=cc(kc); for(int x=-1;x<=1;x++) for(int y=-1;y<=1;y++) d+=distance(cc(texture(tex,clamp(vUv+vec2(x,y)*o,0.,1.)).rgb),k); d/=9.;
    float a=smoothstep(tol*.45,tol*.45+.01+sof*.3,d)*t.a; float g=max(kc.g,kc.b)==kc.g?c.g:c.b, m=max(kc.g,kc.b)==kc.g?max(c.r,c.b):max(c.r,c.g); float over=max(0.,g-m)*spill; if(max(kc.g,kc.b)==kc.g) c.g-=over; else c.b-=over; c+=over*.35;
    outColor=vec4(c*a,a); }`;

  /* Đường cong: bảng 256 mức cho từng kênh */
  const CURVE = HEAD + `
  uniform sampler2D curve;
  void main(){ vec3 c=clamp(src(vUv),0.,1.)*(255./256.)+.5/256.; outColor=vec4(texture(curve,vec2(c.r,.5)).r,texture(curve,vec2(c.g,.5)).g,texture(curve,vec2(c.b,.5)).b,1.); }`;
  /* Nối các điểm [x, y] (0..1) thành đường cong không vượt quá hai đầu */
  function spline(pts) {
    const p = [...pts].sort((a, b) => a[0] - b[0]), n = p.length, out = new Float32Array(256); if (n < 2) return out.map((_, i) => i / 255); const d = [], m = []; for (let i = 0; i < n - 1; i++) d.push((p[i + 1][1] - p[i][1]) / Math.max(1e-4, p[i + 1][0] - p[i][0])); for (let i = 0; i < n; i++) m.push(!i ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 2 / (1 / d[i - 1] + 1 / d[i]));
    for (let i = 0, k = 0; i < 256; i++) { const x = i / 255; if (x <= p[0][0]) { out[i] = p[0][1]; continue; } if (x >= p[n - 1][0]) { out[i] = p[n - 1][1]; continue; } while (x > p[k + 1][0]) k++; const h = p[k + 1][0] - p[k][0], t = (x - p[k][0]) / h, a = t * t, b = a * t; out[i] = Math.min(1, Math.max(0, (2 * b - 3 * a + 1) * p[k][1] + (b - 2 * a + t) * h * m[k] + (3 * a - 2 * b) * p[k + 1][1] + (b - a) * h * m[k + 1])); } return out;
  }
  /* Công thức này không đổi gì thì khỏi qua card đồ hoạ */
  const idle = r => !(r.match?.lut && r.match.strength > 0) && !Object.values(r.adjust || {}).some(v => v) && !bent(r.curve) && !Object.values(r.hsl || {}).some(q => q.some(v => v)) && !(r.tone && (r.tone.ks || r.tone.km || r.tone.kh)) && !(r.pro && Studio.Grade?.active(r.pro)) && !(r.cube?.k && Studio.Cubes.get(r.cube.id)) && !(r.effects || []).some(e => !e.off && Studio.findEffect(e.id));
  const flat = q => !q || q.length === 2 && !q[0][0] && !q[0][1] && q[1][0] === 1 && q[1][1] === 1, bent = c => c && ['rgb', 'r', 'g', 'b'].some(k => !flat(c[k]));
  const COPY = HEAD + `void main(){ outColor=vec4(src(vUv),1.); }`;

  let canvas, gl, vao, input, lutTex, lutKey, targets = [], tw = 0, th = 0;
  const progs = new Map();

  function init() {
    canvas = document.createElement('canvas');
    gl = canvas.getContext('webgl2', { preserveDrawingBuffer: true, antialias: false });
    if (!gl) throw new Error('Trình duyệt này không hỗ trợ WebGL2. Hãy cập nhật Chrome, Edge, Firefox hoặc Safari.');
    canvas.addEventListener('webglcontextlost', e => e.preventDefault());
    canvas.addEventListener('webglcontextrestored', () => { progs.clear(); texA = texB = cubeTex = cubeId = curveTex = curveKey = null; extra.clear(); tw = th = 0; lutKey = null; setup(); Studio.onRestore?.(); });
    setup();
  }
  function setup() {
    vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    input = makeTex(gl.LINEAR); lutTex = makeTex(gl.NEAREST); targets = [];
  }
  function makeTex(filter) {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    return t;
  }
  function program(key, frag) {
    if (progs.has(key)) return progs.get(key);
    const p = gl.createProgram(); let log = '';
    for (const [type, code] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, frag]]) {
      const s = gl.createShader(type); gl.shaderSource(s, code); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) log += gl.getShaderInfoLog(s);
      gl.attachShader(p, s);
    }
    gl.bindAttribLocation(p, 0, 'p'); gl.linkProgram(p);
    let out = null;
    if (gl.getProgramParameter(p, gl.LINK_STATUS)) out = { p, loc: {} };
    else if (!gl.isContextLost()) { console.error('Hiệu ứng lỗi:', key, log || gl.getProgramInfoLog(p)); Studio.onEffectError?.(key); }
    progs.set(key, out); return out;
  }
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);

  function resize(w, h) {
    if (w === tw && h === th) return;
    canvas.width = tw = w; canvas.height = th = h;
    targets.forEach(t => { gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.fbo); });
    targets = [0, 1].map(() => {
      const tex = makeTex(gl.LINEAR); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      const fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      return { tex, fbo };
    });
  }

  function effectFrag(def) {
    const u = def.params.map(p => `uniform ${p.type === 'color' ? 'vec3' : 'float'} p_${p.id};`).join('\n');
    return HEAD + u + '\n' + def.glsl + '\nvoid main(){ outColor=vec4(clamp(fx(vUv),0.,1.),1.); }';
  }

  /* base: canvas ảnh đã cắt. recipe: {match:{lut,strength,skin}, adjust, effects}. Trả về canvas WebGL. */
  function render(base, recipe, time = 0) {
    if (!canvas) init();
    const w = base.width, h = base.height; resize(w, h);
    gl.bindVertexArray(vao); gl.viewport(0, 0, w, h);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, input);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, base);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);

    const passes = [], m = recipe.match, a = recipe.adjust;
    if (m && m.lut && m.strength > 0) passes.push(['#match', MATCH, { strength: m.strength, skin: m.skin }]);
    if (a && Object.values(a).some(v => v)) passes.push(['#adjust', ADJUST, a]);
    if (bent(recipe.curve)) { const c = recipe.curve, key = JSON.stringify([c.rgb, c.r, c.g, c.b]); if (curveKey !== key) { const line = [[0, 0], [1, 1]], all = spline(c.rgb || line), d = new Float32Array(1024); ['r', 'g', 'b'].forEach((k, j) => { const q = spline(c[k] || line); for (let i = 0; i < 256; i++) d[i * 4 + j] = all[Math.round(q[i] * 255)]; }); gl.activeTexture(gl.TEXTURE5); curveTex ||= makeTex(gl.LINEAR); gl.bindTexture(gl.TEXTURE_2D, curveTex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, 256, 1, 0, gl.RGBA, gl.FLOAT, d); curveKey = key; } passes.push(['#curve', CURVE, {}]); }
    if (recipe.hsl && Object.values(recipe.hsl).some(q => q.some(v => v))) passes.push(['#hsl', HSL, { band: new Float32Array([0, 1, 2, 3, 4, 5, 6, 7].flatMap(i => (recipe.hsl[i] || [0, 0, 0]).map(v => v / 100))) }]);
    { const o = recipe.tone; if (o && (o.ks || o.km || o.kh)) passes.push(['#tone', TONE, { cs: hex(o.cs), cm: hex(o.cm), ch: hex(o.ch), ks: o.ks / 100, km: o.km / 100, kh: o.kh / 100 }]); }
    for (const [k, f, u] of recipe.pro ? Studio.Grade?.passes(recipe.pro) || [] : []) passes.push([k, HEAD + OKLAB + f, u]);
    { const q = recipe.cube, d = q && Studio.Cubes.get(q.id); if (d && q.k) { if (cubeId !== q.id) { cubeTex ||= gl.createTexture(); gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_3D, cubeTex); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_R, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_3D, k, v); gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA16F, d.size, d.size, d.size, 0, gl.RGBA, gl.FLOAT, d.data); cubeId = q.id; } passes.push(['#cube', CUBE, { k_: q.k / 100, n_: d.size }]); } }
    for (const e of recipe.effects || []) {
      const def = Studio.findEffect(e.id); if (!def || e.off) continue;
      const u = {}; for (const p of def.params) u['p_' + p.id] = p.type === 'color' ? hex(e.params[p.id]) : e.params[p.id];
      passes.push([def.id, effectFrag(def), u]);
    }
    if (m && m.lut && m.lut !== lutKey) {
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, lutTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 256, 1, 0, gl.RGBA, gl.FLOAT, m.lut); lutKey = m.lut;
    }
    const ready = passes.map(([k, f, u]) => [program(k, f), u]).filter(p => p[0]);
    ready.push([program('#copy', COPY), {}]);
    let from = input;
    ready.forEach(([pr, u], i) => {
      if (!pr) return;
      const last = i === ready.length - 1, t = targets[i % 2];
      gl.bindFramebuffer(gl.FRAMEBUFFER, last ? null : t.fbo);
      gl.useProgram(pr.p);
      const loc = n => n in pr.loc ? pr.loc[n] : (pr.loc[n] = gl.getUniformLocation(pr.p, n));
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, lutTex);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, from);
      gl.uniform1i(loc('tex'), 0); gl.uniform1i(loc('lut'), 1);
      gl.uniform2f(loc('res'), w, h); gl.uniform1f(loc('px'), Math.min(w, h) / 1000); gl.uniform1f(loc('time'), time);
      if (loc('curve')) { gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, curveTex); gl.uniform1i(loc('curve'), 5); gl.activeTexture(gl.TEXTURE0); }
      if (loc('cube')) { gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_3D, cubeTex); gl.uniform1i(loc('cube'), 4); gl.activeTexture(gl.TEXTURE0); }
      for (const k in u) Array.isArray(u[k]) || u[k] instanceof Float32Array ? gl.uniform3fv(loc(k), u[k]) : gl.uniform1f(loc(k), u[k]);
      gl.drawArrays(gl.TRIANGLES, 0, 3); from = t.tex;
    });
    return canvas;
  }
  /* Trộn hai cảnh theo một chuyển cảnh (xem js/transitions.js) */
  const MIX = `
  uniform sampler2D ta,tb; uniform float p_, shut_;
  #define PI 3.14159265
  #define asp (res.x/res.y)
  vec2 mir(vec2 u){ return 1.-abs(mod(u,2.)-1.); }
  vec3 a(vec2 u){ return texture(ta,clamp(u,0.,1.)).rgb; } vec3 b(vec2 u){ return texture(tb,clamp(u,0.,1.)).rgb; }
  vec3 ma(vec2 u){ return texture(ta,mir(u)).rgb; } vec3 mb(vec2 u){ return texture(tb,mir(u)).rgb; }
  float io(float p){ return p<.5?4.*p*p*p:1.-pow(-2.*p+2.,3.)/2.; } float bell(float p){ return sin(clamp(p,0.,1.)*PI); }
  float inside(vec2 u){ return step(0.,u.x)*step(u.x,1.)*step(0.,u.y)*step(u.y,1.); }
  vec2 cam(vec2 u, float s, float r, vec2 o){ vec2 d=(u-.5)*vec2(asp,1.); float c=cos(r), n=sin(r); d=mat2(c,-n,n,c)*d/s; return d/vec2(asp,1.)+.5+o; }
  `;
  let curveTex = null, curveKey = null; const extra = new Map();
  let texA, texB, cubeTex = null, cubeId = null;
  function mix(A, B, def, p) {
    if (!canvas) init(); const w = A.width, h = A.height; resize(w, h); if (!texA || !gl.isTexture(texA)) { texA = makeTex(gl.LINEAR); texB = makeTex(gl.LINEAR); }
    const pr = program('tr:' + def.id, HEAD + MIX + def.glsl + `
      void main(){ if(shut_<=0.){ outColor=vec4(clamp(tr(vUv,p_),0.,1.),1.); return; } vec3 s=vec3(0.); float j=hash(vUv*res)-.5, w=shut_*min(1.,min(p_,1.-p_)*6.);
      for(int i=0;i<16;i++){ float q=p_+((float(i)+j)/15.-.5)*w; s+=tr(vUv,clamp(q,0.,1.)); } outColor=vec4(clamp(s/16.,0.,1.),1.); }`);
    gl.bindVertexArray(vao); gl.viewport(0, 0, w, h); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    [[texA, A], [texB, B]].forEach(([t, c], i) => { gl.activeTexture(gl.TEXTURE2 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); });
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); if (!pr) return p < .5 ? A : B;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.useProgram(pr.p); const loc = n => n in pr.loc ? pr.loc[n] : (pr.loc[n] = gl.getUniformLocation(pr.p, n));
    gl.uniform1i(loc('ta'), 2); gl.uniform1i(loc('tb'), 3); gl.uniform1f(loc('p_'), p); gl.uniform1f(loc('shut_'), def.shutter || 0); gl.uniform2f(loc('res'), w, h); gl.uniform1f(loc('px'), Math.min(w, h) / 1000); gl.uniform1f(loc('time'), p);
    gl.drawArrays(gl.TRIANGLES, 0, 3); return canvas;
  }
  /* Xoá phông: trả về canvas có vùng trong suốt. o: {color, tol, soft, spill} (0..100) */
  function key(img, o) {
    if (!canvas) init(); const w = img.width, h = img.height; resize(w, h); const pr = program('#key', KEY); if (!pr) return img;
    gl.bindVertexArray(vao); gl.viewport(0, 0, w, h); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, input); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.useProgram(pr.p); const loc = n => n in pr.loc ? pr.loc[n] : (pr.loc[n] = gl.getUniformLocation(pr.p, n));
    gl.uniform1i(loc('tex'), 0); gl.uniform2f(loc('res'), w, h); gl.uniform1f(loc('px'), Math.min(w, h) / 1000); gl.uniform1f(loc('time'), 0); gl.uniform3fv(loc('kc'), hex(o.color)); gl.uniform1f(loc('tol'), o.tol / 100); gl.uniform1f(loc('sof'), o.soft / 100); gl.uniform1f(loc('spill'), o.spill / 100);
    gl.drawArrays(gl.TRIANGLES, 0, 3); return canvas;
  }
  /* Chạy một đoạn GLSL riêng. texs: {tên: canvas hoặc {w, h, data Float32 RGBA}}; ảnh vào có đủ độ trong, màu ra phải nhân sẵn độ trong.
     Bảng số nằm ngược chiều dọc với ảnh: đọc bằng vec2(u, 1.-v). */
  function run(id, code, w, h, texs, uni = {}) {
    if (!canvas) init(); resize(w, h); const pr = program(id, HEAD + code); if (!pr) return null; gl.bindVertexArray(vao); gl.viewport(0, 0, w, h); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.useProgram(pr.p);
    const loc = n => n in pr.loc ? pr.loc[n] : (pr.loc[n] = gl.getUniformLocation(pr.p, n)); let i = 6;
    for (const k in texs) { const t = texs[k]; let q = extra.get(k); gl.activeTexture(gl.TEXTURE0 + i); if (!q || !gl.isTexture(q)) extra.set(k, q = makeTex(gl.LINEAR)); gl.bindTexture(gl.TEXTURE_2D, q); if (t.two) { gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, t.w, t.h, 0, gl.RG, gl.UNSIGNED_BYTE, t.two); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); } else if (t.data) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, t.w, t.h, 0, gl.RGBA, gl.FLOAT, t.data); else { gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); } gl.uniform1i(loc(k), i++); }
    gl.uniform2f(loc('res'), w, h); gl.uniform1f(loc('px'), Math.min(w, h) / 1000); gl.uniform1f(loc('time'), uni.time || 0);
    for (const k in uni) { const v = uni[k]; if (typeof v === 'string') gl.uniform3fv(loc(k), hex(v)); else if (Array.isArray(v)) gl['uniform' + v.length + 'fv'](loc(k), v); else gl.uniform1f(loc(k), v); } gl.drawArrays(gl.TRIANGLES, 0, 3); gl.activeTexture(gl.TEXTURE0); return canvas;
  }
  const maxSide = () => { if (!canvas) init(); return gl.getParameter(gl.MAX_TEXTURE_SIZE); };
  return { render, idle, view: () => canvas, mix, key, run, spline, bent, maxSide };
})();
