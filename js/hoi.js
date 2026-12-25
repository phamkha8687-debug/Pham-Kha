/* Nút Hỏi Claude: mở claude.ai với câu hỏi viết sẵn, gắn đúng repo này. Chỉ là một đường link, không gọi API và không có key.
   Trang nào cũng có thể đặt Studio.Hoi.info = () => 'mô tả đang làm gì' và Studio.Hoi.shot = async () => canvas. */
Studio.Hoi = (() => {
  const { $, el, btn, toast } = Studio.UI, REPO = 'phamkha8687-debug/Pham-Kha', H = { info: () => '', shot: null };
  const KINDS = [['hoi', 'Hỏi cách làm', 'Trả lời ngắn, dễ hiểu bằng tiếng Việt, chỉ rõ bấm nút nào trên web.'], ['loi', 'Báo lỗi', 'Đây là lỗi trên web. Hãy tìm nguyên nhân, sửa, chạy kiểm tra rồi đẩy thẳng lên main.'], ['them', 'Xin thêm tính năng', 'Hãy làm tính năng này đúng theo CLAUDE.md, chạy kiểm tra rồi đẩy thẳng lên main.'], ['nhai', 'Nhái chưa giống', 'Web nhái video hoặc ảnh mẫu chưa đúng. Hãy dựa vào số đo và ảnh tôi gửi để thêm hoặc sửa hiệu ứng, chạy kiểm tra rồi đẩy thẳng lên main.']];
  let kind = 'hoi', text = '', more = true;
  const prompt = () => { const k = KINDS.find(x => x[0] === kind), info = more ? H.info() : ''; return `${text.trim() || k[1]}\n\n(${k[2]})${info ? `\n\nTình trạng lúc hỏi, web tự ghi:\n${info}` : ''}`.slice(0, 5000); };
  const link = () => `https://claude.ai/code?prompt=${encodeURIComponent(prompt())}&repositories=${encodeURIComponent(REPO)}`;
  const d = el('dialog', { id: 'hoi' }), copy = async s => { try { await navigator.clipboard.writeText(s); return true; } catch { return false; } };
  function open() {
    const seg = el('div', { className: 'row chips' }), ta = el('textarea', { rows: 5, value: text, placeholder: 'Ví dụ: làm sao cho chữ nhảy theo nhịp nhạc?' }); ta.setAttribute('aria-label', 'Câu hỏi của bạn'); ta.oninput = () => { text = ta.value; go.href = link(); };
    const go = el('a', { className: 'main big', target: '_blank', rel: 'noopener', textContent: 'Mở Claude để hỏi', href: link() }); go.onclick = () => { go.href = link(); setTimeout(() => d.close(), 300); };
    for (const [id, n] of KINDS) seg.append(btn(n, () => { kind = id; [...seg.children].forEach(b => b.classList.toggle('on', b.textContent === n)); go.href = link(); }, id === kind ? 'on' : ''));
    const ck = el('input', { type: 'checkbox', checked: more }); ck.onchange = () => { more = ck.checked; go.href = link(); };
    d.replaceChildren(el('h2', { textContent: 'Hỏi Claude' }), seg, ta, el('label', { className: 'check' }, ck, 'Gửi kèm tôi đang mở gì, dùng hiệu ứng nào'), el('div', { className: 'row' }, H.shot ? btn('Lưu ảnh màn hình để đính kèm', async () => { const c = await H.shot(); if (!c) return toast('Chưa có hình để chụp.'); const u = URL.createObjectURL(await new Promise(r => c.toBlob(r, 'image/jpeg', .9))); el('a', { href: u, download: 'gui-claude.jpg' }).click(); setTimeout(() => URL.revokeObjectURL(u), 9e3); toast('Đã lưu gui-claude.jpg. Sang Claude thì đính kèm file này.'); }) : '', btn('Chép câu hỏi', async () => toast(await copy(prompt()) ? 'Đã chép. Dán vào Claude là được.' : 'Trình duyệt không cho chép.'))),
      go, el('p', { className: 'hint', textContent: 'Claude mở ở trang mới với câu hỏi viết sẵn, bạn bấm gửi là được. Cần đăng nhập Claude và còn gói dùng Claude Code. Video và ảnh của bạn không tự gửi đi.' }), el('div', { className: 'acts' }, btn('Đóng', () => d.close())));
    if (!d.open) d.showModal(); ta.focus();
  }
  document.body.append(d); const b = btn('Hỏi Claude', open, 'ask'); $('header .mode').after(b); d.addEventListener('click', e => { if (e.target === d) d.close(); });
  return Object.assign(H, { open, link });
})();
