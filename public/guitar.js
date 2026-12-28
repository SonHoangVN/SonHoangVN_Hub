// Trang Tab guitar: chọn bài (tìm hoặc gần đây), rồi mở Hợp âm (đệm) hoặc Tab (solo)
let song = null; // bài đang mở
let recentSongs = [];
let searching = 0; // để bỏ qua câu trả lời của lần tìm cũ

function lockGuitar(message) {
  $('#guitar-lock').hidden = false;
  $('#guitar-body').hidden = true;
  $('#guitar-message').textContent = message || '';
}

const status = (text) => { $('#g-status').textContent = text; };

async function callSongs(query = '', method = 'GET', body) {
  const token = localStorage.getItem(CAL_TOKEN);
  if (!token) { lockGuitar(); throw new Error(''); }
  const headers = { 'x-cal-token': token };
  if (body) headers['Content-Type'] = 'application/json';
  const response = await fetch(`/api/songs${query}`, { method, headers, body: body && JSON.stringify(body) });
  const data = await response.json().catch(() => ({}));
  if (response.status === 401) { localStorage.removeItem(CAL_TOKEN); lockGuitar(); throw new Error(''); }
  if (!response.ok) throw new Error(data.error || 'Không gọi được máy chủ.');
  if (data.songs) { recentSongs = data.songs; drawRecent(); }
  return data;
}

function songRow(item, detail, pick) {
  const button = el('button');
  button.type = 'button';
  button.append(el('b', item.title), el('span', detail));
  button.onclick = () => pick(item);
  const li = el('li');
  li.append(button);
  return li;
}

function drawRecent() {
  $('#g-recent-empty').hidden = recentSongs.length > 0;
  $('#g-recent').replaceChildren(...recentSongs.map((item) => songRow(item, item.artist, openSaved)));
}

function showSong(next) {
  song = next;
  $('#g-pick').hidden = true;
  $('#g-song').hidden = false;
  $('#g-panel').hidden = true;
  $('#g-choice').hidden = false;
  $('#g-title').textContent = song.title;
  $('#g-artist').textContent = song.artist;
  status('');
}

async function openSaved(item) {
  status('Đang mở bài…');
  try {
    const { song: saved } = await callSongs(`?id=${encodeURIComponent(item.id)}`);
    showSong(saved);
    callSongs('', 'PUT', { id: saved.id }).catch(() => {}); // đưa bài lên đầu mục Gần đây
  } catch (error) {
    status(error.message);
  }
}

// Chọn một kết quả tìm được: đã lưu rồi thì mở bản đã lưu, chưa thì chép hợp âm về
async function openResult(item) {
  const saved = recentSongs.find((s) => s.id === item.id);
  if (saved) return openSaved(saved);
  status('Đang chép hợp âm…');
  const fresh = { id: item.id, title: item.title, artist: item.artist, source: item.url };
  let problem = '';
  try {
    fresh.chords = (await callSongs(`?url=${encodeURIComponent(item.url)}&sig=${item.sig}`)).chords;
    if (!fresh.chords) problem = 'Không chép được hợp âm từ trang này, bạn mở trang gốc rồi dán vào nhé.';
  } catch (error) {
    problem = error.message;
  }
  showSong({ chords: '', tab: '', ...fresh });
  status(problem);
  // chép được mới lưu, để bài lỗi không nằm trong Gần đây
  if (fresh.chords) callSongs('', 'PUT', fresh).catch((error) => status(error.message));
}

function drawResults(list, note) {
  $('#g-results').replaceChildren(...list.map((item) =>
    songRow(item, item.views ? `${item.artist} · ${item.views} lượt xem` : item.artist, openResult)));
  $('#g-found').hidden = false;
  status(note);
}

async function search(query, useAI) {
  const turn = ++searching;
  status(useAI ? 'AI đang tìm trên mạng…' : 'Đang tìm trên Hợp Âm Chuẩn…');
  $('#g-ai').disabled = true;
  try {
    const { results } = await callSongs(`?${useAI ? 'ai' : 'q'}=${encodeURIComponent(query)}`);
    if (turn !== searching) return;
    if (!results.length && !useAI) return search(query, true);
    drawResults(results, results.length ? '' : 'Không tìm thấy. Thử Google hoặc tự thêm bài nhé.');
  } catch (error) {
    if (turn === searching) drawResults([], error.message);
  }
  $('#g-ai').disabled = false;
}

const google = (words) => `https://www.google.com/search?q=${encodeURIComponent(words)}`;

$('#g-search').onsubmit = (event) => {
  event.preventDefault();
  const query = $('#g-query').value.trim();
  if (!query) return;
  $('#g-google').href = google(`hợp âm ${query}`);
  $('#g-found').hidden = true;
  search(query, false);
};

$('#g-ai').onclick = () => search($('#g-query').value.trim(), true);

$('#g-manual').onclick = () => {
  const title = $('#g-query').value.trim();
  if (title) showSong({ id: `tay-${Date.now()}`, title, artist: '', source: '', chords: '', tab: '' });
};

