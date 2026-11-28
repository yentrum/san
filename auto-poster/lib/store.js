// Lưu dữ liệu vào 1 file JSON (đủ cho 1 page / vài chục bài mỗi ngày). Ghi nguyên tử, quyền 600 vì chứa token.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export const DATA_DIR = path.resolve(process.env.DATA_DIR || './data');
export const MEDIA_DIR = path.join(DATA_DIR, 'media');
const FILE = path.join(DATA_DIR, 'db.json');

const defaults = () => ({
  settings: {
    brand: '', // mô tả page, sản phẩm, đối tượng khách
    tone: 'Thân thiện, gần gũi, xưng "em", gọi khách là "chị/anh"',
    rules: 'Không hứa hẹn thu nhập. Không cam kết hiệu quả tuyệt đối. Không bịa số liệu.',
    hashtags: '',
    aiMode: 'off', // 'off' = viết bằng mẫu + luật (miễn phí); 'claude' = dùng Claude API (tốn token)
    autoReply: false, // true = tự gửi trả lời; false = chỉ soạn nháp chờ duyệt
    syncMinutes: 5,
    hooks: [
      'Bạn đã biết cách {tận dụng|ứng dụng|dùng} {chude} chưa?',
      '{Bí quyết|Mẹo nhỏ} về {chude} mà seller nào cũng nên biết',
      'Mình vừa thử {chude} và kết quả bất ngờ',
    ],
    ctas: [
      'Lưu bài lại để dùng dần nhé!',
      '{Chị|Anh|Bạn} thấy hữu ích thì {để lại comment|chia sẻ cho bạn bè} nha.',
      'Muốn mình làm hướng dẫn chi tiết, comment "CÓ" nhé!',
    ],
    replyRules: [
      { keywords: ['giá', 'bao nhiêu', 'báo giá'], reply: 'Dạ {chị|anh|bạn} nhắn tin riêng cho page, em gửi thông tin chi tiết ngay nhé ạ!' },
      { keywords: ['link', 'mua ở đâu', 'cách mua', 'địa chỉ'], reply: 'Dạ em gửi {chị|anh|bạn} qua tin nhắn riêng nhé ạ!' },
      { keywords: ['cảm ơn', 'hữu ích', 'hay quá', 'tuyệt'], reply: '{Cảm ơn|Em cảm ơn} {chị|anh|bạn} đã ủng hộ page ạ ❤️' },
      { keywords: ['khoá học', 'khóa học', 'đăng ký', 'học phí'], reply: 'Dạ {chị|anh|bạn} nhắn tin page để được tư vấn lộ trình phù hợp nhé ạ!' },
    ],
    safety: {
      minGapMinutes: 30, // giãn cách tối thiểu giữa 2 bài trên cùng 1 tài khoản
      maxPerDay: 6, // tối đa bài / 24 giờ / tài khoản (0 = không giới hạn)
      jitterMinutes: 4, // lệch ngẫu nhiên khi đến giờ hẹn, tránh đăng đúng phút tròn như máy
      replyDelayMin: 2, // tự trả lời comment sau 2-8 phút như người thật
      replyDelayMax: 8,
      maxRepliesPerHour: 15, // trần số lượt tự trả lời / giờ / tài khoản
    },
  },
  accounts: [],
  posts: [],
  inbox: [],
});

let db = null;

export function load() {
  fs.mkdirSync(MEDIA_DIR, { recursive: true });
  if (fs.existsSync(FILE)) {
    const saved = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    const d = defaults();
    db = { ...d, ...saved, settings: { ...d.settings, ...saved.settings } };
  } else {
    db = defaults();
    save();
  }
  return db;
}

export function getDb() {
  if (!db) load();
  return db;
}

export function save() {
  const tmp = FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2), { mode: 0o600 });
  fs.renameSync(tmp, FILE);
}

export const newId = () => crypto.randomUUID();
