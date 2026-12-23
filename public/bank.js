// Trang Ngân hàng: mỗi tài khoản là một nút, bấm mới hiện đúng mã QR đó
const BANK_URL = '/api/portfolio?part=bank';
let accounts = [];
const popup = document.querySelector('#b-popup');

let opening = 0; // bấm liên tiếp thì chỉ lần bấm cuối được hiện

async function openQr(account) {
  const turn = ++opening;
  const frame = document.querySelector('#b-frame');
  const image = document.querySelector('#b-qr');
  frame.classList.remove('open'); // đóng cửa cuốn
  image.removeAttribute('src');
  document.querySelector('#b-name').textContent = account.name;
  document.querySelector('#b-info').textContent = account.info;
  document.querySelector('#b-note').textContent = '';
  popup.showModal();

  const original = new Image();
  original.src = account.qr;
  await original.decode();
  const cropped = cropQr(original);
  if (turn !== opening) return;
  image.src = cropped || account.qr;
  await image.decode();
  if (!cropped) document.querySelector('#b-note').textContent = 'Không tự cắt được, đang hiện ảnh gốc.';
  setTimeout(() => { if (turn === opening && popup.open) frame.classList.add('open'); }, 250); // kéo cửa lên
}
document.querySelector('#b-close').onclick = () => popup.close();
popup.onclick = (event) => { if (event.target === popup) popup.close(); }; // bấm ra ngoài để đóng
addEventListener('hashchange', () => popup.close());

function renderBank() {
  document.querySelector('#b-empty').hidden = accounts.length > 0;
  document.querySelector('#b-list').replaceChildren(...accounts.map((account) => {
    const open = el('button', '', 'card tile');
    open.type = 'button';
    open.append(el('b', account.name || 'Tài khoản'), el('span', account.qr ? 'Bấm để mở mã QR' : 'Chưa có ảnh QR'));
    open.disabled = !account.qr;
    open.onclick = () => openQr(account);
    return open;
  }));
}

// Ảnh mới: cắt lấy mã QR, không cắt được thì thu nhỏ cả ảnh
async function prepare(file) {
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
