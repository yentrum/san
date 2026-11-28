// YouTube / Shorts: tải video lên (resumable upload) + đọc & trả lời bình luận
import { jfetch, form } from '../http.js';
import { readMedia } from '../media.js';

const TOKEN_URL = () => process.env.GOOGLE_TOKEN_URL || 'https://oauth2.googleapis.com/token';
const API = () => process.env.YT_API || 'https://www.googleapis.com/youtube/v3';
const UPLOAD = () => process.env.YT_UPLOAD || 'https://www.googleapis.com/upload/youtube/v3/videos';

async function accessToken(a) {
  const { clientId, clientSecret, refreshToken } = a.creds;
  const r = await jfetch(TOKEN_URL(), { method: 'POST', body: form({ client_id: clientId, client_secret: clientSecret, refresh_token: refreshToken, grant_type: 'refresh_token' }) });
  return r.access_token;
}

export default {
  id: 'youtube',
  label: 'YouTube Shorts',
  caps: { image: false, video: true, comments: true, needsVideo: true },
  fields: [
    { key: 'clientId', label: 'OAuth Client ID' },
    { key: 'clientSecret', label: 'OAuth Client Secret', secret: true },
    { key: 'refreshToken', label: 'Refresh Token', secret: true, help: 'Scope: youtube.upload, youtube.force-ssl. Dự án Google Cloud chưa được audit thì video đăng lên sẽ bị khoá ở chế độ riêng tư.' },
    { key: 'privacy', label: 'Chế độ (public/unlisted/private)', default: 'public' },
  ],

  async verify(a) {
    const t = await accessToken(a);
    const r = await jfetch(`${API()}/channels?part=snippet&mine=true`, { headers: { Authorization: `Bearer ${t}` } });
    return `Kênh: ${r.items?.[0]?.snippet?.title || '(không rõ)'}`;
  },

  async publish(a, { text, title, media = [] }) {
    const video = media.find((m) => m.type === 'video');
    if (!video) throw new Error('YouTube cần 1 video');
    const t = await accessToken(a);
    const file = await readMedia(video.url);
    let desc = text || '';
    if (!/#shorts/i.test(`${title} ${desc}`)) desc += '\n\n#Shorts';
    const meta = {
      snippet: { title: (title || text || 'Video mới').slice(0, 100), description: desc.slice(0, 5000) },
      status: { privacyStatus: a.creds.privacy || 'public', selfDeclaredMadeForKids: false },
    };
    const init = await fetch(`${UPLOAD()}?uploadType=resumable&part=snippet,status`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': file.type, 'X-Upload-Content-Length': String(file.size) },
      body: JSON.stringify(meta),
      signal: AbortSignal.timeout(60000),
    });
    if (!init.ok) throw new Error(`YouTube từ chối khởi tạo upload (${init.status}): ${(await init.text()).slice(0, 300)}`);
    const loc = init.headers.get('location');
    if (!loc) throw new Error('YouTube không trả địa chỉ upload');
    const up = await jfetch(loc, { method: 'PUT', timeout: 600000, headers: { 'Content-Type': file.type, 'Content-Length': String(file.size) }, body: file.buffer });
    return { id: up.id, url: `https://www.youtube.com/shorts/${up.id}` };
  },

  async listComments(a, remoteId) {
    const t = await accessToken(a);
    const r = await jfetch(`${API()}/commentThreads?` + form({ part: 'snippet', videoId: remoteId, maxResults: 50, order: 'time', textFormat: 'plainText' }), { headers: { Authorization: `Bearer ${t}` } });
    return (r.items || []).map((it) => {
      const s = it.snippet.topLevelComment.snippet;
      return {
        id: it.snippet.topLevelComment.id,
        text: s.textDisplay || '',
        author: s.authorDisplayName || 'Khách',
        authorId: s.authorChannelId?.value || '',
        createdAt: s.publishedAt,
        isOwn: s.authorChannelId?.value === it.snippet.channelId,
      };
    });
  },

  async reply(a, comment, text) {
    const t = await accessToken(a);
    const r = await jfetch(`${API()}/comments?part=snippet`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ snippet: { parentId: comment.id, textOriginal: text } }),
    });
    return { id: r.id };
  },
};
