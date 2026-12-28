// Tab guitar: tìm bài, chép hợp âm từ web, và kho bài đã mở. Cần mã xem cho mọi thao tác
// GET ?q= : tìm trên Hợp Âm Chuẩn. GET ?ai= : AI tìm trang khác. GET ?url=&sig= : chép hợp âm
// GET : bài gần đây. GET ?id= : một bài. PUT : lưu. DELETE ?id= : xóa
const crypto = require('crypto');
const { db, viewing, ready } = require('./_auth');

const MODELS = [process.env.GEMINI_MODEL || 'gemini-3.8-flash', 'gemini-3.5-flash-lite'];
const AGENT = { 'User-Agent': 'Mozilla/5.0 (compatible; HubReader/1.0)' };
// Hai trang này không cho web khác chép nội dung
const BLOCKED = /(^|\.)(songsterr\.com|ultimate-guitar\.com)$/i;

// Chỉ chép những link do chính API này trả ra (có chữ ký), để không ai mượn máy chủ tải trang tùy ý
const sign = (url) => crypto.createHmac('sha256', String(process.env.ADMIN_PASSWORD)).update(url).digest('hex');
const songId = (url) => crypto.createHash('sha1').update(url.split('?')[0]).digest('hex').slice(0, 20);
const result = (url, extra) => ({ id: songId(url), url, sig: sign(url), ...extra });

function safeUrl(value) {
  const url = new URL(value);
  const host = url.hostname;
  // chỉ https tới tên miền thật, không tới địa chỉ IP hay máy nội bộ
  if (url.protocol !== 'https:' || !host.includes('.') || /^[\d.]+$|^\[|\.(local|internal)$/i.test(host)) throw new Error('Link không hợp lệ.');
  if (BLOCKED.test(host)) throw new Error('Trang này không cho chép nội dung.');
  return url.href;
}

// Tải một trang, tự đi theo chuyển hướng và kiểm tra từng chặng
async function page(link) {
  let url = safeUrl(link);
  for (let hop = 0; hop < 5; hop++) {
    const response = await fetch(url, { headers: AGENT, redirect: 'manual', signal: AbortSignal.timeout(10000) });
    const next = response.headers.get('location');
    if (response.status >= 300 && response.status < 400 && next) { url = safeUrl(new URL(next, url).href); continue; }
    if (!response.ok) throw new Error(`Trang trả lỗi ${response.status}.`);
    return (await response.text()).slice(0, 1500000);
  }
  throw new Error('Trang chuyển hướng quá nhiều lần.');
}

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const decode = (s) => s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (all, code) => {
  if (code[0] !== '#') return ENTITIES[code.toLowerCase()] ?? all;
  const n = code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : Number(code.slice(1));
  return n <= 0x10ffff ? String.fromCodePoint(n) : all;
});
const plain = (html) => decode(html.replace(/<[^>]*>/g, ''));
const tidy = (html) => plain(html).replace(/\s+/g, ' ').trim();

// "916k" → 916000, "9,068" → 9068
function views(text) {
  const match = String(text).trim().match(/^([\d.,]+)\s*([km])?/i);
  if (!match) return 0;
  const unit = (match[2] || '').toLowerCase();
  if (!unit) return Number(match[1].replace(/[.,]/g, ''));
  return Math.round(Number(match[1].replace(',', '.')) * (unit === 'k' ? 1e3 : 1e6)) || 0;
}

function parseSearch(html) {
  return html.split('<div class="song-item').slice(1).map((block) => {
    const title = block.match(/<a href="(https:\/\/hopamchuan\.com\/song\/[^"]+)" class="song-title">([\s\S]*?)<\/a>/);
    if (!title) return null;
    const artists = [...block.matchAll(/class="author-item">([\s\S]*?)<\/a>/g)].map((m) => tidy(m[1]));
    const seen = tidy(block.match(/title="Lượt xem">([\s\S]*?)<i/)?.[1] || '');
    return result(decode(title[1]), { title: tidy(title[2]), artist: artists.join(', '), views: seen, count: views(seen) });
  }).filter(Boolean).sort((a, b) => b.count - a.count);
}

