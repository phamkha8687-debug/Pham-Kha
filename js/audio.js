/* Âm thanh: khử ồn, bộ chỉnh âm, cân âm lượng về chuẩn mạng xã hội. Chạy được lúc xem thử lẫn lúc xuất. */
Studio.Sound = (() => {
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  /* Khử ồn: tách tiếng thành các dải nhỏ, đo mức nền thấp nhất vài giây gần đây rồi hạ phần gần mức đó */
  const WORK = `class Quiet extends AudioWorkletProcessor{constructor(o){super();this.k=o.processorOptions.k;const N=this.N=1024,H=this.H=256;this.w=new Float32Array(N).map((_,i)=>Math.sqrt(.5-.5*Math.cos(2*Math.PI*i/N)));this.ch=[];this.rev=new Uint16Array(N);for(let i=0;i<N;i++){let r=0;for(let b=0;b<10;b++)if(i>>b&1)r|=1<<9-b;this.rev[i]=r;}this.c=new Float32Array(N/2).map((_,i)=>Math.cos(2*Math.PI*i/N));this.s=new Float32Array(N/2).map((_,i)=>Math.sin(2*Math.PI*i/N));this.re=new Float32Array(N);this.im=new Float32Array(N);}
  st(){const N=this.N,B=N/2+1;return{i:new Float32Array(N),o:new Float32Array(N+this.H),p:new Float32Array(B),a:new Float32Array(B).fill(1e9),b:new Float32Array(B).fill(1e9),g:new Float32Array(B).fill(1),n:0,f:0};}
  fft(inv){const{N,re,im,rev,c,s}=this;for(let i=0;i<N;i++){const j=rev[i];if(j>i){let t=re[i];re[i]=re[j];re[j]=t;t=im[i];im[i]=im[j];im[j]=t;}}for(let L=2;L<=N;L<<=1){const h=L>>1,q=N/L;for(let i=0;i<N;i+=L)for(let j=0;j<h;j++){const a=i+j,b=a+h,C=c[j*q],S=inv?s[j*q]:-s[j*q],x=re[b]*C-im[b]*S,y=re[b]*S+im[b]*C;re[b]=re[a]-x;im[b]=im[a]-y;re[a]+=x;im[a]+=y;}}}
  hop(z){const{N,H,w,re,im}=this,B=N/2+1;for(let i=0;i<N;i++){re[i]=z.i[i]*w[i];im[i]=0;}this.fft(false);if(++z.f%280===0){z.b.set(z.a);z.a.fill(1e9);}
  const lo=Math.pow(10,-(6+24*this.k)/20),ov=1.6+3.4*this.k,G=this.t||=new Float32Array(B);for(let i=0;i<B;i++){const P=re[i]*re[i]+im[i]*im[i];z.p[i]=z.f===1?P:z.p[i]*.8+P*.2;if(z.f>4&&z.p[i]<z.a[i])z.a[i]=z.p[i];const n=Math.min(z.a[i],z.b[i])*2,g=n>1e8?1:Math.sqrt(Math.max(0,1-ov*n/Math.max(1e-12,z.p[i]*.6+P*.4)));G[i]=Math.max(lo,g);}
  for(let i=0;i<B;i++){const v=(G[Math.max(0,i-1)]+2*G[i]+G[Math.min(B-1,i+1)])/4;z.g[i]+=(v-z.g[i])*(v>z.g[i]?.7:.25);re[i]*=z.g[i];im[i]*=z.g[i];if(i&&i<N/2){re[N-i]=re[i];im[N-i]=-im[i];}}
  this.fft(true);for(let i=0;i<N;i++)z.o[i]+=re[i]*w[i]/N/2;}
  process(I,O){const a=I[0],o=O[0];for(let c=0;c<o.length;c++){const z=this.ch[c]||=this.st(),x=a[c]||a[0],y=o[c];for(let i=0;i<y.length;i++){const H=this.H;if(!z.n){z.i.copyWithin(0,H);}z.i[this.N-H+z.n]=x?x[i]:0;y[i]=z.o[z.n];if(++z.n===H){z.n=0;z.o.copyWithin(0,H);z.o.fill(0,this.N);this.hop(z);}}}return true;}}
  registerProcessor('kha-quiet',Quiet);`;
  let url = null; const ready = new WeakMap();
  const prepare = c => { if (!ready.has(c)) ready.set(c, c.audioWorklet ? c.audioWorklet.addModule(url ||= 'data:text/javascript,' + encodeURIComponent(WORK)).then(() => { c.khaQuiet = true; return true; }).catch(e => { console.warn(e); return false; }) : Promise.resolve(false)); return ready.get(c); };
  const EQ = [['Trầm', 'lowshelf', 140], ['Giữa', 'peaking', 1100], ['Trong', 'highshelf', 6200]];
  const key = c => [c.voice || '', c.dn || 0, ...(c.eq || [0, 0, 0]), c.pit || 0, c.lo || 0, c.hi || 0, c.vang || 0, c.vong || 0].join('|').replace(/^\|0(\|0)*$/, '');
  /* Chuỗi xử lý tiếng của một clip: khử ồn -> chỉnh âm -> đổi giọng. null nếu để nguyên */
  function chain(ctx, c) {
    const l = []; if (c.dn && ctx.khaQuiet) { const n = new AudioWorkletNode(ctx, 'kha-quiet', { processorOptions: { k: c.dn / 100 }, outputChannelCount: [2] }); l.push({ in: n, out: n }); }
    (c.eq || []).forEach((g, i) => { if (!g) return; const b = ctx.createBiquadFilter(); b.type = EQ[i][1]; b.frequency.value = EQ[i][2]; b.gain.value = g; b.Q.value = .8; l.push({ in: b, out: b }); }); const V = Studio.Voice, cut = (type, f) => { for (const Q of [.54, 1.3]) { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = Math.min(f, ctx.sampleRate * .45); b.Q.value = 20 * Math.log10(Q); l.push({ in: b, out: b }); } };
    if (c.pit) l.push(V.pitch(ctx, 2 ** (c.pit / 12))); if (c.lo) cut('highpass', 25 * 32 ** (c.lo / 100)); if (c.hi) cut('lowpass', 18000 * (260 / 18000) ** (c.hi / 100));
    const v = V.make(ctx, c.voice); if (v) l.push(v); if (c.vong) l.push(V.echo(ctx, c.vong / 100)); if (c.vang) l.push(V.reverb(ctx, .6 + c.vang / 45, .5 * c.vang / 100, 1 - .25 * c.vang / 100)); if (!l.length) return null; for (let i = 1; i < l.length; i++) l[i - 1].out.connect(l[i].in); return { in: l[0].in, out: l[l.length - 1].out };
  }
  /* Độ lớn theo chuẩn BS.1770 (LUFS), cho âm thanh 48 kHz */
  function lufs(b) {
    const n = b.length, S = 4800, k = Math.floor(n / S), e = new Float64Array(k); for (let q = 0; q < b.numberOfChannels; q++) { const d = b.getChannelData(q); let x1 = 0, x2 = 0, y1 = 0, y2 = 0, u1 = 0, u2 = 0; for (let i = 0; i < k * S; i++) { const x = d[i], y = 1.53512485958697 * x - 2.69169618940638 * x1 + 1.19839281085285 * x2 + 1.69065929318241 * y1 - .73248077421585 * y2; x2 = x1; x1 = x; const z = y - 2 * y1 + y2 + 1.99004745483398 * u1 - .99007225036621 * u2; y2 = y1; y1 = y; u2 = u1; u1 = z; e[i / S | 0] += z * z / S; } }
    const l = []; for (let i = 0; i + 4 <= k; i++) l.push((e[i] + e[i + 1] + e[i + 2] + e[i + 3]) / 4); const L = v => -.691 + 10 * Math.log10(Math.max(1e-12, v)), mean = a => a.reduce((s, v) => s + v, 0) / a.length; let a = l.filter(v => L(v) > -70); if (!a.length) return -Infinity; const g = L(mean(a)) - 10; a = a.filter(v => L(v) > g); return L(mean(a));
  }
  /* Đưa về mức chuẩn rồi chặn đỉnh ở -1 dB. Trả về [trước, sau] */
  function level(b, to = -14) {
    const was = lufs(b); if (!isFinite(was)) return [was, was]; const gain = 10 ** (clamp(to - was, -24, 14) / 20), top = 10 ** (-1 / 20), S = 48, n = b.length, k = Math.ceil(n / S), ch = [...Array(b.numberOfChannels).keys()].map(q => b.getChannelData(q)), g = new Float32Array(k + 1); for (let i = 0; i < k; i++) { let p = 0; for (const d of ch) for (let j = i * S; j < Math.min(n, i * S + S); j++) p = Math.max(p, Math.abs(d[j])); g[i] = Math.min(1, top / Math.max(1e-9, p * gain)); } g[k] = g[k - 1];
    const m = new Float32Array(k + 1); for (let i = 0; i <= k; i++) { let v = 1; for (let j = Math.max(0, i - 1); j <= Math.min(k, i + 5); j++) v = Math.min(v, g[j]); m[i] = v; } let e = 1; for (let i = 0; i <= k; i++) { e = m[i] < e ? m[i] : e + (m[i] - e) * .012; g[i] = e; }
    for (const d of ch) for (let i = 0; i < n; i++) { const p = i / S, q = p | 0, f = p - q; d[i] = clamp(d[i] * gain * (g[q] + (g[q + 1] - g[q]) * f), -top, top); } return [was, lufs(b)];
  }
  function wav(b) { const n = b.length, C = Math.min(2, b.numberOfChannels), d = new DataView(new ArrayBuffer(44 + n * C * 2)), s = (o, t) => [...t].forEach((q, i) => d.setUint8(o + i, q.charCodeAt(0))); s(0, 'RIFF'); d.setUint32(4, 36 + n * C * 2, true); s(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, C, true); d.setUint32(24, b.sampleRate, true); d.setUint32(28, b.sampleRate * C * 2, true); d.setUint16(32, C * 2, true); d.setUint16(34, 16, true); s(36, 'data'); d.setUint32(40, n * C * 2, true); const h = [...Array(C).keys()].map(q => b.getChannelData(q)); for (let i = 0, o = 44; i < n; i++) for (const q of h) { d.setInt16(o, clamp(q[i], -1, 1) * 32767, true); o += 2; } return new Blob([d], { type: 'audio/wav' }); }
  /* Lấy tiếng của một đoạn clip thành file riêng, đúng tốc độ đang dùng */
  async function lift(m, a, b, speed = 1) { const tr = await Studio.Media.open(m.file).getPrimaryAudioTrack(); if (!tr || !await tr.canDecode()) return null; const SR = 48000, c = new OfflineAudioContext(2, Math.max(1, Math.ceil((b - a) / speed * SR)), SR); for await (const { buffer, timestamp } of new Mediabunny.AudioBufferSink(tr).buffers(a, b)) { const s = c.createBufferSource(); s.buffer = buffer; s.playbackRate.value = speed; s.connect(c.destination); s.start(Math.max(0, (timestamp - a) / speed), Math.max(0, a - timestamp)); } return wav(await c.startRendering()); }
  /* Đổi nhanh chậm mà giữ nguyên cao độ: chép từng khúc ngắn, mỗi khúc dò chỗ khớp sóng nhất với khúc trước. rate > 1 là nhanh hơn */
  async function stretch(b, rate) {
    if (Math.abs(rate - 1) < .002) return b; const N = 4096, H = N / 2, R = 600, n = b.length, out = Math.floor(n / rate), C = b.numberOfChannels, ch = [...Array(C).keys()].map(q => b.getChannelData(q)), m = C > 1 ? ch[0].map((v, i) => v + ch[1][i]) : ch[0], o = new AudioBuffer({ numberOfChannels: C, length: out, sampleRate: b.sampleRate }), to = [...Array(C).keys()].map(q => o.getChannelData(q)), w = new Float32Array(N).map((_, i) => .5 - .5 * Math.cos(2 * Math.PI * i / N)); let prev = 0;
    const like = (a, c, st) => { let s = 0, e = 1e-9; for (let i = 0; i < H; i += st) { const x = m[c + i]; s += m[a + i] * x; e += x * x; } return s / Math.sqrt(e); };
    for (let k = 0, p = 0; p < out; k++, p += H) { let at = Math.round(p * rate); if (k) { const want = prev + H; if (want + H >= n) break; let best = -1e9, c0 = at; for (let d = -R; d <= R; d += 12) { const c = at + d; if (c < 0 || c + H >= n) continue; const v = like(want, c, 8); if (v > best) { best = v; c0 = c; } } best = -1e9; at = c0; for (let d = -11; d <= 11; d++) { const c = c0 + d; if (c < 0 || c + H >= n) continue; const v = like(want, c, 4); if (v > best) { best = v; at = c; } } }
      for (let q = 0; q < C; q++) for (let i = 0; i < N && p + i < out && at + i < n; i++) to[q][p + i] += ch[q][at + i] * (k || i >= H ? w[i] : 1); prev = at; if (k % 400 === 399) await new Promise(r => setTimeout(r)); }
    return o;
  }
  return { stretch, prepare, chain, key, lufs, level, wav, lift, EQ };
})();
