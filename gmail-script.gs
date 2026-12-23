// Dán đoạn này vào script.google.com của TỪNG tài khoản Gmail, rồi Triển khai thành "Ứng dụng web"
// Đổi KHOA thành một chuỗi dài tự nghĩ ra (ít nhất 20 chữ và số), KHÔNG đưa khóa thật lên GitHub
const KHOA = 'DOI-CHUOI-NAY';

function doGet(e) {
  if (KHOA === 'DOI-CHUOI-NAY' || e.parameter.key !== KHOA) return tra({ error: 'Sai khóa' });

  // Chỉ đọc: 20 cuộc thư mới nhất trong hộp thư đến
  const mails = GmailApp.getInboxThreads(0, 20).map(function (thread) {
    const messages = thread.getMessages();
    const last = messages[messages.length - 1];
    return {
      id: thread.getId(),
      from: last.getFrom(),
      subject: thread.getFirstMessageSubject(),
      date: last.getDate().toISOString(),
      body: last.getPlainBody().slice(0, 4000),
      unread: thread.isUnread(),
    };
  });
  return tra({ email: Session.getEffectiveUser().getEmail(), mails: mails });
}

function tra(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}
