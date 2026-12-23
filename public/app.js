const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => document.querySelectorAll(selector);

// Chuyển trang theo phần #... trên đường link
function showPage() {
  let name = location.hash.slice(1) || 'home';
  const phone = matchMedia('(max-width: 760px)').matches;
  if (!$(`section#${CSS.escape(name)}`) || (phone && name === 'mail')) name = 'home';
  $$('.page').forEach((page) => (page.hidden = page.id !== name));
  $('.back').hidden = name === 'home';
  window.scrollTo(0, 0);
}
addEventListener('hashchange', showPage);
showPage();

$('#today').textContent = new Date().toLocaleDateString('vi-VN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

// Tab (Lịch, Gmail)
$$('.tabs button').forEach((button) => {
  button.onclick = () => {
    const page = button.closest('.page');
    page.querySelectorAll('.tabs button').forEach((b) => b.classList.toggle('active', b === button));
    page.querySelectorAll('.panel').forEach((p) => (p.hidden = p.dataset.panel !== button.dataset.tab));
  };
});

// Trợ lý AI: lịch sử chat lưu trong trình duyệt, câu trả lời lấy từ Gemini qua /api/chat
const STORE = 'shvn-chats';
// Bỏ 2 đoạn chat mẫu cũ nếu trình duyệt đã lưu chúng
let chats = JSON.parse(localStorage.getItem(STORE) || '[]').filter((chat) => !chat.title.startsWith('Đoạn chat mẫu'));
let current = { title: '', messages: [] };

function drawChat() {
  const messages = current.messages.length ? current.messages : [{ me: false, text: 'Chào Sơn! Mình là AIS, bạn cần gì?' }];
  $('#messages').replaceChildren(...messages.map((m) => {
    const div = document.createElement('div');
    div.className = m.me ? 'msg me' : 'msg';
    div.textContent = m.text;
    return div;
  }));
  $('#messages').scrollTop = $('#messages').scrollHeight;
  $('#history').replaceChildren(...chats.map((chat) => {
    const li = document.createElement('li');
    const button = document.createElement('button');
    button.textContent = chat.title;
    button.className = chat === current ? 'active' : '';
    button.onclick = () => { current = chat; $('#history').hidden = true; drawChat(); };
    li.append(button);
    return li;
  }));
  if (!chats.length) {
    const empty = document.createElement('li');
    empty.className = 'empty';
    empty.textContent = 'Chưa có cuộc trò chuyện nào';
    $('#history').append(empty);
  }
}

$('#chat-toggle').onclick = () => { $('#chat').hidden = !$('#chat').hidden; drawChat(); };
$('#chat-close').onclick = () => { $('#chat').hidden = true; };
$('#history-toggle').onclick = () => { $('#history').hidden = !$('#history').hidden; };
$('#new-chat').onclick = () => { current = { title: '', messages: [] }; $('#history').hidden = true; drawChat(); };
let waiting = false;

// Làm việc AI yêu cầu: mở mục, hoặc kéo màn mã QR
function act({ name, args }) {
  if (name === 'mo_muc') location.hash = args.muc;
  if (name !== 'mo_qr') return;
  const index = accounts.findIndex((a) => a.name.toLowerCase() === String(args.ten).toLowerCase());
  const frame = $$('.qr-frame')[index];
  if (!frame) return;
  location.hash = 'portfolio';
  setTimeout(() => { // chờ chuyển trang xong rồi mới mở (chuyển trang sẽ đóng mọi màn)
    if (!frame.classList.contains('open')) frame.click();
    frame.scrollIntoView({ block: 'center' });
  }, 900); // đợi hiệu ứng vào trang
}

$('#chat-form').onsubmit = async (event) => {
  event.preventDefault();
  const text = $('#chat-input').value.trim();
  if (!text || waiting) return;

  const chat = current;
  const question = { me: true, text };
  const answer = { me: false, text: 'Đang trả lời…' };
  const history = chat.messages.filter((m) => !m.text.startsWith('Đây là câu trả lời mẫu'));
  chat.messages.push(question, answer);
  $('#chat-input').value = '';
  waiting = true;
  drawChat();

  try {
    const response = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messages: [...history, question],
        // Cho AI biết trên Hub đang có gì (chỉ gửi tên ngân hàng, không gửi số tài khoản)
        hub: JSON.stringify({ portfolio: PORTFOLIO, nganHang: accounts.map((a) => a.name) }),
      }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'Không gọi được máy chủ.');
    answer.text = data.reply;
    (data.actions || []).forEach(act);
    if (!chats.includes(chat)) { chat.title = text.slice(0, 40); chats.unshift(chat); }
    localStorage.setItem(STORE, JSON.stringify(chats));
  } catch (error) {
    // Lỗi thì không lưu, trả câu hỏi lại ô nhập
    chat.messages.splice(chat.messages.indexOf(question), 2);
    $('#chat-input').value = text;
    alert(error.message);
  }
  waiting = false;
  drawChat();
};

// Nền số nhị phân rơi: 6 mẫu lặp lại
const patterns = ['1011001', '0100110', '1100101', '0011010', '1010111', '0110001'];
const rain = $('#rain');
const pen = rain.getContext('2d');
let drops = [];
function sizeRain() {
  rain.width = innerWidth;
  rain.height = innerHeight;
  drops = Array.from({ length: Math.ceil(innerWidth / 70) }, (_, i) => ({
    x: i * 70 + 20,
    y: Math.random() * innerHeight,
    speed: 30 + (i % 4) * 14, // điểm ảnh mỗi giây
    text: patterns[i % patterns.length],
  }));
}
let last = 0;
function drawRain(time) {
  const seconds = Math.min((time - last) / 1000, 0.05);
  last = time;
  pen.clearRect(0, 0, rain.width, rain.height);
  pen.font = '16px Consolas, monospace';
  drops.forEach((drop) => {
    drop.y += drop.speed * seconds;
    if (drop.y - drop.text.length * 22 > rain.height) drop.y = 0;
    [...drop.text].forEach((digit, i) => {
      pen.fillStyle = `rgba(90, 200, 230, ${0.08 + i * 0.05})`; // số dưới cùng sáng nhất
      pen.fillText(digit, drop.x, drop.y - (drop.text.length - 1 - i) * 22);
    });
  });
  requestAnimationFrame(drawRain);
}
addEventListener('resize', sizeRain);
sizeRain();
requestAnimationFrame(drawRain);
