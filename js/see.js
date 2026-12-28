/* Nhìn xem trong clip có gì. Mô hình TinyCLIP chạy trên máy (vendor/nhan-dien/nhin.js), chỉ nạp khi cần, không gửi hình đi đâu.
   look(m) xem một clip, tags(m) kể tên thứ thấy được, find(list, tên) tìm clip có thứ đó, resolve(lời, clip) đổi "cảnh con mèo" thành "clip 2". */
Studio.See = (() => {
  const { Ort, Ai } = Studio, N = 224, DIM = 512, W = Studio.SeeWords, HIT = 3, NEAR = 2.2, D = {}, ND = 'vendor/nhan-dien/'; let book = null;
  const TONE = /[\u0300\u0301\u0303\u0309\u0323]/g, key = w => { const d = w.toLowerCase().normalize('NFD'); return d.replace(TONE, '').normalize('NFC') + (d.match(TONE) || []).join(''); }, bare = w => w.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
  const seen = new WeakMap(); // clip -> [{t, z: điểm của từng thứ}]

  function dict(list, b64) { const s = atob(b64), v = new Int8Array(s.length); for (let i = 0; i < s.length; i++) v[i] = s.charCodeAt(i); list.forEach(([name, mid, sd], i) => { const e = v.subarray(i * DIM, (i + 1) * DIM); let l = 0; for (const x of e) l += x * x; D[name] = { e, l: Math.sqrt(l), mid, sd }; }); }
  const ready = () => Promise.all([Ort.model('nhin'), book ||= Ort.script(ND + 'tuhinh.js').catch(e => { book = null; throw e; })]);
  async function embed(img, b) { const d = Ai.grab(img, N, N, b), x = new Float32Array(3 * N * N); for (let i = 0; i < N * N; i++) for (let c = 0; c < 3; c++) x[c * N * N + i] = d[i * 4 + c] / 255; return Object.values(await (await Ort.model('nhin')).run({ x: new ort.Tensor('float32', x, [1, 3, N, N]) }))[0].data; }
  /* Hình dài thì nhìn hai nửa rồi gộp, để khỏi bị bóp méo */
  async function frame(img) {
    const w = img.width, h = img.height, s = Math.min(w, h) * 1.3, parts = Math.max(w, h) > Math.min(w, h) * 1.55 ? (w > h ? [[0, 0, s, h], [w - s, 0, s, h]] : [[0, 0, w, s], [0, h - s, w, s]]) : [[0, 0, w, h]], e = new Float32Array(DIM);
    for (const b of parts) { const q = await embed(img, b); for (let i = 0; i < DIM; i++) e[i] += q[i]; } let l = 0; for (const x of e) l += x * x; l = Math.sqrt(l) || 1;
    return Object.fromEntries(Object.entries(D).map(([k, o]) => { let s = 0; for (let i = 0; i < DIM; i++) s += e[i] * o.e[i]; return [k, +((s / l / o.l - o.mid) / o.sd).toFixed(2)]; }));
  }
  /* Xem một clip: ảnh thì một lần, video thì khoảng 1,5 giây một khung, nhiều nhất 16 khung */
  async function look(m, step = () => {}, stop = () => false) {
    if (seen.has(m)) return seen.get(m); await ready(); const out = [];
    if (m.kind === 'photo') { out.push({ t: 0, z: await frame(m.img) }); seen.set(m, out); return out; }
    const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'auto'; const wait = (ev, go) => new Promise((ok, no) => { const t = setTimeout(() => no(new Error(`Không xem được "${m.name}"`)), 15000); v.addEventListener(ev, () => { clearTimeout(t); ok(); }, { once: true }); go(); });
    try {
      await wait('loadeddata', () => { v.src = m.url; v.load(); }); const n = Math.max(2, Math.min(16, Math.ceil(m.dur / 1.5))), k = Math.min(1, 480 / Math.min(v.videoWidth, v.videoHeight)), c = Studio.Media.canvas(v.videoWidth * k, v.videoHeight * k), q = c.getContext('2d');
      for (let i = 0; i < n; i++) { if (stop()) return null; const t = Math.min(m.dur - .03, (i + .5) * m.dur / n); await wait('seeked', () => { v.currentTime = t; }); q.drawImage(v, 0, 0, c.width, c.height); out.push({ t, z: await frame(c) }); step((i + 1) / n); }
      out.gap = m.dur / n; seen.set(m, out); return out;
    } finally { v.removeAttribute('src'); v.load(); }
  }
  const top = (m, name) => { const s = seen.get(m); return s ? Math.max(...s.map(f => f.z[name] ?? -9)) : -9; };
  /* Tên vài thứ rõ nhất trong clip. Video thì phải thấy ở nhiều khung hoặc thấy rất rõ. */
  function tags(m, max = 3) {
    const s = seen.get(m); if (!s) return null; const r = [];
    for (const [w] of W) { const z = s.map(f => f.z[w]).sort((a, b) => b - a), v = s.length > 2 ? (z[0] + z[1]) / 2 : z[0]; if (v >= HIT + .3) r.push([v, w]); }
    r.sort((a, b) => b[0] - a[0]); return r.filter(x => x[0] >= r[0][0] * .75).slice(0, max).map(x => x[1]);
  }
  /* names: các thứ cùng phải có trong một khung ("con mèo" + "đang ngủ"). Trả về [{i, z, segs: [[từ, đến]], t}] theo số thứ tự clip */
  function find(list, names) {
    const all = list.map((m, i) => { const s = seen.get(m) || [], z = s.map(f => { const v = names.map(n => f.z[n] ?? -9); return v.reduce((a, b) => a + b, 0) / v.length; }), best = Math.max(-9, ...z), segs = []; const lo = Math.max(NEAR, best * .6); z.forEach((v, k) => { if (v < lo) return; const a = k * (s.gap || 0), b = a + (s.gap || m.dur), l = segs[segs.length - 1]; if (l && a - l[1] < .05) l[1] = b; else segs.push([a, b]); }); return { i: i + 1, z: best, segs, t: s[z.indexOf(best)]?.t || 0, video: m.kind === 'video' }; });
    const best = Math.max(-9, ...all.map(a => a.z)); if (best < NEAR) return []; /* Các con vật hay bị nhầm lẫn nhau: clip rõ là con khác thì bỏ ra */
    const beast = names.length === 1 && /^con /.test(names[0]), other = a => { const s = seen.get(list[a.i - 1]) || []; return beast && a.z !== best && s.length && W.some(([w]) => /^con /.test(w) && w !== names[0] && Math.max(...s.map(f => f.z[w])) > a.z + .3); };
    return all.filter(a => (a.z >= HIT && a.z >= best * .6 || a.z === best) && !other(a)).sort((a, b) => a.i - b.i);
  }

  /* ---------- Tìm trong lời tả những chỗ nhắc tới một cảnh ---------- */
  const FULL = new Map(), BARE = new Map(); let LONG = 1; const OKBARE = new Set(['nui', 'meo', 'chua', 'bien']);
  for (const l of W) for (const s of l) { const w = s.split(/\s+/); LONG = Math.max(LONG, w.length); FULL.set(w.map(key).join(' '), l[0]); const b = w.map(bare).join(' '); if (w.length > 1 || OKBARE.has(b) || b.length > 5) BARE.has(b) || BARE.set(b, l[0]); }
  const set = s => { const l = s.split('|'), o = [new Set(l.map(key)), new Set(l.map(bare).filter(w => w !== 'cho'))]; return { has: (w, plain) => o[+plain].has(w) }; }, KIND = set('cảnh|clip|đoạn|khúc|chỗ|ảnh|hình|phần|tấm|lúc|khi'), FILL = set('có|quay|chụp|của|về|lúc|khi|đang|thấy|những|các|một|cái|ở|là|mình|tôi|em|nào|con|chiếc|tất|cả|mọi|trong|trên|dưới|bên|cạnh|cùng|với'), NOTKIND = set('chuyển|mỗi|từng|hiệu'), STOPK = new Set(['ứng', 'thêm', 'tiếng', 'nhạc', 'chữ', 'màu', 'font', 'giọng', 'kiểu', 'video', 'vlog', 'phim'].map(key));
  const OPEN = /^(?:\s*(?:rồi|sau đó|tiếp theo|kế tiếp|tiếp đến|xong|và|nhưng|roi|sau do|tiep theo))?\s*(?:(?:mở đầu|bắt đầu|vào đầu|kết thúc|kết|đóng|cuối cùng|đầu tiên|mo dau|bat dau|ket thuc|ket|cuoi cung|dau tien)\s*(?:video\s*)?(?:bằng|là|với|bang|la|voi)|(?:đừng|không|dung|khong)\s*(?:lấy|dùng|cho|lay|dung)|bỏ|bỏ hết|xoá|xóa|chỉ lấy|bo|xoa)\s*$/iu;
  const LEAD = /^(?:\s*(?:rồi|sau đó|tiếp theo|kế tiếp|tiếp đến|xong|roi|sau do|tiep theo))?\s*(?:(?:đến|tới|là|cho|riêng|den|toi|la|cho|rieng)\s*)?$/iu, SEQ = /^\s*(?:rồi|sau đó|tiếp theo|kế tiếp|tiếp đến|roi|sau do|tiep theo)(?!\p{L})/iu;
  const ACT = /^\s*(?::|=|(?:thì |làm |để |được |chạy |cho |hiện |thi |lam |de )*(?:quay chậm|chậm lại|slow|tua|zoom|đen trắng|ghi|hiện chữ|chữ|dài|ở đầu|ở cuối|lên đầu|xuống cuối|để đầu|để cuối|phóng to|rung|quay cham|den trang|dai|o dau|o cuoi|\d+(?:[.,]\d+)?\s*(?:giây|giay|s)(?!\p{L})))/iu;
  /* list null: chưa có clip, chỉ cho biết lời tả nhắc tới thứ gì */
  function resolve(raw, list) {
    const text = raw.normalize('NFC'), plain = !/[àáảãạăằắẳẵặâầấẩẫậđèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵ]/i.test(text), dic = plain ? BARE : FULL, kf = plain ? bare : key, hits = [], ready = !!list?.length && list.every(m => seen.has(m)); let out = '';
    for (const bit of text.split(/("[^"\n]*"|“[^”\n]*”)/)) {
      if (/^["“]/.test(bit)) { out += bit; continue; }
      for (const cl of bit.split(/([,.;!?\n]+(?!\d)|\s+(?=(?:rồi|sau đó|tiếp theo|kế tiếp|tiếp đến|roi|sau do|tiep theo)\s))/iu)) {
        const tk = [...cl.matchAll(/[\p{L}\p{M}\p{N}]+/gu)].map(m => ({ w: m[0], k: kf(m[0]), a: m.index, b: m.index + m[0].length })); let done = '', from = 0;
        const odd = /(?:^|\s)(?:cảnh|clip|đoạn|khúc|lúc|ảnh)\s+(?:có |quay |chụp )?((?:con|cái|chiếc|cây|quả|ông|bà|chị|anh|bạn)\s+(?!này|đó|kia|ấy|đầu|cuối|nào)[\p{L}]+)/iu.exec(cl); if (odd && !plain && !tk.some((q, i) => q.a >= odd.index && [1, 2, 3, 4].some(n => FULL.has(tk.slice(i, i + n).map(t => t.k).join(' '))))) { hits.push({ label: odd[1], names: [], nums: [], found: [], odd: true }); continue; }
        const at = i => { for (let n = Math.min(LONG, tk.length - i); n > 0; n--) { const h = dic.get(tk.slice(i, i + n).map(t => t.k).join(' ')); if (h) return [h, n]; } return null; };
        for (let i = 0; i < tk.length; i++) {
          let s = i, kind = false, g = null;
          if (KIND.has(tk[i].k, plain) && !(i && NOTKIND.has(tk[i - 1].k, plain)) && !(i > 1 && STOPK.has(tk[i - 1].k))) { let j = i + 1; g = at(j); while (!g && j < Math.min(tk.length - 1, i + 5) && FILL.has(tk[j].k, plain)) g = at(++j); if (g) { kind = true; i = j; } }
          if (!g) { g = at(i); if (!g) continue; const pre = cl.slice(from, tk[s].a), open = !done && OPEN.test(pre), post = cl.slice(tk[i + g[1] - 1].b); if (!open && !(!done && LEAD.test(pre) && ACT.test(post))) { i += g[1] - 1; continue; } }
          /* Vài thứ liền nhau: "con mèo đang ngủ" là một cảnh, "biển và núi" là hai */
          const sets = [[g[0]]]; let e = i + g[1]; for (;;) { let j = e, and = false; while (j < tk.length && j < e + 2 && (FILL.has(tk[j].k, plain) || /^(và|va)$/.test(tk[j].w.toLowerCase())) && !at(j)) { if (/^(và|va)$/i.test(tk[j].w)) and = true; j++; } if (/[^\s]/.test(cl.slice(tk[e - 1].b, tk[j]?.a ?? tk[e - 1].b).replace(/[\p{L}\p{M}]+/gu, ''))) break; const n = j < tk.length && at(j); if (!n) break; if (and) sets.push([n[0]]); else sets[sets.length - 1].push(n[0]); e = j + n[1]; }
          const label = cl.slice(tk[i].a, tk[e - 1].b), found = ready ? sets.flatMap(q => find(list, [...new Set(q)])) : [], nums = [...new Set(found.map(f => f.i))]; i = e - 1;
          if (!kind && ready && !nums.length && !OPEN.test(cl.slice(from, tk[s].a))) continue;
          hits.push({ label, names: sets, nums, found, seq: SEQ.test(cl) || SEQ.test(out.slice(-1) + cl) }); done += cl.slice(from, tk[s].a) + (ready && !nums.length ? '\uE003' : `\uE004${hits.length - 1}\uE005`); from = tk[e - 1].b;
        }
        out += /\uE003/.test(done) ? '' : done + cl.slice(from);
      }
    }
    return { text: out, hits, ready };
  }

  /* Gói lại để lưu cùng dự án */
  const pack = m => { const s = seen.get(m); return s && { gap: s.gap || 0, list: s.map(f => [f.t, f.z]) }; }, unpack = (m, o) => { const s = o.list.map(([t, z]) => ({ t, z })); if (o.gap) s.gap = o.gap; seen.set(m, s); };
  const KIEU = { 'đấm bốc': 'boxing', 'phòng gym': 'gym', 'hít đất': 'gym', 'nhảy múa': 'dance', 'đám cưới': 'dongtinh', 'đồ ăn': 'food', 'nấu ăn': 'food', 'bàn ăn': 'food', 'phở': 'food', 'lẩu': 'food', 'đồ nướng': 'food', 'sản phẩm': 'sanpham', 'mỹ phẩm': 'sanpham', 'biển': 'travel', 'núi': 'travel', 'thác nước': 'travel', 'hòn đảo': 'travel', 'máy bay': 'travel', 'phố cổ': 'travel', 'chùa': 'travel', 'con mèo': 'cute', 'con chó': 'cute', 'em bé': 'cute', 'sân khấu': 'party', 'tiệc': 'party', 'trượt ván': 'hiphop' };
  /* Kiểu dựng hợp với những gì thấy trong phần lớn clip */
  function guess(list) { const n = {}; for (const m of list) for (const k of new Set((tags(m, 4) || []).map(w => KIEU[w]).filter(Boolean))) n[k] = (n[k] || 0) + 1; const b = Object.entries(n).sort((a, b) => b[1] - a[1])[0]; return b && b[1] >= list.length * .4 ? b[0] : null; }
  return { dict, look, tags, find, top, resolve, guess, pack, unpack, has: m => seen.has(m), ready: () => Ort.ready('nhin') };
})();
