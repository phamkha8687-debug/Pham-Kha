/* Kiểu "chặt theo khung": loạt ảnh hai ba khung, chủ thể nhảy vào trước cảnh, cắt chéo từng mảng, tối sầm loé sáng, một mảng hình nháy lên.
   Gồm chuyển cảnh, hiệu ứng, và phần nhìn ra các chiêu đó trong video mẫu. */
Studio.Khung = (() => {
  const T = (id, name, cat, d, sfx, glsl, o = {}) => Studio.transition({ id, name, cat, d, sfx, shutter: 0, glsl: glsl.replace('vec3 tr(', 'vec3 khuc(') + ' vec3 tr(vec2 uv,float p){ return p<=0.?a(uv):p>=.97?b(uv):khuc(uv,p); }', ...o }); // hai đầu luôn là hình trọn vẹn
  /* ---- Chuyển cảnh ---- */
  const CHEO = 'float mep(vec2 uv){ return .62-(uv.y-.5)*.3; }';
  T('cheotrai', 'Cắt chéo từ trái', 'hinh', .2, 'click', `${CHEO} vec3 tr(vec2 uv,float p){ return uv.x<mep(uv)&&p>0.?b(uv):a(uv); }`);
  T('cheophai', 'Cắt chéo từ phải', 'hinh', .2, 'click', `${CHEO} vec3 tr(vec2 uv,float p){ return uv.x>mep(uv)-.06&&p>0.?b(uv):a(uv); }`);
  T('mang', 'Hiện từng mảng', 'hinh', .4, 'click', `float o4(vec2 u,vec4 r){ return step(r.x,u.x)*step(u.x,r.z)*step(r.y,u.y)*step(u.y,r.w); }
  vec3 tr(vec2 uv,float p){ float m=o4(uv,vec4(.36,.0,.6,.86)); if(p>.3) m=max(m,o4(uv,vec4(.6,.12,.86,.7))); if(p>.6) m=max(m,o4(uv,vec4(.08,.42,.3,1.))); if(p>.82) m=max(m,o4(uv,vec4(.0,.0,.36,.42))); return mix(a(uv),b(uv),p>0.?m:0.); }`);
  /* chu: chủ thể của cảnh mới hiện trên nền cảnh cũ. js/render.js vẽ chủ thể khi đã có mặt nạ, chưa có thì dùng mảnh cắt chéo. */
  T('chuthe', 'Chủ thể vào trước', 'phim', .24, 'pop', `${CHEO} vec3 tr(vec2 uv,float p){ return uv.x<mep(uv)&&p>0.?b(uv):a(uv); }`, { chu: 'nhay' });
  T('chuthelen', 'Chủ thể trượt lên trước', 'phim', .4, 'whooshfast', `vec3 tr(vec2 uv,float p){ float e=1.-pow(1.-min(1.,p/.5),2.), m=.5-(uv.x-.5)*.35-(1.-e)*.75; return uv.y<m?b(uv+vec2(0.,(1.-e)*.75)):a(uv); }`, { chu: 'len' });
  T('toiloe', 'Tối sầm rồi loé', 'sang', .25, 'zapmini', `vec3 tr(vec2 uv,float p){ if(p<.36){ vec3 o=vec3(0.); for(int i=0;i<24;i++) o+=a(vec2(uv.x,(float(i)+hash(uv*res))/24.)); o/=24.; float n=noise(vec2(uv.x*38.,3.)); return o*(.12+.5*n)*(.55+.45*uv.y); } float q=(p-.36)/.64, e=1.-smoothstep(.45,1.,q); vec3 c=b(uv); return mix(c,1.-(1.-clamp(c*2.1,0.,1.))*.42,e); }`);
  T('loechay', 'Loé cháy sáng', 'sang', .2, 'zapmini', `vec3 tr(vec2 uv,float p){ float e=p<.4?smoothstep(0.,.3,p):1.-smoothstep(.5,1.,p); vec3 c=p<.4?a(uv):b(uv); return mix(c,1.-(1.-clamp(c*2.1,0.,1.))*.42,e); }`);
  T('quat', 'Quật nhoè', 'may', .16, 'whooshfast', `vec3 tr(vec2 uv,float p){ if(p<=0.) return a(uv); if(p>=.98) return b(uv); float k=p<.5?1.:.8, r=(p<.5?.42:-.3); vec3 o=vec3(0.); for(int i=0;i<24;i++){ float t=(float(i)+hash(uv*res))/24.-.5; vec2 u=cam(uv,1.5,r+t*.12,vec2(t*.3*k,t*.12*k)); o+=p<.5?ma(u):mb(u); } return o/24.*1.12; }`);

  /* ---- Nháy lên vài khung. who: chỉ nháy phần người hoặc vật chính ---- */
  const E = (id, name, cat, params, glsl, o) => Studio.effect({ id, name, cat, params, glsl, video: true, hard: true, ...o }), A = def => ({ id: 'amount', name: 'Độ mạnh', min: 0, max: 1, def });
  E('nhayam', 'Chủ thể chớp âm bản', 'nhieu', [A(1)], 'vec3 fx(vec2 uv){ vec3 c=src(uv); float l=luma(c); return mix(c,mix(1.-c,vec3(1.-l*.55),.55),p_amount); }', { who: true });
  E('nhaysang', 'Chủ thể loé sáng', 'sang', [A(.8)], 'vec3 fx(vec2 uv){ vec3 c=src(uv); return mix(c,1.-(1.-clamp(c*2.2,0.,1.))*.62,p_amount); }', { who: true });
  E('loekhung', 'Cả hình loé sáng', 'sang', [A(.8)], 'vec3 fx(vec2 uv){ vec3 c=src(uv); return mix(c,1.-(1.-clamp(c*2.,0.,1.))*.6,p_amount); }');
  E('dendo', 'Đèn màu bật', 'sang', [A(.8), { id: 'tone', name: 'Màu đèn', type: 'color', def: '#ff3a24' }], 'vec3 fx(vec2 uv){ vec3 c=src(uv); vec2 d=(uv-vec2(.46,.62))*vec2(res.x/res.y,1.)/max(.62,min(res.x/res.y,1.)); float r=length(d), g=exp(-r*r*26.)+.28*exp(-r*r*3.5); float l=luma(c); vec3 k=mix(c,p_tone*(.25+1.1*l),.62); k=1.-(1.-k)*(1.-p_tone*g*.85); k+=vec3(1.,.9,.75)*exp(-r*r*260.); return mix(c,clamp(k,0.,1.),p_amount); }');

  /* ---------- Nhìn ra các chiêu trong mẫu ----------
     R: {F khung nhỏ, T giây, w, h}. K: kết quả của Mimic.tricks. */
  function look({ F, T, w, h }, K) {
    const n = F.length, px = w * h, fps = (n - 1) / Math.max(.1, T[n - 1] - T[0]); if (n < 12 || fps < 20) return K; const end = K.end ?? T[n - 1] + 1, N = Math.min(n, T.findIndex(t => t >= end) < 0 ? n : T.findIndex(t => t >= end));
    const G = F.map(f => { const g = new Float32Array(px); for (let i = 0, j = 0; i < px; i++, j += 3) g[i] = (f[j] + f[j + 1] + f[j + 2]) / 3; return g; }), sum = (a, f) => { let s = 0; for (let i = 0; i < a.length; i++) s += f(a[i], i); return s; };
    const diff = (i, j) => { let s = 0; for (let k = 0; k < F[i].length; k++) s += Math.abs(F[i][k] - F[j][k]); return s / F[i].length / 255; }, d = F.map((_, i) => i ? diff(i, i - 1) : 0), y = G.map(g => sum(g, v => v) / px / 255);
    const E = G.map(g => { const e = new Float32Array(px * 2); let hx = 0, hy = 0; for (let i = 0; i < px; i++) { if (i % w) { e[i] = g[i] - g[i - 1]; hx += Math.abs(e[i]); } if (i >= w) { e[px + i] = g[i] - g[i - w]; hy += Math.abs(e[px + i]); } } return { e, hx: hx / px, hy: hy / px }; });
    /* Hai khung có cùng một hình không (so nét, không so sáng tối): 1 là giống hệt */
    const same = (i, j) => { const a = E[i].e, b = E[j].e; let p = 0, q = 0, r = 0; for (let k = 0; k < a.length; k++) { p += a[k] * b[k]; q += a[k] * a[k]; r += b[k] * b[k]; } return p / Math.sqrt(q * r + 1); };
    const cl = i => Math.max(0, Math.min(N - 1, i)), quiet = i => Math.min(d[cl(i - 1)] || 0, i + 1 < N ? d[i + 1] : 0) < .28 * d[i];
    /* Điểm ảnh đổi rõ giữa hai khung */
    const mask = (i, j, lim = 24) => { const m = new Uint8Array(px); let c = 0; for (let k = 0, q = 0; k < px; k++, q += 3) if (Math.max(Math.abs(F[i][q] - F[j][q]), Math.abs(F[i][q + 1] - F[j][q + 1]), Math.abs(F[i][q + 2] - F[j][q + 2])) > lim) { m[k] = 1; c++; } return { m, part: c / px }; };
    const rgb = (i, m) => { const o = [0, 0, 0]; let c = 0; for (let k = 0; k < px; k++) if (m[k]) { c++; for (let q = 0; q < 3; q++) o[q] += F[i][k * 3 + q]; } return o.map(v => v / Math.max(1, c)); }, off = (i, j, m) => { let s = 0, c = 0; for (let k = 0; k < px; k++) if (m[k]) { c++; for (let q = 0; q < 3; q++) s += Math.abs(F[i][k * 3 + q] - F[j][k * 3 + q]); } return s / Math.max(1, c) / 3; };
    const busy = (K.flashes || []).map(f => [f.t - .1, f.t + f.len + .1]), inBusy = t => busy.some(b => t > b[0] && t < b[1]), used = new Uint8Array(n), out = [], blinks = [], gone = [];

    /* 1. Nháy: hình đổi rồi vài khung sau trở lại đúng như cũ */
    for (let i = 2; i < N - 2; i++) {
      if (used[i] || inBusy(T[i]) || d[i] < .007 || y[i - 1] < .02) continue; const { m, part } = mask(i, i - 1); if (part < .008) continue; const o = off(i, i - 1, m); if (o < 18) continue;
      const a = rgb(i - 1, m), b = rgb(i, m), tint = Math.max(...b) - Math.min(...b) - (Math.max(...a) - Math.min(...a)), red = tint > 28; if (d[i] < 2.5 * d[i - 1] && !used[i - 1] && !red) continue;
      const chroma = k => { const c = rgb(k, m); return Math.max(...c) - Math.min(...c); }, c0 = red ? chroma(i - 1) : 0; let j = 0; for (let k = i + 1; k <= Math.min(N - 1, i + Math.round(.42 * fps)); k++) { if (red ? chroma(k) - c0 < .35 * tint && same(k, i - 1) > .55 : off(k, i - 1, m) < .3 * o && same(k, i - 1) > .8) { j = k; break; } if (red ? same(k, i) < .5 : off(k, i, m) > .5 * o) break; } if (!j || part > .5 && same(i, i - 1) < .35 && y[i] < y[i - 1]) continue;
      const la = (a[0] + a[1] + a[2]) / 3, lb = (b[0] + b[1] + b[2]) / 3, all = part > .35; let neg = 0, c = 0; for (let k = 1; k < px; k++) if (m[k] && m[k - 1]) { const u = G[i - 1][k] - G[i - 1][k - 1], v = G[i][k] - G[i][k - 1]; neg -= u * v; c += Math.abs(u * v); }
      const kind = tint > 28 && tint > .8 * (lb - la) ? 'dendo' : lb < la + 8 && !(c && neg / c > .3) ? null : all ? 'loekhung' : la < 90 && lb > 185 || c && neg / c > .3 ? 'nhayam' : 'nhaysang'; for (let k = i; k <= j; k++) used[k] = 1; if (!kind) continue;
      const f = { fx: kind, t: +(T[i] - .4 / fps).toFixed(3), len: +(T[j] - T[i]).toFixed(3), n: 1, params: {} }; if (kind === 'dendo') { const u = b.map((v, q) => Math.max(0, v - a[q] * .6)), z = Math.max(...u, 1); f.params.tone = '#' + u.map(v => Math.round(v / z * 255).toString(16).padStart(2, '0')).join(''); } blinks.push(f); i = j - 1;
    }

    /* 2. Tối sầm một khung rồi loé sáng */
    const loe = []; for (let k = 3; k < N - 3; k++) {
      if (inBusy(T[k]) || y[k] > .2 || y[k - 1] < 1.5 * y[k] || d[k] < .12 || E[k].hx + E[k].hy > .45 * (E[k - 1].hx + E[k - 1].hy) || used[k]) continue; let b = 0; for (let q = k + 1; q <= Math.min(N - 1, k + 3); q++) if (y[q] > .7) { b = q; break; } if (!b || d[k + 1] < .2) continue;
      let e = b; while (e < N - 1 && e < k + 8 && y[e] > .68) e++; const more = []; for (let q = k + 2; q < e; q++) if (same(k + 1, Math.min(N - 1, e)) < .35) { more.push(q); } let mid = 0; if (more.length) { mid = more[0]; for (const q of more) if (same(q - 1, q) < same(mid - 1, mid)) mid = q; }
      loe.push([k, e]); out.push({ id: 'toiloe', t: T[k], d: Math.min(.3, Math.max(.14, T[mid || e] - T[k])), a: 0 }); if (mid) out.push({ id: 'loechay', t: T[mid], d: Math.max(.1, T[e] - T[mid]), a: 0 }); for (let q = k; q < e; q++) used[q] = 1;
    }

    /* 3. Lia nhoè ngang: nét dọc mất dần rồi có lại, cả đoạn hình đổi mạnh */
    for (let k = 4; k < N - 4; k++) {
      if (used[k] || inBusy(T[k]) || d[k] < .1) continue; const r = i => E[i].hx / (E[i].hy + .5); let a = k, b = k; while (a > 1 && d[a - 1] > .07 && k - a < 12) a--; while (b < N - 2 && d[b + 1] > .07 && b - k < 12) b++; if (b - a < 4 || b - a > .6 * fps) { k = Math.max(k, b); continue; }
      let c = a; for (let i = a; i <= b; i++) if (r(i) < r(c)) c = i; const p = cl(a - 2), q = cl(b + 2); if (r(c) < .55 * Math.min(r(p), r(q)) && same(p, q) < .3) { // hình chạy về phía nào
        const col = i => Array.from({ length: w }, (_, x) => { let s = 0; for (let z = 0; z < h; z++) s += G[i][z * w + x]; return s / h; }); let way = 0; for (let i = a + 1; i <= b; i++) { const u = col(i - 1), v = col(i); let best = [1e9, 0]; for (let s = -14; s <= 14; s++) { let e = 0, m = 0; for (let x = Math.max(0, -s); x < w - Math.max(0, s); x++) { e += Math.abs(u[x] - v[x + s]); m++; } e /= m; if (e < best[0]) best = [e, s]; } way += best[1]; }
        out.push({ id: way > 0 ? 'whipright' : 'whip', t: T[c], d: Math.min(.5, T[b] - T[a] + 1 / fps), a: .5, w: [T[a], T[b]] }); for (let i = a; i <= b; i++) used[i] = 1; } k = b;
    }

    /* 4. Chỗ hình đổi một phát: cả khung (full) hay chỉ một mảng (part) */
    const steps = []; for (let i = 2; i < N - 1; i++) {
      if (used[i] || inBusy(T[i]) || d[i] < .01) continue; let a = i; while (i + 1 < N - 1 && d[i + 1] > .045 && !used[i + 1] && Math.max(d[i + 1], d[a]) < 2 * Math.min(d[i + 1], d[a]) && d[a] < .15) i++; const b = i, len = b - a + 1; if (len > 5) continue; const pk = Math.max(...d.slice(a, b + 1)); if (Math.max(d[a - 1], d[cl(b + 1)]) > .45 * pk && !(len === 1 && quiet(a))) continue;
      const { m, part } = mask(a - 1, b, 20); let tx = 0, ch = 0; for (let k = 0; k < px; k++) { const t = Math.max(Math.abs(E[a - 1].e[k]), Math.abs(E[a - 1].e[px + k]), Math.abs(E[b].e[k]), Math.abs(E[b].e[px + k])) > 7; if (t) { tx++; if (m[k]) ch++; } } const share = ch / Math.max(1, tx);
      const cols = Array.from({ length: w }, (_, x) => { let s = 0; for (let z = 0; z < h; z++) s += m[z * w + x]; return s / h; }), rows = Array.from({ length: h }, (_, z) => { let s = 0; for (let x = 0; x < w; x++) s += m[z * w + x]; return s / w; }), av = (l, p, q) => { const z = l.slice(Math.round(p * l.length), Math.round(q * l.length)); return z.reduce((s, v) => s + v, 0) / z.length; };
      const L = av(cols, 0, .3), Rr = av(cols, .7, 1), U = av(rows, 0, .3), D = av(rows, .7, 1); steps.push({ a, b, len, m, part, share, same: same(a - 1, b), side: L > .5 && Rr < .25 * L ? 'trai' : Rr > .5 && L < .25 * Rr ? 'phai' : D > .5 && U < .25 * D ? 'duoi' : '', full: share > .8 && len === 1 });
    }
    /* Ghép các mảng liền nhau thành một chuyển cảnh */
    const over = (p, q) => { let s = 0, c = 0; for (let k = 0; k < px; k++) if (q[k]) { c++; if (p[k]) s++; } return s / Math.max(1, c); }, chain = [], gap = Math.round(.32 * fps);
    for (let i = 0; i < steps.length; i++) {
      const s = steps[i]; if (s.full || s.part < .02 || s.done) continue; const g = [s], u = Uint8Array.from(s.m); let ok = false, j = i;
      while (++j < steps.length && steps[j].a - g[g.length - 1].b <= gap) { const q = steps[j]; if (q.full && g.length) { g.push(q); ok = true; break; } if (over(u, q.m) > .5) { if (g.length >= 2) { ok = true; g.push(q); g.next = q; } break; } g.push(q); for (let k = 0; k < px; k++) if (q.m[k]) u[k] = 1; let tx = 0, c = 0; for (let k = 0; k < px; k++) if (Math.abs(E[q.b].e[k]) > 7 || Math.abs(E[q.b].e[px + k]) > 7) { tx++; if (u[k]) c++; } if (c / Math.max(1, tx) > .8 || q.share > .5 && q.same < .3 && q.part > .3) { ok = true; const z = steps[j + 1]; if (g.length === 2 && z && !z.full && z.a - q.b <= gap && over(u, z.m) > .5 && over(q.m, z.m) < .3) { g.push(z); g.next = z; } break; } }
      if (!ok || same(cl(s.a - 1), cl(g[g.length - 1].b)) > .45) continue; chain.push(g); g.slice(0, g.next ? -1 : undefined).forEach(q => { q.done = true; });
    }
    for (const g of chain) { const s = g[0], e = g[g.length - 1], two = g[1]; // ba bước trái, phải, trái là hai lần cắt chéo nối nhau
      if (g.next && g.length === 3 && s.side && two.side && s.side !== two.side && s.side !== 'duoi') { out.push({ id: 'cheo' + s.side, t: T[s.a], d: T[two.a] - T[s.a], a: 0 }, { id: 'cheo' + two.side, t: T[two.a], d: T[e.a] - T[two.a], a: 0 }); e.done = true; continue; }
      const id = g.length >= 3 ? 'mang' : s.len >= 3 && s.side === 'duoi' ? 'chuthelen' : ['trai', 'phai'].includes(s.side) && s.part > .22 ? 'cheo' + s.side : 'chuthe'; e.done = true; out.push({ id, t: T[s.a], d: Math.max(.08, T[e.a] - T[s.a]), a: 0 }); }

    /* 5. Cắt thẳng sát nhau (loạt ảnh vài khung) và cảnh chỉ là một vệt nhoè */
    const hard = steps.filter(s => !s.done && s.len === 1 && d[s.a] > .07 && s.share > .6 && s.same < .4 && (quiet(s.a) || Math.min(d[s.a - 1], d[s.a + 1]) < .05 && d[s.a] > .15)).map(s => s.a), all = [...hard, ...out.flatMap(o => [T.indexOf(o.t)])].filter(i => i > 0).sort((a, b) => a - b), near = i => all.some(k => k !== i && Math.abs(T[k] - T[i]) < .24);
    for (let k = 0; k < hard.length; k++) { const i = hard[k], j = hard[k + 1]; if (j && j - i <= 4 && j - i >= 2 && Math.max(...d.slice(i + 1, j)) > .1) { out.push({ id: 'quat', t: T[i], d: Math.max(.08, T[j] - T[i]), a: 0 }); k++; continue; } out.push({ id: 'none', t: T[i], d: 0, soft: !near(i) }); }
    /* 6. Ngay trước chỗ cắt đã thấy sẵn một mảng của cảnh sau: chủ thể vào trước, nền theo sau */
    const full = new Set([...hard, ...steps.filter(s => s.len === 1 && !s.done && (s.part > .2 && d[s.a] > .06)).map(s => s.a), ...K.cs.filter(c => c.id === 'none').map(c => T.findIndex(t => t >= c.t - .001))]);
    for (const c of full) {
      if (c < 8 || c > N - 3 || used[c] || used[c - 1] || out.some(o => o.t < T[c] + .02 && T[c] - o.t < .3 && o.id !== 'none')) continue; const B = F[c], e = E[c].e, see = k => { let s = 0, n = 0; for (let q = 0; q < px; q++) if (Math.abs(e[q]) + Math.abs(e[px + q]) > 9) { n++; if (Math.abs(e[q] - E[k].e[q]) + Math.abs(e[px + q] - E[k].e[px + q]) < 8 && Math.abs(F[k][q * 3 + 1] - B[q * 3 + 1]) < 16) s++; } return s / Math.max(1, n); };
      const v = Array.from({ length: Math.min(12, c - 1) }, (_, k) => see(c - 1 - k)), top = v[0]; if (top < .16) continue; let k = 1; while (k < v.length && v[k] > .7 * top) k++; if (k < 2 || k >= v.length || Math.min(...v.slice(k)) > .4 * top || same(c - 1 - k, c) > .5) continue;
      let i = c - k, slide = 0; while (d[i - 1 - slide] > .05 && slide < 5) slide++; if (d[i] > .05 && slide) { i -= slide; } for (let q = out.length - 1; q >= 0; q--) if (out[q].id === 'none' && out[q].t >= T[i] - .01 && out[q].t <= T[c] + .01) out.splice(q, 1); out.push({ id: slide ? 'chuthelen' : 'chuthe', t: T[i], d: Math.max(.08, T[c] - T[i]), a: 0 });
    }

    /* Gộp với kết quả cũ: chỗ nào bên này chắc thì thay */
    const sure = out.filter(o => !o.soft), lo = o => o.w ? o.w[0] : o.t - (o.a ?? .5) * o.d, hi = o => o.w ? o.w[1] : o.t + (1 - (o.a ?? .5)) * o.d, keep = K.cs.filter(c => {
      if (c.t >= end) return true; const a = c.t - c.d / 2, b = c.t + c.d / 2, cuts = sure.filter(o => o.t > a - .06 && o.t < b + .06); if (blinks.some(f => c.t > f.t - (c.d ? .14 : .06) && c.t < f.t + f.len + (c.d ? .14 : .06)) && !out.some(o => Math.abs(o.t - c.t) < .05)) return false;
      if (sure.some(o => c.t > lo(o) - .05 && c.t < hi(o) + .05)) return false; if (c.d && cuts.length >= 2) return false; if (c.id !== 'none' && !['flash', 'black', 'spark', 'burnhit', 'stay', 'flick'].includes(c.id)) { const i = T.findIndex(t => t >= a - .08), j = T.findIndex(t => t >= b + .08); if (i > 6 && j > 0) for (let p = 0; p < 7; p += 2) for (let q = 0; q < 7; q += 2) if (same(i - p, cl(j + q)) > .55) return false; } return true; });
    const cs = [...keep.map(c => ({ ...c })), ...sure, ...out.filter(o => o.soft && !keep.some(c => Math.abs(c.t - o.t) < Math.max(.1, c.d / 2 + .08)))].map(({ w, soft, ...c }) => c.a === 0 || c.id === 'none' ? { ...c, t: c.t - .2 / fps } : c).sort((a, b) => a.t - b.t).filter((c, i, l) => !i || c.t - l[i - 1].t > .5 / fps);
    return { ...K, cs, flashes: [...(K.flashes || []), ...blinks].sort((a, b) => a.t - b.t) };
  }
  /* Kiểu dựng có sẵn, khỏi cần mẫu */
  Studio.Auto.TEMPLATES.push({ id: 'chatkhung', name: 'Chặt theo khung', about: 'Loạt cảnh chớp nhoáng, chủ thể nhảy vào trước, cắt chéo, loé sáng', music: 'edm', beats: [4, 1, 1, 2, 4, 1, 1, 2], trs: ['chuthe', 'none', 'quat', 'toiloe', 'chuthelen', 'cheotrai', 'cheophai', 'mang'], pulse: 0, adjust: { contrast: 12, vibrance: 8, sharpen: 18 }, effects: [], hits: ['nhayam', 'nhaysang'], each: 12, hold: .4, moves: ['none', 'in', 'none', 'out'], title: 'ĐI THÔI', tt: 'phim-ret', end: '', text: { font: 'Anton', size: 14, shadow: 35, color: '#ffffff' }, ain: 'none', aout: 'none' });
  return { look };
})();
