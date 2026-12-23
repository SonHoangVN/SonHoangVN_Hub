// Phần tính toán (không đụng tới giao diện)
// Một số là phân số chính xác { n, d } (BigInt) hoặc số gần đúng { f } (số vô tỉ)

const abs = (a) => (a < 0n ? -a : a);
const gcd = (a, b) => (b ? gcd(b, a % b) : abs(a));

function fraction(n, d = 1n) {
  if (d === 0n) throw new Error('Không chia được cho 0');
  if (d < 0n) [n, d] = [-n, -d];
  const g = gcd(n, d);
  // Số quá dài thì chuyển sang gần đúng cho khỏi treo máy
  if ((n / g).toString().length > 300 || (d / g).toString().length > 300) return approx(Number(n / g) / Number(d / g));
  return { n: n / g, d: d / g };
}

function approx(f) {
  if (!Number.isFinite(f)) throw new Error('Số quá lớn hoặc không xác định');
  // Sai số máy tính (vd 1.9999999999999998) thì làm tròn về số nguyên
  const near = Math.round(f);
  if (near !== 0 && Math.abs(f - near) < Math.abs(near) * 1e-13 && Math.abs(near) < 1e15) return { n: BigInt(near), d: 1n };
  return { f };
}

const toFloat = (x) => (x.f !== undefined ? x.f : Number(x.n) / Number(x.d));
const isExact = (x) => x.f === undefined;

function calculate(op, a, b) {
  if (op === '^') return power(a, b);
  if (isExact(a) && isExact(b)) {
    if (op === '+') return fraction(a.n * b.d + b.n * a.d, a.d * b.d);
    if (op === '−') return fraction(a.n * b.d - b.n * a.d, a.d * b.d);
    if (op === '×') return fraction(a.n * b.n, a.d * b.d);
    return fraction(a.n * b.d, a.d * b.n); // ÷ và phân số
  }
  const x = toFloat(a);
  const y = toFloat(b);
  if ((op === '÷' || op === '⁄') && y === 0) throw new Error('Không chia được cho 0');
  return approx(op === '+' ? x + y : op === '−' ? x - y : op === '×' ? x * y : x / y);
}

function power(a, b) {
  if (isExact(a) && isExact(b) && b.d === 1n && abs(b.n) <= 1000n) {
    const e = abs(b.n);
    if (a.n.toString().length * Number(e) < 600) {
      return b.n < 0n ? fraction(a.d ** e, a.n ** e) : fraction(a.n ** e, a.d ** e);
    }
  }
  const result = toFloat(a) ** toFloat(b);
  if (Number.isNaN(result)) throw new Error('Lũy thừa này không xác định');
  return approx(result);
}

// Căn nguyên của một BigInt, trả về null nếu không phải số chính phương
function wholeRoot(value) {
  if (value < 2n) return value;
  let x = BigInt(Math.floor(Math.sqrt(Number(value))));
  for (let i = 0; i < 100; i++) {
    const next = (x + value / x) / 2n;
    if (next === x || next === x + 1n) break;
    x = next;
  }
  return x * x === value ? x : null;
}

function root(a) {
  if (toFloat(a) < 0) throw new Error('Không lấy căn của số âm');
  if (isExact(a)) {
    const n = wholeRoot(a.n);
    const d = wholeRoot(a.d);
    if (n !== null && d !== null) return fraction(n, d);
  }
  return approx(Math.sqrt(toFloat(a)));
}

function trig(name, a, degrees) {
  const angle = degrees ? (toFloat(a) * Math.PI) / 180 : toFloat(a);
  if (name === 'tan' && Math.abs(Math.cos(angle)) < 1e-12) throw new Error('tan không xác định ở góc này');
  const result = Math[name](angle);
  // Các góc đặc biệt cho kết quả đẹp: 0, ±1/2, ±1
  for (const [n, d] of [[0n, 1n], [1n, 2n], [-1n, 2n], [1n, 1n], [-1n, 1n]]) {
    if (Math.abs(result - Number(n) / Number(d)) < 1e-12) return { n, d };
  }
  return approx(result);
}

// Đọc số gõ vào, vd "0.25" thành 1/4
function fromText(text) {
  if (!/^(\d+\.?\d*|\.\d+)$/.test(text)) throw new Error('Số viết chưa đúng');
  const [whole, after = ''] = text.split('.');
  return fraction(BigInt((whole || '0') + after), 10n ** BigInt(after.length));
}

