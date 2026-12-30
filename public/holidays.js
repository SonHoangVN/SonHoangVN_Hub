// Ngày lễ, ngày đặc biệt của Việt Nam, tự tính cho mọi năm (không cần mạng)
// Phần đổi ngày dương sang âm lịch theo thuật toán của Hồ Ngọc Đức, múi giờ +7

const RAD = Math.PI / 180;
const julian = (year, month, day) => Date.UTC(year, month - 1, day) / 86400000 + 2440588;

// Ngày bắt đầu (mùng 1) của tuần trăng thứ k
function newMoon(k) {
  const T = k / 1236.85;
  const T2 = T * T;
  const T3 = T2 * T;
  const M = (359.2242 + 29.10535608 * k - 0.0000333 * T2 - 0.00000347 * T3) * RAD;
  const Mp = (306.0253 + 385.81691806 * k + 0.0107306 * T2 + 0.00001236 * T3) * RAD;
  const F = (21.2964 + 390.67050646 * k - 0.0016528 * T2 - 0.00000239 * T3) * RAD;
  const mean = 2415020.75933 + 29.53058868 * k + 0.0001178 * T2 - 0.000000155 * T3
    + 0.00033 * Math.sin((166.56 + 132.87 * T - 0.009173 * T2) * RAD);
  const fix = (0.1734 - 0.000393 * T) * Math.sin(M) + 0.0021 * Math.sin(2 * M) - 0.4068 * Math.sin(Mp)
    + 0.0161 * Math.sin(2 * Mp) - 0.0004 * Math.sin(3 * Mp) + 0.0104 * Math.sin(2 * F) - 0.0051 * Math.sin(M + Mp)
    - 0.0074 * Math.sin(M - Mp) + 0.0004 * Math.sin(2 * F + M) - 0.0004 * Math.sin(2 * F - M)
    - 0.0006 * Math.sin(2 * F + Mp) + 0.001 * Math.sin(2 * F - Mp) + 0.0005 * Math.sin(2 * Mp + M);
  const delta = -0.000278 + 0.000265 * T + 0.000262 * T2;
  return Math.floor(mean + fix - delta + 0.5 + 7 / 24);
}

// Mặt trời đang ở cung nào (0-11), dùng để biết tháng nhuận
function sunSector(day) {
  const T = (day - 2451545.5 - 7 / 24) / 36525;
  const M = (357.5291 + 35999.0503 * T - 0.0001559 * T * T - 0.00000048 * T * T * T) * RAD;
  const mean = 280.46645 + 36000.76983 * T + 0.0003032 * T * T;
  const fix = (1.9146 - 0.004817 * T - 0.000014 * T * T) * Math.sin(M)
    + (0.019993 - 0.000101 * T) * Math.sin(2 * M) + 0.00029 * Math.sin(3 * M);
  return Math.floor(((((mean + fix) % 360) + 360) % 360) / 30);
}

// Mùng 1 tháng 11 âm của một năm
function month11(year) {
  const k = Math.floor((julian(year, 12, 31) - 2415021) / 29.530588853);
  const start = newMoon(k);
  return sunSector(start) >= 9 ? newMoon(k - 1) : start;
}

function leapOffset(a11) {
  const k = Math.floor((a11 - 2415021.076998695) / 29.530588853 + 0.5);
  let i = 1;
  let sector = sunSector(newMoon(k + i));
  let last;
  do {
    last = sector;
    i++;
    sector = sunSector(newMoon(k + i));
  } while (sector !== last && i < 14);
  return i - 1;
}

// Trả về { day, month, leap } âm lịch của một ngày dương
function toLunar(year, month, day) {
  const today = julian(year, month, day);
  const k = Math.floor((today - 2415021.076998695) / 29.530588853);
  let start = newMoon(k + 1);
  if (start > today) start = newMoon(k);
  let a11 = month11(year);
  let b11 = a11;
  if (a11 >= start) a11 = month11(year - 1);
  else b11 = month11(year + 1);
  const diff = Math.floor((start - a11) / 29);
  let lunarMonth = diff + 11;
  let leap = false;
  if (b11 - a11 > 365) {
    const offset = leapOffset(a11);
    if (diff >= offset) {
      lunarMonth = diff + 10;
      leap = diff === offset;
    }
  }
  return { day: today - start + 1, month: lunarMonth > 12 ? lunarMonth - 12 : lunarMonth, leap };
}

// Khóa là "ngày/tháng"
const SOLAR_DAYS = {
  '1/1': 'Tết Dương lịch', '14/2': 'Lễ tình nhân Valentine', '8/3': 'Quốc tế Phụ nữ', '26/3': 'Thành lập Đoàn TNCS',
  '30/4': 'Giải phóng miền Nam', '1/5': 'Quốc tế Lao động', '19/5': 'Sinh nhật Bác Hồ', '1/6': 'Quốc tế Thiếu nhi',
  '27/7': 'Thương binh Liệt sĩ', '2/9': 'Quốc khánh', '20/10': 'Phụ nữ Việt Nam', '31/10': 'Halloween',
  '20/11': 'Nhà giáo Việt Nam', '22/12': 'Quân đội Nhân dân Việt Nam', '24/12': 'Đêm Giáng sinh', '25/12': 'Lễ Giáng sinh',
  '31/12': 'Giao thừa Tết Dương lịch',
};
const LUNAR_DAYS = {
  '1/1': 'Mùng 1 Tết Nguyên đán', '2/1': 'Mùng 2 Tết', '3/1': 'Mùng 3 Tết', '15/1': 'Rằm tháng Giêng',
  '10/3': 'Giỗ Tổ Hùng Vương', '15/4': 'Lễ Phật Đản', '5/5': 'Tết Đoan Ngọ', '15/7': 'Lễ Vu Lan',
  '15/8': 'Tết Trung Thu', '23/12': 'Ông Công Ông Táo',
};

const holidayCache = {};

// Các ngày lễ trong một năm, cùng dạng với sự kiện Google Calendar
function holidaysOf(year) {
  if (holidayCache[year]) return holidayCache[year];
  const list = [];
  for (const date = new Date(year, 0, 1); date.getFullYear() === year; date.setDate(date.getDate() + 1)) {
    const d = date.getDate();
    const m = date.getMonth() + 1;
    const lunar = toLunar(year, m, d);
    const next = new Date(year, date.getMonth(), d + 1);
    const tomorrow = toLunar(next.getFullYear(), next.getMonth() + 1, next.getDate());
    const names = [SOLAR_DAYS[`${d}/${m}`], !lunar.leap && LUNAR_DAYS[`${lunar.day}/${lunar.month}`]];
    // giao thừa là ngày cuối năm âm, có năm 29 có năm 30 tháng Chạp
    if (tomorrow.day === 1 && tomorrow.month === 1 && !tomorrow.leap) names.push('Giao thừa (Tất niên)');
    for (const title of names.filter(Boolean)) {
      list.push({
        title, start: dayKey(date), end: dayKey(next), allDay: true, location: '', holiday: true,
        description: `Âm lịch: ngày ${lunar.day} tháng ${lunar.month}${lunar.leap ? ' nhuận' : ''}.`,
      });
    }
  }
  return (holidayCache[year] = list);
}