const CHORD = /^[A-G][#b]?(maj|min|dim|aug|sus|add|m)?\d{0,2}((sus|add|b|#)\d{1,2})?(\/[A-G][#b]?)?$/;
// Dòng có hợp âm: viết trong [ngoặc], hoặc cả dòng chỉ toàn tên hợp âm
function hasChord(line) {
  if (/\[[A-G][#b]?[^\]\s]{0,8}\]/.test(line)) return true;
  const words = line.trim().split(/\s+/).filter((w) => !/^[|\-–x\d()]+$/.test(w));
  return words.length > 0 && words.every((w) => CHORD.test(w));
}

// Lấy phần hợp âm trong một trang bất kỳ. Không thấy thì trả chuỗi rỗng
function extractChords(html) {
  // Hợp Âm Chuẩn: mỗi dòng một thẻ riêng
  const own = [...html.matchAll(/<div class="chord_lyric_line[^"]*">([\s\S]*?)<\/div>/g)].map((m) => plain(m[1]).trim());
  if (own.some(hasChord)) return own.join('\n').replace(/\n{3,}/g, '\n\n').trim();

  // Trang khác: đổi thẻ xuống dòng thành dòng chữ, rồi lấy đoạn có nhiều hợp âm nhất
  const body = html.replace(/<(script|style|head|nav|footer)\b[\s\S]*?<\/\1>/gi, '')
    .replace(/<pre\b[^>]*>([\s\S]*?)<\/pre>/gi, (_, inside) => `\n${inside.replace(/<br\s*\/?>\n?/gi, '\n')}\n`)
    .replace(/<br\s*\/?>\n?/gi, '\n')
    .replace(/<\/(p|div|li|tr|h\d)>/gi, '\n');
  const lines = plain(body).split('\n').map((l) => l.replace(/\s+$/, ''));
  let best = { count: 0 };
  let run = { count: 0 };
  lines.forEach((line, i) => {
    if (!hasChord(line)) return;
    if (!run.count || i - run.end > 6) run = { start: i, count: 0 }; // cách quá xa thì tính đoạn mới
    run.end = i;
    run.count += 1;
    if (run.count > best.count) best = run;
  });
  if (best.count < 4) return '';
  return lines.slice(best.start, best.end + 2).join('\n').replace(/\n{3,}/g, '\n\n');
}

// Nhờ Gemini tìm bằng Google, lấy các link nó đọc được (không lấy chữ AI viết ra)
async function searchWithAI(query) {
  if (!process.env.GEMINI_API_KEY) throw new Error('Chưa đặt GEMINI_API_KEY trên Vercel.');
  let response;
  for (const model of MODELS) {
    response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: `Tìm trên Google các trang web có hợp âm guitar của bài hát "${query}". Trả lời thật ngắn.` }] }],
        tools: [{ google_search: {} }],
      }),
      signal: AbortSignal.timeout(20000),
    }).catch(() => undefined);
    if (response && response.status !== 503 && response.status !== 429) break;
  }
  if (!response) throw new Error('AI đang quá chậm, thử lại sau.');
  if (response.status === 429) throw new Error('AI hết lượt miễn phí, thử lại sau.');
  if (!response.ok) throw new Error(`Gemini báo lỗi ${response.status}.`);
  const body = await response.json();
  const chunks = body.candidates?.[0]?.groundingMetadata?.groundingChunks || [];

  // Link Google trả về là link trung gian, hỏi một bước để biết trang thật
  const found = await Promise.all(chunks.slice(0, 10).map(async ({ web }) => {
    try {
      let url = safeUrl(web.uri);
      if (new URL(url).hostname === 'vertexaisearch.cloud.google.com') {
        const hop = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(6000) });
        url = safeUrl(hop.headers.get('location'));
      }
      const site = new URL(url).hostname.replace(/^www\./, '');
      const path = decodeURIComponent(new URL(url).pathname).replace(/\.html?$/, '').split('/').filter((p) => /[a-zà-ỹ]/i.test(p)).pop() || '';
      return result(url, { title: path.replace(/[-_]+/g, ' ') || web.title || site, artist: site });
    } catch {
      return null;
    }
  }));
  return [...new Map(found.filter(Boolean).map((f) => [f.id, f])).values()];
}

