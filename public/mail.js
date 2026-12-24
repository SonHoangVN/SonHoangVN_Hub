// Trang Gmail (chỉ trên máy tính): "Mail tổng" gộp mọi hộp thư, mỗi tài khoản một tab
let boxes = [];
let chosen = -1; // -1 là Mail tổng

const boxName = (i) => (i === 0 ? 'Chính' : `Phụ ${i}`);
const sender = (from) => from.replace(/\s*<.*>$/, '').replace(/^"|"$/g, '') || from;
const sentAt = (date) => new Date(date).toLocaleString('vi-VN', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });

// Bỏ chú thích HTML sót lại và các dòng trống thừa
const tidy = (body) => body.replace(/<!--[\s\S]*?-->|<!(--)?\[[^\]]*\](--)?>|<!-->/g, '').replace(/[ \t\r]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();

// Thư dạng chữ kèm link rất dài kiểu "chữ<https://...>": thay mỗi link bằng một nút ngắn ghi tên trang
function bodyParts(body) {
  const text = tidy(body).replace(/\[image:[^\]]*\]/g, '')
    .replace(/<https?:\/\/[^\s<>]*$/, '…'); // thư bị cắt ở 4000 ký tự có thể làm link cụt
  // split theo regex có ngoặc thì các link nằm ở vị trí lẻ
  return text.split(/<?(https?:\/\/[^\s<>]+)>?/).map((part, i) => {
    if (i % 2 === 0) return part;
    if (!URL.canParse(part)) return part;
    const link = el('a', `↗ ${new URL(part).hostname.replace(/^www\./, '')}`, 'mail-link');
    link.href = part;
    link.title = part;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    return link;
  });
}

const onPhone = () => matchMedia('(max-width: 760px)').matches;

// Đóng thư đang mở (nút quay lại của điện thoại cũng đóng được)
function closeMail() {
  $('#mail-detail').hidden = true;
  document.body.classList.remove('reading');
}
addEventListener('popstate', closeMail);
addEventListener('hashchange', closeMail);

function openMail(mail) {
  const view = $('#mail-detail');
  view.hidden = false;
  const link = el('a', 'Mở trong Gmail', 'btn');
  link.href = `https://mail.google.com/mail/?authuser=${encodeURIComponent(boxes[mail.box].email)}#inbox/${mail.id}`;
  link.target = '_blank';
  link.rel = 'noopener';
  const back = el('button', '← Hộp thư', 'btn mail-back');
  back.type = 'button';
  back.onclick = () => history.back();
  const content = el('p', '', 'desc');
  content.append(...bodyParts(mail.body));
  view.replaceChildren(
    back,
    el('h2', mail.subject || '(Không có tiêu đề)'),
    el('p', `${mail.from} · ${sentAt(mail.date)} · ${boxes[mail.box].email}`, 'when'),
    content,
    link,
  );
  if (!onPhone()) return view.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  history.pushState({ mail: true }, '');
  document.body.classList.add('reading'); // khóa trang phía sau để chỉ cuộn lá thư
  view.scrollTop = 0;
}

function drawMail() {
  const many = boxes.length > 1; // chỉ một hộp thư thì không cần tab
  $('#mail-tabs').hidden = !many;
  $('#mail-tabs').replaceChildren(...[-1, ...boxes.keys()].map((i) => {
    const tab = el('button', i < 0 ? 'Mail tổng' : boxName(i), i === chosen ? 'active' : '');
    tab.type = 'button';
    tab.title = i < 0 ? 'Tất cả hộp thư' : boxes[i].email;
    tab.onclick = () => { chosen = i; $('#mail-detail').hidden = true; drawMail(); };
    return tab;
  }));

  const all = boxes.flatMap((box, i) => box.mails.map((mail) => ({ ...mail, box: i })))
    .sort((a, b) => (a.date < b.date ? 1 : -1));
  const list = chosen < 0 ? all : all.filter((mail) => mail.box === chosen);
  const errors = boxes.map((box, i) => (box.error && (chosen < 0 || chosen === i) ? `${boxName(i)}: ${box.error}` : '')).filter(Boolean);
  $('#mail-status').textContent = errors.join(' ') || (list.length ? '' : 'Hộp thư trống.');

  $('#mail-list').replaceChildren(...list.map((mail) => {
    const button = el('button', '', mail.unread ? 'unread' : '');
    button.type = 'button';
    const who = many && chosen < 0 ? `${sender(mail.from)} (${boxName(mail.box)})` : sender(mail.from);
    button.append(el('b', who), el('span', mail.subject || '(Không có tiêu đề)'), el('small', sentAt(mail.date)));
    button.onclick = () => openMail(mail);
    const li = el('li');
    li.append(button);
    return li;
  }));
  $('#home .tile[href="#mail"] p').textContent = all.length ? `Mới nhất: ${sender(all[0].from)}, ${all[0].subject}` : 'Hộp thư của Sơn';
}

// Dùng chung mật khẩu với Lịch: có mã xem rồi thì không hỏi lại
function lockMail(message) {
  $('#mail-lock').hidden = false;
  $('#mail-body').hidden = true;
  $('#mail-message').textContent = message || '';
}

async function loadMail() {
  const token = localStorage.getItem(CAL_TOKEN);
  if (!token) return lockMail();
  $('#mail-lock').hidden = true;
  $('#mail-body').hidden = false;
  if (!boxes.length) $('#mail-status').textContent = 'Đang tải thư…';
  try {
    const response = await fetch('/api/mail', { headers: { 'x-cal-token': token } });
    const data = await response.json().catch(() => ({}));
    if (response.status === 401) { localStorage.removeItem(CAL_TOKEN); return lockMail(); }
    if (!response.ok) throw new Error(data.error || 'Không tải được thư.');
    boxes = data.accounts;
    drawMail();
    window.drawToday?.();
  } catch (error) {
    $('#mail-status').textContent = error.message;
  }
}

$('#mail-lock').onsubmit = async (event) => {
  event.preventDefault();
  try {
    await unlock($('#mail-password').value);
    $('#mail-password').value = '';
    loadMail();
    loadCalendar();
  } catch (error) {
    lockMail(error.message);
  }
};

addEventListener('hashchange', () => { if (location.hash === '#mail') loadMail(); });
loadMail();
