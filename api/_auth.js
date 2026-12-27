// Dùng chung cho các API: gọi database và kiểm tra mật khẩu (file có dấu _ thì không thành đường link)
const crypto = require('crypto');

const DB_URL = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const DB_TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

// Gửi một lệnh tới Redis, ví dụ db('GET', 'portfolio')
async function db(...command) {
  const response = await fetch(DB_URL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${DB_TOKEN}` },
    body: JSON.stringify(command),
  });
  const body = await response.json();
  if (!response.ok || body.error) throw new Error(body.error || `Database ${response.status}`);
  return body.result;
}

const hash = (text) => crypto.createHash('sha256').update(String(text)).digest();
const samePassword = (given) => crypto.timingSafeEqual(hash(given), hash(process.env.ADMIN_PASSWORD));

// Đúng mật khẩu thì trả về true; sai thì tự trả lời lỗi và trả về false
async function allowed(req, res) {
  const stop = (status, error) => { res.status(status).json({ error }); return false; };
  if (!DB_URL || !DB_TOKEN) return stop(503, 'Chưa cài database trên Vercel.');
  if (!process.env.ADMIN_PASSWORD) return stop(503, 'Chưa đặt ADMIN_PASSWORD trên Vercel.');

  // Chặn đoán mật khẩu: sai 10 lần thì khóa 15 phút
  const failKey = `fail:${String(req.headers['x-forwarded-for'] || '').split(',')[0]}`;
  if (Number(await db('GET', failKey)) >= 10) return stop(429, 'Sai quá nhiều lần, thử lại sau 15 phút.');

  if (!samePassword(decodeURIComponent(req.headers['x-password'] || ''))) {
    await db('INCR', failKey);
    await db('EXPIRE', failKey, 900);
    return stop(401, 'Sai mật khẩu.');
  }
  return true;
}

// Mã xem: tạo từ mật khẩu, để xem Lịch, Mail, TKB (sửa được: xóa TKB và ghi chú Note)
const viewToken = () => crypto.createHmac('sha256', String(process.env.ADMIN_PASSWORD)).update('calendar').digest('hex');
function viewing(req) {
  const given = String(req.headers['x-cal-token'] || '');
  return Boolean(process.env.ADMIN_PASSWORD) && /^[0-9a-f]{64}$/.test(given)
    && crypto.timingSafeEqual(Buffer.from(given), Buffer.from(viewToken()));
}

module.exports = { db, allowed, viewToken, viewing, ready: Boolean(DB_URL && DB_TOKEN) };