// Hiện lời: hợp âm trong [ngoặc] hoặc dòng toàn hợp âm thì tô vàng. Chỉ dùng textContent cho an toàn
const CHORD_NAME = /^[A-G][#b]?(maj|min|dim|aug|sus|add|m)?\d{0,2}((sus|add|b|#)\d{1,2})?(\/[A-G][#b]?)?$/;
function chordNodes(text) {
  return text.split('\n').flatMap((line, i) => {
    const words = line.trim().split(/\s+/);
    const parts = words[0] && words.every((w) => CHORD_NAME.test(w))
      ? [el('b', line)]
      : line.split(/(\[[^\]\n]{1,12}\])/).map((part) => (/^\[.+\]$/.test(part) ? el('b', part.slice(1, -1)) : part));
    return i ? ['\n', ...parts] : parts;
  });
}

let panelView = ''; // 'chords' hoặc 'tab'

// Tự cuộn khi đang đàn: tốc độ 1 đến 10, nhớ riêng cho từng bài và từng loại
const SPEED_SAVE = 'shvn-speed';
let speed = 4;
let frame = 0; // khác 0 là đang cuộn
let screenLock = null;
const speeds = () => JSON.parse(localStorage.getItem(SPEED_SAVE) || '{}');

function setSpeed(value) {
  speed = Math.min(10, Math.max(1, value));
  $('#g-speed').textContent = `Tốc độ ${speed}`;
}

function stopScroll() {
  cancelAnimationFrame(frame);
  frame = 0;
  screenLock?.release().catch(() => {});
  screenLock = null;
  $('#g-play').textContent = '▶ Bắt đầu';
}

const atBottom = () => scrollY + innerHeight >= document.documentElement.scrollHeight - 2;

function startScroll() {
  if (atBottom()) window.scrollTo(0, 0); // đàn lại từ đầu
  let before = performance.now();
  let owed = 0; // phần lẻ chưa đủ một điểm ảnh
  const step = (now) => {
    owed += Math.min(now - before, 100) / 1000 * speed * 6;
    before = now;
    if (owed >= 1) {
      window.scrollBy(0, Math.floor(owed)); // cuộn thêm từ chỗ đang đứng, nên vẫn kéo tay được
      owed %= 1;
    }
    if (atBottom()) return stopScroll();
    frame = requestAnimationFrame(step);
  };
  frame = requestAnimationFrame(step);
  $('#g-play').textContent = '⏸ Dừng';
  // giữ màn hình điện thoại không tắt giữa bài
  navigator.wakeLock?.request('screen').then((lock) => { if (frame) screenLock = lock; else lock.release(); }).catch(() => {});
}

// Tab dài hơn màn hình thì ngắt xuống hàng, khỏi phải kéo ngang lúc đang đàn.
// Cả cụm (6 dây và dòng ghi phía trên) bị cắt ở cùng một cột nên vẫn thẳng hàng
function wrapTab(text, width) {
  return text.split(/\n[ \t]*\n/).map((block) => {
    let lines = block.split('\n');
    const string = lines.find((line) => /\|.*-|-{4}/.test(line));
    if (!string) return block;
    let guide = string;
    const rows = [];
    while (lines.some((line) => line.trimEnd().length > width)) {
      const bar = guide.lastIndexOf('|', width - 1) + 1; // ưu tiên cắt ngay sau vạch nhịp
      const cut = bar > width / 2 ? bar : width;
      rows.push(lines.map((line) => line.slice(0, cut)).join('\n'));
      lines = lines.map((line) => line.slice(cut));
      guide = guide.slice(cut);
    }
    return [...rows, lines.join('\n')].filter((row) => row.trim()).join('\n\n');
  }).join('\n\n');
}

function fitTab() {
  const box = $('#g-text');
  if (panelView !== 'tab' || box.hidden) return;
  const pen = document.createElement('canvas').getContext('2d');
  pen.font = getComputedStyle(box).font; // đo bề rộng một chữ để biết mỗi hàng chứa được bao nhiêu
  box.textContent = wrapTab(song.tab.replace(/\r/g, ''), Math.max(20, Math.floor(box.clientWidth / pen.measureText('-').width) - 1));
}
addEventListener('resize', () => { if (!$('#g-panel').hidden) fitTab(); });

function drawPanel(editing) {
  const text = song[panelView];
  const tabView = panelView === 'tab';
  stopScroll();
  setSpeed(speeds()[`${song.id}:${panelView}`] || 4);
  $('#g-panel-title').textContent = tabView ? 'Tab' : 'Hợp âm';
  $('#g-text').className = tabView ? 'tab-text' : 'chord-text';
  $('#g-text').replaceChildren(...(tabView ? [text] : chordNodes(text)));
  $('#g-text').hidden = editing || !text;
  $('#g-none').hidden = editing || Boolean(text);
  $('#g-none').textContent = tabView ? 'Chưa có tab. Tìm ở link bên dưới rồi bấm "Sửa" để dán vào.' : 'Chưa có hợp âm. Bấm "Sửa" để dán vào.';
  $('#g-edit-form').hidden = !editing;
  $('#g-edit').hidden = editing;
  $('#g-input').value = text;
  $('#g-input').maxLength = tabView ? 30000 : 20000;
  $('#g-player').hidden = editing || !text;
  fitTab();

  const name = `${song.title} ${song.artist}`.trim();
  const links = tabView
    ? [['Songsterr', `https://www.songsterr.com/?pattern=${encodeURIComponent(name)}`], ['Google', google(`guitar tab ${name}`)]]
    : [...(song.source ? [['Mở trang gốc', song.source]] : []), ['Google', google(`hợp âm ${name}`)]];
  $('#g-links').replaceChildren(...links.map(([label, href]) => {
    const a = el('a', label, 'btn ghost');
    a.href = href;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    return a;
  }));
}

