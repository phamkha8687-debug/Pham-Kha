/* Chỉnh khuôn mặt từ 478 điểm: mịn da, sáng mắt, trắng răng, son, má. Chỉ chỉnh nhẹ bề mặt, không đổi hình khuôn mặt. o: các mức 0..100. */
Studio.Face = (() => {
  const { GL, Ai } = Studio, OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109], EL = [33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246], ER = [263, 249, 390, 373, 374, 380, 381, 382, 362, 398, 384, 385, 386, 387, 388, 466], LO = [61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 409, 270, 269, 267, 0, 37, 39, 40, 185], LI = [78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308, 415, 310, 311, 312, 13, 82, 81, 80, 191], BL = [70, 63, 105, 66, 107, 55, 65, 52, 53, 46], BR = [300, 293, 334, 296, 336, 285, 295, 282, 283, 276];
  const LIST = [['Làn da', [['da', 'Mịn da', 0], ['sang', 'Sáng da', 0], ['quang', 'Giảm quầng mắt', 0], ['ma', 'Má hồng', 0]]], ['Mắt và miệng', [['long', 'Mắt sáng', 0], ['rang', 'Trắng răng', 0], ['son', 'Tô son', 0]]]];
  const SKIN = `
  vec3 soft(sampler2D t, vec2 uv, float r, float tol){ vec3 c=texture(t,uv).rgb, s=c; float w=1.; for(int i=1;i<56;i++){ float q=sqrt(float(i)/56.), a=float(i)*2.39996; vec3 v=texture(t,clamp(uv+vec2(cos(a),sin(a))*q*r/res,0.,1.)).rgb; vec3 d=v-c; float k=exp(-dot(d,d)*tol)*(1.-.5*q); s+=v*k; w+=k; } return s/w; }`;
  const CODE = `
  uniform sampler2D img,m1,m2; uniform float fw,da,sang,quang,ma,longg,rang,son; uniform vec3 mau; ${SKIN}
  void main(){ vec2 uv=vUv; vec4 t=texture(img,uv); vec3 c=t.rgb; vec4 a=texture(m1,uv), b=texture(m2,uv);
    if(da>0.&&a.r>.003){ vec3 s=soft(img,uv,fw*.055,14.), n=soft(img,uv,fw*.012,14.); vec3 q=s+(c-n)*.3; float g=1.-smoothstep(.16,.4,abs(luma(c)-luma(s))); c=mix(c,q,a.r*da*(.35+.6*g)); }
    c=mix(c,1.-(1.-c)*(1.-c*.45),a.r*sang*.75);
    if(quang>0.){ vec3 s=soft(img,uv+vec2(0.,-fw*.06)/res,fw*.05,20.); c=mix(c,max(c,mix(c,s*1.02,.8)),b.g*quang); }
    vec3 bl=1.-(1.-c)*(1.-vec3(.92,.32,.36)*.5); c=mix(c,mix(bl*vec3(1.,.86,.88),c,.35),b.r*ma*.75);
    { float l=luma(c); vec3 e=c+(l-.3)*.28*longg; e=mix(e,1.-(1.-e)*(1.-e*.35),.7*longg); c=mix(c,e,b.b); }
    { float l=luma(c), hi=max(c.r,max(c.g,c.b)), lo=min(c.r,min(c.g,c.b)); float k=a.g*rang*smoothstep(.22,.42,l)*(1.-smoothstep(.45,.75,(hi-lo)/(hi+.01))); vec3 w=mix(c,vec3(l)*vec3(.99,1.,1.03),.8); w=pow(clamp(w,0.,1.),vec3(.78)); c=mix(c,w,k); }
    { float l=luma(c); vec3 k=mau*(.35+1.25*l)+pow(l,4.)*.5; c=mix(c,mix(k,c*mau*1.7,.35),a.b*son*.8); }
    outColor=vec4(clamp(c,0.,1.)*t.a,t.a); }`;
  const mean = (p, l) => { let x = 0, y = 0; for (const i of l) { x += p[i][0]; y += p[i][1]; } return [x / l.length, y / l.length]; };
  /* Vùng mềm từ các đa giác. plus, minus: danh sách đa giác tính theo ô N */
  function area(N, r, plus, minus = []) { const c = Ai.canvas(N, N), x = c.getContext('2d', { willReadFrequently: true }), poly = l => { x.beginPath(); for (const [a, b] of l) x.lineTo(a, b); x.closePath(); x.fill(); }; plus.forEach(poly); x.globalCompositeOperation = 'destination-out'; x.lineJoin = 'round'; minus.forEach(l => { poly(l); x.lineWidth = r * 1.4; x.stroke(); }); const d = x.getImageData(0, 0, N, N).data, f = new Float32Array(N * N); for (let i = 0; i < f.length; i++) f[i] = d[i * 4 + 3] / 255; const q = Math.max(1, Math.round(r)); return Ai.box(Ai.box(f, N, N, q), N, N, q); }
  /* c: ảnh, faces: [[ [x, y] × 478 ]] với x, y là tỉ lệ 0..1 của ảnh. Trả về canvas mới cùng cỡ. */
  function apply(c, faces, o) {
    if (!faces?.length || !Object.entries(o).some(([k, v]) => k !== 'mau' && v)) return c; const out = Ai.canvas(c.width, c.height), X = out.getContext('2d'); X.drawImage(c, 0, 0); const g = k => (o[k] || 0) / 100;
    for (const f0 of faces) {
      const p = f0.map(([x, y]) => [x * c.width, y * c.height]), L = p[234], R = p[454], fw = Math.hypot(R[0] - L[0], R[1] - L[1]), top = p[10], chin = p[152], fh = Math.hypot(chin[0] - top[0], chin[1] - top[1]), S = Math.max(fw, fh) * 1.9, cx = (top[0] + chin[0]) / 2, cy = (top[1] + chin[1]) / 2, sx = cx - S / 2, sy = cy - S / 2, n = Math.max(24, Math.min(2000, Math.round(S))); if (fw < 12) continue;
      const crop = Ai.canvas(n, n), y = crop.getContext('2d'); y.imageSmoothingQuality = 'high'; y.drawImage(out, sx, sy, S, S, 0, 0, n, n); const N = 256, q = p.map(([a, b]) => [(a - sx) / S * N, (b - sy) / S * N]), F = fw / S * N, up = [(top[0] - chin[0]) / fh, (top[1] - chin[1]) / fh];
      const P = l => l.map(i => q[i]), big = (l, k) => { const e = mean(q, l); return l.map(i => [e[0] + (q[i][0] - e[0]) * k, e[1] + (q[i][1] - e[1]) * k]); }, disc = (e, r) => Array.from({ length: 24 }, (_, i) => [e[0] + Math.cos(i * .2618) * r, e[1] + Math.sin(i * .2618) * r]), pack = l => { const m = Ai.canvas(N, N), z = m.getContext('2d'), d = z.createImageData(N, N); for (let i = 0; i < N * N; i++) { for (let e = 0; e < 3; e++) d.data[i * 4 + e] = l[e] ? Math.min(1, l[e][i]) * 255 : 0; d.data[i * 4 + 3] = 255; } z.putImageData(d, 0, 0); return m; };
      const need = (...k) => k.some(g), m1 = pack([need('da', 'sang') && area(N, F * .035, [P(OVAL)], [big(EL, 1.25), big(ER, 1.25), P(BL), P(BR), P(LO)]), need('rang') && area(N, F * .008, [P(LI)]), need('son') && area(N, F * .009, [P(LO)], []).map((v, i, a) => v)]), inner = need('son') && area(N, F * .006, [P(LI)]);
      if (inner) { const z = m1.getContext('2d'), d = z.getImageData(0, 0, N, N); for (let i = 0; i < N * N; i++) d.data[i * 4 + 2] *= 1 - Math.min(1, inner[i]); z.putImageData(d, 0, 0); }
      const eye = (l, s) => { const e = mean(q, l); return disc([e[0] - up[0] * F * .085, e[1] - up[1] * F * .085], F * .075); }, m2 = pack([need('ma') && area(N, F * .07, [disc(q[205], F * .09), disc(q[425], F * .09)]), need('quang') && area(N, F * .025, [eye(EL), eye(ER)], [big(EL, 1.05), big(ER, 1.05)]), need('long') && area(N, F * .006, [P(EL), P(ER)])]);
      const r = GL.run('#face', CODE, n, n, { img: crop, m1, m2 }, { fw: fw / S * n, da: g('da'), sang: g('sang'), quang: g('quang'), ma: g('ma'), longg: g('long'), rang: g('rang'), son: g('son'), mau: o.mau || '#c2273d' }); if (!r) return c;
      const cover = Ai.canvas(n, n), w = cover.getContext('2d'); w.drawImage(r, 0, 0); X.save(); X.beginPath(); X.rect(sx + S * .012, sy + S * .012, S * .976, S * .976); X.clip(); X.clearRect(sx, sy, S, S); X.drawImage(cover, sx, sy, S, S); X.restore();
    } return out;
  }
  return { LIST, SKIN, apply };
})();