async function readAll() {
  const flat = (await db('HGETALL', 'guitar')) || [];
  return flat.filter((_, i) => i % 2).map((json) => JSON.parse(json))
    .sort((a, b) => b.opened - a.opened)
    .map(({ id, title, artist }) => ({ id, title, artist })); // danh sách không cần chở cả lời
}

const LIMITS = { title: 200, artist: 200, source: 500, chords: 20000, tab: 30000 };

async function save(body = {}) {
  const id = String(body.id || '');
  if (!/^[\w-]{1,40}$/.test(id)) return { status: 400, error: 'Thiếu mã bài.' };
  const old = await db('HGET', 'guitar', id);
  if (!old && (await db('HLEN', 'guitar')) >= 200) return { status: 413, error: 'Kho đầy rồi, xóa bớt bài cũ nhé.' };
  // chỉ ghi đè những trường được gửi lên
  const song = { ...(old ? JSON.parse(old) : {}), id, opened: Date.now() };
  for (const [key, max] of Object.entries(LIMITS)) {
    if (body[key] !== undefined) song[key] = String(body[key]).slice(0, max);
    song[key] ||= '';
  }
  if (!/^https:\/\//.test(song.source)) song.source = '';
  if (!song.title.trim()) return { status: 400, error: 'Bài chưa có tên.' };
  await db('HSET', 'guitar', id, JSON.stringify(song));
  return { status: 200, song };
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (!['GET', 'PUT', 'DELETE'].includes(req.method)) return res.status(405).json({ error: 'Không hỗ trợ' });
  if (!ready) return res.status(503).json({ error: 'Chưa cài database trên Vercel.' });
  if (!viewing(req)) return res.status(401).json({ error: 'Cần mật khẩu để mở Tab guitar.' });
  const { q, ai, url, sig, id } = req.query || {};

  try {
    if (req.method === 'PUT') {
      const { status, error, song } = await save(req.body);
      return res.status(status).json(error ? { error } : { song, songs: await readAll() });
    }
    if (req.method === 'DELETE') {
      await db('HDEL', 'guitar', String(id || ''));
      return res.status(200).json({ songs: await readAll() });
    }
    if (q) {
      const html = await page(`https://hopamchuan.com/search?q=${encodeURIComponent(String(q).slice(0, 100))}`);
      return res.status(200).json({ results: parseSearch(html) });
    }
    if (ai) return res.status(200).json({ results: await searchWithAI(String(ai).slice(0, 100)) });
    if (url) {
      if (sig !== sign(String(url))) return res.status(400).json({ error: 'Link không hợp lệ, tìm lại bài nhé.' });
      return res.status(200).json({ chords: extractChords(await page(String(url))).slice(0, LIMITS.chords) });
    }
    if (id) {
      const song = await db('HGET', 'guitar', String(id));
      return song ? res.status(200).json({ song: JSON.parse(song) }) : res.status(404).json({ error: 'Không thấy bài này.' });
    }
    return res.status(200).json({ songs: await readAll() });
  } catch (error) {
    console.error(error);
    return res.status(502).json({ error: error.message || 'Lỗi máy chủ, thử lại sau.' });
  }
};

// Để chạy thử phần đọc trang bằng node
Object.assign(module.exports, { parseSearch, extractChords, views, safeUrl });
