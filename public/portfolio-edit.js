// Form sửa Portfolio
const box = document.querySelector('#p-editor');
const view = document.querySelector('#p-view');
let password = ''; // chỉ giữ trong lúc trang đang mở

async function api(method, body, url = '/api/portfolio') {
  const headers = { 'x-password': encodeURIComponent(password) };
  if (body) headers['Content-Type'] = 'application/json';
  const response = await fetch(url, { method, headers, body: body && JSON.stringify(body) });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || `Lỗi ${response.status}`);
  return result;
}

// Các danh sách trong form: [khóa, tiêu đề, [[trường, gợi ý]]]
const LISTS = [
  ['details', 'Thông tin chi tiết', [['label', 'Mục (Trường, Sở thích...)'], ['text', 'Nội dung']]],
  ['contacts', 'Liên hệ', [['label', 'Loại (GitHub, Email...)'], ['text', 'Chữ hiển thị'], ['link', 'Link (https:// hoặc mailto:)']]],
  ['skills', 'Kỹ năng', [['group', 'Nhóm'], ['items', 'Các kỹ năng, cách nhau dấu phẩy']]],
  ['achievements', 'Thành tích', [['name', 'Tên thành tích'], ['note', 'Mô tả']]],
  ['projects', 'Dự án', [['name', 'Tên'], ['note', 'Mô tả'], ['link', 'Link']]],
];

function input(key, hint, value, multiline) {
  const field = document.createElement(multiline ? 'textarea' : 'input');
  field.name = key;
  field.placeholder = hint;
  field.setAttribute('aria-label', hint);
  field.value = value;
  return field;
}
function button(label, onclick, className = 'btn') {
  const b = el('button', label, className);
  b.type = 'button';
  b.onclick = onclick;
  return b;
}
function row(fields, item = {}) {
  const line = el('div', '', 'edit-row');
  line.append(...fields.map(([key, hint]) => input(key, hint, [].concat(item[key] ?? '').join(', '))));
  line.append(button('Xóa', () => line.remove(), 'remove'));
  return line;
}

function closeEditor() {
  box.hidden = true;
  view.hidden = false;
  box.replaceChildren();
  document.querySelector('#p-edit').hidden = false;
}

function showForm() {
  const form = el('form', '', 'card editor');
  const message = el('p', '', 'message');
  form.append(el('h2', 'Sửa Portfolio'),
    input('name', 'Họ và tên', PORTFOLIO.name),
    input('title', 'Chức danh', PORTFOLIO.title),
    input('about', 'Giới thiệu', PORTFOLIO.about, true));
  for (const [key, title, fields] of LISTS) {
    const rows = el('div');
    rows.dataset.list = key;
    rows.append(...PORTFOLIO[key].map((item) => row(fields, item)));
    form.append(el('h3', title), rows, button('+ Thêm', () => rows.append(row(fields))));
  }
  form.append(...bankFields());
  const save = el('button', 'Lưu', 'btn');
  const actions = el('div', '', 'shortcuts');
  actions.append(save, button('Hủy', closeEditor));
  form.append(actions, message);

  form.onsubmit = async (event) => {
    event.preventDefault();
    const data = Object.fromEntries(['name', 'title', 'about'].map((key) => [key, form.querySelector(`:scope > [name="${key}"]`).value]));
    for (const [key] of LISTS) {
      data[key] = [...form.querySelectorAll(`[data-list="${key}"] .edit-row`)]
        .map((line) => Object.fromEntries([...line.querySelectorAll('input')].map((i) => [i.name, i.value.trim()])))
        .filter((item) => Object.values(item).some(Boolean));
    }
    data.skills = data.skills.map((s) => ({ group: s.group, items: s.items.split(',').map((i) => i.trim()).filter(Boolean) }));
    save.disabled = true;
    message.textContent = 'Đang lưu...';
    try {
      await saveBank(form);
      usePortfolio((await api('PUT', data)).data);
      closeEditor();
    } catch (error) {
      message.textContent = error.message;
      save.disabled = false;
    }
  };
  box.replaceChildren(form);
}

function askPassword() {
  const form = el('form', '', 'card editor');
  const field = input('password', 'Mật khẩu', '');
  field.type = 'password';
  field.autocomplete = 'current-password';
  const message = el('p', '', 'message');
  const actions = el('div', '', 'shortcuts');
  actions.append(el('button', 'Vào sửa', 'btn'), button('Hủy', closeEditor));
  form.append(el('h2', 'Nhập mật khẩu'), field, actions, message);
  form.onsubmit = async (event) => {
    event.preventDefault();
    password = field.value;
    message.textContent = 'Đang kiểm tra...';
    try {
      await api('POST');
      const { data } = await api('GET');
      usePortfolio(data);
      accounts = (await api('GET', undefined, BANK_URL)).data?.accounts || [];
      renderBank();
      showForm();
    } catch (error) {
      password = '';
      message.textContent = error.message;
    }
  };
  box.replaceChildren(form);
  field.focus();
}

document.querySelector('#p-edit').onclick = () => {
  view.hidden = true;
  document.querySelector('#p-edit').hidden = true;
  box.hidden = false;
  if (password) showForm();
  else askPassword();
};

// Mở web: lấy bản đã lưu. Chưa có thì dùng nội dung mẫu trong portfolio-data.js
api('GET')
  .then(({ data }) => usePortfolio(data))
  .catch(() => {});
