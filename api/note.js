// Ghi chú việc cần làm. Cần mã xem (đã mở khóa Hub) cho mọi thao tác
// GET: đọc. PUT: thêm hoặc sửa một việc. DELETE ?id= : xóa một việc
const { db, viewing, ready } = require('./_auth');

// Mỗi việc là một ô riêng trong "note", nên máy này lưu không đè mất việc ghi ở máy kia
async function readAll() {
  const flat = (await db('HGETALL', 'note')) || []; // [id, nội dung, id, nội dung...]
  return flat.filter((_, i) => i % 2).map((json) => JSON.parse(json)).sort((a, b) => b.created - a.created);
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (!['GET', 'PUT', 'DELETE'].includes(req.method)) return res.status(405).json({ error: 'Không hỗ trợ' });
  if (!ready) return res.status(503).json({ error: 'Chưa cài database trên Vercel.' });
  if (!viewing(req)) return res.status(401).json({ error: 'Cần mật khẩu để mở ghi chú.' });

  try {
    if (req.method === 'PUT') {
      const id = String(req.body?.id || '');
      const text = String(req.body?.text || '').trim().slice(0, 1000);
      if (!/^[\w-]{1,40}$/.test(id) || !text) return res.status(400).json({ error: 'Ghi chú trống.' });
      if (!(await db('HEXISTS', 'note', id)) && (await db('HLEN', 'note')) >= 200) {
        return res.status(413).json({ error: 'Đầy rồi, xóa bớt việc đã xong nhé.' });
      }
      const note = { id, text, done: Boolean(req.body.done), created: Number(req.body.created) || Date.now() };
      await db('HSET', 'note', id, JSON.stringify(note));
    }
    if (req.method === 'DELETE') await db('HDEL', 'note', String(req.query?.id || ''));
    return res.status(200).json({ notes: await readAll() });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Lỗi máy chủ, thử lại sau.' });
  }
};
