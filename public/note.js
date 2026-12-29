// Trang Note: ghi việc cần làm, đồng bộ giữa các máy
let notes = [];
let notesLoaded = false;
let picking = false; // đang ở chế độ chọn nhiều
const picked = new Set();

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

// Hỏi lại trước khi xóa, một hay nhiều việc đều qua đây
function removeNotes(ids, question, after) {
  const ask = $('#note-ask');
  $('#note-ask-text').textContent = question;
  ask.returnValue = '';
  ask.onclose = async () => {
    if (ask.returnValue !== 'yes') return;
    if (await callNote('DELETE', undefined, `?id=${encodeURIComponent(ids.join(','))}`)) after?.();
  };
  ask.showModal();
}

function drawTools() {
  $('#note-tools').hidden = !notes.length;
  $('#note-pick').hidden = picking;
  $('#note-bulk').hidden = !picking;
  $('#note-count').textContent = picking ? `Đã chọn ${picked.size} việc` : '';
  $('#note-all').textContent = picked.size === notes.length ? 'Bỏ chọn hết' : 'Chọn tất cả';
  $$('#note-done, #note-undone, #note-remove').forEach((button) => { button.disabled = !picked.size; });
}

function setPicking(on) {
  picking = on;
  picked.clear();
  drawNotes();
}

function noteItem(note) {
  const check = el('input');
  check.type = 'checkbox';
  check.checked = picking ? picked.has(note.id) : note.done;
  check.onchange = () => {
    if (!picking) return callNote('PUT', { ...note, done: check.checked });
    if (check.checked) picked.add(note.id);
    else picked.delete(note.id);
    drawTools();
  };
  const label = el('label');
  label.append(check, el('span', note.text));
  const remove = el('button', 'Xóa', 'remove');
  remove.type = 'button';
  remove.onclick = () => removeNotes([note.id], 'Bạn có chắc chắn muốn xóa ghi chú này không?');
  const li = el('li', '', note.done ? 'done' : '');
  li.append(label, ...(picking ? [] : [remove]));
  return li;
}

function drawNotes() {
  const todo = notes.filter((n) => !n.done);
  // việc đã bị xóa ở máy khác thì bỏ khỏi danh sách đang chọn
  picked.forEach((id) => { if (!notes.some((n) => n.id === id)) picked.delete(id); });
  if (!notes.length) picking = false;
  drawTools();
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

$('#note-pick').onclick = () => setPicking(true);
$('#note-stop').onclick = () => setPicking(false);
$('#note-all').onclick = () => {
  const all = picked.size < notes.length;
  picked.clear();
  if (all) notes.forEach((n) => picked.add(n.id));
  drawNotes();
};
// lưu được mới thoát chế độ chọn, lỗi thì vẫn giữ để bấm lại
async function markPicked(done) {
  if (await callNote('PUT', { ids: [...picked], done })) setPicking(false);
}
$('#note-done').onclick = () => markPicked(true);
$('#note-undone').onclick = () => markPicked(false);
$('#note-remove').onclick = () => removeNotes([...picked], `Bạn có chắc chắn muốn xóa ${picked.size} ghi chú đã chọn không?`, () => setPicking(false));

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
