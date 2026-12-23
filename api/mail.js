// Gom thư từ các script Gmail (biến GMAIL_URLS trên Vercel: tài khoản chính trước, rồi tới phụ)
// Cần mã xem (nhận được sau khi nhập mật khẩu Hub ở /api/calendar)
const { viewing } = require('./_auth');

const text = (value, max) => String(value ?? '').slice(0, max);

async function read(url) {
  try {
    const response = await fetch(url);
    const data = await response.json();
    if (!response.ok || data.error) throw new Error(data.error || response.status);
    return {
      email: text(data.email, 200),
      mails: (data.mails || []).slice(0, 20).map((m) => ({
        id: text(m.id, 40), from: text(m.from, 200), subject: text(m.subject, 300),
        date: text(m.date, 30), body: text(m.body, 4000), unread: Boolean(m.unread),
      })),
    };
  } catch (error) {
    console.error('gmail', error.message); // không ghi địa chỉ script vì trong đó có khóa
    return { email: '', mails: [], error: 'Không đọc được hộp thư này, kiểm tra lại địa chỉ script.' };
  }
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') return res.status(405).json({ error: 'Không hỗ trợ' });
  if (!viewing(req)) return res.status(401).json({ error: 'Cần mật khẩu để xem thư.' });
  const urls = String(process.env.GMAIL_URLS || '').split(/\s+/).filter((u) => u.startsWith('https://script.google.com/'));
  if (!urls.length) return res.status(503).json({ error: 'Chưa đặt GMAIL_URLS trên Vercel.' });
  return res.status(200).json({ accounts: await Promise.all(urls.slice(0, 5).map(read)) });
};
