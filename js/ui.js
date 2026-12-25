/* Phần giao diện dùng chung cho trang Ảnh và trang Video */
Studio.UI = (() => {
  const { GL, Text } = Studio, $ = s => document.querySelector(s);
  const hooks = { draw() {}, commit() {}, panel() {} }; // mỗi trang tự gán
  const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.filter(k => k != null)); return n; };
  const clone = o => JSON.parse(JSON.stringify(o)), clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const ADJ = [['exposure', 'Ánh sáng'], ['contrast', 'Tương phản'], ['highlights', 'Vùng sáng'], ['shadows', 'Vùng tối'], ['temp', 'Ấm / lạnh'], ['tint', 'Hồng / xanh lá'], ['saturation', 'Độ đậm màu'], ['vibrance', 'Độ tươi'], ['sharpen', 'Độ nét', 0], ['fade', 'Bạc màu', 0]];

  let toastT; function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 4500); }
  Studio.onEffectError = k => toast(`Hiệu ứng "${Studio.findEffect(k)?.name || k}" bị lỗi nên được bỏ qua.`);
  const btn = (text, onclick, cls = '') => el('button', { type: 'button', textContent: text, onclick, className: cls });
  const h2 = t => el('h2', { textContent: t }), hint = t => el('p', { className: 'hint', textContent: t });
  function slider(name, get, set, { min = -100, max = 100, step, def = 0, after, unit = '' } = {}) {
    step ??= max - min <= 10 ? .01 : 1;
    const out = el('output'), show = () => out.textContent = +(+get()).toFixed(2) + unit;
    const r = el('input', { type: 'range', min, max, step, ariaLabel: name, title: 'Bấm đúp để về mặc định' }); r.value = get();
    r.oninput = () => { set(+r.value); show(); (after || hooks.draw)(); }; r.onchange = () => hooks.commit();
    r.ondblclick = () => { r.value = def; r.oninput(); hooks.commit(); }; show();
    return el('label', { className: 'sl' }, el('span', { textContent: name }), r, out);
  }
  function color(name, get, set) { const i = el('input', { type: 'color', value: get() }); i.oninput = () => { set(i.value); hooks.draw(); }; i.onchange = () => hooks.commit(); return el('label', { className: 'col' }, name, i); }
  function filePick(text, accept, fn, cls = 'btn', multiple = false) { const i = el('input', { type: 'file', accept, hidden: true, multiple }); i.onchange = () => { fn(multiple ? [...i.files] : i.files[0]); i.value = ''; }; return el('label', { className: cls, tabIndex: 0 }, text, i); }
  /* Hàng nút chọn một: list = [[giá trị, tên]] */
  function choices(list, get, set, cls = 'row chips') {
    const r = el('div', { className: cls });
    for (const [v, n] of list) { const b = btn(n, () => { set(v); r.querySelector('.on')?.classList.remove('on'); b.classList.add('on'); hooks.commit(); hooks.draw(); }, get() === v ? 'on' : ''); r.append(b); }
    return r;
  }
  function adjust(p, a) { for (const [id, name, min = -100] of ADJ) p.append(slider(name, () => a()[id] || 0, v => a()[id] = v, { min })); }

  /* Chỉnh từng dải màu và nhuộm vùng tối, sáng. f có hsl và tone */
  const BANDS = [['Đỏ', '#e5392b'], ['Cam, da', '#e88a3c'], ['Vàng', '#e8c93c'], ['Lục', '#4cb04c'], ['Ngọc', '#3cb8b8'], ['Lam', '#3c78e0'], ['Tím', '#8a4ce0'], ['Hồng', '#e04cb0']]; let band = 1;
  function grade(p, f) {
    const row = el('div', { className: 'row chips bands' }), box = el('div', { className: 'stack' }), fill = () => { [...row.children].forEach((b, i) => b.classList.toggle('on', i === band)); const q = k => () => (f.hsl[band] || [0, 0, 0])[k], w = k => v => { f.hsl[band] ||= [0, 0, 0]; f.hsl[band][k] = v; }; box.replaceChildren(slider('Đổi sắc', q(0), w(0)), slider('Độ đậm', q(1), w(1)), slider('Độ sáng', q(2), w(2))); };
    BANDS.forEach(([n, c], i) => { const b = btn('', () => { band = i; fill(); }); b.ariaLabel = b.title = n; b.append(el('i')); b.firstChild.style.background = c; row.append(b); }); fill(); p.append(h2('Chỉnh từng màu'), row, box);
    const o = f.tone; p.append(h2('Nhuộm màu vùng tối, vùng sáng')); for (const [n, c, k] of [['Vùng tối', 'cs', 'ks'], ['Vùng giữa', 'cm', 'km'], ['Vùng sáng', 'ch', 'kh']]) p.append(color('Màu ' + n.toLowerCase(), () => o[c], v => o[c] = v), slider(n + ', độ đậm', () => o[k], v => o[k] = v, { min: 0 }));
  }

  /* Ảnh nhỏ xem thử. list = [[canvas, phần công thức thay đổi]] */
  let thumbRun = 0; const stopThumbs = () => thumbRun++;
  function thumbs(small, list, recipe) {
    if (!small) return; const run = ++thumbRun;
    const next = () => { if (run !== thumbRun || !list.length) return;
      const [cv, extra] = list.shift();
      try { const o = GL.render(small, recipe(extra)); cv.width = small.width; cv.height = small.height; cv.getContext('2d').drawImage(o, 0, 0); } catch (e) { console.error(e); }
      setTimeout(next); };
    setTimeout(next, 30);
  }
  const defaults = (def, over = {}) => Object.fromEntries(def.params.map(p => [p.id, over[p.id] ?? p.def]));
  const lookFx = l => l.effects.map(([id, o]) => ({ id, params: defaults(Studio.findEffect(id), o) }));
  const again = () => { hooks.commit(); hooks.panel(); hooks.draw(); };

  /* Danh sách hiệu ứng đang dùng + lưới thêm hiệu ứng */
  let fxCat = 'phim', fxRun = 0;
  function effects(p, list, small, recipe, video, add) {
    if (list.length) p.append(h2('Đang dùng'));
    list.forEach((e, i) => {
      const def = Studio.findEffect(e.id); if (!def) return;
      const mini = (t, label, fn, dis) => { const b = btn(t, fn, 'mini'); b.ariaLabel = b.title = label; b.disabled = !!dis; return b; };
      const box = el('div', { className: 'fx' }, el('div', {}, el('b', { textContent: def.name }),
        mini('↑', 'Đưa lên trước', () => { list.splice(i - 1, 0, list.splice(i, 1)[0]); again(); }, !i),
        mini(e.off ? 'Bật' : 'Tắt', 'Bật hoặc tắt', () => { e.off = !e.off; again(); }), mini('Xoá', 'Xoá hiệu ứng', () => { list.splice(i, 1); again(); })));
      if (!e.off) for (const q of def.params) box.append(q.type === 'color' ? color(q.name, () => e.params[q.id], v => e.params[q.id] = v) : slider(q.name, () => e.params[q.id], v => e.params[q.id] = v, q));
      p.append(box);
    });
    const all = Studio.effects.filter(d => video || !d.video), chips = el('div', { className: 'row chips' }), g = el('div', { className: 'grid three fxs' });
    const fill = () => { const run = ++fxRun, shots = [], moving = []; g.replaceChildren(); [...chips.children].forEach((b, i) => b.className = Studio.fxCats[i][0] === fxCat ? 'on' : '');
      for (const def of all) { if (def.cat !== fxCat) continue;
        const cv = el('canvas', { width: 90, height: 90 }), b = btn('', () => { if (add) return add(def); list.push({ id: def.id, params: defaults(def) }); hooks.commit(); hooks.panel(); $('#panel').scrollTop = 0; hooks.draw(); }, list.some(e => e.id === def.id) ? 'on' : ''), look = { effects: [{ id: def.id, params: defaults(def, def.demo) }] };
        b.append(cv, def.name); b.dataset.fx = def.id; g.append(b); if (video && /\b(time|tick)\b/.test(def.glsl)) moving.push([cv, look]); shots.push([cv, look]); }
      thumbs(small, shots, recipe); if (!moving.length || !small) return; let last = 0; const t0 = performance.now(); // hiệu ứng động thì ô mẫu cũng động
      const step = n => { if (run !== fxRun || !g.isConnected) return; if (n - last > 90 && !document.hidden) { last = n; for (const [cv, l] of moving) { if (cv.width !== small.width) { cv.width = small.width; cv.height = small.height; } cv.getContext('2d').drawImage(GL.render(small, recipe(l), (n - t0) / 1000), 0, 0); } } requestAnimationFrame(step); }; requestAnimationFrame(step); };
    for (const [id, n] of Studio.fxCats) if (all.some(d => d.cat === id)) chips.append(btn(n, () => { fxCat = id; fill(); })); fill();
    p.append(h2('Thêm hiệu ứng'), chips, g);
  }

  /* Bảng chọn chuyển cảnh, ô mẫu tự chạy bằng chính hai cảnh ở chỗ nối. o: { get, set, a, b (hình hai cảnh), w, h } */
  let trCat = '', trRun = 0;
  function transitions(p, o) {
    const cats = Studio.transitionCats, now = Studio.findTransition(o.get()); trCat ||= now?.cat || 'co'; const run = ++trRun;
    const chips = el('div', { className: 'row chips' }); for (const [id, n] of cats) chips.append(btn(n, () => { trCat = id; hooks.panel(); $('#trs')?.scrollIntoView(); }, id === trCat ? 'on' : ''));
    const g = el('div', { className: 'grid three' }), K = 112 / Math.max(o.w, o.h), w = Math.round(o.w * K), h = Math.round(o.h * K), fitTo = img => { const c = el('canvas', { width: w, height: h }), x = c.getContext('2d'), k = Math.max(w / img.width, h / img.height); x.drawImage(img, (w - img.width * k) / 2, (h - img.height * k) / 2, img.width * k, img.height * k); return c; }, A = fitTo(o.a), B = fitTo(o.b), tiles = [];
    for (const t of Studio.transitions) { if (t.cat !== trCat) continue; const c = el('canvas', { width: w, height: h }), b = btn('', () => { o.set(t.id); hooks.commit(); hooks.panel(); $('#trs')?.scrollIntoView(); }, t.id === o.get() ? 'on' : ''); b.dataset.tr = t.id; b.append(c, t.name); g.append(b); tiles.push([c.getContext('2d'), t]); }
    p.append(chips, g); let last = 0; const t0 = performance.now();
    const step = n => { if (run !== trRun || !g.isConnected) return; if (n - last > 70 && !document.hidden) { last = n; tiles.forEach(([x, t], i) => { const k = ((n - t0) / 1000 + i * .13) % 2.2, d = Math.max(.6, (t.d || .4) * 1.3), q = Math.min(1, Math.max(0, (k - .5) / d)); if (x.q === q) return; x.q = q; try { q <= 0 ? x.drawImage(A, 0, 0) : q >= 1 ? x.drawImage(B, 0, 0) : Studio.drawTransition(t, x, A, B, q, w, h); if (t.fx && q > 0 && q < 1) x.drawImage(Studio.GL.render(x.canvas, { effects: t.fx(q) }, q), 0, 0); } catch (e) { console.error(e); } }); } requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }

  /* Bộ chỉnh cho một dòng chữ */
  const STYLE = [...Object.keys(Text.plain), 'font', 'spacing', 'line', 'slant', 'caps', 'accColor'], full = Text.make({});
  const mine = v => { try { if (!v) { const l = JSON.parse(localStorage.getItem('kha-text-styles')); return Array.isArray(l) ? l.filter(q => q?.name && q.set) : []; } localStorage.setItem('kha-text-styles', JSON.stringify(v)); return true; } catch { if (v) toast('Trình duyệt không cho lưu.'); return v ? false : []; } };
  let part = 'noi', group = '', find = '', cat = 'vlog', titleRun = 0;
  const backdrop = (x, w, h) => { const g = x.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#5a636b'); g.addColorStop(1, '#343036'); x.fillStyle = g; x.fillRect(0, 0, w, h); };
  /* Ô mẫu kiểu chữ */
  function styleCell(name, set, onclick) { const c = el('canvas', { width: 150, height: 96 }), b = btn('', onclick), t = Text.make({ size: 36, font: 'Montserrat', ...set, text: 'Chữ', wrap: 0, x: .5, y: .5 }); if (['frame', 'corner', 'lines', 'side'].includes(t.deco)) t.size = 26; b.append(c, name); Text.load(t).then(() => { const x = c.getContext('2d'); backdrop(x, 150, 96); Text.draw(x, t, 150, 96); }); return b; }

  /* Bộ chỉnh cho một dòng chữ. o: { motion: () => [phần tử], top: [phần tử] } */
  function textControls(p, t, o = {}) {
    for (const k in full) if (t[k] === undefined) t[k] = clone(full[k]);
    const s = (n, k, min, max, def = 0) => slider(n, () => t[k], v => t[k] = v, { min, max, def }), c = (n, k) => color(n, () => t[k], v => t[k] = v), check = (n, get, set) => { const i = el('input', { type: 'checkbox', checked: !!get() }); i.onchange = () => { set(i.checked); again(); }; return el('label', { className: 'check' }, i, n); };
    if (part === 'dong' && !o.motion) part = 'noi';
    const nav = el('div', { className: 'seg' }); for (const [id, n] of [['noi', 'Chữ, font'], ['kieu', 'Kiểu'], ...(o.motion ? [['dong', 'Chuyển động']] : []), ['chinh', 'Tuỳ chỉnh']]) nav.append(btn(n, () => { part = id; hooks.panel(); $('#panel').scrollTop = 0; }, part === id ? 'on' : ''));
    p.append(...(o.top || []), nav);
    if (part === 'noi') {
      const ta = el('textarea', { value: t.text, ariaLabel: 'Nội dung chữ' }), chips = el('div', { className: 'row chips words' });
      const acc = () => { chips.replaceChildren(); const w = Text.words(t); t.acc = t.acc.filter(i => i < w.length); if (w.length > 1 && w.length < 40) w.forEach((q, i) => chips.append(btn(q, () => { t.acc = t.acc.includes(i) ? t.acc.filter(z => z !== i) : [...t.acc, i]; acc(); hooks.commit(); hooks.draw(); }, t.acc.includes(i) ? 'on' : ''))); };
      ta.oninput = () => { t.text = ta.value; acc(); hooks.draw(); }; ta.onchange = () => hooks.commit(); acc();
      const fonts = el('div', { className: 'fontlist' }), empty = hint(''), q = el('input', { type: 'text', value: find, placeholder: 'Tìm font', ariaLabel: 'Tìm font' });
      const list = () => { const f = find.trim().toLowerCase(), l = Studio.fonts.filter(x => (!group || x[2] === group) && x[0].toLowerCase().includes(f)); empty.textContent = l.length ? '' : group === Studio.MyFonts.G ? 'Chưa có font nào của bạn. Bấm Tải font lên.' : 'Không có font này.'; empty.hidden = !!l.length;
        fonts.replaceChildren(...l.map(([f, w, g]) => { const b = btn('', () => { t.font = f; hooks.commit(); fonts.querySelector('.on')?.classList.remove('on'); b.classList.add('on'); hooks.draw(); }, t.font === f ? 'on' : ''), n = el('b', { textContent: 'Đẹp ngày mới' }); n.style.fontFamily = `"${f}"`; n.style.fontWeight = w; b.append(n, el('small', { textContent: f })); b.dataset.font = f; return g === Studio.MyFonts.G && group === g ? el('div', { className: 'item' }, b, btn('Xoá', async () => { await Studio.MyFonts.del(f); hooks.panel(); hooks.draw(); })) : b; })); };
      q.oninput = () => { find = q.value; list(); };
      const groups = el('div', { className: 'row chips' }); for (const [id, n] of [['', 'Tất cả'], ...Studio.fontGroups, [Studio.MyFonts.G, 'Của tôi']]) groups.append(btn(n, () => { group = id; groups.querySelector('.on')?.classList.remove('on'); [...groups.children].find(b => b.textContent === n).classList.add('on'); list(); }, group === id ? 'on' : ''));
      p.append(ta); if (chips.children.length) p.append(hint('Chạm vào từ muốn tô màu nhấn:'), chips, ...(t.acc.length ? [c('Màu nhấn', 'accColor')] : []));
      p.append(check('Viết hoa hết', () => t.caps, v => t.caps = v), s('Cỡ chữ', 'size', 2, 50, 11), c('Màu chữ', 'color'), h2(`Font (${Studio.fonts.length})`), groups, q, fonts, empty,
        filePick('Tải font lên', '.ttf,.otf,.woff,.woff2', async f => { if (!f) return; try { const r = await Studio.MyFonts.add(f); t.font = r.name; group = Studio.MyFonts.G; find = ''; again(); toast(r.lacks ? `Font "${r.name}" thiếu dấu tiếng Việt, chữ có dấu sẽ bị lẫn font khác.` : r.kept ? `Đã thêm font "${r.name}".` : 'Đã thêm font, nhưng trình duyệt không lưu được cho lần sau.'); } catch (e) { toast(e.message); } }), hint('Font tải lên chỉ nằm trong trình duyệt này.'));
      list(); requestAnimationFrame(() => { const on = fonts.querySelector('.on'); if (on) fonts.scrollTop = on.offsetTop - fonts.offsetTop - 60; });
    } else if (part === 'kieu') {
      const my = mine(), g = el('div', { className: 'grid three' }), put = set => { Object.assign(t, clone(Text.plain), clone(set)); again(); };
      if (my.length) { const m = el('div', { className: 'grid three' }); my.forEach((q, i) => { const b = styleCell(q.name, q.set, () => put(q.set)), x = btn('×', () => { mine(my.filter((_, k) => k !== i)); hooks.panel(); }, 'del'); x.ariaLabel = x.title = 'Xoá kiểu ' + q.name; m.append(el('div', { className: 'own' }, b, x)); }); p.append(h2('Kiểu của tôi'), m); }
      for (const q of Text.styles) g.append(styleCell(q.name, q.set, () => put(q.set)));
      const name = el('input', { type: 'text', placeholder: 'Tên kiểu, ví dụ: Tiêu đề kênh', maxLength: 24, ariaLabel: 'Tên kiểu chữ' });
      p.append(h2('Kiểu có sẵn'), g, h2('Lưu kiểu đang dùng'), name, btn('Lưu vào Kiểu của tôi', () => { const set = Object.fromEntries(STYLE.map(k => [k, t[k]])); if (mine([{ name: name.value.trim() || 'Kiểu ' + (my.length + 1), set }, ...my].slice(0, 60))) { hooks.panel(); toast('Đã lưu, gồm cả font và màu.'); } }));
    } else if (part === 'dong') p.append(...o.motion());
    else {
      p.append(h2('Màu'), choices([['', 'Một màu'], ['v', 'Chuyển dọc'], ['h', 'Chuyển ngang']], () => t.grad, v => { t.grad = v; hooks.panel(); }), c(t.grad ? 'Màu đầu' : 'Màu chữ', 'color'), ...(t.grad ? [c('Màu cuối', 'color2')] : []), s('Độ rõ', 'opacity', 0, 100, 100),
        h2('Bố cục'), choices([['left', 'Trái'], ['center', 'Giữa'], ['right', 'Phải']], () => t.align, v => t.align = v, 'row'), s('Xoay', 'rot', -180, 180), s('Nghiêng chữ', 'slant', -30, 30), s('Cong', 'curve', -100, 100), s('Giãn chữ', 'spacing', -10, 80), s('Giãn dòng', 'line', 70, 220, 115), slider('Tự xuống dòng', () => t.wrap, v => { t.wrap = v; if (v) t.fit = 0; }, { min: 0, max: 100, unit: '%' }), slider('Tự co cho vừa', () => t.fit, v => { t.fit = v; if (v) t.wrap = 0; }, { min: 0, max: 100, unit: '%' }),
        h2('Viền'), s('Viền', 'stroke', 0, 40), c('Màu viền', 'strokeColor'), s('Viền ngoài', 'stroke2', 0, 40), c('Màu viền ngoài', 'stroke2Color'), check('Rỗng ruột, chỉ giữ viền', () => t.hollow, v => { t.hollow = v; if (v && !t.stroke) { t.stroke = 6; t.strokeColor = t.color; } }),
        h2('Bóng và khối'), s('Bóng', 'shadow', 0, 100), c('Màu bóng', 'shadowColor'), s('Khối 3D', 'depth', 0, 100), c('Màu khối', 'depthColor'), s('Neon', 'glow', 0, 100), c('Màu neon', 'glowColor'),
        h2('Nền và trang trí'), s('Nền chữ', 'bg', 0, 100), c('Màu nền', 'bgColor'), s('Bo góc nền', 'bgRound', 0, 100, 25), check('Nền ôm từng dòng', () => t.bgLine, v => t.bgLine = v), choices(Text.decos, () => t.deco, v => t.deco = v), c('Màu trang trí', 'decoColor'));
    }
  }

  /* Lưới mẫu tiêu đề, ô nào đang thấy thì tự chạy thử */
  function titles(p, add, aspect) {
    const run = ++titleRun, H = 100, W = Math.round(H * clamp(aspect, .8, 1.5)), g = el('div', { className: 'grid three titles' }), chips = el('div', { className: 'row chips' }), seen = new Set(); let cells = [];
    const io = new IntersectionObserver(l => l.forEach(e => e.isIntersecting ? seen.add(e.target) : seen.delete(e.target)));
    const fill = () => { io.disconnect(); seen.clear(); cells = Studio.Titles.LIST.filter(q => q.cat === cat).map(q => { const cv = el('canvas', { width: W * 2, height: H * 2 }), b = btn('', () => add(q)); b.append(cv, q.name); b.dataset.title = q.id; cv.style.aspectRatio = W / H; const parts = Studio.Titles.parts({ ...q, y: .5 }, W * 2, H * 2).map(o => Text.make(o)), mid = parts.length > 1 ? parts.reduce((s, o) => s + o.y, 0) / parts.length - .5 : 0; parts.forEach(o => { o.y -= mid; o.start = o.at; }); Promise.all(parts.map(Text.load)).then(() => { cv.ready = parts; }); io.observe(cv); return [cv, b]; }); g.replaceChildren(...cells.map(q => q[1])); };
    for (const [id, n] of Studio.Titles.CATS) { const b = btn(n, () => { cat = id; chips.querySelector('.on')?.classList.remove('on'); b.classList.add('on'); fill(); }, cat === id ? 'on' : ''); chips.append(b); }
    p.append(chips, g); fill(); const still = !Studio.Motion || matchMedia('(prefers-reduced-motion: reduce)').matches, t0 = performance.now(); let last = 0;
    const tick = now => { if (run !== titleRun || !g.isConnected) { io.disconnect(); return; } requestAnimationFrame(tick); if (now - last < 60 || document.hidden) return; last = now; const t = still ? 1.6 : (now - t0) / 1000 % 3.4;
      for (const cv of seen) { if (!cv.ready || still && cv.done) continue; const x = cv.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); backdrop(x, cv.width, cv.height); for (const o of cv.ready) if (t >= o.at) Text.draw(x, still ? o : Studio.Motion.text(o, t - o.at, 3.2 - o.at), cv.width, cv.height); cv.done = true; } };
    setTimeout(() => requestAnimationFrame(tick));
  }
  const EMOJI = ['😂', '😍', '🥹', '😎', '🤯', '😭', '🔥', '❤️', '💯', '✨', '⭐', '👉', '👇', '👍', '🙏', '💪', '🥊', '📍', '⏰', '🎉', '🛒', '☕', '🍜', '✈️'];
  const emoji = (p, add) => { const g = el('div', { className: 'emoji' }); for (const e of EMOJI) g.append(btn(e, () => add({ text: e, font: 'Be Vietnam Pro', size: 22 }))); p.append(h2('Biểu tượng'), g); };

  function textStage(o) {
    const w = $('#wrap'), v = $('#view'), s = $('#sel'); let drag = null;
    function selection() {
      const t = o.sel(); s.hidden = !t || !o.shown(); if (s.hidden) return;
      const k = w.clientWidth / v.width, b = (o.box || Text.box)(v.getContext('2d'), t, v.width, v.height);
      s.style.width = b.w * k + 12 + 'px'; s.style.height = b.h * k + 8 + 'px'; s.style.transformOrigin = `${-b.x * k + 6}px ${-b.y * k + 4}px`;
      s.style.left = t.x * w.clientWidth + b.x * k - 6 + 'px'; s.style.top = t.y * w.clientHeight + b.y * k - 4 + 'px'; s.style.transform = `rotate(${t.rot}deg)`;
    }
    w.onpointerdown = e => {
      if (e.target.id === 'grip') return; const r = w.getBoundingClientRect(), own = o.free?.(e, r);
      if (own) drag = { own };
      else {
        const k = v.width / r.width, px = (e.clientX - r.left) * k, py = (e.clientY - r.top) * k, x = v.getContext('2d'), list = o.texts(); let hit = null;
        for (let i = list.length - 1; i >= 0 && !hit; i--) { const t = list[i], a = -t.rot * Math.PI / 180, dx = px - t.x * v.width, dy = py - t.y * v.height, X = dx * Math.cos(a) - dy * Math.sin(a), Y = dx * Math.sin(a) + dy * Math.cos(a), b = (o.box || Text.box)(x, t, v.width, v.height), m = 10 * k; if (X > b.x - m && X < b.x + b.w + m && Y > b.y - m && Y < b.y + b.h + m) hit = t; }
        if (!hit) { if (o.sel() && o.shown()) o.pick(null); return; }
        if (hit !== o.sel() || !o.shown()) o.pick(hit);
        drag = { t: hit, x: e.clientX, y: e.clientY, tx: hit.x, ty: hit.y, w: r.width, h: r.height, mates: hit.g ? (o.all || o.texts)().filter(q => q !== hit && q.g === hit.g).map(q => [q, q.x, q.y]) : [] };
      }
      w.setPointerCapture(e.pointerId);
    };
    $('#grip').onpointerdown = e => {
      e.stopPropagation(); const t = o.sel(), r = w.getBoundingClientRect(), cx = r.left + t.x * r.width, cy = r.top + t.y * r.height;
      drag = { t, grip: true, cx, cy, d: Math.hypot(e.clientX - cx, e.clientY - cy), a: Math.atan2(e.clientY - cy, e.clientX - cx), size: t.size, rot: t.rot }; w.setPointerCapture(e.pointerId);
    };
    w.onpointermove = e => {
      if (!drag) return; const d = drag;
      if (d.own) d.own(e);
      else if (d.grip) { d.t.size = clamp(d.size * Math.hypot(e.clientX - d.cx, e.clientY - d.cy) / Math.max(1, d.d), 2, o.max?.(d.t) || 50); let a = d.rot + (Math.atan2(e.clientY - d.cy, e.clientX - d.cx) - d.a) * 180 / Math.PI; a = ((a + 540) % 360) - 180; d.t.rot = Math.abs(a) < 3 ? 0 : Math.round(a); }
      else { const snap = v => Math.abs(v - .5) < .012 ? .5 : clamp(v, 0, 1); d.t.x = snap(d.tx + (e.clientX - d.x) / d.w); d.t.y = snap(d.ty + (e.clientY - d.y) / d.h); for (const [q, x, y] of d.mates) { q.x = x + d.t.x - d.tx; q.y = y + d.t.y - d.ty; } }
      hooks.draw();
    };
    const end = () => { if (!drag) return; const g = drag.grip; drag = null; hooks.commit(); if (g) hooks.panel(); };
    w.onpointerup = end; w.onpointercancel = end;
    return { selection };
  }

  /* ---------- Preset, dùng chung hai trang ---------- */
  function store(v) {
    try { if (!v) return (JSON.parse(localStorage.getItem('kha-presets')) || []).map(cleanPreset).filter(Boolean); localStorage.setItem('kha-presets', JSON.stringify(v)); return true; }
    catch { if (v) toast('Trình duyệt không cho lưu. Hãy tắt chế độ ẩn danh rồi thử lại.'); return v ? false : []; }
  }
  /* Chỉ nhận đúng những trường web hiểu, để file hỏng không làm sập trang. */
  function cleanPreset(m) {
    try {
      const num = (v, a, b, d) => Number.isFinite(v) ? clamp(v, a, b) : d, hex = (v, d) => /^#[0-9a-f]{6}$/i.test(v) ? v : d, d = m.data, r = d.match.ref;
      const okRef = r && r.q?.length === 65 && r.q.every(Number.isFinite) && r.zones?.length === 5 && r.zones.every(z => z.length === 3 && z.every(Number.isFinite));
      const base = Text.make();
      return { name: String(m.name).slice(0, 40), data: {
        match: { ref: okRef ? r : null, strength: num(d.match.strength, 0, 100, 85), skin: num(d.match.skin, 0, 100, 65) },
        adjust: Object.fromEntries(ADJ.map(([k]) => [k, num(d.adjust?.[k], -100, 100, 0)])),
        effects: (d.effects || []).flatMap(e => { const f = Studio.findEffect(e.id); return f ? [{ id: f.id, off: !!e.off, params: Object.fromEntries(f.params.map(p => [p.id, p.type === 'color' ? hex(e.params?.[p.id], p.def) : num(e.params?.[p.id], p.min, p.max, p.def)])) }] : []; }),
        texts: (d.texts || []).slice(0, 50).map(t => Object.fromEntries(Object.entries(base).map(([k, v]) => [k, typeof v === 'number' ? num(t[k], -360, 500, v) : v[0] === '#' ? hex(t[k], v) : k === 'font' ? (Studio.fonts.some(f => f[0] === t[k]) ? t[k] : v) : String(t[k] ?? v).slice(0, 2000)]))) } };
    } catch { return null; }
  }
  async function importPresets(f) {
    if (!f) return;
    try { const add = JSON.parse(await f.text()).presets.map(cleanPreset).filter(Boolean); if (!add.length) throw 0; if (store([...store(), ...add])) { hooks.panel(); toast(`Đã nạp ${add.length} preset`); } }
    catch { toast('File này không phải preset của Kha Studio.'); }
  }
  /* o: {small, recipe, stats, applyLook(l), applyMine(d), current(withText), texts} */
  function presets(p, o) {
    const g = el('div', { className: 'grid' }), list = [];
    for (const l of Studio.looks) { const cv = el('canvas', { width: 90, height: 90 }), b = btn('', () => { o.applyLook(l); hooks.commit(); hooks.draw(); toast(`Đã áp "${l.name}"`); }); b.append(cv, l.name); g.append(b);
      list.push([cv, { ...(l.match && o.stats && { match: { lut: Studio.Match.lut(o.stats, l.match), strength: .85, skin: .65 } }), adjust: Object.fromEntries(ADJ.map(([id]) => [id, (l.adjust[id] || 0) / 100])), effects: lookFx(l) }]); }
    p.append(h2('Phối sẵn'), g, h2('Preset của tôi'));
    const mine = store();
    if (!mine.length) p.append(hint('Chưa có. Chỉnh ưng ý rồi lưu công thức lại để dùng lần sau, kể cả màu lấy từ video mẫu.'));
    mine.forEach((m, i) => p.append(el('div', { className: 'item' }, btn(m.name, () => { o.applyMine(clone(m.data)); hooks.commit(); hooks.draw(); toast(`Đã áp "${m.name}"`); }),
      btn('Xoá', () => { if (confirm(`Xoá preset "${m.name}"?`)) { mine.splice(i, 1); store(mine); hooks.panel(); } }))));
    const name = el('input', { type: 'text', placeholder: 'Tên preset', maxLength: 40, ariaLabel: 'Tên preset' }), ck = el('input', { type: 'checkbox' });
    p.append(...[name, o.texts ? el('label', { className: 'check' }, ck, 'Lưu kèm chữ') : null].filter(Boolean), btn('Lưu công thức hiện tại', () => {
      mine.push({ name: name.value.trim() || 'Preset ' + (mine.length + 1), data: clone(o.current(ck.checked)) }); if (store(mine)) { hooks.panel(); toast('Đã lưu preset'); } }, 'main'),
      el('div', { className: 'row' }, btn('Sao lưu ra file', () => mine.length ? download(new Blob([JSON.stringify({ khaStudio: 1, presets: mine }, null, 1)], { type: 'application/json' }), 'kha-studio-preset.json') : toast('Chưa có preset nào để sao lưu')), filePick('Nạp từ file', '.json,application/json', importPresets)),
      hint('Preset nằm trong trình duyệt này. Xoá dữ liệu duyệt web sẽ mất, nên thỉnh thoảng hãy sao lưu.'));
    thumbs(o.small, list, o.recipe);
  }
  function download(blob, name) { const u = URL.createObjectURL(blob), a = el('a', { href: u, download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); }
  /* Phím Enter cho các nhãn chọn file */
  addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('label[tabindex]')) { e.preventDefault(); e.target.click(); } });

  return { hooks, $, el, clone, clamp, ADJ, toast, btn, h2, hint, slider, color, filePick, choices, adjust, grade, thumbs, stopThumbs, defaults, lookFx, effects, transitions, textControls, titles, emoji, textStage, presets, download };
})();
