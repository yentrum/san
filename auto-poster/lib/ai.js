// Claude API: viết content theo từng nền tảng + soạn trả lời comment/CSKH theo giọng page
import { jfetch } from './http.js';
import { LIMITS } from './platforms/index.js';

const URL_ = () => (process.env.ANTHROPIC_BASE_URL || 'https://api.anthropic.com') + '/v1/messages';

async function ask(system, user, maxTokens = 2000) {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) throw new Error('Chưa cài ANTHROPIC_API_KEY trên server');
  const r = await jfetch(URL_(), {
    method: 'POST',
    headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({ model: process.env.CLAUDE_MODEL || 'claude-sonnet-5-5', max_tokens: maxTokens, system, messages: [{ role: 'user', content: user }] }),
  });
  return (r.content || []).map((b) => b.text || '').join('');
}

function parseJson(text) {
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) throw new Error('AI không trả về JSON hợp lệ');
  return JSON.parse(m[0]);
}

const persona = (s) =>
  `Bạn là biên tập viên của một page Facebook chia sẻ ứng dụng AI cho seller thương mại điện tử và người làm affiliate tại Việt Nam.
Về page: ${s.brand || '(chưa mô tả)'}
Giọng văn: ${s.tone}
Quy tắc bắt buộc: ${s.rules}
Hashtag ưa dùng: ${s.hashtags || '(không có)'}
Viết tiếng Việt tự nhiên, không sáo rỗng.`;

const GUIDE = {
  facebook: 'Bài dài vừa, mở đầu bằng 1 câu hook, chia đoạn ngắn, kết bằng câu hỏi hoặc CTA, 0-3 hashtag.',
  instagram: `Caption tối đa ${LIMITS.instagram} ký tự, hook ở dòng đầu, 5-10 hashtag cuối bài.`,
  threads: `Tối đa ${LIMITS.threads} ký tự, giọng trò chuyện, không hashtag hoặc tối đa 1.`,
  youtube: 'Có "title" ≤ 100 ký tự giàu từ khoá; "text" là mô tả ngắn 2-4 dòng + hashtag, video dọc dưới 60 giây.',
  tiktok: 'Có "title" là caption ≤ 150 ký tự, hook mạnh, 3-5 hashtag trend phù hợp.',
};

export async function generateContent({ topic, platforms, brief, settings }) {
  const want = platforms.map((p) => `- ${p}: ${GUIDE[p] || ''}`).join('\n');
  const out = await ask(
    persona(settings),
    `Chủ đề bài đăng: ${topic}
Ghi chú thêm: ${brief || '(không)'}

Viết nội dung riêng cho từng nền tảng sau:
${want}

Chỉ trả về JSON đúng dạng:
{"variants":{"<nền tảng>":{"title":"(chỉ YouTube/TikTok, còn lại để rỗng)","text":"..."}},
 "image_prompt":"mô tả ảnh minh hoạ để tạo bằng AI (tiếng Anh, chi tiết)",
 "video_prompt":"mô tả video dọc 9:16 ngắn 8-15 giây (tiếng Anh, chi tiết)"}`,
    3000
  );
  const j = parseJson(out);
  for (const [p, v] of Object.entries(j.variants || {})) if (v.text && LIMITS[p]) v.text = v.text.slice(0, LIMITS[p]);
  return j;
}

export async function draftReply({ comment, postText, platform, settings }) {
  const out = await ask(
    persona(settings),
    `Khách ${comment.author} bình luận dưới bài trên ${platform}.
Nội dung bài: """${(postText || '').slice(0, 800)}"""
Bình luận: """${comment.text.slice(0, 600)}"""

Soạn câu trả lời ngắn (1-3 câu) đúng giọng page. Nếu khách khiếu nại, đòi hoàn tiền, hỏi giá/chính sách chưa có trong mô tả page, nội dung nhạy cảm/chính trị/pháp lý, hoặc bạn không chắc câu trả lời đúng: đặt needs_human=true.
Nếu là spam/quảng cáo/chửi bới: skip=true và không trả lời.
Chỉ trả về JSON: {"reply":"...","needs_human":false,"skip":false,"reason":"lý do ngắn"}`,
    600
  );
  const j = parseJson(out);
  return { reply: String(j.reply || '').slice(0, LIMITS[platform] || 500), needsHuman: !!j.needs_human, skip: !!j.skip, reason: j.reason || '' };
}
