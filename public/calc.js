// Giao diện máy tính và lịch sử tính toán
const CALC_STORE = 'shvn-calc';
let tokens = []; // phép tính đang gõ
let answer = null; // kết quả vừa tính
let asFraction = false;
let degrees = true;
let done = false; // vừa bấm = thì số mới gõ vào sẽ bắt đầu phép tính mới
let past = JSON.parse(localStorage.getItem(CALC_STORE) || '[]');

const isNumber = (t) => /^[\d.]+$/.test(t);
const written = (list) => list.map((t) => (isNumber(t) ? groupNumber(t) : t)).join('');

// Phân số viết tử trên, mẫu dưới
function fractionView(x) {
  const view = el('span', '', 'frac-row');
  const stack = el('span', '', 'frac');
  stack.append(el('span', group(String(x.n < 0n ? -x.n : x.n))), el('span', group(String(x.d))));
  if (x.n < 0n) view.append('−');
  view.append(stack);
  return view;
}

function show(message = '') {
  $('#expr').textContent = written(tokens) || '0';
  $('#expr').scrollLeft = $('#expr').scrollWidth;
  const out = $('#result');
  out.replaceChildren();
  $('#calc-hint').textContent = message;
  if (!answer) return;
  if (asFraction && isExact(answer) && answer.d !== 1n) {
    out.append('= ', fractionView(answer));
    $('#calc-hint').textContent = message || 'Phân số tối giản';
  } else {
    const { text, kind } = decimal(answer);
    out.textContent = `= ${text}`;
    $('#calc-hint').textContent = message || kind;
  }
}

// Kết quả cũ đưa lại vào phép tính (giữ đúng giá trị phân số)
function asTokens(x) {
  if (!isExact(x)) {
    const list = [...(Math.abs(x.f).toFixed(15).replace(/\.?0+$/, '') || '0')].join('');
    return x.f < 0 ? ['(', '−', list, ')'] : [list];
  }
  const n = String(x.n < 0n ? -x.n : x.n);
  const list = x.d === 1n ? [n] : [n, '⁄', String(x.d)];
  if (x.n < 0n) return ['(', '−', ...list, ')'];
  return x.d === 1n ? list : ['(', ...list, ')'];
}

const save = (x) => (isExact(x) ? { n: String(x.n), d: String(x.d) } : { f: x.f });
const load = (x) => (x.f === undefined ? { n: BigInt(x.n), d: BigInt(x.d) } : x);

function remember(label) {
  past.unshift({ label, value: save(answer) });
  past = past.slice(0, 30);
  localStorage.setItem(CALC_STORE, JSON.stringify(past));
  drawPast();
}

function drawPast() {
  $('#calc-past').replaceChildren(...past.map((item) => {
    const value = load(item.value);
    const button = el('button');
    button.type = 'button';
    button.append(el('span', item.label), el('b', `= ${decimal(value).text}`));
    button.onclick = () => insert(asTokens(value)); // bấm để dùng lại đáp án
    const li = el('li');
    li.append(button);
    return li;
  }));
  $('#calc-empty').hidden = past.length > 0;
  $('#calc-clear').hidden = !past.length;
}

function insert(list) {
  if (done) { tokens = []; answer = null; done = false; }
  for (const token of list) {
    const last = tokens[tokens.length - 1];
    // Gộp các chữ số liền nhau thành một số
    if (isNumber(token) && last && isNumber(last) && list.length === 1) {
      if (!(token === '.' && last.includes('.'))) tokens[tokens.length - 1] = last + token;
    } else tokens.push(token === '.' ? '0.' : token);
  }
  show();
}

function compute() {
  if (!tokens.length) return null;
  try {
    return evaluate(tokens, degrees);
  } catch (error) {
    answer = null;
    show(error.message);
    return null;
  }
}

const KEYS = { 'x²': '²', 'xʸ': '^', 'a⁄b': '⁄', '√': '√(', sin: 'sin(', cos: 'cos(', tan: 'tan(' };
const AFTER = ['+', '−', '×', '÷', '²', '^', '⁄']; // phím dùng tiếp kết quả cũ

function press(key) {
  if (key === 'C') { tokens = []; answer = null; done = false; return show(); }
  if (key === '⌫') {
    const last = tokens.pop();
    if (last && isNumber(last) && last.length > 1) tokens.push(last.slice(0, -1));
    answer = null;
    done = false;
    return show();
  }
  if (key === 'DEG' || key === 'RAD') {
    degrees = !degrees;
    $('#mode').textContent = degrees ? 'DEG' : 'RAD';
    return show(degrees ? 'Góc tính bằng độ' : 'Góc tính bằng radian');
  }
  if (key === '=') {
    const result = compute();
    if (!result) return;
    answer = result;
    done = true;
    remember(written(tokens));
    return show();
  }
  if (key === 'S⇔D') {
    if (!done) { press('='); if (!answer) return; }
    if (!isExact(answer)) return show('Số vô tỉ (không tuần hoàn) nên không viết thành phân số được');
    if (answer.d === 1n) return show('Đây là số nguyên');
    asFraction = !asFraction;
    return show();
  }
  if (key === '°⇄rad') {
    const value = done ? answer : compute();
    if (!value) return show(degrees ? 'Gõ số độ rồi bấm để đổi sang radian' : 'Gõ số radian rồi bấm để đổi sang độ');
    done = true;
    if (degrees) {
      // độ -> radian: viết theo π cho đẹp
      const part = calculate('÷', value, { n: 180n, d: 1n });
      answer = calculate('×', part, { f: Math.PI });
      const label = `${decimal(value).text}° sang rad`;
      remember(label);
      if (!isExact(part)) return show();
      const top = part.n === 1n ? '' : part.n === -1n ? '−' : decimal({ n: part.n, d: 1n }).text;
      const pi = part.n === 0n ? '0' : `${top}π${part.d === 1n ? '' : `/${group(String(part.d))}`}`;
      return show(`${label}: ${pi} rad`);
    }
    answer = evaluate([...asTokens(value), '×', '180', '÷', 'π'], false);
    const label = `${decimal(value).text} rad sang độ`;
    remember(label);
    return show(label);
  }
  if (key === 'Ans') return past.length ? insert(asTokens(load(past[0].value))) : show('Chưa có đáp án cũ');

  const token = KEYS[key] || key;
  if (done && AFTER.includes(token) && answer) { tokens = asTokens(answer); answer = null; done = false; }
  return insert([token]);
}

$$('.keys button').forEach((button) => { button.onclick = () => press(button.textContent); });
$('#calc-clear').onclick = () => { past = []; localStorage.removeItem(CALC_STORE); drawPast(); };

// Gõ bằng bàn phím khi đang ở trang Máy tính
const TYPED = { '*': '×', '/': '÷', '-': '−', Enter: '=', '=': '=', Backspace: '⌫', Escape: 'C', '^': 'xʸ', ',': '.', p: 'π' };
addEventListener('keydown', (event) => {
  if ($('#calc').hidden || event.ctrlKey || event.metaKey || event.altKey || event.target.matches('input, textarea')) return;
  const key = TYPED[event.key] || (/^[\d.+()]$/.test(event.key) ? event.key : '');
  if (!key) return;
  event.preventDefault();
  press(key);
});

drawPast();
show();
