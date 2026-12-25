/* Nạp các bộ nhận diện chạy trên máy (onnxruntime-web). File nén gzip, đổi sang base64 và nạp bằng <script> để mở bằng file:// vẫn chạy. */
Studio.Ort = (() => {
  const NN = 'vendor/nghe-viet/', ND = 'vendor/nhan-dien/', parts = {}, models = {}; let started = null;
  const script = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = () => { s.remove(); ok(); }; s.onerror = () => { s.remove(); no(new Error('Chưa tải được bộ nhận diện. Kiểm tra mạng rồi thử lại.')); }; document.head.append(s); });
  async function bytes(dir, ...ks) {
    await Promise.all(ks.map(x => script(dir + x + '.js'))); const t = ks.map(x => parts[x]).join(''); ks.forEach(x => delete parts[x]); const out = new Uint8Array(t.length / 4 * 3); let n = 0;
    for (let i = 0; i < t.length; i += 1 << 20) { const s = atob(t.slice(i, i + (1 << 20))); for (let j = 0; j < s.length; j++) out[n++] = s.charCodeAt(j); }
    return new Uint8Array(await new Response(new Blob([out.subarray(0, n)]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  }
  const start = () => started ||= (async () => {
    const [wasm, mjs] = await Promise.all([bytes(NN, 'wasm'), bytes(NN, 'mjs'), script(NN + 'ort.js')]);
    ort.env.wasm.numThreads = 1; ort.env.wasm.wasmBinary = wasm; ort.env.wasm.wasmPaths = { mjs: URL.createObjectURL(new Blob([mjs], { type: 'text/javascript' })) };
  })().catch(e => { started = null; throw e; });
  const open = b => ort.InferenceSession.create(b, { executionProviders: ['wasm'], logSeverityLevel: 3 });
  /* id = tên file trong vendor/nhan-dien. Trả về phiên đã mở, giữ lại để dùng tiếp. */
  const model = id => models[id] ||= (async () => { const [b] = await Promise.all([bytes(ND, id), start()]); return open(b); })().catch(e => { delete models[id]; throw e; });
  const part = (k, v) => parts[k] = v; Studio.Asr = { part };
  return { parts, part, script, bytes, start, open, model, ready: id => !!models[id] };
})();
