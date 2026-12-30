// Trang Lịch: "Sắp tới" là 7 ngày tới, "All time" là cả lịch theo tháng
const CAL_TOKEN = 'shvn-cal-token';
let events = [];
let eventsLoaded = false;

const pad = (n) => String(n).padStart(2, '0');
const dayKey = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
const clock = (date) => `${pad(date.getHours())}:${pad(date.getMinutes())}`;
// Sự kiện cả ngày ghi dạng 2026-12-23, đọc theo giờ máy để không lệch ngày
const toDate = (text) => new Date(text.length === 10 ? `${text}T00:00` : text);
const longDay = (date) => date.toLocaleDateString('vi-VN', { weekday: 'long', day: 'numeric', month: 'numeric', year: 'numeric' });

function timeText(e) {
  const start = toDate(e.start);
  const end = toDate(e.end);
  if (e.allDay) {
    const last = new Date(end.getTime() - 1); // ngày kết thúc của iCal tính dư 1 ngày
    return dayKey(last) > dayKey(start) ? `${longDay(start)} đến ${longDay(last)}` : `${longDay(start)}, cả ngày`;
  }
  return dayKey(start) === dayKey(end)
    ? `${longDay(start)}, ${clock(start)} - ${clock(end)}`
    : `${longDay(start)} ${clock(start)} đến ${longDay(end)} ${clock(end)}`;
}

// Các ngày mà một sự kiện nằm trên đó
function daysOf(e) {
  const day = toDate(e.start);
  day.setHours(0, 0, 0, 0);
  const last = new Date(Math.max(toDate(e.end).getTime() - 1, toDate(e.start).getTime()));
  const list = [];
  while (day <= last && list.length < 370) {
    list.push(dayKey(day));
    day.setDate(day.getDate() + 1);
  }
  return list;
}

// Mô tả của Google có thể là HTML, chỉ lấy chữ
const plain = (html) => new DOMParser().parseFromString(html.replace(/<br\s*\/?>|<\/(p|li|div)>/gi, '\n'), 'text/html').body.textContent.trim();

function showDetail(title, list) {
  const box = $('#cal-detail');
  box.hidden = false;
  box.replaceChildren(el('h2', title), ...(list.length ? list.map((e) => {
    const item = el('article', '', 'event');
    item.append(el('h3', e.title), el('p', timeText(e), 'when'));
    if (e.location) item.append(el('p', `Địa điểm: ${e.location}`));
    item.append(el('p', plain(e.description) || 'Không có mô tả.', 'desc'));
    return item;
  }) : [el('p', 'Không có sự kiện.')]));
  box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

// Sự kiện Google trộn với ngày lễ, xếp theo giờ bắt đầu
const withHolidays = (...years) => [...years.flatMap(holidaysOf), ...events].sort((a, b) => toDate(a.start) - toDate(b.start));

function drawUpcoming() {
  const now = new Date();
  const week = new Date();
  week.setDate(week.getDate() + 7);
  const soon = withHolidays(now.getFullYear(), now.getFullYear() + 1).filter((e) => toDate(e.end) > now && toDate(e.start) < week);
  $('#upcoming-empty').hidden = soon.length > 0;
  $('#upcoming').replaceChildren(...soon.map((e) => {
    const button = el('button');
    button.type = 'button';
    button.append(el('b', e.title), el('span', timeText(e)));
    button.onclick = () => showDetail('Chi tiết', [e]);
    const li = el('li');
    li.append(button);
    return li;
  }));
  const next = soon[0];
  $('#home .tile[href="#calendar"] p').textContent = next ? `Sắp tới: ${next.title}` : 'Tuần này chưa có sự kiện';
}

const shown = new Date();
shown.setDate(1);

function drawMonth() {
  const year = shown.getFullYear();
  const month = shown.getMonth();
  $('#month-name').textContent = `Tháng ${month + 1}/${year}`;

  const byDay = {};
  withHolidays(year).forEach((e) => daysOf(e).forEach((key) => (byDay[key] ||= []).push(e)));

  const cells = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map((d) => el('span', d, 'head'));
  const blanks = (shown.getDay() + 6) % 7; // tuần bắt đầu từ thứ Hai
  for (let i = 0; i < blanks; i++) cells.push(el('span'));
  const today = dayKey(new Date());
  const days = new Date(year, month + 1, 0).getDate();
  for (let d = 1; d <= days; d++) {
    const date = new Date(year, month, d);
    const key = dayKey(date);
    const list = byDay[key] || [];
    const cell = el('button', '', key === today ? 'day today' : 'day');
    cell.type = 'button';
    cell.append(el('b', String(d)), ...list.slice(0, 3).map((e) => el('small', e.title, e.holiday ? 'holiday' : '')));
    if (list.length > 3) cell.append(el('small', `+${list.length - 3} nữa`));
    cell.onclick = () => {
      $$('#month .picked').forEach((c) => c.classList.remove('picked'));
      cell.classList.add('picked');
      showDetail(longDay(date), list);
    };
    cells.push(cell);
  }
  $('#month').replaceChildren(...cells);
}

function moveMonth(step) {
  shown.setMonth(shown.getMonth() + step);
  $('#cal-detail').hidden = true;
  drawMonth();
}
$('#prev').onclick = () => moveMonth(-1);
$('#next').onclick = () => moveMonth(1);

// Chưa có mã xem lịch thì hiện ô mật khẩu
function lock(message) {
  $('#cal-lock').hidden = false;
  $('#cal-body').hidden = true;
  $('#cal-message').textContent = message || '';
}

async function loadCalendar() {
  const token = localStorage.getItem(CAL_TOKEN);
  if (!token) return lock();
  $('#cal-lock').hidden = true;
  $('#cal-body').hidden = false;
  $('#cal-status').textContent = events.length ? '' : 'Đang tải lịch…';
  try {
    const response = await fetch('/api/calendar', { headers: { 'x-cal-token': token } });
    const data = await response.json().catch(() => ({}));
    if (response.status === 401) { localStorage.removeItem(CAL_TOKEN); return lock(); }
    if (!response.ok) throw new Error(data.error || 'Không tải được lịch.');
    events = data.events;
    eventsLoaded = true;
    $('#cal-status').textContent = '';
    drawUpcoming();
    drawMonth();
    window.drawToday?.();
  } catch (error) {
    $('#cal-status').textContent = error.message;
  }
}

// Đổi mật khẩu lấy mã xem, nhớ trên máy này
async function unlock(password) {
  const response = await fetch('/api/calendar', { method: 'POST', headers: { 'x-password': encodeURIComponent(password) } });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Không mở được.');
  localStorage.setItem(CAL_TOKEN, data.token);
}

$('#cal-lock').onsubmit = async (event) => {
  event.preventDefault();
  try {
    await unlock($('#cal-password').value);
    $('#cal-password').value = '';
    loadCalendar();
  } catch (error) {
    lock(error.message);
  }
};

addEventListener('hashchange', () => { if (location.hash === '#calendar') loadCalendar(); });
drawMonth();
loadCalendar();
