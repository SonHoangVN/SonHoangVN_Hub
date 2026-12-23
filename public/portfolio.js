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

showFilters();
}

// Thành tích: lọc theo type
function showAchievements(type) {
  const list = PORTFOLIO.achievements.filter((a) => type === 'Tất cả' || a.type === type);
  document.querySelector('#p-achievements').replaceChildren(...list.map((a) => {
    const li = el('li');
    li.append(el('b', a.year), el('span', a.name), el('p', `${a.type} · ${a.note}`));
    return li;
  }));
  document.querySelectorAll('#p-filters button').forEach((b) => b.classList.toggle('active', b.textContent === type));
}
function showFilters() {
document.querySelector('#p-filters').replaceChildren(
  ...['Tất cả', ...new Set(PORTFOLIO.achievements.map((a) => a.type))].map((type) => {
    const button = el('button', type);
    button.onclick = () => showAchievements(type);
    return button;
  }),
);
showAchievements('Tất cả');
}

renderPortfolio();
