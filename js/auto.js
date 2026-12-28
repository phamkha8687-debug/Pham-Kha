/* Tự dựng: chọn đoạn đẹp, cắt theo nhịp nhạc hoặc giữ lời nói, thêm chuyển cảnh, màu, chữ, nhạc. Không gọi AI.
   Thêm mẫu mới: thêm một mục vào TEMPLATES. beats = số nhịp mỗi cảnh, trs = chuyển cảnh xoay vòng. */
Studio.Auto = (() => {
  const TEMPLATES = [
    { id: 'vlog', name: 'Vlog hằng ngày', about: 'Nhẹ nhàng, màu ấm, nhạc chill', music: 'chill', beats: [4, 4, 2, 2, 4], trs: ['none', 'none', 'fade', 'none', 'zoom'], pulse: 0, adjust: { temp: 14, contrast: 6, highlights: -14, shadows: 12, fade: 8, vibrance: 12 }, effects: [['grain', { amount: .12 }]], title: 'Một ngày của mình', end: 'Cảm ơn đã xem!', text: { font: 'Baloo 2', size: 11, shadow: 35 }, ain: 'pop', aout: 'fade' },
    { id: 'unbox', name: 'Mở hộp', about: 'Sáng rõ, gọn, chữ nổi bật', music: 'happy', beats: [4, 2, 2, 4], trs: ['none', 'swipe', 'none', 'circle'], pulse: .25, adjust: { exposure: 8, contrast: 12, vibrance: 18, sharpen: 25 }, effects: [], title: 'Mở hộp cùng mình', end: 'Bạn thấy sao?', text: { font: 'Paytone One', size: 11, color: '#191919', bg: 100, bgColor: '#ffd83d', bgRound: 18 }, ain: 'pop', aout: 'pop' },
    { id: 'boxing', name: 'Tập luyện, boxing', about: 'Cắt nhanh, mạnh, dồn nhịp', music: 'trap', beats: [2, 1, 1, 2, 2], trs: ['none', 'flash', 'none', 'whip', 'glitch'], pulse: .8, adjust: { contrast: 34, saturation: -28, shadows: -14, sharpen: 35, temp: -6 }, effects: [['vignette', { amount: .5 }], ['grain', { amount: .22 }]], title: 'NO DAYS OFF', end: 'HẸN BUỔI SAU', text: { font: 'Anton', size: 17, stroke: 0, shadow: 50 }, ain: 'zoom', aout: 'fade' },
    { id: 'travel', name: 'Du lịch', about: 'Tươi, thoáng, lướt cảnh mượt', music: 'travel', beats: [4, 2, 2, 4], trs: ['whip', 'none', 'zoom', 'slide', 'none', 'spin'], pulse: .15, adjust: { exposure: 5, contrast: 10, vibrance: 32, temp: 6, highlights: -10 }, effects: [], title: 'Đi đâu đó', end: 'Hẹn chuyến sau', text: { font: 'Lobster', size: 15, shadow: 45 }, ain: 'up', aout: 'up' },
    { id: 'food', name: 'Ăn uống', about: 'Màu ấm ngon mắt, nhịp vui', music: 'happy', beats: [4, 2, 2], trs: ['none', 'none', 'circle', 'none', 'slideup'], pulse: .2, adjust: { temp: 20, exposure: 7, vibrance: 26, contrast: 8, sharpen: 20 }, effects: [], title: 'Hôm nay ăn gì?', end: 'Ngon nha!', text: { font: 'Pangolin', size: 12, stroke: 16, strokeColor: '#b3361c' }, ain: 'pop', aout: 'pop' },
    { id: 'cinema', name: 'Điện ảnh', about: 'Chậm, viền ngang, sâu lắng', music: 'cinema', beats: [4, 4, 6], trs: ['fade', 'black', 'fade', 'burn'], pulse: 0, bars: true, adjust: { contrast: 14, temp: -8, highlights: -16, saturation: -12, fade: 10 }, effects: [['duotone', { amount: .16, dark: '#063846', light: '#ffc48a' }], ['grain', { amount: .2 }]], title: 'Những ngày cũ', end: '', text: { font: 'Playfair Display', size: 10, spacing: 8 }, ain: 'fade', aout: 'fade' },
    { id: 'retro', name: 'Băng cũ', about: 'VHS, hoài niệm', music: 'chill', beats: [4, 2, 4], trs: ['glitch', 'none', 'flash', 'none'], pulse: 0, adjust: { contrast: -4, saturation: 10, fade: 16 }, effects: [['vhs', { amount: .45 }], ['vignette', { amount: .35 }]], title: 'PLAY ▶', end: 'STOP ■', text: { font: 'VT323', size: 15, shadow: 40 }, ain: 'type', aout: 'none' },
    { id: 'party', name: 'Recap sôi động', about: 'Nhạc house, giật theo nhịp', music: 'house', beats: [2, 2, 1, 1, 2], trs: ['none', 'zoom', 'none', 'flash', 'spin', 'none'], pulse: .55, adjust: { contrast: 18, vibrance: 30 }, effects: [['glow', { amount: .3 }]], title: 'RECAP', end: 'See you!', text: { font: 'Bungee', size: 15, color: '#fff0f7', glow: 70, glowColor: '#ff2d87' }, ain: 'zoom', aout: 'zoom' }];
  TEMPLATES.find(t => t.id === 'unbox').trs[1] = 'slide';

  const uid = () => Math.random().toString(36).slice(2, 9);
  const clip = (m, a, b, o = {}) => ({ id: uid(), m: m.id, in: a, out: b, speed: 1, vol: 100, fit: 'cover', zoom: 0, x: 0, y: 0, move: m.kind === 'photo' ? 'in' : 'none', effects: [], tr: { id: 'none', d: .4 }, ...o });

  /* Điểm của từng ảnh mẫu trong clip: nét, có chuyển động vừa phải, không quá tối hoặc cháy. */
  function scores(m) {
    const top = Math.max(...m.thumbs.map(t => t.info.sharp), 1e-4), mv = Math.max(.02, ...m.thumbs.map(t => t.move));
    return m.thumbs.map(t => t.info.sharp / top + .7 * Math.min(1, t.move / mv) - (t.move > .22 ? .8 : 0) - (t.info.light < .08 || t.info.light > .94 ? 1.2 : 0));
  }
  /* Chọn n đoạn dài len, không chồng nhau, theo thứ tự thời gian */
  function best(m, n, len) {
    if (m.dur <= len + .1) return [[0, m.dur]];
    const s = scores(m), cand = []; for (let a = 0; a <= m.dur - len; a += Math.max(.1, m.gap / 2)) { let v = 0, c = 0; for (let t = a; t < a + len; t += m.gap / 2) { v += s[Math.min(s.length - 1, t / m.gap | 0)]; c++; } v /= c; if (a < .3 || a + len > m.dur - .3) v -= .25; cand.push([v, a]); }
    const out = []; for (const [, a] of cand.sort((x, y) => y[0] - x[0])) { if (out.length >= n) break; if (out.every(o => a + len <= o[0] || a >= o[1])) out.push([a, a + len]); }
    return out.sort((x, y) => x[0] - y[0]);
  }

  /* o: {tpl, media[], bpm, target (giây, 0 = tự chọn), talk, title, end} -> {clips, texts} */
  function build({ tpl, media, bpm, target, talk, title, end, fw = 1080, fh = 1920, pace }) {
    const beat = 60 / bpm, clips = [], speech = m => talk && m.kind === 'video' ? Studio.Media.speech(m) : [];
    let bi = 0, sum = 0; const nextLen = () => { let l = tpl.beats[bi++ % tpl.beats.length] * beat; if (pace) l = Math.max(.5, Math.round(l / beat * pace(sum / want) * 2) / 2) * beat; sum += l; return l; }; // pace: nhanh chậm theo vị trí 0..1 trong video
    const avg = tpl.beats.reduce((a, b) => a + b) / tpl.beats.length * beat, want = target || Math.min(60, Math.max(12, media.reduce((s, m) => s + (m.kind === 'photo' ? avg : Math.min(m.dur * .5, 14)), 0)));
    const spoken = media.reduce((s, m) => s + speech(m).reduce((q, [a, b]) => q + b - a, 0), 0), quiet = media.filter(m => !speech(m).length);
    const weight = m => m.kind === 'photo' ? 1 : Math.min(4, Math.sqrt(m.dur / 3)), W = quiet.reduce((s, m) => s + weight(m), 0) || 1, shots = Math.max(quiet.length, Math.round(Math.max(quiet.length * avg, want - spoken) / avg));
    for (const m of media) {
      const sp = speech(m);
      if (sp.length) { sp.forEach(([a, b], i) => clips.push(clip(m, a, b, { talk: true, zoom: i % 2 ? 9 : 0 }))); continue; } // đổi cỡ hình xen kẽ để chỗ cắt không bị giật
      if (m.kind === 'photo') { clips.push(clip(m, 0, Math.max(1.2, nextLen()), { move: ['in', 'right', 'out', 'left', 'up', 'deep'][clips.length % (tpl.moves ? 6 : 4)] })); continue; }
      const n = Math.max(1, Math.min(8, Math.round(shots * weight(m) / W))), lens = Array.from({ length: n }, nextLen), L = Math.max(...lens);
      best(m, n, Math.min(L, m.dur)).forEach(([a, b], i) => { let l = Math.min(lens[i], b - a); if (l < lens[i]) l = Math.max(beat / 2, Math.floor(l / (beat / 2) + .01) * beat / 2); clips.push(clip(m, a, Math.min(m.dur, a + l), { vol: talk ? 35 : 0 })); });
    }
    // Chuyển cảnh: kéo dài hai đầu để giữa chuyển cảnh rơi đúng nhịp
    const byId = new Map(media.map(m => [m.id, m])); let ti = 0;
    clips.forEach((c, i) => {
      if (!i) return; const p = clips[i - 1]; if (c.talk && p.talk && c.m === p.m) return;
      const t = Studio.findTransition(tpl.trs[ti++ % tpl.trs.length]); if (!t || t.id === 'none') return;
      const d = Math.min(t.d, (p.out - p.in) * .45, (c.out - c.in) * .45, beat * 1.5), mp = byId.get(p.m), mc = byId.get(c.m);
      const add = Math.min(d / 2, mp.dur - p.out), pre = Math.min(d / 2, c.in); if (add + pre < d * .2 && (c.out - c.in) < .8) return;
      p.out += add; c.in -= pre; if (mc.kind === 'photo') { c.out = Math.min(mc.dur, c.out + d / 2); } c.tr = { id: t.id, d: +(d).toFixed(3) };
    });
    let mi = 0, ri = 0; for (const c of clips) { const v = byId.get(c.m).kind === 'video'; if (c.talk) { if (tpl.moves?.includes('punch') && c.out - c.in > 2.5) c.move = 'punch'; } else { if (tpl.moves && v) c.move = tpl.moves[mi++ % tpl.moves.length]; if (tpl.ramps && v && c.out - c.in > .9) c.ramp = tpl.ramps[ri++ % tpl.ramps.length]; } }
    clips.forEach(c => { delete c.talk; });
    return { clips, ...dress({ tpl, clips, bpm, title, end, fw, fh }) };
  }
  /* Chữ mở đầu, kết và hiệu ứng chớp theo nhịp cho các clip đã xếp xong */
  function dress({ tpl, clips, bpm, title, end, fw = 1080, fh = 1920, force }) {
    const beat = 60 / bpm, total = Studio.Render.layout({ clips }).T, texts = [], fxr = [], base = { wrap: 90, ...tpl.text, ain: tpl.ain, aout: tpl.aout };
    const card = (id, text, at, len) => { const q = id && Studio.Titles.LIST.find(x => x.id === id); if (!q) return false; Studio.Titles.parts(q, fw, fh).forEach((p, i) => { const { at: d = 0, ...o } = p; if (i && text !== tpl.title && text !== tpl.end) return; texts.push(textAt({ ...o, text: i ? o.text : text }, at + d, Math.max(.4, len - d))); }); return true; };
    if (tpl.hits) { const S = tpl.each * beat; let k = 0; for (let s = S; s < total - 1; s += S) { const f = Studio.findEffect(tpl.hits[k++ % tpl.hits.length]); fxr.push({ id: uid(), fx: f.id, params: Studio.UI.defaults(f), start: +s.toFixed(3), len: tpl.hold || Math.min(.5, beat), auto: true }); } }
    if (title && !card(tpl.tt, title, Math.min(.25, total / 10), Math.min(3, total * .6))) texts.push(textAt({ ...base, text: title, y: .42 }, Math.min(.25, total / 10), Math.min(2.8, total * .6)));
    if (end && (force || total > 7) && !card(tpl.et, end, total - 2.6, 2.5)) texts.push(textAt({ ...base, text: end, y: .45 }, total - 2.4, 2.3));
    return { texts, fxr };
  }
  const textAt = (o, start, len) => ({ ...Studio.Text.make({ ain: 'fade', aout: 'fade', loop: 'none', ...o }), id: uid(), start, len });
  return { TEMPLATES, build, dress, clip, textAt, uid, best };
})();
