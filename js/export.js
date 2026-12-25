/* Xuất MP4 ngay trên máy: giải mã từng clip, dựng từng khung hình, trộn tiếng, đóng gói. */
Studio.Export = (() => {
  const MB = () => Mediabunny, breathe = () => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); });
  async function run({ P, media, music, W, H, fps, onProgress, signal }) {
    if (!self.VideoEncoder) throw new Error('Trình duyệt này chưa xuất được video. Hãy dùng Chrome hoặc Edge mới nhất, hoặc iPhone từ iOS 16.4.');
    const { Render, Text } = Studio, M = MB(), L = Render.layout(P), N = Math.max(1, Math.round(L.T * fps)), px = W * H * (fps / 30), bitrate = Math.round(px * 4.6 + 1.2e6);
    const stop = () => { if (signal?.aborted) throw new DOMException('Đã huỷ', 'AbortError'); };
    onProgress(0, 'Đang chuẩn bị'); await Promise.all(P.texts.map(Text.load));
    const codec = await M.getFirstEncodableVideoCodec(['avc', 'hevc', 'vp9', 'av1'], { width: W, height: H, bitrate }); if (!codec) throw new Error('Máy này không mã hoá được video ở cỡ đã chọn. Hãy thử cỡ nhỏ hơn.');
    const sound = await Render.mix(P, L, media, music, p => onProgress(p * .08, 'Đang trộn tiếng')); stop();
    let ac = null; if (sound) { if (!await M.canEncodeAudio('aac', { numberOfChannels: 2, sampleRate: 48000, bitrate: 192000 })) MediabunnyAacEncoder.registerAacEncoder(); ac = await M.getFirstEncodableAudioCodec(['aac', 'opus'], { numberOfChannels: 2, sampleRate: 48000 }); }
    const out = new M.Output({ format: new M.Mp4OutputFormat({ fastStart: 'in-memory' }), target: new M.BufferTarget() }), canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H; canvas.getContext('2d', { alpha: false });
    const vs = new M.CanvasSource(canvas, { codec, bitrate, keyFrameInterval: 2 }), as = ac && new M.AudioBufferSource({ codec: ac, bitrate: 192000 }); out.addVideoTrack(vs, { frameRate: fps }); if (as) out.addAudioTrack(as);

    // Mỗi clip một nguồn hình đọc tuần tự; clip nào không giải mã được thì tua bằng thẻ video.
    const readers = new Map(), now = new Map();
    async function reader(o) {
      const m = media.get(o.c.m); if (!m) return { next: async () => null, close() {} };
      if (m.kind === 'photo') return { next: async () => [m.img, m.w, m.h], close() {} };
      const times = []; for (let n = 0; n < N; n++) { const t = n / fps; if (Render.active(L, t).includes(o)) times.push(Render.srcTime(o, t, m)); }
      try {
        const v = await Studio.Media.open(m.file).getPrimaryVideoTrack(); if (!v || !await v.canDecode()) throw 0;
        const k = Math.min(1, Math.max(W / m.w, H / m.h) * (1 + o.c.zoom / 50) * 1.15), first = await v.getFirstTimestamp?.() || 0;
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
        stop(); const t = n / fps, act = Render.active(L, t);
        for (const [k, r] of readers) if (!act.some(o => o.c.id === k)) { r.close(); readers.delete(k); now.delete(k); }
        for (const o of act) { if (!readers.has(o.c.id)) readers.set(o.c.id, await reader(o)); now.set(o.c.id, await readers.get(o.c.id).next()); }
        Render.draw(P, L, t, canvas, W, H, media, o => now.get(o.c.id)); await vs.add(t, 1 / fps);
        if (n % 6 === 0) { const left = (performance.now() - t0) / (n + 1) * (N - n) / 1000; onProgress(.08 + .9 * n / N, n > 20 ? `Còn khoảng ${left > 90 ? Math.round(left / 60) + ' phút' : Math.max(1, Math.round(left)) + ' giây'}` : 'Đang dựng hình'); await breathe(); }
      }
      vs.close(); await audioJob; onProgress(.99, 'Đang đóng gói'); await out.finalize(); onProgress(1, 'Xong');
      return { blob: new Blob([out.target.buffer], { type: 'video/mp4' }), codec, audio: ac, seconds: L.T };
    } catch (e) { try { await out.cancel(); } catch { } throw e; } finally { for (const r of readers.values()) r.close(); lock?.release?.(); }
  }
  return { run };
})();
