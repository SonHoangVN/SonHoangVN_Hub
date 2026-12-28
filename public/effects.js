// Hiệu ứng mở trang, đóng trang và mở khung chat

const wrapper = $('main');
let moving = false; // đang chạy hiệu ứng thì bỏ qua cú bấm tiếp theo

// Những khối sẽ bay vào / bay ra của một trang
const pieces = (page) => [...page.children]
  .flatMap((child) => (child.className === 'calc-wrap' || child.id === 'cal-body' || child.id === 'mail-body' || child.id === 'tkb-body' || child.id === 'note-body' || child.id === 'guitar-body' ? [...child.children] : child.id === 'p-view' ? [...child.children].flatMap((c) => (c.className === 'grid' ? [...c.children] : [c])) : [child]))
  .filter((child) => !child.hidden);

// Lần lượt: rơi từ trên, chạy từ trái, trượt từ phải, trồi từ dưới
const small = matchMedia('(max-width: 760px)').matches; // điện thoại: bay đoạn ngắn hơn, nhanh hơn
const FROM = small
  ? ['translateY(-60px)', 'translateX(-60px)', 'translateX(60px)', 'translateY(60px)']
  : ['translateY(-70vh) rotate(-4deg)', 'translateX(-100vw)', 'translateX(100vw)', 'translateY(70vh)'];

function enter(page) {
  pieces(page).forEach((piece, i) => piece.animate(
    [{ transform: FROM[i % FROM.length], opacity: 0 }, { transform: 'none', opacity: 1 }],
    { duration: small ? 380 : 650, delay: i * (small ? 45 : 90), easing: 'cubic-bezier(.2, .9, .3, 1.12)', fill: 'backwards' },
  ));
}

function leave(page) {
  return pieces(page).map((piece, i) => piece.animate(
    [{ transform: 'none', opacity: 1 }, { transform: FROM[i % FROM.length], opacity: 0 }],
    { duration: 300, delay: Math.min(i, 5) * 40, easing: 'ease-in', fill: 'forwards' },
  ));
}

// Khung phủ dùng để phóng to nút ra cả màn hình (và thu lại)
// Khung luôn to bằng màn hình; thu nó về đúng chỗ cái nút bằng transform (không phải tính lại bố cục)
const shrunk = (r) => `translate(${r.left}px, ${r.top}px) scale(${r.width / innerWidth}, ${r.height / innerHeight})`;
function cover(title) {
  const layer = el('div', '', 'zoom');
  layer.append(el('h2', title));
  document.body.append(layer);
  return layer;
}

async function openPage(tile) {
  moving = true;
  const layer = cover(tile.querySelector('h2').textContent);
  const start = { transform: shrunk(tile.getBoundingClientRect()) };
  await layer.animate([start, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.5, 0, .2, 1)', fill: 'forwards' }).finished;
  location.hash = tile.getAttribute('href'); // chuyển trang lúc màn hình đang bị che
  await layer.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 280, fill: 'forwards' }).finished;
  layer.remove();
  moving = false;
}

async function closePage() {
  moving = true;
  const page = $('.page:not([hidden])');
  const name = page.id;
  const leaving = leave(page);
  await Promise.all(leaving.map((a) => a.finished));
  const tile = $(`#home .tile[href="#${name}"]`);
  const layer = cover(tile?.querySelector('h2').textContent || '');
  await layer.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, fill: 'forwards' }).finished;
  location.hash = 'home';
  await new Promise((done) => setTimeout(done, 30));
  leaving.forEach((a) => a.cancel());
  const end = tile?.getBoundingClientRect();
  if (end?.width) {
    await layer.animate([{ transform: 'none', opacity: 1 }, { transform: shrunk(end), opacity: 0 }], { duration: 420, easing: 'cubic-bezier(.5, 0, .2, 1)', fill: 'forwards' }).finished;
  }
  layer.remove();
  moving = false;
}

wrapper.parentElement.addEventListener('click', (event) => {
  const link = event.target.closest('#home .tile, a[href="#home"]');
  if (!link || event.ctrlKey || event.metaKey || event.shiftKey) return;
  event.preventDefault();
  if (moving) return;
  if (link.classList.contains('tile')) openPage(link);
  else if (!$('#home:not([hidden])')) closePage();
});

// Trang nào hiện ra (bấm nút, nút quay lại của máy, AI mở) cũng bay vào
addEventListener('hashchange', () => {
  const page = $('.page:not([hidden])');
  if (page.id !== 'home') enter(page);
});

// Khung chat: bong bóng nảy một cái rồi khung phóng ra từ đó, đóng thì thu về
const bubble = $('#chat-toggle');
const panel = $('#chat');
const ORIGIN = 'calc(100% - 30px) calc(100% + 40px)';
let chatOpen = false;

function setChat(open) {
  chatOpen = open;
  panel.getAnimations().forEach((a) => a.cancel());
  panel.style.transformOrigin = ORIGIN;
  bubble.animate(
    [{ transform: 'scale(1)' }, { transform: 'scale(1.3) translateY(-10px)' }, { transform: 'scale(.9)' }, { transform: 'scale(1)' }],
    { duration: 420, easing: 'ease-out' },
  );
  if (open) {
    panel.hidden = false;
    drawChat();
    panel.animate(
      [{ transform: 'scale(0)', opacity: 0 }, { transform: 'scale(1.06)', opacity: 1, offset: 0.7 }, { transform: 'scale(1)', opacity: 1 }],
      { duration: 420, delay: 160, easing: 'ease-out', fill: 'backwards' },
    );
  } else {
    const shrink = panel.animate([{ transform: 'scale(1)', opacity: 1 }, { transform: 'scale(0)', opacity: 0 }], { duration: 260, easing: 'ease-in', fill: 'forwards' });
    shrink.onfinish = () => { panel.hidden = true; shrink.cancel(); };
  }
}

bubble.onclick = () => setChat(!chatOpen);
$('#chat-close').onclick = () => setChat(false);
