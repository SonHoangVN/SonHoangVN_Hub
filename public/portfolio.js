// Đọc PORTFOLIO rồi tạo ra các thẻ HTML
function el(tag, text = '', className = '') {
  const node = document.createElement(tag);
  node.textContent = text;
  node.className = className;
  return node;
}
function linkOrText(text, link, tag = 'span') {
  if (!link) return el(tag, text);
  const a = el('a', text, 'link');
  a.href = link;
  a.target = '_blank';
  a.rel = 'noopener';
  return a;
}

function renderPortfolio() {
document.querySelector('#p-name').textContent = PORTFOLIO.name;
document.querySelector('#p-title').textContent = PORTFOLIO.title;
document.querySelector('#p-about').textContent = PORTFOLIO.about;

const details = (PORTFOLIO.details || []).filter((d) => d.text);
document.querySelector('#p-details-empty').hidden = details.length > 0;
document.querySelector('#p-details').replaceChildren(...details.map((d) => {
  const item = el('div');
  item.append(el('dt', d.label), el('dd', d.text));
  return item;
}));

document.querySelector('#p-contacts').replaceChildren(...PORTFOLIO.contacts.map((c) => {
  const li = el('li');
  li.append(el('b', c.label), linkOrText(c.text, c.link));
  return li;
}));

document.querySelector('#p-skills').replaceChildren(...PORTFOLIO.skills.map((s) => {
  const block = el('div', '', 'skill-group');
  const chips = el('div', '', 'chips');
  chips.append(...s.items.map((item) => el('span', item)));
  block.append(el('h3', s.group), chips);
  return block;
}));

document.querySelector('#p-projects').replaceChildren(...PORTFOLIO.projects.map((p) => {
  const block = el('div', '', 'project');
  block.append(linkOrText(p.name, p.link, 'b'), el('p', p.note));
  return block;
}));

showAchievements();
}

// Tự xếp hạng thành tích dựa vào chữ trong tên và mô tả
// Thứ tự trong mỗi bảng cũng là thứ tự ưu tiên khi sắp xếp
const RANKS = [
  ['Nhất / Vàng', ['giải nhất', 'vàng']],
  ['Nhì / Bạc', ['giải nhì', 'bạc']],
  ['Ba / Đồng', ['giải ba', 'đồng']],
  ['Khuyến khích', ['khuyến khích']],
  ['Giải khác', []],
  ['Chứng nhận', ['chứng nhận', 'chứng chỉ']],
];
const LEVELS = [
  ['Quốc tế', ['quốc tế']],
  ['Quốc gia', ['quốc gia', 'toàn quốc']],
  ['Khu vực', ['khu vực', 'miền']],
  ['Tỉnh / Thành phố', ['tỉnh', 'thành phố']],
  ['Khác', []],
];

function classify({ name, note }) {
  const title = name.normalize('NFC').toLowerCase();
  const all = `${title} ${note.normalize('NFC').toLowerCase()}`;
  const match = (table, text, fallback) => {
    const found = table.findIndex(([, words]) => words.some((w) => text.includes(w)));
    return found === -1 ? fallback : found;
  };
  // Chứng nhận xét trước, để "chứng nhận ... giải X" không bị tính là giải
  const certificate = RANKS[5][1].some((w) => title.includes(w));
  return {
    rank: certificate ? 5 : match(RANKS, title, 4),
    level: match(LEVELS, all, 4),
    year: Number((all.match(/20\d\d/g) || [0]).pop()),
  };
}

function showAchievements() {
  const list = PORTFOLIO.achievements.map((a) => ({ ...a, ...classify(a) }));
  // Chứng nhận xuống cuối; còn lại: cấp cao trước, rồi hạng cao, rồi năm mới
  list.sort((a, b) => (a.rank === 5) - (b.rank === 5) || a.level - b.level || a.rank - b.rank || b.year - a.year);

  const stat = (label, count) => {
    const box = el('div', '', 'stat');
    box.append(el('b', count), el('span', label));
    return box;
  };
  const awards = list.filter((a) => a.rank !== 5);
  document.querySelector('#p-stats').replaceChildren(
    stat('Tổng giải', awards.length),
    ...RANKS.map(([label], i) => [label, list.filter((a) => a.rank === i).length])
      .filter(([, count]) => count)
      .map(([label, count]) => stat(label, count)),
  );
  document.querySelector('#p-levels').replaceChildren(...LEVELS
    .map(([label], i) => [label, awards.filter((a) => a.level === i).length])
    .filter(([, count]) => count)
    .map(([label, count]) => el('span', `${label}: ${count}`)));

  document.querySelector('#p-achievements').replaceChildren(...list.map((a) => {
    const li = el('li');
    li.append(el('b', a.name));
    if (a.rank !== 5 && a.level !== 4) li.append(el('span', LEVELS[a.level][0], 'tag'));
    li.append(el('p', a.note));
    return li;
  }));
}

// Bản đã lưu chưa có thành tích thì giữ danh sách trong portfolio-data.js
function usePortfolio(saved) {
  if (!saved) return;
  if (!saved.achievements?.length) delete saved.achievements;
  Object.assign(PORTFOLIO, saved);
  renderPortfolio();
}

renderPortfolio();
