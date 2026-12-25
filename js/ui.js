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
  function effects(p, list, small, recipe, video) {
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
    const g = el('div', { className: 'grid' }), shots = [];
    for (const def of Studio.effects) {
      if (def.video && !video) continue;
      const cv = el('canvas', { width: 90, height: 90 }), b = btn('', () => { list.push({ id: def.id, params: defaults(def) }); hooks.commit(); hooks.panel(); $('#panel').scrollTop = 0; hooks.draw(); }, list.some(e => e.id === def.id) ? 'on' : '');
      b.append(cv, def.name); b.dataset.fx = def.id; g.append(b); shots.push([cv, { effects: [{ id: def.id, params: defaults(def) }] }]);
    }
    p.append(h2('Thêm hiệu ứng'), g); thumbs(small, shots, recipe);
  }

  /* Bộ chỉnh cho một dòng chữ */
  function textControls(p, t, extra = []) {
    const ta = el('textarea', { value: t.text, ariaLabel: 'Nội dung chữ' }); ta.oninput = () => { t.text = ta.value; hooks.draw(); }; ta.onchange = () => hooks.commit();
    const fonts = el('div', { className: 'fonts' });
    for (const [f, w] of Studio.fonts) { const b = btn(f, () => { t.font = f; hooks.commit(); fonts.querySelector('.on')?.classList.remove('on'); b.classList.add('on'); hooks.draw(); }, t.font === f ? 'on' : ''); b.style.fontFamily = `"${f}"`; b.style.fontWeight = w; fonts.append(b); }
    const st = el('div', { className: 'row chips' }); for (const s of Text.styles) st.append(btn(s.name, () => { Object.assign(t, Text.plain, s.set); again(); }));
    const s = (n, k, min, max, def = 0) => slider(n, () => t[k], v => t[k] = v, { min, max, def }), c = (n, k) => color(n, () => t[k], v => t[k] = v);
    p.append(ta, ...extra, h2('Font'), fonts, h2('Kiểu có sẵn'), st, h2('Tuỳ chỉnh'), c('Màu chữ', 'color'), s('Cỡ chữ', 'size', 2, 50, 11), s('Xoay', 'rot', -180, 180), s('Cong', 'curve', -100, 100), s('Giãn chữ', 'spacing', -10, 80), s('Giãn dòng', 'line', 70, 220, 115), s('Độ rõ', 'opacity', 0, 100, 100),
      choices([['left', 'Trái'], ['center', 'Giữa'], ['right', 'Phải']], () => t.align, v => t.align = v, 'row'),
      s('Viền', 'stroke', 0, 40), c('Màu viền', 'strokeColor'), s('Bóng', 'shadow', 0, 100), c('Màu bóng', 'shadowColor'), s('Neon', 'glow', 0, 100), c('Màu neon', 'glowColor'), s('Nền chữ', 'bg', 0, 100), c('Màu nền', 'bgColor'), s('Bo góc nền', 'bgRound', 0, 100, 25));
    requestAnimationFrame(() => { const on = fonts.querySelector('.on'); if (on) fonts.scrollLeft = on.offsetLeft - fonts.offsetLeft - 20; });
  }

  /* Kéo, xoay, đổi cỡ chữ ngay trên hình. o: {texts(), sel(), pick(t), shown(), free(e) -> hàm kéo riêng của trang} */
  function textStage(o) {
    const w = $('#wrap'), v = $('#view'), s = $('#sel'); let drag = null;
    function selection() {
      const t = o.sel(); s.hidden = !t || !o.shown(); if (s.hidden) return;
      const k = w.clientWidth / v.width, b = Text.box(v.getContext('2d'), t, v.width, v.height);
      s.style.width = b.w * k + 12 + 'px'; s.style.height = b.h * k + 8 + 'px'; s.style.transformOrigin = `${-b.x * k + 6}px ${-b.y * k + 4}px`;
      s.style.left = t.x * w.clientWidth + b.x * k - 6 + 'px'; s.style.top = t.y * w.clientHeight + b.y * k - 4 + 'px'; s.style.transform = `rotate(${t.rot}deg)`;
    }
    w.onpointerdown = e => {
      if (e.target.id === 'grip') return; const r = w.getBoundingClientRect(), own = o.free?.(e, r);
      if (own) drag = { own };
      else {
        const k = v.width / r.width, px = (e.clientX - r.left) * k, py = (e.clientY - r.top) * k, x = v.getContext('2d'), list = o.texts(); let hit = null;
        for (let i = list.length - 1; i >= 0 && !hit; i--) { const t = list[i], a = -t.rot * Math.PI / 180, dx = px - t.x * v.width, dy = py - t.y * v.height, X = dx * Math.cos(a) - dy * Math.sin(a), Y = dx * Math.sin(a) + dy * Math.cos(a), b = Text.box(x, t, v.width, v.height), m = 10 * k; if (X > b.x - m && X < b.x + b.w + m && Y > b.y - m && Y < b.y + b.h + m) hit = t; }
        if (!hit) { if (o.sel() && o.shown()) o.pick(null); return; }
        if (hit !== o.sel() || !o.shown()) o.pick(hit);
        drag = { t: hit, x: e.clientX, y: e.clientY, tx: hit.x, ty: hit.y, w: r.width, h: r.height };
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
      else if (d.grip) { d.t.size = clamp(d.size * Math.hypot(e.clientX - d.cx, e.clientY - d.cy) / Math.max(1, d.d), 2, 50); let a = d.rot + (Math.atan2(e.clientY - d.cy, e.clientX - d.cx) - d.a) * 180 / Math.PI; a = ((a + 540) % 360) - 180; d.t.rot = Math.abs(a) < 3 ? 0 : Math.round(a); }
      else { const snap = v => Math.abs(v - .5) < .012 ? .5 : clamp(v, 0, 1); d.t.x = snap(d.tx + (e.clientX - d.x) / d.w); d.t.y = snap(d.ty + (e.clientY - d.y) / d.h); }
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

  return { hooks, $, el, clone, clamp, ADJ, toast, btn, h2, hint, slider, color, filePick, choices, adjust, thumbs, stopThumbs, defaults, lookFx, effects, textControls, textStage, presets, download };
})();
