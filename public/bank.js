// Trang Ngân hàng: mỗi tài khoản là một ô có màn che, bấm thì kéo màn ngay tại chỗ
const BANK_URL = '/api/portfolio?part=bank';
let accounts = [];

// Đóng mọi màn (trừ ô đang chọn) để khi quét không dính 2 mã
function closeShutters(except) {
  document.querySelectorAll('.qr-frame.open').forEach((frame) => {
    if (frame !== except) frame.classList.remove('open');
  });
}
addEventListener('hashchange', () => closeShutters());

// Lần mở đầu tiên mới cắt ảnh
async function loadQr(account, image, note) {
  if (image.src) return;
  const original = new Image();
  original.src = account.qr;
  await original.decode();
  const cropped = await loadQrLibrary().then(() => cropQr(original), () => null);
  image.src = cropped || account.qr;
  await image.decode();
  if (!cropped) note.textContent = 'Không tự cắt được, đang hiện ảnh gốc.';
}

function bankBox(account) {
  const frame = el('button', '', 'qr-frame');
  frame.type = 'button';
  frame.disabled = !account.qr;
  const image = el('img');
  image.alt = 'Mã QR ' + account.name;
  const shutter = el('span', '', 'shutter');
  shutter.append(el('b', account.name || 'Tài khoản'), el('small', account.qr ? 'Bấm để kéo màn' : 'Chưa có ảnh QR'));
  frame.append(image, shutter);

  const note = el('p', '', 'message');
  frame.onclick = async () => {
    if (frame.classList.contains('open')) return frame.classList.remove('open'); // bấm lần nữa thì hạ màn
    closeShutters(frame);
    await loadQr(account, image, note);
    frame.classList.add('open');
  };

  const box = el('div', '', 'bank');
  box.append(frame, el('b', account.name || 'Tài khoản'), el('p', account.info), note);
  return box;
}

function renderBank() {
  document.querySelector('#b-empty').hidden = accounts.length > 0;
  document.querySelector('#b-list').replaceChildren(...accounts.map(bankBox));
}

// Ảnh mới: cắt lấy mã QR, không cắt được thì thu nhỏ cả ảnh
async function prepare(file) {
  await loadQrLibrary();
  return cropQr(await createImageBitmap(file)) || shrink(file);
}

// Thu nhỏ ảnh trước khi gửi (cạnh dài nhất 900 điểm ảnh)
async function shrink(file) {
  const picture = await createImageBitmap(file);
  const scale = Math.min(1, 900 / Math.max(picture.width, picture.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(picture.width * scale);
  canvas.height = Math.round(picture.height * scale);
  const draw = canvas.getContext('2d');
  draw.fillStyle = '#fff'; // ảnh trong suốt thì lót nền trắng để còn quét được
  draw.fillRect(0, 0, canvas.width, canvas.height);
  draw.drawImage(picture, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.9);
}

function bankRow(account = { name: '', info: '', qr: '' }) {
  const line = el('div', '', 'edit-row');
  const file = input('qr', 'Chọn ảnh mã QR', '');
  file.type = 'file';
  file.accept = 'image/*';
  line.append(
    input('name', 'Tên (ví dụ: Vietcombank)', account.name),
    input('info', 'Chủ TK, số TK (không bắt buộc)', account.info),
    file,
    el('span', account.qr ? 'Đã có ảnh, chọn file để đổi' : 'Chưa có ảnh'),
    button('Xóa', () => line.remove(), 'remove'),
  );
  line.oldQr = account.qr; // giữ ảnh cũ nếu không chọn ảnh mới
  return line;
}

// Phần Ngân hàng trong form Sửa chung
function bankFields() {
  const rows = el('div');
  rows.dataset.list = 'bank';
  rows.append(...(accounts.length ? accounts.map(bankRow) : [bankRow()]));
  return [el('h3', 'Ngân hàng (ảnh mã QR)'), rows, button('+ Thêm tài khoản', () => rows.append(bankRow()))];
}

async function saveBank(form) {
  const list = await Promise.all([...form.querySelectorAll('[data-list="bank"] .edit-row')].map(async (line) => {
    const file = line.querySelector('[type="file"]').files[0];
    return {
      name: line.querySelector('[name="name"]').value,
      info: line.querySelector('[name="info"]').value,
      qr: file ? await prepare(file) : line.oldQr,
    };
  }));
  accounts = (await api('PUT', { accounts: list }, BANK_URL)).data.accounts;
  renderBank();
}

api('GET', undefined, BANK_URL)
  .then(({ data }) => { accounts = data?.accounts || []; renderBank(); })
  .catch(renderBank);
