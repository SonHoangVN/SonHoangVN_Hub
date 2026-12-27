// Trang Note: ghi việc cần làm, đồng bộ giữa các máy
let notes = [];
let notesLoaded = false;

function lockNote(message) {
  $('#note-lock').hidden = false;
  $('#note-body').hidden = true;
  $('#note-message').textContent = message || '';
}

// Gọi /api/note; câu trả lời luôn là danh sách mới nhất. Lỗi thì báo và trả về false
async function callNote(method, body, query = '') {
  const token = localStorage.getItem(CAL_TOKEN);
  if (!token) { lockNote(); return false; }
  try {
    const headers = { 'x-cal-token': token };
    if (body) headers['Content-Type'] = 'application/json';
    const response = await fetch(`/api/note${query}`, { method, headers, body: body && JSON.stringify(body) });
    const data = await response.json().catch(() => ({}));
    if (response.status === 401) { localStorage.removeItem(CAL_TOKEN); lockNote(); return false; }
    if (!response.ok) throw new Error(data.error || 'Không gọi được máy chủ.');
    notes = data.notes;
    notesLoaded = true;
    $('#note-status').textContent = '';
    drawNotes();
    return true;
  } catch (error) {
    $('#note-status').textContent = error.message;
    drawNotes(); // trả ô đánh dấu về đúng như đang lưu
    return false;
  }
}

function noteItem(note) {
  const check = el('input');
  check.type = 'checkbox';
  check.checked = note.done;
  check.onchange = () => callNote('PUT', { ...note, done: check.checked });
  const label = el('label');
  label.append(check, el('span', note.text));
  const remove = el('button', 'Xóa', 'remove');
  remove.type = 'button';
  remove.onclick = () => {
    const ask = $('#note-ask');
    ask.returnValue = '';
    ask.onclose = () => { if (ask.returnValue === 'yes') callNote('DELETE', undefined, `?id=${encodeURIComponent(note.id)}`); };
    ask.showModal();
  };
  const li = el('li', '', note.done ? 'done' : '');
  li.append(label, remove);
  return li;
}

function drawNotes() {
  const todo = notes.filter((n) => !n.done);
  $('#note-empty').hidden = !notesLoaded || notes.length > 0;
  // việc chưa xong ở trên, việc đã xong xuống cuối
  $('#note-list').replaceChildren(...[...todo, ...notes.filter((n) => n.done)].map(noteItem));
  if (notesLoaded) $('#home .tile[href="#note"] p').textContent = todo.length ? `Còn ${todo.length} việc cần làm` : 'Không còn việc nào';
}

function loadNotes() {
  if (!localStorage.getItem(CAL_TOKEN)) return lockNote();
  $('#note-lock').hidden = true;
  $('#note-body').hidden = false;
  if (!notesLoaded) $('#note-status').textContent = 'Đang tải ghi chú…';
  callNote('GET');
}

$('#note-form').onsubmit = async (event) => {
  event.preventDefault();
  const field = $('#note-input');
  const text = field.value.trim();
  if (!text) return;
  const add = $('#note-form button');
  add.disabled = true;
  // lưu được mới xóa ô nhập, mất mạng thì chữ vẫn còn đó
  if (await callNote('PUT', { id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, text, done: false, created: Date.now() })) field.value = '';
  add.disabled = false;
};

$('#note-lock').onsubmit = async (event) => {
  event.preventDefault();
  try {
    await unlock($('#note-password').value);
    $('#note-password').value = '';
    loadNotes();
  } catch (error) {
    lockNote(error.message);
  }
};

addEventListener('hashchange', () => { if (['', '#home', '#note'].includes(location.hash)) loadNotes(); });
loadNotes();