// tokens là danh sách như ['2', '×', 'sin(', '30', ')'] (các chữ số liền nhau đã gộp)
function evaluate(tokens, degrees) {
  let at = 0;
  const peek = () => tokens[at];
  const startsValue = (t) => t !== undefined && (/^[\d.]/.test(t) || t === 'π' || t.endsWith('('));

  function expression() {
    let value = term();
    while (peek() === '+' || peek() === '−') value = calculate(tokens[at++], value, term());
    return value;
  }
  function term() {
    let value = signed();
    for (;;) {
      if (peek() === '×' || peek() === '÷') value = calculate(tokens[at++], value, signed());
      else if (startsValue(peek())) value = calculate('×', value, signed()); // 2π, 3(4+1)
      else return value;
    }
  }
  function signed() {
    if (peek() === '−') { at++; return calculate('×', { n: -1n, d: 1n }, signed()); }
    if (peek() === '+') { at++; return signed(); }
    let value = raised();
    while (peek() === '⁄') { at++; value = calculate('⁄', value, peek() === '−' ? signed() : raised()); }
    return value;
  }
  function raised() {
    let value = atom();
    while (peek() === '²') { at++; value = power(value, { n: 2n, d: 1n }); }
    if (peek() === '^') { at++; value = power(value, peek() === '−' ? signed() : raised()); }
    return value;
  }
  function atom() {
    const token = tokens[at++];
    if (token === undefined) throw new Error('Phép tính chưa gõ xong');
    if (/^[\d.]/.test(token)) return fromText(token);
    if (token === 'π') return { f: Math.PI };
    if (!token.endsWith('(')) throw new Error('Phép tính chưa đúng');
    const inside = expression();
    if (peek() === ')') at++; // quên đóng ngoặc ở cuối thì tự hiểu
    else if (peek() !== undefined) throw new Error('Thiếu dấu )');
    if (token === '(') return inside;
    if (token === '√(') return root(inside);
    return trig(token.slice(0, -1), inside, degrees);
  }

  const result = expression();
  if (at < tokens.length) throw new Error('Phép tính chưa đúng');
  return result;
}

// Cách mỗi 3 chữ số phần nguyên: 1234567.5 -> 1 234 567.5
const GAP = '\u202F';
const group = (digits) => digits.replace(/\B(?=(\d{3})+(?!\d))/g, GAP);
const groupNumber = (text) => {
  const [whole, after] = text.split('.');
  return group(whole) + (after === undefined ? '' : `.${after}`);
};

// Viết số dạng thập phân, kèm cho biết thuộc loại nào
function decimal(x) {
  if (!isExact(x)) {
    const size = Math.abs(x.f);
    let text = x.f.toPrecision(12);
    if (size !== 0 && (size >= 1e15 || size < 1e-9)) text = x.f.toExponential(9);
    else text = String(Number(text));
    const [main, e] = text.split('e');
    return {
      text: (x.f < 0 ? '−' : '') + groupNumber(main.replace('-', '')) + '…' + (e ? ` × 10^${Number(e)}` : ''),
      kind: 'Số gần đúng, thập phân vô hạn không tuần hoàn',
    };
  }
  const sign = x.n < 0n ? '−' : '';
  const n = abs(x.n);
  let rest = n % x.d;
  const whole = group(String(n / x.d));
  if (!rest) return { text: sign + whole, kind: x.d === 1n ? '' : 'Số thập phân hữu hạn' };

  // Chia tay từng chữ số, số dư lặp lại là bắt đầu chu kỳ
  const seen = new Map();
  let digits = '';
  while (rest && !seen.has(rest) && digits.length < 40) {
    seen.set(rest, digits.length);
    rest *= 10n;
    digits += String(rest / x.d);
    rest %= x.d;
  }
  if (!rest) return { text: `${sign}${whole}.${digits}`, kind: 'Số thập phân hữu hạn' };
  if (seen.has(rest)) {
    const from = seen.get(rest);
    return { text: `${sign}${whole}.${digits.slice(0, from)}(${digits.slice(from)})`, kind: 'Vô hạn tuần hoàn, phần trong ngoặc lặp lại' };
  }
  // Chu kỳ quá dài (hoặc số hữu hạn quá nhiều chữ số)
  let odd = x.d;
  while (odd % 2n === 0n) odd /= 2n;
  while (odd % 5n === 0n) odd /= 5n;
  return { text: `${sign}${whole}.${digits}…`, kind: odd === 1n ? 'Số thập phân hữu hạn (còn nữa)' : 'Vô hạn tuần hoàn, chu kỳ dài' };
}

if (typeof module !== 'undefined') module.exports = { evaluate, decimal, fraction, calculate, toFloat, isExact, group };
