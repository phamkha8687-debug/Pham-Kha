/* Kiểm tra nhanh toàn bộ web: node tests/smoke.cjs [thư-mục-lưu-ảnh-chụp]. Cần playwright và ffmpeg. */
const { chromium } = require('playwright'), { execFileSync } = require('child_process'), fs = require('fs'), path = require('path'), os = require('os'), assert = require('assert');
const out = process.argv[2] || fs.mkdtempSync(path.join(os.tmpdir(), 'kha-')), url = 'file://' + path.resolve(__dirname, '../index.html');
(async () => {
  const b = await chromium.launch(), errs = [];
  const page = async o => { const p = await b.newPage(o); p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text())); await p.goto(url); return p; };
  // Ảnh thử: cảnh lạnh, có mặt người vẽ. Video mẫu: hoàng hôn ấm.
  const g = await b.newPage();
  const scene = (sky, sun, hill, w, h) => g.evaluate(([sky, sun, hill, w, h]) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'), k = x.createLinearGradient(0, 0, 0, h); sky.forEach((s, i) => k.addColorStop(i / (sky.length - 1), s)); x.fillStyle = k; x.fillRect(0, 0, w, h); x.fillStyle = sun; x.beginPath(); x.arc(w * .7, h * .4, w * .1, 0, 7); x.fill(); x.fillStyle = hill; x.beginPath(); x.moveTo(0, h * .7); x.quadraticCurveTo(w * .4, h * .5, w, h * .75); x.lineTo(w, h); x.lineTo(0, h); x.fill(); x.fillStyle = '#d9a184'; x.beginPath(); x.ellipse(w * .35, h * .55, w * .1, w * .13, 0, 0, 7); x.fill(); x.fillStyle = '#35506e'; x.beginPath(); x.ellipse(w * .35, h * .82, w * .2, h * .16, 0, 0, 7); x.fill(); return c.toDataURL('image/png').split(',')[1]; }, [sky, sun, hill, w, h]);
  const photo = path.join(out, 'anh.png'), ref = path.join(out, 'ref.png'), vid = path.join(out, 'mau.webm');
  fs.writeFileSync(photo, Buffer.from(await scene(['#7fa6cf', '#c4d8ea'], '#ffffff', '#5d7a5a', 1500, 2000), 'base64'));
  fs.writeFileSync(ref, Buffer.from(await scene(['#3a2b52', '#d9633f', '#f7b566'], '#ffe6b0', '#2c1f2e', 640, 360), 'base64'));
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-loop', '1', '-i', ref, '-t', '2', '-r', '12', '-pix_fmt', 'yuv420p', '-c:v', 'libvpx', '-b:v', '2M', vid]);

  const p = await page({ viewport: { width: 1360, height: 860 }, acceptDownloads: true });
  await p.screenshot({ path: out + '/0-trong.png' });
  await p.setInputFiles('#photo', photo); await p.waitForSelector('#wrap:not([hidden])'); await p.waitForTimeout(400);
  const snap = () => p.evaluate(() => { const c = document.createElement('canvas'); c.width = c.height = 48; const x = c.getContext('2d'); x.drawImage(document.querySelector('#view'), 0, 0, 48, 48); return [...x.getImageData(0, 0, 48, 48).data]; });
  const diff = (a, b) => a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0) / a.length, tab = t => p.click(`#tabs [data-t=${t}]`);
  const orig = await snap();

  await p.setInputFiles('#panel input[type=file]', vid); await p.waitForSelector('.frames', { timeout: 30000 }); await p.waitForTimeout(500);
  assert.equal(await p.locator('.frames button').count(), 12);
  const dist = await p.evaluate(async () => { // khoảng cách màu tới mẫu, trước và sau
    const M = Studio.Match, load = async s => { const c = document.createElement('canvas'), v = s; c.width = v.width; c.height = v.height; c.getContext('2d').drawImage(v, 0, 0); return M.stats([c]); };
    const d = (a, b) => a.q.reduce((s, v, i) => s + Math.abs(v - b.q[i]), 0) / 65 + a.zones.reduce((s, z, i) => s + Math.hypot(z[0] - b.zones[i][0], z[1] - b.zones[i][1]), 0) / 5;
    const r = await load(document.querySelectorAll('.frames canvas')[5]); const after = await load(document.querySelector('#view'));
    return { after: d(after, r), r }; });
  const before = await p.evaluate(async ({ r, f }) => { const i = new Image(); i.src = 'data:image/png;base64,' + f; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; c.getContext('2d').drawImage(i, 0, 0); const a = Studio.Match.stats([c]); return a.q.reduce((s, v, i) => s + Math.abs(v - r.q[i]), 0) / 65 + a.zones.reduce((s, z, i) => s + Math.hypot(z[0] - r.zones[i][0], z[1] - r.zones[i][1]), 0) / 5; }, { r: dist.r, f: fs.readFileSync(photo, 'base64') });
  console.log(`Khoảng cách màu tới mẫu: ${before.toFixed(3)} -> ${dist.after.toFixed(3)}`); assert(dist.after < before * .5);
  const face = await p.evaluate(() => { const v = document.querySelector('#view'); return [...v.getContext('2d').getImageData(v.width * .35 | 0, v.height * .52 | 0, 1, 1).data].slice(0, 3); });
  console.log('Màu da: 217,161,132 ->', face.join()); assert(face[2] > 60 && face[0] - face[2] < 150, 'da bị cháy màu');
  await p.screenshot({ path: out + '/1-mau.png' }); await p.click('text=Bỏ mẫu'); await p.waitForTimeout(200);
  assert(diff(orig, await snap()) < .5, 'bỏ mẫu phải về ảnh gốc');

  // Dò hiệu ứng: cảnh sạch thì không được báo, cảnh có hiệu ứng thì phải nhận ra
  const seen = await p.evaluate(async f => { const i = new Image(); i.src = 'data:image/png;base64,' + f; await i.decode(); const out = {};
    for (const id of ['', 'grain', 'vignette', 'rgbsplit', 'filmborder', 'blur']) { const c = document.createElement('canvas'); c.width = 1080; c.height = 1440; const x = c.getContext('2d'); x.drawImage(i, 0, 0, 1080, 1440);
      const e = Studio.findEffect(id); if (e) x.drawImage(Studio.GL.render(c, { effects: [{ id, params: Object.fromEntries(e.params.map(q => [q.id, q.def])) }] }), 0, 0);
      const s = document.createElement('canvas'); s.width = 360; s.height = 480; s.getContext('2d').drawImage(c, 0, 0, 360, 480); const z = document.createElement('canvas'); z.width = z.height = 480; z.getContext('2d').drawImage(c, -200, -450); s.crop = z; s.native = 1080;
      const r = Studio.Detect.run([s]); out[id || 'sach'] = [r.found.map(q => q.id + ':' + JSON.stringify(q.params)), r.raw]; } return out; }, fs.readFileSync(photo, 'base64'));
  for (const k in seen) console.log('Dò', k, '->', seen[k][0].join(' ') || 'không có'); assert.equal(seen.sach[0].length, 0, 'báo nhầm trên cảnh sạch');
  for (const [k, v] of Object.entries({ grain: 'grain', vignette: 'vignette', rgbsplit: 'rgbsplit', filmborder: 'filmborder', blur: 'soft' })) assert(seen[k][0].length === 1 && seen[k][0][0].startsWith(v), 'dò sai ' + k);
  assert(/"angle":0/.test(seen.rgbsplit[0][0]), 'ngược hướng lệch màu');
  await p.setInputFiles('#panel input[type=file]', vid); await p.waitForSelector('.frames'); await p.click('text=Dò hiệu ứng'); await p.waitForTimeout(300); console.log('Video:', await p.textContent('#toast'));
  await tab('mau'); const [ph] = await Promise.all([p.waitForEvent('download'), p.click('text=Xuất phiếu mẫu')]); await ph.saveAs(out + '/phieu-mau.jpg'); await p.screenshot({ path: out + '/7-do.png' });
  while (await p.isEnabled('#undo')) await p.click('#undo');
  await tab('fx'); await p.waitForTimeout(3500); await p.screenshot({ path: out + '/2-hieu-ung.png' });
  const ids = await p.evaluate(() => Studio.effects.filter(e => !e.video).map(e => e.id));
  for (const id of ids) { await p.click('#panel >> text="' + await p.evaluate(id => Studio.fxCats.find(c => c[0] === Studio.findEffect(id).cat)[1], id) + '"'); await p.click(`[data-fx=${id}]`); await p.waitForTimeout(150); const d = diff(orig, await snap()); assert(d > .02, `hiệu ứng ${id} không thay đổi ảnh (${d})`); await p.click('.fx button[title="Xoá hiệu ứng"]'); }
  console.log(ids.length + ' hiệu ứng chạy được');
  // Bảng xem tất cả hiệu ứng
  await p.evaluate(async f => { const i = new Image(); i.src = 'data:image/png;base64,' + f; await i.decode(); const b = document.createElement('canvas'); b.width = 450; b.height = 600; b.getContext('2d').drawImage(i, 0, 0, 450, 600); const s = document.createElement('canvas'); s.id = 'sheet'; s.width = 6 * 300; s.height = 4 * 400; const x = s.getContext('2d'); Studio.effects.filter(e => !e.video).forEach((e, k) => x.drawImage(Studio.GL.render(b, { effects: [{ id: e.id, params: Object.fromEntries(e.params.map(p => [p.id, p.def])) }] }), k % 6 * 300, (k / 6 | 0) * 400, 298, 398)); window.sheet = s.toDataURL('image/jpeg'); }, fs.readFileSync(photo, 'base64'));
  fs.writeFileSync(out + '/hieu-ung.jpg', Buffer.from((await p.evaluate(() => window.sheet)).split(',')[1], 'base64'));

  await tab('chu'); await p.click('text=Thêm chữ'); await p.fill('textarea', 'Đà Lạt ngày ấy\nnhững buổi chiều'); assert(await p.evaluate(() => document.querySelector('.fontlist').clientHeight >= 200), 'danh sách font bị bóp'); await p.click('.seg >> text=Kiểu'); await p.click('text=Neon hồng'); await p.waitForTimeout(400);
  const box = await p.locator('#wrap').boundingBox(); await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await p.mouse.down(); await p.mouse.move(box.x + box.width / 2, box.y + box.height * .25, { steps: 4 }); await p.mouse.up();
  await p.click('text=Thêm chữ'); await p.click('.seg >> text=font'); await p.fill('textarea', 'Kỷ niệm khó quên'); await p.click('[data-font="Lobster"]'); await p.click('.seg >> text=Tuỳ chỉnh'); await p.locator('label.sl:has-text("Cong") input').fill('60'); await p.locator('label.sl:has-text("Cong") input').dispatchEvent('change'); await p.waitForTimeout(500);
  await p.screenshot({ path: out + '/3-chu.png' });
  const n = () => p.locator('.item').count(); assert.equal(await n(), 2); for (let i = 0; i < 30; i++) if (await p.isEnabled('#undo')) await p.click('#undo'); assert.equal(await n(), 0, 'hoàn tác'); for (let i = 0; i < 30; i++) if (await p.isEnabled('#redo')) await p.click('#redo'); assert.equal(await n(), 2, 'làm lại');
  await p.evaluate(async () => { await Promise.all(Studio.fonts.map(f => document.fonts.load(`${f[1]} 40px "${f[0]}"`, 'ưởẫĐ'))); });
  assert.deepEqual(await p.evaluate(() => Studio.fonts.filter(f => ![...document.fonts].some(x => x.family.replace(/"/g, '') === f[0] && x.status === 'loaded' && /1EA0/i.test(x.unicodeRange))).map(f => f[0])), [], 'font thiếu tiếng Việt');

  await tab('cat'); await p.click('#panel >> text="4:5"'); await p.click('text=Xoay 90°'); await p.locator('label.sl:has-text("Nghiêng") input').fill('12'); await p.waitForTimeout(300); await p.screenshot({ path: out + '/4-cat.png' });
  const corner = await p.evaluate(() => { const v = document.querySelector('#view'), x = v.getContext('2d'); return [[1, 1], [v.width - 2, 1], [1, v.height - 2], [v.width - 2, v.height - 2]].map(q => x.getImageData(...q, 1, 1).data[3]); }); assert.deepEqual(corner, [255, 255, 255, 255], 'xoay không được lòi góc trống');
  await tab('preset'); await p.waitForTimeout(1500); await p.fill('#panel input[type=text]', 'Thử'); await p.click('text=Lưu công thức hiện tại'); assert.equal(await n(), 1); await p.waitForTimeout(1500); await p.screenshot({ path: out + '/5-preset.png' });
  await p.reload(); await p.setInputFiles('#photo', photo); await p.waitForSelector('#wrap:not([hidden])'); await p.waitForTimeout(800); await tab('preset'); await p.waitForSelector('.item', { timeout: 5000 }).catch(() => {}); assert.equal(await n(), 1, 'preset còn sau khi tải lại');

  await p.click('#save'); const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#dosave')]); const f = path.join(out, dl.suggestedFilename()); await dl.saveAs(f);
  const dim = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', f]).toString().trim(); assert.equal(dim, '1500,2000'); console.log('Ảnh xuất', dim);

  const m = await page({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }); await m.setInputFiles('#photo', photo); await m.click('#tabs [data-t=chinh]'); await m.waitForTimeout(500);
  assert(await m.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'tràn ngang trên điện thoại'); await m.screenshot({ path: out + '/6-dien-thoai.png' });
  assert.deepEqual(errs, []); console.log('Đạt. Ảnh chụp ở', out); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
