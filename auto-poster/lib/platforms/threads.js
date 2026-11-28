// Threads: bài chữ/ảnh/video + trả lời
import { jfetch, form, sleep } from '../http.js';

const base = () => process.env.THREADS_BASE || 'https://graph.threads.net/v1.0';

async function waitReady(id, token) {
  for (let i = 0; i < 40; i++) {
    const r = await jfetch(`${base()}/${id}?` + form({ fields: 'status', access_token: token }));
    if (r.status === 'FINISHED') return;
    if (r.status === 'ERROR' || r.status === 'EXPIRED') throw new Error('Threads xử lý media thất bại');
    await sleep(Number(process.env.POLL_MS || 4000));
  }
}

async function createAndPublish(a, params) {
  const { userId, accessToken: token } = a.creds;
  const c = await jfetch(`${base()}/${userId}/threads`, { method: 'POST', body: form({ ...params, access_token: token }) });
  if (params.media_type !== 'TEXT') await waitReady(c.id, token);
  else await sleep(process.env.POLL_MS ? 0 : 1000);
  return jfetch(`${base()}/${userId}/threads_publish`, { method: 'POST', body: form({ creation_id: c.id, access_token: token }) });
}

export default {
  id: 'threads',
  label: 'Threads',
  caps: { image: true, video: true, comments: true },
  fields: [
    { key: 'userId', label: 'Threads User ID' },
    { key: 'username', label: 'Tên Threads (để bỏ qua trả lời của chính mình)' },
    { key: 'accessToken', label: 'Access Token', secret: true, help: 'Quyền: threads_basic, threads_content_publish, threads_read_replies, threads_manage_replies' },
  ],

  async verify(a) {
    const r = await jfetch(`${base()}/me?` + form({ fields: 'username', access_token: a.creds.accessToken }));
    return `Threads: @${r.username}`;
  },

  async publish(a, { text, media = [] }) {
    const m = media[0];
    const params = !m ? { media_type: 'TEXT', text } : m.type === 'video' ? { media_type: 'VIDEO', video_url: m.url, text } : { media_type: 'IMAGE', image_url: m.url, text };
    const pub = await createAndPublish(a, params);
    const info = await jfetch(`${base()}/${pub.id}?` + form({ fields: 'permalink', access_token: a.creds.accessToken })).catch(() => ({}));
    return { id: pub.id, url: info.permalink || '' };
  },

  async listComments(a, remoteId) {
    const r = await jfetch(`${base()}/${remoteId}/replies?` + form({ fields: 'id,text,username,timestamp', access_token: a.creds.accessToken }));
    return (r.data || []).map((c) => ({
      id: c.id,
      text: c.text || '',
      author: c.username || 'Khách',
      authorId: c.username || '',
      createdAt: c.timestamp,
      isOwn: !!a.creds.username && c.username === a.creds.username,
    }));
  },

  async reply(a, comment, text) {
    const pub = await createAndPublish(a, { media_type: 'TEXT', text, reply_to_id: comment.id });
    return { id: pub.id };
  },
};
