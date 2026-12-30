// Ô "Hôm nay" ở trang chủ: gom tiết tiếp theo, lịch trong ngày và thư chưa đọc

function todayRow(label, text, link) {
  const row = el('a', '', 'today-row');
  row.href = link;
  row.append(el('small', label), el('span', text));
  return row;
}

function drawToday() {
  const list = $('#today-list');
  if (!localStorage.getItem(CAL_TOKEN)) {
    return list.replaceChildren(todayRow('Đang khóa', 'Bấm để nhập mật khẩu một lần', '#calendar'));
  }

  let lesson = 'Đang tải…';
  if (timetable) {
    const next = timetable.lessons && nextLesson();
    if (!timetable.lessons) lesson = 'Chưa có thời khóa biểu';
    else lesson = next ? `${subjectName(next.subject)} · ${next.time}` : 'Hôm nay không còn tiết';
  }

  let plan = 'Đang tải…';
  if (eventsLoaded) {
    const now = new Date();
    const left = withHolidays(now.getFullYear()).filter((e) => daysOf(e).includes(dayKey(now)) && toDate(e.end) > now);
    const names = left.slice(0, 3).map((e) => (e.allDay ? e.title : `${clock(toDate(e.start))} ${e.title}`));
    plan = names.join('; ') + (left.length > 3 ? ` (+${left.length - 3} nữa)` : '') || 'Không còn sự kiện';
  }

  let letters = 'Đang tải…';
  if (boxes.length) {
    const unread = boxes.flatMap((box) => box.mails).filter((m) => m.unread).length;
    letters = unread ? `${unread} thư chưa đọc` : 'Không có thư mới';
    if (boxes.every((box) => box.error)) letters = 'Không đọc được hộp thư';
  }

  list.replaceChildren(todayRow('Tiết tiếp theo', lesson, '#tkb'), todayRow('Lịch hôm nay', plan, '#calendar'), todayRow('Gmail', letters, '#mail'));
}

// Quay về trang chủ hoặc mở lại app thì tính lại, vì giờ đã khác
function refreshToday() {
  if (location.hash.length > 1 && location.hash !== '#home') return;
  if (!eventsLoaded) loadCalendar();
  if (!timetable) loadTimetable();
  if (!boxes.length) loadMail();
  drawToday();
}
addEventListener('hashchange', refreshToday);
document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshToday(); });
drawToday();
