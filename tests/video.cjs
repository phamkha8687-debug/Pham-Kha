/* node tests/video.cjs [thư-mục-ảnh-chụp]   Kiểm tra trang Video từ lúc nạp clip tới lúc ra MP4. Cần playwright và ffmpeg. */
const { chromium, devices } = require('playwright'), { execFileSync } = require('child_process'), fs = require('fs'), path = require('path'), os = require('os');
const out = path.resolve(process.argv[2] || path.join(os.tmpdir(), 'kha-video')), url = 'file://' + path.resolve(__dirname, '../video.html'); fs.mkdirSync(out, { recursive: true });
const ff = (n, ...a) => { const f = path.join(out, n); if (!fs.existsSync(f)) execFileSync('ffmpeg', ['-y', '-v', 'error', ...a, f]); return f; }, ok = (c, m) => { if (!c) throw new Error('Hỏng: ' + m); console.log('ok  ' + m); };
const F = [
  ff('c1.mp4', '-f', 'lavfi', '-i', 'testsrc2=s=1280x720:r=30:d=6', '-f', 'lavfi', '-i', "aevalsrc='0.4*sin(2*PI*220*t)*lt(mod(t,3),1.6)':d=6", '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest'),
  ff('c2.mp4', '-f', 'lavfi', '-i', 'mandelbrot=s=720x1280:r=30', '-t', '5', '-pix_fmt', 'yuv420p'),
  ff('p1.jpg', '-f', 'lavfi', '-i', 'gradients=s=1600x1200:c0=orange:c1=navy:x0=0:y0=0:x1=1600:y1=1200:d=1', '-frames:v', '1')];
const beat = ff('beat.wav', '-f', 'lavfi', '-i', "aevalsrc='0.8*sin(2*PI*60*t)*exp(-18*mod(t,0.5))':d=12");
const errs = p => { const e = []; p.on('pageerror', x => e.push(x.message)); p.on('console', m => m.type() === 'error' && e.push(m.text())); return e; };
const load = async p => { await p.setInputFiles('#files', F); await p.waitForSelector('.tpl', { timeout: 40000 }); };
const built = p => p.waitForFunction(() => /^Xong/.test(document.querySelector('#toast').textContent), null, { timeout: 30000 });

