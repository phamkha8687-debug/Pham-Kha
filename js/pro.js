/* Công cụ nâng cao của trang Video: tách người, chống rung, bám vật, che mặt, ảnh bìa, file dự án.
   A là phần trạng thái trang Video cho mượn (xem cuối js/video.js). */
Studio.Pro = A => {
  const { UI, Cut, Track, Render, Media, Auto } = Studio, { $, el, clone, clamp, toast, btn, h2, hint, slider, choices, filePick, download } = UI, MAX = 180;
  const again = () => { A.commit(); A.panel(); A.draw(); }, frameSize = () => A.size(640), mediaOf = c => A.media.get(c.m);
  const save = (id, k, v) => A.DB.put('files', k + ':' + id, v).catch(() => {});
  const all = () => [...A.L.items, ...(A.L.overs || [])];

  /* ---------- Tách người ---------- */
  const fits = (c, m) => m.kind === 'photo' || c.out - c.in <= MAX;
  async function cutOut(jobs, name = 'Đang tách người khỏi nền') { // jobs: [[media, từ, tới]]
    jobs = jobs.filter(([m, a, b]) => m && !Cut.has(m, a, b)); if (!jobs.length) return true;
    return await A.work(name, async (say, stop) => { let i = 0; for (const [m, a, b] of jobs) { const ok = await Cut.analyse(m, a, b, p => say((i + p) / jobs.length), stop); if (!ok) return false; i++; const z = await Cut.pack(m.id); if (z) save(m.id, 'cut', z); } return true; }) || false;
  }
  /* Những đoạn cần mặt nạ mà chưa có */
  function missing() {
    const out = [], put = (m, a, b) => { if (m && !Cut.has(m, a, b)) out.push([m, a, b]); };
    for (const o of all()) if (o.c.cut || o.c.skin || o.c.aura?.id || o.c.only) put(mediaOf(o.c), o.c.in, o.c.out);
    for (const x of A.P.texts) if (x.behind) for (const o of A.L.items) { const a = Math.max(o.start, x.start), b = Math.min(o.end, x.start + x.len), m = mediaOf(o.c); if (b > a && m) { const s = [Render.srcTime(o, a, m), Render.srcTime(o, b, m)]; put(m, Math.min(...s), Math.max(...s)); } } return out;
  }
  const ready = c => { const m = mediaOf(c); return !!m && Cut.has(m, c.in, c.out); };
  const want = async (c, then) => { const m = mediaOf(c); if (!fits(c, m)) return toast('Mỗi lần chỉ tách được đoạn dài tới 3 phút. Hãy cắt đôi clip trước.'); if (await cutOut([[m, c.in, c.out]])) { then(); again(); } };
  const LINES = [['', 'Không'], ['#ffffff', 'Trắng'], ['#ffd83d', 'Vàng'], ['#e5392b', 'Đỏ']];
  function people(p, c, over) {
    p.append(h2('Tách người')); const m = mediaOf(c), q = c.cut, set = v => { c.cut = { blur: 60, bw: 0, dim: 0, color: '#1fb35a', line: 0, lineColor: '#ffffff', soft: 20, ...c.cut, ...v }; };
    const list = [['', 'Không tách'], ...(over ? [['trong', 'Xoá nền']] : []), ['nen', 'Mờ nền'], ['trangden', 'Nền trắng đen'], ['mau', 'Nền một màu'], ['anh', 'Đổi nền khác']], now = !q ? '' : q.mode === 'nen' && q.bw ? 'trangden' : q.mode, r = el('div', { className: 'row chips' });
    for (const [v, n] of list) r.append(btn(n, () => { if (!v) { c.cut = null; return again(); } want(c, () => { set(v === 'trangden' ? { mode: 'nen', blur: 0, bw: 100, dim: 20 } : v === 'nen' ? { mode: 'nen', blur: 60, bw: 0, dim: 0 } : { mode: v }); if (over && v === 'trong') Object.assign(c, { round: 0, border: 0, key: null }); }); }, v === now ? 'on' : '')); p.append(r);
    if (!q && !c.skin) p.append(hint(m.kind === 'photo' ? 'Web tự tìm người hoặc vật chính trong ảnh.' : 'Web xem từng khung hình để tìm người, chạy ngay trên máy bạn nên clip dài thì lâu hơn.'));
    if (q) {
      if (!ready(c)) p.append(btn('Tách nốt đoạn mới kéo thêm', () => want(c, () => {}), 'main')); const s = (n, k, def) => slider(n, () => q[k] || 0, v => q[k] = v, { min: 0, def });
      if (q.mode === 'nen') p.append(s('Độ mờ nền', 'blur', 60), s('Nền trắng đen', 'bw', 0), s('Nền tối đi', 'dim', 0));
      if (q.mode === 'mau') p.append(UI.color('Màu nền', () => q.color, v => q.color = v));
      if (q.mode === 'anh') p.append(filePick(q.pic ? 'Đổi ảnh nền' : 'Chọn ảnh nền', 'image/*', async f => { if (!f) return; const [n] = await A.addFiles([f]) || []; if (n) { A.P.lay.push(n.id); q.pic = n.id; } again(); }, 'btn main'));
      p.append(s('Mềm viền', 'soft', 20), h2('Viền quanh người'), choices(LINES, () => q.line ? q.lineColor : '', v => { q.line = v ? q.line || 45 : 0; if (v) q.lineColor = v; setTimeout(A.panel); })); if (q.line) p.append(s('Độ dày viền', 'line', 45));
    }
    if (c.skin || ready(c)) p.append(slider('Làm mịn da', () => c.skin || 0, v => c.skin = v, { min: 0, def: 0 })); else p.append(btn('Làm mịn da', () => want(c, () => { c.skin = 45; })));
  }

  /* ---------- Chống rung ---------- */
  function steady(p, c) {
    const m = mediaOf(c); if (m.kind !== 'video') return; p.append(h2('Chống rung')); const d = Track.moves.get(m.id), ok = d && d.from / 30 <= c.in + .1 && (d.from + d.fix.length) / 30 >= c.out - .2;
    if (ok && c.steady != null) p.append(slider('Độ mượt', () => c.steady, v => c.steady = v, { min: 0, def: 90 }), hint('Hình được phóng nhẹ để giấu mép. Kéo về 0 để tắt.'));
    else p.append(btn('Chống rung cho clip này', async () => { if (!fits(c, m)) return toast('Mỗi lần chỉ chống rung được đoạn dài tới 3 phút. Hãy cắt đôi clip trước.'); const mates = A.P.clips.filter(q => q.m === c.m && q.steady != null), a = Math.min(c.in, ...mates.map(q => q.in)), b = Math.max(c.out, ...mates.map(q => q.out)), r = await A.work('Đang đo độ rung', (say, stop) => Track.shake(m, a, b, say, stop)); if (r) { save(m.id, 'move', new Blob([JSON.stringify(Track.pack(m.id))])); c.steady = 90; again(); toast('Đã chống rung clip này.'); } }));
  }

  /* ---------- Bám theo vật ---------- */
  let waiting = null; $('#stage').addEventListener('pointerdown', e => { if (!waiting) return; e.stopPropagation(); e.preventDefault(); const r = $('#wrap').getBoundingClientRect(), f = waiting, x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height; if (x < 0 || y < 0 || x > 1 || y > 1) return; waiting = null; $('#stage').classList.remove('aim'); f(x, y); }, true);
  async function bind(q, X, Y, w, h, grow) { // w, h: cỡ ô theo dõi, tỉ lệ của khung
    const o = A.at(), m = o && mediaOf(o.c); if (m?.kind !== 'video') return toast('Đưa vạch trắng vào một clip video trước.'); const [W, H] = frameSize(), t0 = A.t, s0 = Render.srcTime(o, t0, m), g = Render.geom(o, t0, m.w, m.h, W, H, 1, m), [u, v] = Render.fromFrame(g, X, Y, W, H), bw = w * W / g.w, bh = h * H / g.h; if (u < 0 || v < 0 || u > 1 || v > 1) return toast('Chỗ đó nằm ngoài hình của clip.');
    const len = q.len || (q.out - q.in) / (q.speed || 1), c = o.c, [a, b] = c.out - c.in <= 40 ? [c.in, c.out] : [Render.srcTime(o, Math.max(o.start, q.start), m), Render.srcTime(o, Math.min(o.end, q.start + len), m)].sort((i, j) => i - j);
    const r = await A.work('Đang bám theo vật', (say, stop) => Track.follow(m, [u - bw / 2, v - bh / 2, bw, bh], s0, a, b, say, stop)); if (!r) return; const p = Track.at(r.pts, s0); q.track = { m: m.id, pts: r.pts, a: [...Render.toFrame(g, p[1], p[2], W, H), p[3] * g.w / W], grow }; again();
    const out = r.lost.filter(z => z > Math.min(...[q.start, q.start + len].map(k => Render.srcTime(o, clamp(k, o.start, o.end), m))) && z < Math.max(...[q.start, q.start + len].map(k => Render.srcTime(o, clamp(k, o.start, o.end), m)))); toast(out.length ? `Mất dấu ở giây ${A.fmt(Render.outOf(o, out[0]))}. Hãy xem lại đoạn sau chỗ đó.` : 'Đã bám theo vật. Bấm phát để xem.');
  }
  function track(q) {
    if (q.track) return [btn('Bỏ bám vật', () => { delete q.track; again(); }, 'on')];
    return [btn('Bám theo vật', () => { A.pause(); if (mediaOf(A.at()?.c || {})?.kind !== 'video') return toast('Đưa vạch trắng vào một clip video trước.'); waiting = (x, y) => { const [W, H] = frameSize(), s = Math.min(W, H) * .2; bind(q, x, y, s / W, s / H, false); }; $('#stage').classList.add('aim'); toast('Giờ bấm vào vật cần bám trên màn xem.'); })];
  }
  const behind = x => btn('Nằm sau người', async () => { if (x.behind) { delete x.behind; return again(); } x.behind = true; const need = missing(); if (need.some(([, a, b]) => b - a > MAX)) { delete x.behind; return toast('Đoạn này quá dài. Rút ngắn thời gian hiện chữ rồi thử lại.'); } if (!await cutOut(need)) delete x.behind; again(); }, x.behind ? 'on' : '');

  /* ---------- Che ---------- */
  const MODES = [['mo', 'Làm mờ'], ['o', 'Ô vuông'], ['den', 'Phủ màu']];
  const addMask = o => { const n = { id: Auto.uid(), start: 0, len: 3, x: .5, y: .5, size: 24, ar: 1, rot: 0, shape: 'tron', mode: 'mo', k: 60, color: '#000000', ...o }; A.P.masks.push(n); return n; };
  async function faces() {
    A.pause(); const list = A.L.items.filter(o => mediaOf(o.c)); if (list.reduce((s, o) => s + o.c.out - o.c.in, 0) > 600) return toast('Video dài hơn 10 phút. Hãy làm từng phần ngắn hơn.');
    const by = new Map(); for (const o of list) { const m = mediaOf(o.c), q = by.get(m); if (q) { q[0] = Math.min(q[0], o.c.in); q[1] = Math.max(q[1], o.c.out); } else by.set(m, [o.c.in, o.c.out]); }
    const got = await A.work('Đang tìm khuôn mặt', async (say, stop) => { const out = []; let i = 0; for (const [m, [a, b]] of by) { if (m.kind === 'photo') { for (const f of await Studio.Ai.faces(m.img)) out.push([m, [[0, f.x / m.img.width, f.y / m.img.height, f.w / m.img.width]]]); } else { const r = await Track.faces(m, a, b, p => say((i + p) / by.size), stop); if (!r) return null; out.push(...r.map(q => [m, q])); } i++; } return out; });
    if (!got) return; if (!got.length) return toast('Không thấy khuôn mặt nào.'); A.P.masks = A.P.masks.filter(q => !q.face); const [W, H] = frameSize(), N = v => +v.toFixed(4); let n = 0;
    for (const [m, run] of got) { const o = list.find(o => o.c.m === m.id && (m.kind === 'photo' || run.some(p => p[0] >= o.c.in && p[0] <= o.c.out))); if (!o) continue; const p = m.kind === 'photo' ? run[0] : run.find(p => p[0] >= o.c.in && p[0] <= o.c.out), w0 = p[3], t0 = m.kind === 'photo' ? o.start : clamp(Render.outOf(o, p[0]), o.start, o.end), g = Render.geom(o, t0, m.w, m.h, W, H, 1, m), z = Render.toFrame(g, p[1], p[2], W, H); n++;
      addMask({ face: true, start: t0, len: 1, x: z[0], y: z[1], size: w0 * g.w / W * 155, ar: 1.3, track: { m: m.id, pts: run.map(q => [N(q[0]), N(q[1]), N(q[2]), N(q[3] / w0)]), a: [z[0], z[1], g.w / W], grow: true, live: m.kind === 'photo' ? [-1, 1e6] : [N(run[0][0] - .4), N(run[run.length - 1][0] + .4)] } }); }
    spans(); again(); toast(`Đã che ${n} khuôn mặt. Hãy xem hết video một lượt, chỗ nào sót thì thêm vùng che.`);
  }
  /* Vùng che mặt đi theo clip gốc: tính lại chỗ của nó trên dòng thời gian */
  function spans() { for (const q of A.P.masks) { const v = q.track?.live; if (!v) continue; const l = A.L.items.filter(o => o.c.m === q.track.m && v[1] > o.c.in && v[0] < o.c.out); if (!l.length) { q.start = 0; q.len = 0; continue; } const still = v[1] > 1e5, a = Math.min(...l.map(o => still ? o.start : Math.max(o.start, Render.outOf(o, Math.max(v[0], o.c.in))))), b = Math.max(...l.map(o => still ? o.end : Math.min(o.end, Render.outOf(o, Math.min(v[1], o.c.out))))); q.start = +a.toFixed(3); q.len = +Math.max(.1, b - a).toFixed(3); } }
  function masks(p) {
    p.append(h2('Che mặt, biển số, thông tin'), el('div', { className: 'row' }, btn('Tự che mọi khuôn mặt', faces), btn('Thêm vùng che', () => { A.pause(); const n = addMask({ start: +A.t.toFixed(2), len: Math.max(.4, Math.min(3, A.L.T - A.t)) }); A.choose('h', n.id); again(); toast('Kéo vùng che tới chỗ cần che, rồi bấm Bám theo.'); })));
    for (const q of [...A.P.masks].filter(q => q.len > 0).sort((a, b) => a.start - b.start)) p.append(el('div', { className: 'item' }, btn(`${A.fmt(q.start)}  ${q.face ? 'Khuôn mặt' : 'Vùng che'}`, () => { A.choose('h', q.id); A.seek(q.start + Math.min(.5, q.len / 2)); A.timeline(); A.panel(); }), btn('Xoá', () => { A.P.masks = A.P.masks.filter(z => z !== q); again(); })));
    if (A.P.masks.length > 1) p.append(btn('Bỏ hết vùng che', () => { A.P.masks = []; again(); }));
  }
  function mask(p, q) {
    p.append(el('div', { className: 'row' }, btn('‹ Xong', () => { A.choose(); A.timeline(); A.panel(); A.draw(); }), btn('Xoá', A.remove)), h2(q.face ? 'Che khuôn mặt' : 'Vùng che'), hint('Kéo trên màn xem để dời, kéo nút góc để đổi cỡ.'), choices(MODES, () => q.mode, v => { q.mode = v; setTimeout(A.panel); }));
    p.append(q.mode === 'den' ? UI.color('Màu phủ', () => q.color, v => q.color = v) : slider('Độ mạnh', () => q.k, v => q.k = v, { min: 0, def: 60 }), choices([['tron', 'Tròn'], ['rect', 'Chữ nhật']], () => q.shape, v => q.shape = v), ...(q.track || q.face ? [] : A.keys(q)), slider('Cỡ', () => q.size, v => q.size = v, { min: 3, max: 200, def: 24 }), slider('Cao / rộng', () => Math.round(q.ar * 100), v => q.ar = v / 100, { min: 20, max: 300, def: 100, unit: '%' }));
    if (!q.face) p.append(el('div', { className: 'row' }, q.track ? btn('Bỏ bám vật', () => { delete q.track; again(); }, 'on') : btn('Bám theo vật bên dưới', () => { const [W, H] = frameSize(), b = Render.maskBox(q, W, H); bind(q, q.x, q.y, b.w / W, b.h / H, true); }, 'main')), slider('Bắt đầu', () => q.start, v => q.start = v, { min: 0, max: Math.max(1, A.L.T), step: .01, unit: 's' }), slider('Kéo dài', () => q.len, v => q.len = v, { min: .1, max: Math.max(2, A.L.T), step: .05, unit: 's' }));
    p.append(btn('Dùng kiểu che này cho mọi vùng', () => { for (const z of A.P.masks) Object.assign(z, { mode: q.mode, k: q.k, color: q.color, shape: q.shape }); again(); toast('Đã áp cho mọi vùng che.'); }));
  }

  /* ---------- Màu, chép kiểu ---------- */
  const mid = c => { const m = mediaOf(c); return m.thumbs[clamp((c.in + c.out) / 2 / m.gap | 0, 0, m.thumbs.length - 1)]; };
  function colour(p, c) { p.append(h2('Màu riêng của clip này'), el('div', { className: 'row' }, btn('Tự cân sáng và màu', () => { c.fix = UI.autoAdjust(mid(c)); again(); }), c.fix ? btn('Bỏ', () => { c.fix = null; again(); }) : '')); if (c.fix) UI.adjust(p, () => c.fix);
    if (A.P.clips.length > 1) p.append(btn('Chép kiểu clip này cho mọi clip', () => { for (const q of A.P.clips) if (q !== c) Object.assign(q, clone({ fix: c.fix || null, pro: c.pro || null, effects: c.effects, fit: c.fit, move: c.move, voice: c.voice || '', vol: c.vol })); again(); toast('Đã chép màu, hiệu ứng, kiểu khung, chuyển động và âm lượng.'); })); }
  const autoAll = () => { for (const c of A.P.clips) c.fix = UI.autoAdjust(mid(c)); again(); toast('Đã cân sáng và màu từng clip.'); };

  /* ---------- Ảnh bìa, khung an toàn, file dự án ---------- */
  async function cover() {
    A.pause(); await new Promise(r => setTimeout(r, 250)); const [W, H] = A.size(1080), c = Media.canvas(W, H); await Promise.all(A.P.texts.map(Studio.Text.load)); Render.draw(A.P, A.L, A.t, c, W, H, A.media, A.frame); c.toBlob(b => { download(b, 'anh-bia.jpg'); toast('Đã lưu ảnh bìa.'); }, 'image/jpeg', .95); A.draw();
  }
  const guide = el('div', { id: 'safe', hidden: true }); $('#wrap').append(guide); const tall = () => ['9:16', '4:5'].includes(A.P.ratio); let shown = false; const showGuide = () => { guide.hidden = !shown || !tall(); };
  function extra(p) {
    p.append(h2('Tiện ích'), el('div', { className: 'row' }, btn('Lưu khung này làm ảnh bìa', cover), btn('Lưu file dự án', pack)));
    if (tall()) { const c = el('input', { type: 'checkbox', checked: shown }); c.onchange = () => { shown = c.checked; showGuide(); }; p.append(el('label', { className: 'check' }, c, 'Hiện vùng bị nút TikTok che')); } showGuide();
    p.append(opener(), hint('File dự án gồm cả clip, nên mở được trên máy khác. Khung nét đứt chỉ để canh chữ, không nằm trong video xuất ra.'));
  }
  const MARK = 'KHASTUDIO1';
  async function pack() {
    if (!A.P.clips.length) return; toast('Đang gom dự án…'); const P = A.P, use = new Set([...A.media.keys()]), keys = (await A.DB.keys('files')).filter(k => use.has(k) || /^(cut|move):/.test(k) && use.has(k.slice(k.indexOf(':') + 1)) || k === 'music:' + P.music.id || P.sfx.some(q => q.fx === k)), files = [], parts = [];
    for (const k of keys) { const f = await A.DB.get('files', k); if (f) { files.push({ k, name: f.name || '', type: f.type, size: f.size }); parts.push(f); } } if (!A.media.size || ![...A.media.keys()].every(k => keys.includes(k))) return toast('Máy không còn giữ đủ clip gốc nên chưa lưu được dự án.');
    const head = new TextEncoder().encode(JSON.stringify({ P, order: [...A.media.keys()], cube: P.fx.cube ? await A.DB.get('kv', 'cube:' + P.fx.cube.id).catch(() => null) : null, files })); download(new Blob([MARK, new Uint32Array([head.length]), head, ...parts], { type: 'application/octet-stream' }), `kha-studio-${new Date().toLocaleDateString('sv')}.khastudio`); toast('Đã lưu file dự án.');
  }
  async function unpack(f) {
    if (!f) return; try {
      const n = MARK.length; if (await f.slice(0, n).text() !== MARK) throw new Error('Đây không phải file dự án Kha Studio.'); const len = new DataView(await f.slice(n, n + 4).arrayBuffer()).getUint32(0, true), h = JSON.parse(await f.slice(n + 4, n + 4 + len).text()); let at = n + 4 + len; if (!h.P?.clips?.length || h.files.reduce((s, q) => s + q.size, at) > f.size) throw new Error('File dự án bị thiếu, có thể do tải chưa xong.');
      A.still(); await A.DB.clear('files'); for (const q of h.files) { const b = f.slice(at, at + q.size, q.type); at += q.size; await A.DB.put('files', q.k, q.name ? new File([b], q.name, { type: q.type }) : b); } if (h.cube && h.P.fx.cube) await A.DB.put('kv', 'cube:' + h.P.fx.cube.id, h.cube); await A.DB.put('kv', 'project', { P: h.P, order: h.order, at: Date.now() }); sessionStorage.setItem('kha-mo', '1'); location.reload();
    } catch (e) { console.warn(e); toast(e.name === 'QuotaExceededError' ? 'Máy không đủ chỗ để mở dự án này.' : e.message || 'Không mở được file này.'); }
  }
  const opener = () => filePick('Mở file dự án', '.khastudio', unpack, 'btn');
  /* Mở lại mặt nạ và số đo rung đã cất */
  async function restore() { for (const id of A.media.keys()) try { const c = await A.DB.get('files', 'cut:' + id), v = await A.DB.get('files', 'move:' + id); if (c) await Cut.unpack(id, c); const o = await A.DB.get('files', 'cut:' + id + '#vat'); if (o) await Cut.unpack(id + '#vat', o); if (v) Track.unpack(id, JSON.parse(await v.text())); } catch (e) { console.warn(e); } }
  return { bind, people, steady, track, behind, masks, mask, spans, colour, autoAll, extra, opener, restore, missing, cutOut, showGuide, calm: () => { waiting = null; $('#stage').classList.remove('aim'); } };
};
