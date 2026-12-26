/* Đo dấu tiếng của mọi bài nhạc có sẵn rồi ghi vào js/listen.js. Chạy lại khi thêm hoặc sửa nhạc: node tests/do-nhac.cjs */
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), f = path.resolve(__dirname, '../js/listen.js');
(async () => {
  const b = await chromium.launch(), url = 'file://' + path.resolve(__dirname, '../video.html'), p0 = await b.newPage(); await p0.goto(url); const ids = await p0.evaluate(() => Studio.Synth.TRACKS.map(t => t.id)), out = {}, todo = [...ids];
  await Promise.all([0, 1, 2, 3].map(async () => { const p = await b.newPage(); p.on('pageerror', e => console.log(e.message)); await p.goto(url); while (todo.length) { const id = todo.shift(); const r = await p.evaluate(async id => { const s = performance.now(), m = await Studio.Synth.music(id), ms = performance.now() - s, e = await Studio.Listen.look(m.buffer); Studio.Synth.cache.delete(id); return [e.sig, e.maj, e.bpm, m.bpm, Math.round(ms), +e.first.toFixed(3)]; }, id); out[id] = r.slice(0, 2); console.log(id.padEnd(11), 'nhịp', r[3], 'đo', r[2], 'đầu', r[5], 'tông', r[1], 'soạn', r[4], 'ms'); } }));
  const sig = Object.fromEntries(ids.map(i => [i, out[i]])); fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace(/\/\*SIG\*\/[\s\S]*?\/\*SIG\*\//, () => '/*SIG*/' + JSON.stringify(sig) + '/*SIG*/')); await b.close();
})();
