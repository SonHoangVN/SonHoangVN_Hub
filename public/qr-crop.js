// Tìm mã QR trong ảnh rồi cắt lại thành ảnh vuông chỉ có mã (dùng thư viện jsQR)

// Thư viện nặng 256KB nên chỉ tải lúc cần đọc QR
let qrLibrary;
function loadQrLibrary() {
  qrLibrary ||= new Promise((done, fail) => {
    const script = el('script');
    script.src = 'vendor/jsQR.js';
    script.onload = done;
    script.onerror = () => { qrLibrary = null; script.remove(); fail(new Error('Không tải được thư viện QR')); };
    document.head.append(script);
  });
  return qrLibrary;
}

function toCanvas(source, width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const draw = canvas.getContext('2d', { willReadFrequently: true });
  draw.fillStyle = '#fff';
  draw.fillRect(0, 0, width, height);
  draw.drawImage(source, 0, 0, width, height);
  return canvas;
}

// Thử ở vài kích thước vì ảnh quá to hay quá nhỏ đều có thể không đọc được
function findQr(source) {
  const longest = Math.max(source.width, source.height);
  for (const size of [1200, 900, 600, 400]) {
    const scale = Math.min(1, size / longest);
    const canvas = toCanvas(source, Math.round(source.width * scale), Math.round(source.height * scale));
    const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
    const found = jsQR(pixels.data, canvas.width, canvas.height);
    if (found) return { ...found, scale };
  }
  return null;
}

// Trả về ảnh đã cắt, hoặc null nếu không chắc chắn (khi đó dùng ảnh gốc)
function cropQr(source) {
  const found = findQr(source);
  if (!found) return null;
  const { topLeftCorner: a, topRightCorner: b, bottomLeftCorner: c, bottomRightCorner: d } = found.location;
  const xs = [a.x, b.x, c.x, d.x].map((x) => x / found.scale);
  const ys = [a.y, b.y, c.y, d.y].map((y) => y / found.scale);
  const side = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
  const centerX = (Math.min(...xs) + Math.max(...xs)) / 2;
  const centerY = (Math.min(...ys) + Math.max(...ys)) / 2;
  const take = side * 1.04; // lấy dư một chút để không mất mép mã

  const out = 700;
  const border = out * 0.07; // viền trắng để máy quét nhận được
  const canvas = toCanvas(document.createElement('canvas'), out, out);
  const draw = canvas.getContext('2d');
  draw.drawImage(source, centerX - take / 2, centerY - take / 2, take, take, border, border, out - 2 * border, out - 2 * border);

  // Kiểm tra lại: ảnh cắt ra phải quét được và đúng nội dung cũ
  const check = findQr(canvas);
  return check && check.data === found.data ? canvas.toDataURL('image/jpeg', 0.92) : null;
}
