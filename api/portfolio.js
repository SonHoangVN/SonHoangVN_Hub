// GET: đọc (ai cũng được). POST: kiểm tra mật khẩu. PUT: lưu (cần mật khẩu)
// Thêm ?part=bank để đọc và lưu phần Ngân hàng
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

// Chỉ giữ đúng các trường cần, giới hạn độ dài, chỉ nhận link an toàn
const text = (value, max = 200) => String(value ?? '').trim().slice(0, max);
const link = (value) => (/^(https?:\/\/|mailto:)/i.test(text(value, 500)) ? text(value, 500) : '');
const list = (value) => (Array.isArray(value) ? value.slice(0, 50) : []);
function clean(d = {}) {
  return {
    name: text(d.name),
    title: text(d.title),
    about: text(d.about, 2000),
    contacts: list(d.contacts).map((c) => ({ label: text(c?.label), text: text(c?.text), link: link(c?.link) })),
    skills: list(d.skills).map((s) => ({ group: text(s?.group), items: list(s?.items).map((i) => text(i)).filter(Boolean) })),
    achievements: list(d.achievements).map((a) => ({ name: text(a?.name), note: text(a?.note, 500) })),
    projects: list(d.projects).map((p) => ({ name: text(p?.name), note: text(p?.note, 500), link: link(p?.link) })),
  };
}

// Ảnh QR được lưu dạng chữ (data URL), chỉ nhận PNG hoặc JPEG
const image = (value) => (/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(value) ? value : '');
const cleanBank = (d = {}) => ({
  accounts: list(d.accounts).slice(0, 10)
    .map((a) => ({ name: text(a?.name), info: text(a?.info, 500), qr: image(a?.qr) }))
    .filter((a) => a.name || a.qr),
});

module.exports = async (req, res) => {
  const bank = req.query?.part === 'bank';
  const key = bank ? 'bank' : 'portfolio';
  res.setHeader('Cache-Control', 'no-store');
  if (!['GET', 'POST', 'PUT'].includes(req.method)) return res.status(405).json({ error: 'Không hỗ trợ' });
  if (!DB_URL || !DB_TOKEN) return res.status(503).json({ error: 'Chưa cài database trên Vercel.' });

  try {
    if (req.method === 'GET') {
      const saved = await db('GET', key);
      return res.status(200).json({ data: saved ? JSON.parse(saved) : null });
    }

    if (!process.env.ADMIN_PASSWORD) return res.status(503).json({ error: 'Chưa đặt ADMIN_PASSWORD trên Vercel.' });

    // Chặn đoán mật khẩu: sai 10 lần thì khóa 15 phút
    const failKey = `fail:${String(req.headers['x-forwarded-for'] || '').split(',')[0]}`;
    if (Number(await db('GET', failKey)) >= 10) return res.status(429).json({ error: 'Sai quá nhiều lần, thử lại sau 15 phút.' });

    if (!samePassword(decodeURIComponent(req.headers['x-password'] || ''))) {
      await db('INCR', failKey);
      await db('EXPIRE', failKey, 900);
      return res.status(401).json({ error: 'Sai mật khẩu.' });
    }
    if (req.method === 'POST') return res.status(200).json({ ok: true });

    const data = bank ? cleanBank(req.body) : clean(req.body);
    const json = JSON.stringify(data);
    if (json.length > (bank ? 900000 : 60000)) return res.status(413).json({ error: 'Nội dung quá dài.' });
    await db('SET', key, json);
    return res.status(200).json({ data });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Lỗi máy chủ, thử lại sau.' });
  }
};
