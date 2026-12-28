/* Xuất MP4 ngay trên máy: giải mã từng clip, dựng từng khung hình, trộn tiếng, đóng gói. */
Studio.Export = (() => {
  const MB = () => Mediabunny, breathe = () => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); });
  /* Video dài hoặc 4K có thể nặng vài GB, không giữ hết trong bộ nhớ được: ghi dần ra Blob, trình duyệt tự cất xuống đĩa */
  function store(big) {
    const M = MB(); if (!big) { const target = new M.BufferTarget(); return { format: new M.Mp4OutputFormat({ fastStart: 'in-memory' }), target, file: () => new Blob([target.buffer], { type: 'video/mp4' }) }; }
    let parts = [], end = 0; const put = (pos, data) => { const blob = new Blob([data]), to = pos + blob.size; if (pos >= end) { parts.push({ pos, to, blob }); end = to; return; } const out = []; for (const q of parts) { if (q.to <= pos || q.pos >= to) { out.push(q); continue; } if (q.pos < pos) out.push({ pos: q.pos, to: pos, blob: q.blob.slice(0, pos - q.pos) }); if (q.to > to) out.push({ pos: to, to: q.to, blob: q.blob.slice(to - q.pos) }); } out.push({ pos, to, blob }); parts = out.sort((a, b) => a.pos - b.pos); end = Math.max(end, to); };
    return { format: new M.Mp4OutputFormat({ fastStart: false }), target: new M.StreamTarget(new WritableStream({ write(c) { put(c.position, c.data); } }), { chunked: true, chunkSize: 2 ** 24 }), file: () => new Blob(parts.map(q => q.blob), { type: 'video/mp4' }) };
  }
  /* rich = 0: giữ nét như gốc. Lấy mức nặng nhất giữa công thức và độ nặng của chính clip gốc trên mỗi điểm ảnh */
  function weigh({ P, media, W, H, fps, rich, hevc }) {
    const px = W * H * (fps / 30), base = px * 4.6 * Math.min(1, (2.1e6 / (W * H)) ** .25) + 1.2e6; if (rich) return Math.round(base * rich * (hevc ? .65 : 1));
    let src = 0; for (const c of P.clips) { const m = media.get(c.m); if (m?.kind === 'video' && m.dur > .5) { const k = Math.max(W / m.w, H / m.h); src = Math.max(src, Math.min(1.5, k * k) * m.file.size * 8 / m.dur); } } return Math.round(Math.min(110e6, Math.max(base * 1.8, src * 1.15)) * (hevc ? .75 : 1));
  }
  async function run({ P, media, music, W, H, fps, rich = 1, hevc, onlySound, onProgress, signal }) {
    if (!self.VideoEncoder && !onlySound) throw new Error('Trình duyệt này chưa xuất được video. Hãy dùng Chrome hoặc Edge mới nhất, hoặc iPhone từ iOS 16.4.');
    const { Render, Text } = Studio, M = MB(), L = Render.layout(P), N = Math.max(1, Math.round(L.T * fps)), floor = weigh({ P, media, W, H, fps, rich: rich ? Math.min(rich, .55) : .55, hevc }); let bitrate = weigh({ P, media, W, H, fps, rich, hevc });
    const stop = () => { if (signal?.aborted) throw new DOMException('Đã huỷ', 'AbortError'); };
    onProgress(0, 'Đang chuẩn bị'); Studio.Fuse.forget(); if (onlySound) { const b = await Render.mix(P, L, media, music, p => onProgress(p * .95, 'Đang trộn tiếng')); stop(); if (!b) throw new Error('Video này không có tiếng nào.'); return { wav: Studio.Sound.wav(b), loud: b.kha }; } await Promise.all(P.texts.map(Text.load));
    let codec = null; const want = hevc ? 'hevc' : 'avc'; for (let r = bitrate; !codec; r = Math.round(r * .75)) { if (await M.canEncodeVideo(want, { width: W, height: H, bitrate: r }).catch(() => false)) { codec = want; bitrate = r; } else if (r < floor) break; } // máy yếu không nhận mức nặng thì hạ dần, vẫn giữ chuẩn phổ biến
    codec ||= await M.getFirstEncodableVideoCodec(['avc', 'hevc', 'vp9', 'av1'], { width: W, height: H, bitrate }); if (!codec) throw new Error('Máy này không mã hoá được video ở cỡ đã chọn. Hãy thử cỡ nhỏ hơn.');
    const hard = await M.canEncodeVideo(codec, { width: W, height: H, bitrate, hardwareAcceleration: 'prefer-hardware' }).catch(() => false);
    const sound = await Render.mix(P, L, media, music, p => onProgress(p * .08, 'Đang trộn tiếng')); stop();
    let ac = null; if (sound) { if (!await M.canEncodeAudio('aac', { numberOfChannels: 2, sampleRate: 48000, bitrate: 192000 })) MediabunnyAacEncoder.registerAacEncoder(); ac = await M.getFirstEncodableAudioCodec(['aac', 'opus'], { numberOfChannels: 2, sampleRate: 48000 }); }
    const box = store(bitrate * L.T / 8 > 2.5e8), out = new M.Output({ format: box.format, target: box.target }), canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H; canvas.getContext('2d', { alpha: false });
    const vs = new M.CanvasSource(canvas, { codec, bitrate, keyFrameInterval: 2, ...(hard && { hardwareAcceleration: 'prefer-hardware' }) }), as = ac && new M.AudioBufferSource({ codec: ac, bitrate: 192000 }); out.addVideoTrack(vs, { frameRate: fps }); if (as) out.addAudioTrack(as);

    // Mỗi clip một nguồn hình đọc tuần tự; clip nào không giải mã được thì tua bằng thẻ video.
    const readers = new Map(), now = new Map();
    async function reader(o) {
      const m = media.get(o.c.m); if (!m) return { next: async () => null, close() {} };
      if (m.kind === 'photo') return { next: async () => [m.img, m.w, m.h], close() {} };
      const times = []; for (let n = 0; n < N; n++) { const t = n / fps; if (Render.shown(L, t).includes(o)) times.push(Render.srcTime(o, t, m) + .001); }
      try {
        const v = await Studio.Media.open(m.file).getPrimaryVideoTrack(); if (!v || !await v.canDecode()) throw 0;
        const k = Math.min(1, o.ov && !o.c.full ? Math.max(W * o.c.size / 100 * Math.max(1, ...(o.c.kf || []).map(z => z.s)) / m.w, .1) * 1.2 : Math.max(W / m.w, H / m.h) * Render.maxZoom(o.c)), first = await v.getFirstTimestamp?.() || 0;
        if (o.c.smooth) { const src = new M.CanvasSink(v, { poolSize: 5, ...(k < 1 && { width: Math.round(m.w * k), height: Math.round(m.h * k), fit: 'fill' }) }).canvases(Math.max(first, times[0] - .001)); let A = (await src.next()).value, B = (await src.next()).value, i = 0; return { async next() { const t = Math.max(first, times[Math.min(i++, times.length - 1)] - .001); while (B && B.timestamp <= t) { A = B; B = (await src.next()).value; } if (!A) return null; const u = B ? (t - A.timestamp) / Math.max(1e-6, B.timestamp - A.timestamp) : 0; return [B ? Studio.Fuse.between(A.canvas, B.canvas, Math.min(1, Math.max(0, u)), o.c.smooth, o.c.id + A.timestamp) : A.canvas, m.w, m.h]; }, close: () => src.return?.() }; }
        const it = new M.CanvasSink(v, { poolSize: 3, ...(k < 1 && { width: Math.round(m.w * k), height: Math.round(m.h * k), fit: 'fill' }) }).canvasesAtTimestamps(times.map(t => Math.max(first, t))); let last = null;
        return { async next() { const r = await it.next(); if (r.value) last = [r.value.canvas, m.w, m.h]; return last; }, close: () => it.return?.() };
      } catch (e) {
        const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = m.url; let i = 0;
        await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = () => no(new Error(`Không đọc được clip "${m.name}".`)); v.load(); });
        return { async next() { const t = times[Math.min(i++, times.length - 1)]; if (Math.abs(v.currentTime - t) > .001) await new Promise(r => { const k = setTimeout(r, 4000); v.onseeked = () => { clearTimeout(k); r(); }; v.currentTime = t; }); return [v, m.w, m.h]; }, close() { v.removeAttribute('src'); v.load(); } };
      }
    }
    let lock = null; try { lock = await navigator.wakeLock?.request('screen'); } catch { }
    try {
      await out.start(); const audioJob = as ? as.add(sound).then(() => as.close()) : null; audioJob?.catch(() => {}); const t0 = performance.now();
      for (let n = 0; n < N; n++) {
        stop(); const t = n / fps, act = Render.shown(L, t);
        for (const [k, r] of readers) if (!act.some(o => o.c.id === k)) { r.close(); readers.delete(k); now.delete(k); }
        for (const o of act) { if (!readers.has(o.c.id)) readers.set(o.c.id, await reader(o)); now.set(o.c.id, await readers.get(o.c.id).next()); }
        Render.draw(P, L, t, canvas, W, H, media, o => now.get(o.c.id)); await vs.add(t, 1 / fps);
        if (n % 6 === 0) { const left = (performance.now() - t0) / (n + 1) * (N - n) / 1000; onProgress(.08 + .9 * n / N, n > 20 ? `Còn khoảng ${left > 90 ? Math.round(left / 60) + ' phút' : Math.max(1, Math.round(left)) + ' giây'}` : 'Đang dựng hình'); await breathe(); }
      }
      vs.close(); await audioJob; onProgress(.99, 'Đang đóng gói'); await out.finalize(); onProgress(1, 'Xong');
      return { blob: box.file(), bitrate, codec, audio: ac, seconds: L.T, loud: sound?.kha, hard };
    } catch (e) { try { await out.cancel(); } catch { } throw e; } finally { for (const r of readers.values()) r.close(); lock?.release?.(); }
  }
  /* Tạo một file mới chạy ngược từ đoạn [a, b] của clip m */
  async function reverse(m, a, b, onProgress) {
    const M = MB(); if (!self.VideoEncoder) throw new Error('trình duyệt này chưa tạo được video.'); const inp = Studio.Media.open(m.file), v = await inp.getPrimaryVideoTrack(), au = await inp.getPrimaryAudioTrack(); if (!v || !await v.canDecode()) throw new Error('không giải mã được clip này.');
    const fps = 30, k = Math.min(1, 2160 / Math.min(m.w, m.h)), W = Math.round(m.w * k / 2) * 2, H = Math.round(m.h * k / 2) * 2, bitrate = Math.round(Math.min(110e6, Math.max(W * H * 6 + 1e6, 1.15 * m.file.size * 8 / m.dur))), box = store(bitrate * (b - a) / 8 > 2.5e8), codec = await M.getFirstEncodableVideoCodec(['avc', 'hevc', 'vp9', 'av1'], { width: W, height: H, bitrate }); if (!codec) throw new Error('máy không mã hoá được cỡ này.');
    const out = new M.Output({ format: box.format, target: box.target }), c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d', { alpha: false }), vs = new M.CanvasSource(c, { codec, bitrate, keyFrameInterval: 1 }); out.addVideoTrack(vs, { frameRate: fps });
    let sound = null; if (au && await au.canDecode()) { const SR = 48000, oc = new OfflineAudioContext(2, Math.max(1, Math.ceil((b - a) * SR)), SR); for await (const { buffer, timestamp } of new M.AudioBufferSink(au).buffers(a, b)) { const s = oc.createBufferSource(); s.buffer = buffer; s.connect(oc.destination); s.start(Math.max(0, timestamp - a), Math.max(0, a - timestamp)); } sound = await oc.startRendering(); for (let q = 0; q < 2; q++) sound.getChannelData(q).reverse(); }
    let as = null; if (sound) { if (!await M.canEncodeAudio('aac', { numberOfChannels: 2, sampleRate: 48000, bitrate: 192000 })) MediabunnyAacEncoder.registerAacEncoder(); const ac = await M.getFirstEncodableAudioCodec(['aac', 'opus'], { numberOfChannels: 2, sampleRate: 48000 }); if (ac) { as = new M.AudioBufferSource({ codec: ac, bitrate: 192000 }); out.addAudioTrack(as); } }
    await out.start(); const N = Math.max(1, Math.floor((b - a) * fps)), CH = W * H > 3e6 ? 5 : 12, first = await v.getFirstTimestamp?.() || 0, sink = new M.CanvasSink(v, { width: W, height: H, fit: 'fill' }); let n = 0; const job = as ? as.add(sound).then(() => as.close()) : null; job?.catch(() => {});
    for (let end = N; end > 0; end -= CH) { const s = Math.max(0, end - CH), times = []; for (let i = s; i < end; i++) times.push(Math.max(first, a + i / fps)); const got = []; for await (const r of sink.canvasesAtTimestamps(times)) got.push(r?.canvas || got[got.length - 1]); for (let i = got.length - 1; i >= 0; i--) { if (got[i]) x.drawImage(got[i], 0, 0, W, H); await vs.add(n / fps, 1 / fps); n++; } onProgress?.(n / N); await breathe(); }
    vs.close(); await job; await out.finalize(); return new File([box.file()], 'Tua ngược ' + m.name.replace(/\.[^.]+$/, '') + '.mp4', { type: 'video/mp4' });
  }
  return { run, reverse, weigh, store };
})();
