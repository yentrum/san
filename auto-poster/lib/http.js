// fetch có timeout + báo lỗi dễ đọc (kèm nội dung lỗi từ nền tảng)
export class ApiError extends Error {
  constructor(message, status, body) {
    super(message);
    this.status = status;
    this.body = body;
  }
}

function pickMessage(body) {
  if (!body) return '';
  if (typeof body === 'string') return body.slice(0, 300);
  return (
    body.error?.message ||
    body.error?.error_user_msg ||
    body.error_description ||
    (typeof body.error === 'string' ? body.error : '') ||
    body.message ||
    JSON.stringify(body).slice(0, 300)
  );
}

export async function jfetch(url, opts = {}) {
  const { timeout = 60000, ...rest } = opts;
  let res;
  try {
    res = await fetch(url, { ...rest, signal: AbortSignal.timeout(timeout) });
  } catch (e) {
    throw new ApiError(`Không kết nối được ${new URL(url).host}: ${e.message}`, 0);
  }
  const text = await res.text();
  let body;
  try {
    body = text ? JSON.parse(text) : {};
  } catch {
    body = text;
  }
  if (!res.ok) throw new ApiError(`${new URL(url).host} trả lỗi ${res.status}: ${pickMessage(body)}`, res.status, body);
  return body;
}

export const form = (obj) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(obj)) if (v !== undefined && v !== null) p.set(k, String(v));
  return p;
};

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
