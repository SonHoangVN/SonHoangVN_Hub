// Trang Thời khóa biểu: máy tính xem cả tuần, điện thoại xem từng ngày
let timetable = null; // { className, lessons }
let pickedDay = '';
const TKB_SAVE = 'shvn-tkb'; // bản lưu trên máy để mất mạng vẫn xem được

function keepTimetable(data) {
  timetable = data;
  localStorage.setItem(TKB_SAVE, JSON.stringify({ ...data, savedAt: new Date().toISOString() }));
}

const weekday = () => (new Date().getDay() ? `Thứ ${new Date().getDay() + 1}` : 'Chủ nhật');
const subjectName = (s) => (s === 'CHAOCO' ? 'Chào cờ' : s.replace(/_/g, ' · '));

// "7g00 - 7g45" thành số phút trong ngày [420, 465]
const minutes = (time) => [...time.matchAll(/(\d{1,2})\s*[g:h]\s*(\d{2})/g)].map((m) => Number(m[1]) * 60 + Number(m[2]));
const isAfternoon = (lesson) => minutes(lesson.time)[0] >= 12 * 60;

// Tiết đang học, hoặc tiết sắp tới trong hôm nay
function nextLesson() {
  const now = new Date().getHours() * 60 + new Date().getMinutes();
  return timetable.lessons.find((l) => l.day === weekday() && minutes(l.time)[1] >= now);
}

function lessonBox(lesson, next) {
  const box = el('div', '', lesson === next ? 'lesson next' : 'lesson');
  box.append(el('b', subjectName(lesson.subject)), el('small', `Tiết ${lesson.period} · ${lesson.time}`));
  return box;
}

// "TOÁN_Thầy A" thì môn là TOÁN, phần sau là giáo viên
const subjectOnly = (s) => s.split('_')[0].trim().toUpperCase();
// Bảng của trường ghi một môn nhiều kiểu (Vật lý, vạt lí, LÝ...), bỏ dấu và coi y như i để gộp lại
const bare = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase()
  .replace(/Đ/g, 'D').replace(/Y/g, 'I').replace(/[^A-Z0-9]/g, '');
// Tên chung, kèm các cách viết tắt (đã bỏ dấu)
const SAME_SUBJECT = {
  'Toán': 'TOAN TOANHOC', 'Ngữ văn': 'VAN NGUVAN', 'Tiếng Anh': 'ANH TIENGANH ANHVAN', 'Vật lí': 'LI VATLI',
  'Hóa học': 'HOA HOAHOC', 'Sinh học': 'SINH SINHHOC', 'Lịch sử': 'SU LICHSU', 'Địa lí': 'DIA DIALI',
  'Tin học': 'TIN TINHOC', 'Công nghệ': 'CN CONGNGHE', 'Thể dục': 'TD THEDUC GDTC', 'Quốc phòng': 'QP GDQP QPAN GDQPAN QUOCPHONG',
  'Kinh tế và pháp luật': 'KTPL GDKTPL GDKTVAPL', 'Trải nghiệm, hướng nghiệp': 'HDTN TNHN HDTNHN', 'Sinh hoạt lớp': 'SHL SINHHOAT SINHHOATLOP',
};
const ALIAS = Object.fromEntries(Object.entries(SAME_SUBJECT).flatMap(([name, list]) => list.split(' ').map((key) => [key, name])));
const subjectKey = (s) => ALIAS[bare(subjectOnly(s))] || bare(subjectOnly(s));

// Mỗi môn một tên: tên chung nếu biết, không thì cách viết gặp nhiều nhất
function subjectNames(lessons) {
  const seen = new Map();
  for (const l of lessons) {
    const key = subjectKey(l.subject);
    const spellings = seen.get(key) || new Map();
    const text = subjectOnly(l.subject);
    seen.set(key, spellings.set(text, (spellings.get(text) || 0) + 1));
  }
  return new Map([...seen].map(([key, spellings]) =>
    [key, SAME_SUBJECT[key] ? key : subjectName([...spellings].sort((a, b) => b[1] - a[1])[0][0])]));
}
const teacherOf = (s) => s.split('_').slice(1).join(' · ');
const gradeOf = (name) => name.match(/^\d+/)?.[0] || '';
let tkbMode = 'class'; // 'class' (theo lớp) hoặc 'subject' (theo môn)
let pickedGrade = '';
let pickedSubject = '';

function fillSelect(select, values, picked, label = (v) => v) {
  select.replaceChildren(...values.map((v) => new Option(label(v), v, false, v === picked)));
}

