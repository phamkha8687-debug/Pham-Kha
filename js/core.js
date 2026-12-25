/* Lõi: danh sách hiệu ứng + bộ dựng hình WebGL2. Không cần cài gì, chạy thẳng trong trình duyệt. */
window.Studio = { effects: [], looks: [] };
Studio.effect = def => Studio.effects.push(def);
Studio.look = def => Studio.looks.push(def);
Studio.findEffect = id => Studio.effects.find(e => e.id === id);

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
  uniform float exposure,contrast,highlights,shadows,temp,tint,saturation,vibrance,sharpen,fade;
  void main(){ vec3 c=src(vUv);
    if(sharpen!=0.){ vec2 d=1.6*px/res; d=max(d,1./res);
      vec3 b=(src(vUv+vec2(d.x,0.))+src(vUv-vec2(d.x,0.))+src(vUv+vec2(0.,d.y))+src(vUv-vec2(0.,d.y)))*.25;
      c=clamp(c+(c-b)*sharpen*2.5,0.,1.); }
    vec3 o=toLab(toSrgb(toLin(c)*exp2(exposure*1.6)));
    float L=o.x;
    L+=shadows*.28*L*pow(1.-L,2.)*3.; L+=highlights*.3*L*L*(1.-L)*3.;
    L=mix(L, L+(L-.55)*.9*(1.-abs(2.*L-1.)*.6), contrast);
    o.yz+=vec2(.012,.05)*temp+vec2(.05,-.012)*tint;
    float ch=length(o.yz);
    o.yz*=max(0.,(1.+saturation)*(1.+vibrance*(1.-smoothstep(0.,.2,ch))));
    o.x=mix(L,.16+L*.8,fade);
    outColor=vec4(fromLab(o),1.); }`;

  const COPY = HEAD + `void main(){ outColor=vec4(src(vUv),1.); }`;

  let canvas, gl, vao, input, lutTex, lutKey, targets = [], tw = 0, th = 0;
  const progs = new Map();

  function init() {
    canvas = document.createElement('canvas');
    gl = canvas.getContext('webgl2', { preserveDrawingBuffer: true, antialias: false });
    if (!gl) throw new Error('Trình duyệt này không hỗ trợ WebGL2. Hãy cập nhật Chrome, Edge, Firefox hoặc Safari.');
    canvas.addEventListener('webglcontextlost', e => e.preventDefault());
    canvas.addEventListener('webglcontextrestored', () => { progs.clear(); texA = texB = null; tw = th = 0; lutKey = null; setup(); Studio.onRestore?.(); });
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
      for (const k in u) Array.isArray(u[k]) ? gl.uniform3fv(loc(k), u[k]) : gl.uniform1f(loc(k), u[k]);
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
  let texA, texB;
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
  const maxSide = () => { if (!canvas) init(); return gl.getParameter(gl.MAX_TEXTURE_SIZE); };
  return { render, mix, maxSide };
})();