// Phóng to nút ra cả màn hình rồi mới hiện nội dung, giống các nút ngoài Hub
async function openPanel(button) {
  if (moving) return;
  moving = true;
  panelView = button.dataset.view;
  const layer = cover(button.querySelector('h2').textContent);
  await layer.animate([{ transform: shrunk(button.getBoundingClientRect()) }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.5, 0, .2, 1)', fill: 'forwards' }).finished;
  $('#g-choice').hidden = true;
  $('#g-panel').hidden = false;
  drawPanel(false);
  window.scrollTo(0, 0);
  await layer.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 280, fill: 'forwards' }).finished;
  layer.remove();
  moving = false;
}

// Thu màn hình về đúng nút đã bấm
async function closePanel() {
  if (moving) return;
  moving = true;
  stopScroll();
  $('#g-player').hidden = true;
  const button = $(`#g-choice [data-view="${panelView}"]`);
  const layer = cover(button.querySelector('h2').textContent);
  await layer.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, fill: 'forwards' }).finished;
  $('#g-panel').hidden = true;
  $('#g-choice').hidden = false;
  status('');
  await layer.animate([{ transform: 'none', opacity: 1 }, { transform: shrunk(button.getBoundingClientRect()), opacity: 0 }], { duration: 420, easing: 'cubic-bezier(.5, 0, .2, 1)', fill: 'forwards' }).finished;
  layer.remove();
  moving = false;
}

$$('#g-choice .tile').forEach((button) => { button.onclick = () => openPanel(button); });
$('#g-close').onclick = closePanel;
$('#g-edit').onclick = () => drawPanel(true);
$('#g-cancel').onclick = () => drawPanel(false);

$('#g-edit-form').onsubmit = async (event) => {
  event.preventDefault();
  const save = $('#g-edit-form button');
  save.disabled = true;
  try {
    const value = $('#g-input').value;
    const { song: saved } = await callSongs('', 'PUT', { ...song, [panelView]: value });
    song = saved;
    status('Đã lưu.');
    drawPanel(false);
  } catch (error) {
    status(error.message); // chữ vẫn còn trong ô nhập
  }
  save.disabled = false;
};

function changeSpeed(by) {
  setSpeed(speed + by);
  localStorage.setItem(SPEED_SAVE, JSON.stringify({ ...speeds(), [`${song.id}:${panelView}`]: speed }));
}

$('#g-play').onclick = () => (frame ? stopScroll() : startScroll());
$('#g-slower').onclick = () => changeSpeed(-1);
$('#g-faster').onclick = () => changeSpeed(1);
// Máy tính: phím cách để chạy hoặc dừng
addEventListener('keydown', (event) => {
  if (event.code !== 'Space' || $('#guitar').hidden || $('#g-song').hidden || $('#g-player').hidden || event.target.matches('input, textarea, button, a')) return;
  event.preventDefault();
  $('#g-play').click();
});
// rời trang hay tắt màn hình thì dừng
addEventListener('hashchange', stopScroll);
document.addEventListener('visibilitychange', () => { if (document.hidden) stopScroll(); });

$('#g-back').onclick = () => {
  stopScroll();
  $('#g-song').hidden = true;
  $('#g-pick').hidden = false;
  status('');
};

$('#g-delete').onclick = () => {
  const ask = $('#g-ask');
  ask.returnValue = '';
  ask.onclose = async () => {
    if (ask.returnValue !== 'yes') return;
    try {
      await callSongs(`?id=${encodeURIComponent(song.id)}`, 'DELETE');
      $('#g-back').onclick();
    } catch (error) {
      status(error.message);
    }
  };
  ask.showModal();
};

function loadGuitar() {
  if (!localStorage.getItem(CAL_TOKEN)) return lockGuitar();
  $('#guitar-lock').hidden = true;
  $('#guitar-body').hidden = false;
  callSongs().catch((error) => status(error.message));
}

$('#guitar-lock').onsubmit = async (event) => {
  event.preventDefault();
  try {
    await unlock($('#guitar-password').value);
    $('#guitar-password').value = '';
    loadGuitar();
  } catch (error) {
    lockGuitar(error.message);
  }
};

addEventListener('hashchange', () => { if (location.hash === '#guitar') loadGuitar(); });
if (location.hash === '#guitar') loadGuitar();
