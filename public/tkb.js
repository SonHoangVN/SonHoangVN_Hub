// Trang Thời khóa biểu: máy tính xem cả tuần, điện thoại xem từng ngày
let timetable = null; // { className, lessons }
let pickedDay = '';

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

function drawTimetable() {
  const has = Boolean(timetable?.lessons);
  $('#tkb-view').hidden = !has;
  $('#tkb-change').hidden = !has;
  $('#tkb-form').hidden = has;
  if (!has) return;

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
  if (!timetable) $('#tkb-status').textContent = 'Đang tải thời khóa biểu…';
  try {
    const response = await fetch('/api/timetable', { headers: { 'x-cal-token': token } });
    const data = await response.json().catch(() => ({}));
    if (response.status === 401) { localStorage.removeItem(CAL_TOKEN); return lockTimetable(); }
    if (!response.ok) throw new Error(data.error || 'Không tải được thời khóa biểu.');
    timetable = data;
    $('#tkb-status').textContent = '';
    drawTimetable();
  } catch (error) {
    $('#tkb-status').textContent = error.message;
    $('#tkb-form').hidden = false; // cho dán link khác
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

$('#tkb-change').onclick = () => { $('#tkb-form').hidden = !$('#tkb-form').hidden; };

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
    timetable = data;
    $('#tkb-admin').value = '';
    $('#tkb-status').textContent = '';
    drawTimetable();
  } catch (error) {
    $('#tkb-status').textContent = error.message;
  }
};

addEventListener('hashchange', () => { if (location.hash === '#tkb') { pickedDay = ''; loadTimetable(); } });
loadTimetable();
