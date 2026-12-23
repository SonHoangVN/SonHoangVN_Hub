// Trang Ngân hàng: hiện mã QR và form tải ảnh lên
const BANK_URL = '/api/portfolio?part=bank';
let bank = { name: '', info: '', qr: '' };

function renderBank() {
  const image = document.querySelector('#b-qr');
  image.hidden = !bank.qr;
  if (bank.qr) image.src = bank.qr;
  document.querySelector('#b-empty').hidden = Boolean(bank.qr);
  document.querySelector('#b-name').textContent = bank.name;
  document.querySelector('#b-info').textContent = bank.info;
}

// Thu nhỏ ảnh trước khi gửi (cạnh dài nhất 1200 điểm ảnh)
async function shrink(file) {
  const picture = await createImageBitmap(file);
  const scale = Math.min(1, 1200 / Math.max(picture.width, picture.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(picture.width * scale);
  canvas.height = Math.round(picture.height * scale);
  const draw = canvas.getContext('2d');
  draw.fillStyle = '#fff'; // ảnh trong suốt thì lót nền trắng để còn quét được
  draw.fillRect(0, 0, canvas.width, canvas.height);
  draw.drawImage(picture, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.92);
}

function bankEditor(show) {
  document.querySelector('#b-editor').hidden = !show;
  document.querySelector('#b-view').hidden = show;
  document.querySelector('#b-edit').hidden = show;
  if (!show) document.querySelector('#b-editor').replaceChildren();
}

function bankForm(needPassword) {
  const form = el('form', '', 'card editor');
  const secret = input('password', 'Mật khẩu', '');
  secret.type = 'password';
  secret.hidden = !needPassword;
  const name = input('name', 'Ngân hàng (ví dụ: Vietcombank)', bank.name);
  const info = input('info', 'Chủ tài khoản, số tài khoản (không bắt buộc)', bank.info, true);
  const file = input('qr', 'Chọn ảnh mã QR', '');
  file.type = 'file';
  file.accept = 'image/*';
  const message = el('p', '', 'message');
  const save = el('button', 'Lưu', 'btn');
  const actions = el('div', '', 'shortcuts');
  actions.append(save, button('Hủy', () => bankEditor(false)));
  form.append(el('h2', 'Sửa Ngân hàng'), secret, name, info, el('h3', 'Ảnh mã QR'), file, actions, message);

  form.onsubmit = async (event) => {
    event.preventDefault();
    if (needPassword) password = secret.value;
    save.disabled = true;
    message.textContent = 'Đang lưu...';
    try {
      const qr = file.files[0] ? await shrink(file.files[0]) : bank.qr;
      bank = (await api('PUT', { name: name.value, info: info.value, qr }, BANK_URL)).data;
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
  .then(({ data }) => { if (data) bank = data; renderBank(); })
  .catch(renderBank);
