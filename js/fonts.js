/* Danh sách font: [tên, độ đậm, nhóm]. Font mới phải khai báo thêm trong css/fonts.css */
Studio.fontGroups = [['dam', 'Đậm'], ['gon', 'Gọn'], ['sang', 'Sang, điện ảnh'], ['tay', 'Viết tay'], ['vui', 'Vui'], ['may', 'Máy, mã']];
Studio.fonts = [
 ["Montserrat", 800, "dam"],
 ["Anton", 400, "dam"],
 ["Bungee", 400, "dam"],
 ["Paytone One", 400, "dam"],
 ["Inter", 800, "dam"],
 ["League Spartan", 800, "dam"],
 ["Dela Gothic One", 400, "dam"],
 ["Alfa Slab One", 400, "dam"],
 ["Black Ops One", 400, "dam"],
 ["Rowdies", 700, "dam"],
 ["Kanit", 700, "dam"],
 ["Sigmar One", 400, "dam"],
 ["Saira Stencil One", 400, "dam"],
 ["Be Vietnam Pro", 700, "gon"],
 ["Oswald", 600, "gon"],
 ["Saira Condensed", 600, "gon"],
 ["Space Grotesk", 700, "gon"],
 ["Comfortaa", 700, "gon"],
 ["Roboto Condensed", 700, "gon"],
 ["Barlow Condensed", 700, "gon"],
 ["Big Shoulders Display", 800, "gon"],
 ["Lexend", 600, "gon"],
 ["Plus Jakarta Sans", 700, "gon"],
 ["Josefin Sans", 600, "gon"],
 ["Nunito", 800, "gon"],
 ["Quicksand", 700, "gon"],
 ["Playfair Display", 700, "sang"],
 ["Philosopher", 700, "sang"],
 ["Roboto Slab", 700, "sang"],
 ["Cormorant Garamond", 600, "sang"],
 ["EB Garamond", 500, "sang"],
 ["Lora", 600, "sang"],
 ["Noto Serif Display", 600, "sang"],
 ["Prata", 400, "sang"],
 ["Playfair Display SC", 700, "sang"],
 ["Fraunces", 700, "sang"],
 ["Yeseva One", 400, "sang"],
 ["Old Standard TT", 400, "sang"],
 ["Lobster", 400, "tay"],
 ["Pacifico", 400, "tay"],
 ["Dancing Script", 700, "tay"],
 ["Charm", 700, "tay"],
 ["Patrick Hand", 400, "tay"],
 ["Sedgwick Ave", 400, "tay"],
 ["Great Vibes", 400, "tay"],
 ["Allura", 400, "tay"],
 ["Alex Brush", 400, "tay"],
 ["Mali", 600, "tay"],
 ["Itim", 400, "tay"],
 ["Sriracha", 400, "tay"],
 ["Playpen Sans", 700, "tay"],
 ["Carattere", 400, "tay"],
 ["Hurricane", 400, "tay"],
 ["Kolker Brush", 400, "tay"],
 ["Praise", 400, "tay"],
 ["Square Peg", 400, "tay"],
 ["Birthstone", 400, "tay"],
 ["Baloo 2", 700, "vui"],
 ["Bangers", 400, "vui"],
 ["Pangolin", 400, "vui"],
 ["Lemonada", 600, "vui"],
 ["Coiny", 400, "vui"],
 ["Chonburi", 400, "vui"],
 ["Bungee Shade", 400, "vui"],
 ["Tilt Neon", 400, "vui"],
 ["Shantell Sans", 700, "vui"],
 ["Grandstander", 800, "vui"],
 ["VT323", 400, "may"],
 ["Space Mono", 700, "may"],
 ["JetBrains Mono", 700, "may"],
 ["Major Mono Display", 400, "may"]
];
/* Font của người dùng (.ttf, .otf, .woff, .woff2), lưu trong trình duyệt, dùng chung hai trang */
Studio.MyFonts = (() => {
  const G = 'toi', open = () => new Promise((ok, no) => { const r = indexedDB.open('kha-fonts', 1); r.onupgradeneeded = () => r.result.createObjectStore('f'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  const run = async (mode, fn) => { const db = await open(); try { return await new Promise((ok, no) => { const t = db.transaction('f', mode), r = fn(t.objectStore('f')); t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => no(t.error); }); } finally { db.close(); } };
  const live = new Map();
  async function use(name, buf) { const f = new FontFace(name, buf); await f.load(); document.fonts.add(f); live.set(name, f); Studio.fonts.unshift([name, 400, G]); }
  /* Font thiếu dấu thì trình duyệt mượn font khác: đo với hai font dự phòng, lệch nhau là thiếu */
  function lacks(name) { const x = document.createElement('canvas').getContext('2d'), w = b => { x.font = `40px "${name}", ${b}`; return x.measureText('ộểữằỵ').width; }; return Math.abs(w('monospace') - w('serif')) > .5; }
  async function add(file) {
    let name = file.name.replace(/\.[^.]+$/, '').replace(/["\\;{}]/g, '').trim().slice(0, 40) || 'Font'; while (Studio.fonts.some(f => f[0] === name)) name += ' 2';
    const buf = await file.arrayBuffer(); try { await use(name, buf.slice(0)); } catch { throw new Error('File này không phải font dùng được. Hãy chọn .ttf, .otf hoặc .woff2.'); }
    let kept = true; try { await run('readwrite', s => s.put(buf, name)); } catch { kept = false; } return { name, kept, lacks: lacks(name) };
  }
  async function del(name) { await run('readwrite', s => s.delete(name)).catch(() => {}); const f = live.get(name); if (f) document.fonts.delete(f); live.delete(name); Studio.fonts = Studio.fonts.filter(q => q[0] !== name || q[2] !== G); }
  const ready = (async () => { try { let keys = []; await run('readonly', s => { const r = s.getAllKeys(); r.onsuccess = () => keys = r.result; return r; }); for (const k of keys) { const b = await run('readonly', s => s.get(k)); if (b) await use(k, b).catch(() => {}); } } catch { /* không có chỗ lưu */ } })();
  return { add, del, ready, G };
})();
