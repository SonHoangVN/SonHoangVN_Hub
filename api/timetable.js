// Thời khóa biểu: đọc Google Sheet của trường rồi lọc ra cột của một lớp
// GET: xem (cần mã xem). PUT: đổi link hoặc lớp (cần mật khẩu)
const { db, allowed, viewing, ready } = require('./_auth');

// Đọc CSV, kể cả ô có dấu phẩy hoặc xuống dòng nằm trong ngoặc kép
function parseCsv(text) {
  const rows = [[]];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === ',') { rows[rows.length - 1].push(cell); cell = ''; }
    else if (c === '\n') { rows[rows.length - 1].push(cell); cell = ''; rows.push([]); }
    else if (c !== '\r') cell += c;
  }
  rows[rows.length - 1].push(cell);
  return rows;
}

const plain = (v) => String(v ?? '').replace(/\s+/g, '').toUpperCase();

function pick(rows, className) {
  const head = rows.findIndex((r) => r.some((v) => plain(v) === plain(className)));
  if (head < 0) return null;
  const column = rows[head].findIndex((v) => plain(v) === plain(className));
  const lessons = [];
  let day = '';
  for (const r of rows.slice(head + 1)) {
    day = String(r[0] ?? '').trim() || day; // ô "Thứ" được gộp nên chỉ dòng đầu có chữ
    const subject = String(r[column] ?? '').replace(/\s+/g, ' ').trim();
    if (day && subject) lessons.push({ day, period: String(r[1] ?? '').trim(), time: String(r[2] ?? '').trim(), subject: subject.slice(0, 80) });
  }
  return lessons.slice(0, 100);
}

// Chỉ lấy mã bảng tính từ link, địa chỉ tải về luôn là của Google
function fromLink(link) {
  const id = String(link || '').match(/^https:\/\/docs\.google\.com\/spreadsheets\/d\/([\w-]{20,})/)?.[1];
  const gid = String(link || '').match(/[#?&]gid=(\d+)/)?.[1];
  return id ? { id, gid: gid || '' } : null;
}

async function load({ id, gid, className }) {
  const response = await fetch(`https://docs.google.com/spreadsheets/d/${id}/export?format=csv${gid ? `&gid=${gid}` : ''}`);
  if (!response.ok || !String(response.headers.get('content-type')).includes('text/csv')) {
    throw new Error('Không mở được bảng tính. Kiểm tra link đã bật "Bất kỳ ai có đường liên kết".');
  }
  const lessons = pick(parseCsv(await response.text()), className);
  if (!lessons?.length) throw new Error(`Không thấy lớp ${className} trong bảng tính.`);
  return lessons;
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (!['GET', 'PUT'].includes(req.method)) return res.status(405).json({ error: 'Không hỗ trợ' });
  if (!ready) return res.status(503).json({ error: 'Chưa cài database trên Vercel.' });
  try {
    if (req.method === 'GET') {
      if (!viewing(req)) return res.status(401).json({ error: 'Cần mật khẩu để xem thời khóa biểu.' });
      const saved = await db('GET', 'tkb');
      if (!saved) return res.status(200).json({ lessons: null });
      const config = JSON.parse(saved);
      return res.status(200).json({ className: config.className, lessons: await load(config) });
    }

    if (!(await allowed(req, res))) return;
    const sheet = fromLink(req.body?.link);
    const className = String(req.body?.className || '').trim().slice(0, 20);
    if (!sheet || !className) return res.status(400).json({ error: 'Cần link Google Sheet và tên lớp.' });
    const config = { ...sheet, className };
    const lessons = await load(config); // đọc thử được mới lưu
    await db('SET', 'tkb', JSON.stringify(config));
    return res.status(200).json({ className, lessons });
  } catch (error) {
    console.error(error.message);
    const known = /^Không (mở|thấy)/.test(error.message);
    return res.status(502).json({ error: known ? error.message : 'Không đọc được thời khóa biểu, thử lại sau.' });
  }
};