async function desktop(b) {
  const p = await b.newPage({ viewport: { width: 1280, height: 860 }, acceptDownloads: true }), e = errs(p); await p.goto(url); await p.screenshot({ path: out + '/0-trong.png' }); await load(p);
  ok(await p.locator('.ck').count() === 3, 'nạp 3 clip lên dòng thời gian');
  await p.click('.tpl button:has-text("Mở hộp")'); await p.click('text="Tự dựng" >> nth=-1'); await built(p); console.log('    ' + await p.textContent('#toast'));
  ok(await p.locator('.ck').count() >= 4 && await p.locator('.tk').count() >= 1, 'tự dựng ra nhiều cảnh và chữ');
  await p.waitForTimeout(600); await p.click('#play'); await p.waitForTimeout(1900); await p.screenshot({ path: out + '/1-phat.png' }); await p.click('#play');
  ok(parseFloat((await p.textContent('#clock')).split(':')[1]) > .8, 'phát thử chạy: ' + await p.textContent('#clock'));
  const n = await p.locator('.ck').count(); await p.locator('.ck').nth(1).click(); await p.screenshot({ path: out + '/2-clip.png' }); await p.click('#copy'); ok(await p.locator('.ck').count() === n + 1, 'nhân đôi'); await p.click('#undo'); ok(await p.locator('.ck').count() === n, 'hoàn tác'); await p.click('#redo'); ok(await p.locator('.ck').count() === n + 1, 'làm lại'); await p.locator('.ck').nth(1).click();
  const h = await p.locator('.ck.on .hd.r').boundingBox(), w0 = (await p.locator('.ck.on').boundingBox()).width; await p.mouse.move(h.x + 9, h.y + 30); await p.mouse.down(); await p.mouse.move(h.x - 21, h.y + 30, { steps: 4 }); await p.mouse.up(); ok((await p.locator('.ck.on').boundingBox()).width < w0 - 15, 'kéo mép cắt ngắn clip');
  await p.click('#tabs >> text="Chữ"'); await p.click('text="Thêm chữ"'); await p.waitForTimeout(400); await p.screenshot({ path: out + '/3-chu.png' }); ok(await p.locator('#sel').isVisible(), 'khung chọn chữ hiện trên hình');
  await p.click('#tabs >> text="Hiệu ứng"'); await p.waitForTimeout(1500); await p.screenshot({ path: out + '/4-hieu-ung.png' }); await p.click('[data-fx=vhs]');
  await p.click('#tabs >> text="Nhạc"'); await p.setInputFiles('#panel input[type=file]', beat); await p.waitForFunction(() => /nhịp mỗi phút\. Bấm/.test(document.querySelector('#toast').textContent)); const bpm = +(await p.textContent('#toast')).match(/\d+/)[0]; ok(Math.abs(bpm - 120) <= 2, 'tìm nhịp nhạc 120: ' + bpm); await p.screenshot({ path: out + '/5-nhac.png' });
  await p.click('#tabs >> text="Màu"'); await p.setInputFiles('#panel input[type=file]', F[1]); await p.waitForSelector('text="Dò hiệu ứng"', { timeout: 20000 }); await p.waitForTimeout(900); await p.screenshot({ path: out + '/6-mau.png' });
  await p.waitForTimeout(900); await p.reload(); await p.click('text=/Mở lại dự án/'); await p.waitForSelector('.ck', { timeout: 30000 }); ok(await p.locator('.ck').count() === n + 1, 'tải lại trang vẫn mở lại được dự án'); ok(/beat/.test(await p.textContent('.mk')), 'nhạc riêng vẫn còn');
  ok(!e.length, 'không lỗi trên trang ' + e.join(' | '));
}
async function exporting(b) {
  const p = await b.newPage({ viewport: { width: 1280, height: 860 }, acceptDownloads: true }), e = errs(p); await p.goto(url); await load(p); await p.click('.tpl button:has-text("Du lịch")'); await p.click('text="Tự dựng" >> nth=-1'); await built(p);
  await p.click('#save'); await p.selectOption('#dim', '540'); await p.click('#dosave'); const t = Date.now(); await p.waitForSelector('#done:not([hidden])', { timeout: 90000 }); console.log(`    ${await p.textContent('#runm')} xuất trong ${((Date.now() - t) / 1000).toFixed(1)} giây`); await p.screenshot({ path: out + '/7-xuat.png' });
  const [d] = await Promise.all([p.waitForEvent('download'), p.click('text="Lưu về máy"')]), f = out + '/xuat.mp4'; await d.saveAs(f);
  const q = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_name,width,height,duration,nb_frames', '-of', 'json', f])).streams, v = q.find(s => s.width), a = q.find(s => !s.width); console.log('    ' + JSON.stringify(q));
  const T = parseFloat((await p.textContent('#clock')).split('/')[1].split(':')[1]); ok(v.codec_name === 'h264' && a?.codec_name === 'aac', 'MP4 chuẩn H.264 + AAC'); ok(Math.abs(v.duration - T) < .15 && Math.abs(a.duration - T) < .15, 'hình và tiếng dài đúng ' + T + ' giây');
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', f, '-vf', 'fps=2.5,scale=200:-1,tile=8x5', '-frames:v', '1', out + '/8-khung-hinh.png']); execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', f, '-lavfi', 'showwavespic=s=1200x200', '-frames:v', '1', out + '/9-tieng.png']); ok(!e.length, 'không lỗi khi xuất ' + e.join(' | '));
}
async function phone(b) {
  const c = await b.newContext({ ...devices['Pixel 7'] }), p = await c.newPage(), e = errs(p); await p.goto(url); await p.screenshot({ path: out + '/m0.png' }); await load(p); await p.locator('.tpl button').first().tap(); await p.locator('text="Tự dựng" >> nth=-1').tap(); await built(p); await p.waitForTimeout(500); await p.screenshot({ path: out + '/m1.png' });
  await p.locator('.ck').first().tap(); await p.waitForTimeout(300); await p.screenshot({ path: out + '/m2.png' }); await p.locator('#tabs >> text="Chữ"').tap(); await p.fill('#panel textarea', 'Chào mọi người\nHôm nay mình mở hộp nha'); await p.locator('text="Rải phụ đề"').tap(); ok(await p.locator('.tk').count() >= 3, 'rải phụ đề'); await p.locator('.tk >> text="Hôm nay mình mở hộp nha"').first().tap(); await p.waitForTimeout(500); await p.screenshot({ path: out + '/m3.png' }); ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'điện thoại không tràn ngang'); ok(!e.length, 'không lỗi trên điện thoại ' + e.join(' | '));
}
/* Phụ đề tự động. Cần một video có người nói tiếng Việt: KHA_NOI=duong-dan.mp4 node tests/video.cjs */
async function subs(b) {
  if (!process.env.KHA_NOI) return console.log('    bỏ qua phụ đề tự động (chưa đặt KHA_NOI)');
  const p = await b.newPage({ viewport: { width: 1280, height: 860 }, acceptDownloads: true }), e = errs(p), list = () => p.$$eval('.item.sub input', l => l.map(x => x.value)); await p.goto(url); await p.setInputFiles('#files', process.env.KHA_NOI); await p.waitForSelector('.tpl'); await p.click('#tabs >> text="Chữ"'); let t = Date.now(); await p.click('text="Tự nghe và viết phụ đề"'); await p.waitForSelector('.item.sub', { timeout: 90000 }); const a = await list(); console.log(`    nghe trong ${((Date.now() - t) / 1000).toFixed(1)} giây: ${a.join(' / ')}`);
  await p.fill('.item.sub input >> nth=0', 'Câu này đã được sửa lại cho đúng'); await p.locator('.item.sub input').first().blur(); ok(/Câu này/.test(await p.textContent('#track')), 'sửa câu trong danh sách'); const n = a.length; await p.locator('#tl').focus(); for (let i = 0; i < 3; i++) await p.keyboard.press('Shift+ArrowRight'); await p.click('#split'); ok(await p.locator('.ck').count() === 2, 'cắt đôi clip'); await p.click('#tabs >> text="Chữ"'); ok((await list()).length === n, 'cắt đôi không mất phụ đề'); await p.locator('.ck').first().click(); await p.click('#del'); await p.click('#tabs >> text="Chữ"'); ok((await list()).length < n, 'xoá clip thì phụ đề của clip đó đi theo');
  const [d] = await Promise.all([p.waitForEvent('download'), p.click('text="Tải file .srt"')]); await d.saveAs(out + '/phu-de.srt'); ok(/^1\n\d\d:\d\d:\d\d,\d{3} --> /.test(fs.readFileSync(out + '/phu-de.srt', 'utf8')), 'file .srt đúng dạng');
  await p.click('#save'); await p.selectOption('#dim', '540'); await p.click('#dosave'); await p.waitForSelector('#done:not([hidden])', { timeout: 60000 }); const [v] = await Promise.all([p.waitForEvent('download'), p.click('text="Lưu về máy"')]); await v.saveAs(out + '/phu-de.mp4'); execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', out + '/phu-de.mp4', '-vf', 'fps=2,scale=220:-1,tile=8x2', '-frames:v', '1', out + '/10-phu-de.png']); ok(!e.length, 'không lỗi phụ đề ' + e.join(' | '));
}
/* Mọi chuyển cảnh, mẫu, nhạc, tiếng động đều chạy */
async function units(b) {
  const p = await b.newPage(), e = errs(p); await p.goto(url);
  const r = await p.evaluate(async () => {
    const S = Studio, mk = c => { const v = S.Media.canvas(160, 90), x = v.getContext('2d'); x.fillStyle = c; x.fillRect(0, 0, 160, 90); return v; }, media = new Map([['r', { id: 'r', kind: 'photo', dur: 30, w: 160, h: 90, img: mk('#f00') }], ['b', { id: 'b', kind: 'photo', dur: 30, w: 160, h: 90, img: mk('#00f') }]]), bad = [], out = S.Media.canvas(2, 2), f = o => { const m = media.get(o.c.m); return [m.img, 160, 90]; };
    for (const t of S.transitions) { if (t.id === 'none') continue; const c = id => ({ ...S.Auto.clip(media.get(id), 0, 2), move: 'none' }), P = { clips: [c('r'), { ...c('b'), tr: { id: t.id, d: 1 } }], texts: [], fx: { match: { ref: null, strength: 0, skin: 0 }, adjust: {}, effects: [] } }, L = S.Render.layout(P), px = T => { S.Render.draw(P, L, T, out, 160, 90, media, f); return [...out.getContext('2d').getImageData(80, 45, 1, 1).data]; }; const a = px(1.0), z = px(1.98); if (a[0] < 180 || z[2] < 180) bad.push(t.id + a + '/' + z); }
    const loud = async b => { b = await b; const d = (b.buffer || b).getChannelData(0); let m = 0; for (const v of d) m = Math.max(m, Math.abs(v)); return m; }; const lv = {}; await Promise.all([...S.Synth.TRACKS.map(async t => lv[t.id] = await loud(S.Synth.music(t.id))), ...S.Synth.SFX.map(async ([id]) => lv[id] = await loud(S.Synth.sfx(id)))]);
    const beat = {}; for (const t of S.Synth.TRACKS) if (t.kit !== 'none') beat[t.id] = [t.bpm, S.Media.beats((await S.Synth.music(t.id)).buffer).bpm];
    const fx = S.Auto.TEMPLATES.flatMap(t => [...t.trs.filter(x => !S.findTransition(x)), ...t.effects.flatMap(([id, o]) => { const d = S.findEffect(id); return d ? Object.keys(o).filter(k => !d.params.some(q => q.id === k)).map(k => id + '.' + k) : [id]; }), ...(S.fonts.some(q => q[0] === t.text.font) ? [] : [t.text.font])]);
    return { bad, quiet: Object.entries(lv).filter(([, v]) => v < .05 || v > 2.5 || !(v === v)), beat, fx };
  });
  ok(!r.bad.length, 'chuyển cảnh bắt đầu và kết thúc đúng hình ' + r.bad); ok(!r.quiet.length, 'nhạc và tiếng động có tiếng ' + JSON.stringify(r.quiet)); ok(!r.fx.length, 'mẫu dựng dùng đúng tên hiệu ứng và font ' + r.fx); console.log('    nhịp thật / nhịp đo', JSON.stringify(r.beat)); ok(!e.length, 'không lỗi ' + e.join(' | '));
}
(async () => { const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), only = process.argv[3], jobs = { desktop, exporting, phone, units, subs }; const r = await Promise.allSettled(Object.entries(jobs).filter(([k]) => !only || k === only).map(([, f]) => f(b))); await b.close(); const bad = r.filter(x => x.status === 'rejected'); bad.forEach(x => console.error(x.reason.message.slice(0, 900), x.reason.stack.split('\n').find(l => /video\.cjs/.test(l)))); console.log(bad.length ? 'CHƯA ĐẠT' : 'Đạt. Ảnh chụp ở ' + out); process.exit(bad.length ? 1 : 0); })();
