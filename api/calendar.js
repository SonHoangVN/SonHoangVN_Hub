// Đọc Google Calendar qua "địa chỉ bí mật iCal" (biến GCAL_ICS_URL trên Vercel), chỉ đọc
// POST: nhập mật khẩu Hub một lần để lấy mã xem lịch. GET: trả về sự kiện (cần mã đó)
const crypto = require('crypto');
const ICAL = require('ical.js');
const { allowed } = require('./_auth');

// Mã xem lịch: tạo từ mật khẩu, chỉ mở được lịch (không sửa được gì)
const viewToken = () => crypto.createHmac('sha256', String(process.env.ADMIN_PASSWORD)).update('calendar').digest('hex');
const sameToken = (given) => /^[0-9a-f]{64}$/.test(given) && crypto.timingSafeEqual(Buffer.from(given), Buffer.from(viewToken()));

const DAY = /^\d{4}-\d{2}-\d{2}/;
const when = (time) => (time.isDate ? time.toString().match(DAY)[0] : time.toJSDate().toISOString());

function read(ics, until) {
  const calendar = new ICAL.Component(ICAL.parse(ics));
  calendar.getAllSubcomponents('vtimezone').forEach((zone) => ICAL.TimezoneService.register(zone));

  const all = calendar.getAllSubcomponents('vevent').map((part) => new ICAL.Event(part));
  // Lần lặp đã sửa riêng thì gắn vào sự kiện gốc của nó
  const main = new Map(all.filter((e) => !e.isRecurrenceException()).map((e) => [e.uid, e]));
  const loose = [];
  all.filter((e) => e.isRecurrenceException()).forEach((e) => (main.has(e.uid) ? main.get(e.uid).relateException(e) : loose.push(e)));

  const events = [];
  const add = (item, start, end) => {
    if (item.component.getFirstPropertyValue('status') === 'CANCELLED') return;
    events.push({
      title: String(item.summary || '(Không có tên)').slice(0, 200),
      start: when(start),
      end: when(end),
      allDay: start.isDate,
      location: String(item.location || '').slice(0, 300),
      description: String(item.description || '').slice(0, 3000),
    });
  };
  for (const event of [...main.values(), ...loose]) {
    if (!event.startDate) continue;
    if (!event.isRecurring()) { add(event, event.startDate, event.endDate); continue; }
    const steps = event.iterator();
    for (let i = 0; i < 3000; i++) {
      const next = steps.next();
      if (!next || next.toJSDate() > until) break;
      const one = event.getOccurrenceDetails(next);
      add(one.item, one.startDate, one.endDate);
    }
  }
  return events;
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.method === 'POST') {
      if (!(await allowed(req, res))) return;
      return res.status(200).json({ token: viewToken() });
    }
    if (req.method !== 'GET') return res.status(405).json({ error: 'Không hỗ trợ' });
    if (!process.env.ADMIN_PASSWORD || !sameToken(String(req.headers['x-cal-token'] || ''))) {
      return res.status(401).json({ error: 'Cần mật khẩu để xem lịch.' });
    }
    // Có thể dán nhiều địa chỉ, cách nhau bằng dấu cách hoặc xuống dòng
    const urls = String(process.env.GCAL_ICS_URL || '').split(/[\s,]+/).filter(Boolean);
    if (!urls.length) return res.status(503).json({ error: 'Chưa đặt GCAL_ICS_URL trên Vercel.' });

    const until = new Date();
    until.setFullYear(until.getFullYear() + 2); // sự kiện lặp mãi thì lấy tới 2 năm sau
    const lists = await Promise.all(urls.map(async (url) => {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`Google Calendar trả về ${response.status}`);
      return read(await response.text(), until);
    }));
    const events = lists.flat().sort((a, b) => (a.start < b.start ? -1 : 1));
    return res.status(200).json({ events });
  } catch (error) {
    console.error(error.message);
    return res.status(502).json({ error: 'Không đọc được lịch, kiểm tra lại địa chỉ iCal.' });
  }
};