// Một môn được học ở đâu trong cả khối: theo thứ, rồi theo tiết
function drawSubject() {
  const block = timetable.block || [];
  const grades = [...new Set(block.map((c) => gradeOf(c.className)))].sort();
  if (!grades.includes(pickedGrade)) {
    const own = gradeOf(timetable.className);
    pickedGrade = grades.includes(own) ? own : grades[0];
  }
  const rows = block.filter((c) => gradeOf(c.className) === pickedGrade)
    .flatMap((c) => c.lessons.map((l) => ({ ...l, className: c.className })));
  const names = subjectNames(rows);
  const subjects = [...names.keys()].sort((a, b) => names.get(a).localeCompare(names.get(b), 'vi'));
  if (!subjects.includes(pickedSubject)) pickedSubject = subjects[0];
  fillSelect($('#tkb-grade'), grades, pickedGrade);
  fillSelect($('#tkb-subject'), subjects, pickedSubject, (key) => names.get(key));

  const found = rows.filter((l) => subjectKey(l.subject) === pickedSubject);
  const classes = new Set(found.map((l) => l.className));
  $('#tkb-subject-note').textContent = found.length
    ? `${classes.size} lớp học môn này, tổng ${found.length} tiết một tuần.`
    : 'Chưa có dữ liệu cả khối, cần có mạng để tải lại.';

  const days = [...new Set(rows.map((l) => l.day))].filter((day) => found.some((l) => l.day === day));
  $('#tkb-subject-week').replaceChildren(...days.map((day) => {
    const column = el('div', '', `tkb-day${day === weekday() ? ' today' : ''}`);
    column.append(el('h3', day));
    const slots = new Map(); // gom các lớp học cùng tiết
    const start = (l) => minutes(l.time)[0] || 0;
    for (const l of found.filter((x) => x.day === day).sort((a, b) => start(a) - start(b))) {
      const slot = `Tiết ${l.period} · ${l.time}`;
      slots.set(slot, [...(slots.get(slot) || []), l]);
    }
    let part = '';
    for (const [slot, lessons] of slots) {
      const label = isAfternoon(lessons[0]) ? 'Chiều' : 'Sáng';
      if (label !== part) column.append(el('p', (part = label), 'part'));
      const box = el('div', '', 'lesson');
      box.append(el('small', slot), ...lessons.map((l) => el('b', [l.className, teacherOf(l.subject)].filter(Boolean).join(' · '))));
      column.append(box);
    }
    return column;
  }));
}

function drawTimetable() {
  const has = Boolean(timetable?.lessons);
  $('#tkb-view').hidden = !has;
  $('#tkb-change').hidden = !has;
  $('#tkb-delete').hidden = !has;
  $('#tkb-form').hidden = has;
  window.drawToday?.();
  if (!has) return;

  $$('#tkb-mode button').forEach((b) => b.classList.toggle('active', b.dataset.mode === tkbMode));
  $('#tkb-by-class').hidden = tkbMode !== 'class';
  $('#tkb-by-subject').hidden = tkbMode !== 'subject';
  if (tkbMode === 'subject') drawSubject();

  const next = nextLesson();
  const days = [...new Set(timetable.lessons.map((l) => l.day))];
  if (!days.includes(pickedDay)) pickedDay = days.includes(weekday()) ? weekday() : days[0];
  const summary = next ? `${subjectName(next.subject)}, ${next.time}` : 'Hôm nay hết tiết';
  $('#tkb-next').textContent = `Lớp ${timetable.className.toUpperCase()} · ${next ? 'Tiếp theo: ' : ''}${summary}`;
  $('#home .tile[href="#tkb"] p').textContent = summary;

  $('#tkb-days').replaceChildren(...days.map((day) => {
    const tab = el('button', day, day === pickedDay ? 'active' : '');
    tab.type = 'button';
    tab.onclick = () => { pickedDay = day; drawTimetable(); };
    return tab;
  }));

  $('#tkb-week').replaceChildren(...days.map((day) => {
    const column = el('div', '', `tkb-day${day === weekday() ? ' today' : ''}${day === pickedDay ? ' picked' : ''}`);
    column.append(el('h3', day));
    const list = timetable.lessons.filter((l) => l.day === day);
    for (const [label, part] of [['Sáng', list.filter((l) => !isAfternoon(l))], ['Chiều', list.filter(isAfternoon)]]) {
      if (part.length) column.append(el('p', label, 'part'), ...part.map((l) => lessonBox(l, next)));
    }
    return column;
  }));
}

