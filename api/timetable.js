// Thời khóa biểu: đọc Google Sheet của trường rồi lọc ra cột của một lớp
// GET: xem (cần mã xem). PUT: đổi link hoặc lớp (cần mật khẩu). DELETE: xóa (cần mã xem)
const zlib = require('zlib');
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

// CSV không cho biết ô nào được gộp. File .xlsx (thực chất là file zip) thì có, nên mở ra lấy danh sách vùng gộp
function unzip(file, wanted) {
  const end = file.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6])); // mục lục nằm cuối file zip
  let at = file.readUInt32LE(end + 16);
  for (let n = file.readUInt16LE(end + 10); n > 0; n--) {
    const nameLength = file.readUInt16LE(at + 28);
    if (file.toString('utf8', at + 46, at + 46 + nameLength) === wanted) {
      const local = file.readUInt32LE(at + 42);
      const start = local + 30 + file.readUInt16LE(local + 26) + file.readUInt16LE(local + 28);
      const data = file.subarray(start, start + file.readUInt32LE(at + 20));
      return (file.readUInt16LE(at + 10) === 8 ? zlib.inflateRawSync(data) : data).toString('utf8');
    }
    at += 46 + nameLength + file.readUInt16LE(at + 30) + file.readUInt16LE(at + 32);
  }
  return '';
}

// Chép chữ của ô gộp vào mọi ô nó che, ví dụ "Q37:AA40"
function fillMerged(rows, sheetXml) {
  const column = (letters) => [...letters].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
  for (const [, c1, r1, c2, r2] of sheetXml.matchAll(/<mergeCell ref="([A-Z]+)(\d+):([A-Z]+)(\d+)"/g)) {
    const text = rows[r1 - 1]?.[column(c1)];
    if (!text || column(c1) < 3) continue; // ba cột đầu là thứ, tiết, giờ
    for (let r = r1 - 1; r < Math.min(r2, rows.length); r++) {
      for (let c = column(c1); c <= column(c2); c++) rows[r][c] = text;
    }
  }
  return rows;
}

const shorten = (subject) => subject.normalize('NFC')
  .replace(/ngoại ngữ 2/gi, 'NN2')
  .replace(/bồi dưỡng hsg/gi, 'BDHSG')
  .replace(/\s*\/\s*BDHSG/g, ' / BDHSG')
  .replace(/^NN2.*/, 'NN2'); // ô ngoại ngữ 2 chỉ cần ghi NN2

const plain = (v) => String(v ?? '').replace(/\s+/g, '').toUpperCase();

// Ô tiêu đề là tên lớp THPT, ví dụ 10A1, 11TI
const CLASS_NAME = /^1[0-2]\p{Lu}[\p{Lu}\d.]{0,6}$/u;

function pick(rows, className) {
  const head = rows.findIndex((r) => r.some((v) => plain(v) === plain(className)));
  if (head < 0) return null;
  const column = rows[head].findIndex((v) => plain(v) === plain(className));
  const lessons = [];
  let day = '';
  for (const r of rows.slice(head + 1)) {
    day = String(r[0] ?? '').trim() || day; // ô "Thứ" được gộp nên chỉ dòng đầu có chữ
    const subject = String(r[column] ?? '').replace(/\s+/g, ' ').trim();
    if (day && subject && !CLASS_NAME.test(plain(subject))) lessons.push({ day, period: String(r[1] ?? '').trim(), time: String(r[2] ?? '').trim(), subject: shorten(subject).slice(0, 80) });
  }
  return lessons.slice(0, 100);
}

// Mọi lớp có trong bảng, để xem một môn ở cả khối
function allClasses(rows) {
  const names = [...new Set(rows.flat().map(plain).filter((v) => CLASS_NAME.test(v)))].slice(0, 60);
  return names.map((className) => ({ className, lessons: pick(rows, className) })).filter((c) => c.lessons?.length);
}

const linkOf = ({ id, gid }) => `https://docs.google.com/spreadsheets/d/${id}/edit${gid ? `#gid=${gid}` : ''}`;

// Chỉ lấy mã bảng tính từ link, địa chỉ tải về luôn là của Google
function fromLink(link) {
  const id = String(link || '').match(/^https:\/\/docs\.google\.com\/spreadsheets\/d\/([\w-]{20,})/)?.[1];
  const gid = String(link || '').match(/[#?&]gid=(\d+)/)?.[1];
  return id ? { id, gid: gid || '' } : null;
}

async function load({ id, gid, className }) {
  const download = (format) => fetch(`https://docs.google.com/spreadsheets/d/${id}/export?format=${format}${gid ? `&gid=${gid}` : ''}`);
  const [response, excel] = await Promise.all([
    download('csv'),
    // không lấy được vùng gộp thì vẫn hiện các tiết thường
    download('xlsx').then(async (r) => (r.ok ? unzip(Buffer.from(await r.arrayBuffer()), 'xl/worksheets/sheet1.xml') : '')).catch(() => ''),
  ]);
  if (!response.ok || !String(response.headers.get('content-type')).includes('text/csv')) {
    throw new Error('Không mở được bảng tính. Kiểm tra link đã bật "Bất kỳ ai có đường liên kết".');
  }
  const rows = fillMerged(parseCsv(await response.text()), excel);
  const lessons = pick(rows, className);
  if (!lessons?.length) throw new Error(`Không thấy lớp ${className} trong bảng tính.`);
  return { className, link: linkOf({ id, gid }), lessons, block: allClasses(rows) };
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (!['GET', 'PUT', 'DELETE'].includes(req.method)) return res.status(405).json({ error: 'Không hỗ trợ' });
  if (!ready) return res.status(503).json({ error: 'Chưa cài database trên Vercel.' });
  try {
    if (req.method === 'GET') {
      if (!viewing(req)) return res.status(401).json({ error: 'Cần mật khẩu để xem thời khóa biểu.' });
      const saved = await db('GET', 'tkb');
      if (!saved) return res.status(200).json({ lessons: null });
      const config = JSON.parse(saved);
      return res.status(200).json(await load(config));
    }

    if (req.method === 'DELETE') {
      // máy đã mở khóa Hub thì xóa được, khỏi nhập lại mật khẩu
      if (!viewing(req)) return res.status(401).json({ error: 'Cần mở khóa lại để xóa.' });
      await db('DEL', 'tkb');
      return res.status(200).json({ lessons: null });
    }

    if (!(await allowed(req, res))) return;
    const sheet = fromLink(req.body?.link);
    const className = String(req.body?.className || '').trim().slice(0, 20);
    if (!sheet || !className) return res.status(400).json({ error: 'Cần link Google Sheet và tên lớp.' });
    const config = { ...sheet, className };
    const data = await load(config); // đọc thử được mới lưu
    await db('SET', 'tkb', JSON.stringify(config));
    return res.status(200).json(data);
  } catch (error) {
    console.error(error.message);
    const known = /^Không (mở|thấy)/.test(error.message);
    return res.status(502).json({ error: known ? error.message : 'Không đọc được thời khóa biểu, thử lại sau.' });
  }
};
