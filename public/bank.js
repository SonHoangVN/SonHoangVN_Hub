// Trang Ngân hàng: mỗi tài khoản là một nút, bấm mới hiện đúng mã QR đó
const BANK_URL = '/api/portfolio?part=bank';
let accounts = [];
const popup = document.querySelector('#b-popup');

function openQr(account) {
  document.querySelector('#b-qr').src = account.qr;
  document.querySelector('#b-name').textContent = account.name;
  document.querySelector('#b-info').textContent = account.info;
  popup.showModal();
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

function bankEditor(show) {
  document.querySelector('#b-editor').hidden = !show;
  document.querySelector('#b-view').hidden = show;
  document.querySelector('#b-edit').hidden = show;
  if (!show) document.querySelector('#b-editor').replaceChildren();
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

function bankForm(needPassword) {
  const form = el('form', '', 'card editor');
  const secret = input('password', 'Mật khẩu', '');
  secret.type = 'password';
  secret.hidden = !needPassword;
  const rows = el('div');
  rows.dataset.list = 'bank';
  rows.append(...(accounts.length ? accounts.map(bankRow) : [bankRow()]));
  const message = el('p', '', 'message');
  const save = el('button', 'Lưu', 'btn');
  const actions = el('div', '', 'shortcuts');
  actions.append(save, button('Hủy', () => bankEditor(false)));
  form.append(el('h2', 'Sửa Ngân hàng'), secret, rows, button('+ Thêm tài khoản', () => rows.append(bankRow())), actions, message);

  form.onsubmit = async (event) => {
    event.preventDefault();
    if (needPassword) password = secret.value;
    save.disabled = true;
    message.textContent = 'Đang lưu...';
    try {
      const list = await Promise.all([...rows.children].map(async (line) => {
        const file = line.querySelector('[type="file"]').files[0];
        return {
          name: line.querySelector('[name="name"]').value,
          info: line.querySelector('[name="info"]').value,
          qr: file ? await shrink(file) : line.oldQr,
        };
      }));
      accounts = (await api('PUT', { accounts: list }, BANK_URL)).data.accounts;
      renderBank();
      bankEditor(false);
    } catch (error) {
      if (error.message === 'Sai mật khẩu.') { password = ''; needPassword = true; secret.hidden = false; }
      message.textContent = error.message;
      save.disabled = false;
    }
  };
  document.querySelector('#b-editor').replaceChildren(form);
}

document.querySelector('#b-edit').onclick = () => { bankEditor(true); bankForm(!password); };

api('GET', undefined, BANK_URL)
  .then(({ data }) => { accounts = data?.accounts || []; renderBank(); })
  .catch(renderBank);
