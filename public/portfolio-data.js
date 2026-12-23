// NỘI DUNG PORTFOLIO: chỉ cần sửa file này.
// Lưu ý: web công khai, đừng ghi số điện thoại hay địa chỉ nhà.
const PORTFOLIO = {
  name: 'Họ và tên của bạn',
  title: 'Chức danh / bạn là ai',
  about: 'Vài câu giới thiệu về bản thân.',

  contacts: [
    { label: 'GitHub', text: 'SonHoangVN', link: 'https://github.com/SonHoangVN' },
    { label: 'Email', text: '(điền sau)', link: '' },
  ],

  skills: [
    { group: 'Lập trình', items: ['Kỹ năng 1', 'Kỹ năng 2'] },
    { group: 'Khác', items: ['Kỹ năng 3', 'Kỹ năng 4'] },
  ],

  // type dùng để lọc: đặt tên gì cũng được, nút lọc tự sinh ra
  achievements: [
    { year: '2026', type: 'Cuộc thi', name: 'Thành tích mẫu 1', note: 'Mô tả ngắn' },
    { year: '2025', type: 'Chứng chỉ', name: 'Thành tích mẫu 2', note: 'Mô tả ngắn' },
    { year: '2024', type: 'Cuộc thi', name: 'Thành tích mẫu 3', note: 'Mô tả ngắn' },
  ],

  projects: [
    { name: 'SonHoangVN Hub', note: 'Web hub cá nhân của mình', link: 'https://github.com/SonHoangVN/SonHoangVN_Hub' },
    { name: 'Dự án mẫu', note: 'Mô tả ngắn', link: '' },
  ],
};
