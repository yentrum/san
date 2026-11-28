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
    autoReply: false, // true = tự gửi trả lời; false = chỉ soạn nháp chờ duyệt
    syncMinutes: 5,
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
