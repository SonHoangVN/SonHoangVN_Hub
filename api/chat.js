// Trợ lý AI: nhận đoạn chat từ web, hỏi Gemini rồi trả câu trả lời (key nằm trên Vercel)
// Model đầu bận (503) hoặc hết lượt (429) thì thử model sau
const MODELS = [process.env.GEMINI_MODEL || 'gemini-3.8-flash', 'gemini-3.5-flash-lite'];
const RULES = 'Bạn là trợ lý riêng của Sơn trong web SonHoangVN Hub. Trả lời bằng tiếng Việt, gọn, dễ hiểu. '
  + 'Chỉ viết chữ thường, không dùng ký hiệu Markdown như ** hay #. '
  + 'Bạn chưa xem được lịch và mail của Sơn, nếu được hỏi thì nói rõ.';

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'GET') return res.status(200).json({ ready: Boolean(process.env.GEMINI_API_KEY) });
  if (req.method !== 'POST') return res.status(405).json({ error: 'Không hỗ trợ' });

  try {
    if (!process.env.GEMINI_API_KEY) return res.status(503).json({ error: 'Chưa đặt GEMINI_API_KEY trên Vercel.' });

    // Chỉ gửi 20 tin gần nhất cho đỡ tốn hạn mức
    const contents = (Array.isArray(req.body?.messages) ? req.body.messages : []).slice(-20)
      .map((m) => ({ role: m?.me ? 'user' : 'model', parts: [{ text: String(m?.text ?? '').slice(0, 4000) }] }))
      .filter((m) => m.parts[0].text);
    while (contents.length && contents[0].role !== 'user') contents.shift();
    if (!contents.length) return res.status(400).json({ error: 'Chưa có câu hỏi.' });

    const today = new Date().toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
    const request = {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
      body: JSON.stringify({ systemInstruction: { parts: [{ text: `${RULES} Hôm nay là ${today}.` }] }, contents }),
    };
    let response;
    for (const model of MODELS) {
      response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, request);
      if (response.status !== 503 && response.status !== 429) break;
    }
    const body = await response.json();
    if (!response.ok) {
      console.error(response.status, body.error?.message);
      const reason = response.status === 429 ? 'Hết lượt miễn phí, thử lại sau.' : `Gemini báo lỗi ${response.status}: ${body.error?.message || ''}`;
      return res.status(502).json({ error: reason.slice(0, 300) });
    }
    const reply = (body.candidates?.[0]?.content?.parts || []).filter((p) => !p.thought).map((p) => p.text || '').join('').trim();
    if (!reply) return res.status(502).json({ error: 'Gemini không trả lời câu này.' });
    return res.status(200).json({ reply });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Lỗi máy chủ, thử lại sau.' });
  }
};