function lockTimetable(message) {
  $('#tkb-lock').hidden = false;
  $('#tkb-body').hidden = true;
  $('#tkb-message').textContent = message || '';
}

async function loadTimetable() {
  const token = localStorage.getItem(CAL_TOKEN);
  if (!token) return lockTimetable();
  $('#tkb-lock').hidden = true;
  $('#tkb-body').hidden = false;
  // hiện ngay bản đã lưu, rồi mới hỏi mạng xem có gì mới
  timetable ||= JSON.parse(localStorage.getItem(TKB_SAVE) || 'null');
  if (timetable) drawTimetable();
  else $('#tkb-status').textContent = 'Đang tải thời khóa biểu…';
  try {
    const response = await fetch('/api/timetable', { headers: { 'x-cal-token': token } });
    const data = await response.json().catch(() => ({}));
    if (response.status === 401) {
      localStorage.removeItem(CAL_TOKEN);
      localStorage.removeItem(TKB_SAVE);
      timetable = null;
      return lockTimetable();
    }
    if (!response.ok) throw new Error(data.error || 'Không tải được thời khóa biểu.');
    keepTimetable(data);
    $('#tkb-status').textContent = '';
    drawTimetable();
  } catch (error) {
    if (timetable?.savedAt || timetable?.lessons) {
      const when = timetable.savedAt ? ` lúc ${new Date(timetable.savedAt).toLocaleString('vi-VN')}` : '';
      $('#tkb-status').textContent = `Không tải được bản mới, đang xem bản đã lưu${when}.`;
    } else {
      $('#tkb-status').textContent = error.message;
      $('#tkb-form').hidden = false; // cho dán link khác
    }
  }
}

$('#tkb-lock').onsubmit = async (event) => {
  event.preventDefault();
  try {
    await unlock($('#tkb-password').value);
    $('#tkb-password').value = '';
    loadTimetable();
  } catch (error) {
    lockTimetable(error.message);
  }
};

// Mở khung đổi thì điền sẵn link và lớp đang dùng
$('#tkb-change').onclick = () => {
  const form = $('#tkb-form');
  form.hidden = !form.hidden;
  if (form.hidden) return;
  $('#tkb-link').value = timetable?.link || '';
  $('#tkb-class').value = timetable?.className || '';
};

$$('#tkb-mode button').forEach((button) => {
  button.onclick = () => { tkbMode = button.dataset.mode; drawTimetable(); };
});
$('#tkb-grade').onchange = () => { pickedGrade = $('#tkb-grade').value; drawSubject(); };
$('#tkb-subject').onchange = () => { pickedSubject = $('#tkb-subject').value; drawSubject(); };

$('#tkb-form').onsubmit = async (event) => {
  event.preventDefault();
  $('#tkb-status').textContent = 'Đang đọc bảng tính…';
  try {
    const response = await fetch('/api/timetable', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'x-password': encodeURIComponent($('#tkb-admin').value) },
      body: JSON.stringify({ link: $('#tkb-link').value.trim(), className: $('#tkb-class').value.trim() }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'Không lưu được.');
    keepTimetable(data);
    $('#tkb-admin').value = '';
    $('#tkb-status').textContent = '';
    drawTimetable();
  } catch (error) {
    $('#tkb-status').textContent = error.message;
  }
};

$('#tkb-delete').onclick = () => {
  $('#tkb-ask').returnValue = ''; // bấm Esc thì coi như Hủy
  $('#tkb-ask').showModal();
};

$('#tkb-ask').onclose = async () => {
  if ($('#tkb-ask').returnValue !== 'yes') return;
  $('#tkb-status').textContent = 'Đang xóa…';
  try {
    const response = await fetch('/api/timetable', {
      method: 'DELETE',
      headers: { 'x-cal-token': localStorage.getItem(CAL_TOKEN) },
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'Không xóa được.');
    keepTimetable(data);
    $('#tkb-form').reset();
    $('#tkb-status').textContent = 'Đã xóa thời khóa biểu.';
    $('#home .tile[href="#tkb"] p').textContent = 'Lịch học trong tuần';
    drawTimetable();
  } catch (error) {
    $('#tkb-status').textContent = error.message;
  }
};

addEventListener('hashchange', () => { if (location.hash === '#tkb') { pickedDay = ''; loadTimetable(); } });
loadTimetable();
