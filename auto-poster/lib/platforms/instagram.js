// Instagram (tài khoản Business/Creator nối với Page): ảnh, carousel, Reels + comment
import { jfetch, form, sleep } from '../http.js';

const base = () => process.env.GRAPH_BASE || `https://graph.facebook.com/${process.env.GRAPH_VERSION || 'v21.0'}`;

async function waitReady(id, token) {
  for (let i = 0; i < 60; i++) {
    const r = await jfetch(`${base()}/${id}?` + form({ fields: 'status_code', access_token: token }));
    if (r.status_code === 'FINISHED') return;
    if (r.status_code === 'ERROR' || r.status_code === 'EXPIRED') throw new Error('Instagram xử lý media thất bại: ' + r.status_code);
    await sleep(Number(process.env.POLL_MS || 5000));
  }
  throw new Error('Instagram xử lý media quá lâu');
}

export default {
  id: 'instagram',
  label: 'Instagram',
  caps: { image: true, video: true, comments: true, needsMedia: true },
  fields: [
    { key: 'igUserId', label: 'Instagram User ID' },
    { key: 'username', label: 'Tên IG (để bỏ qua comment của chính mình)' },
    { key: 'accessToken', label: 'Access Token', secret: true, help: 'Quyền: instagram_basic, instagram_content_publish, instagram_manage_comments' },
  ],

  async verify(a) {
    const r = await jfetch(`${base()}/${a.creds.igUserId}?` + form({ fields: 'username', access_token: a.creds.accessToken }));
    return `IG: @${r.username}`;
  },

  async publish(a, { text, media = [] }) {
    const { igUserId, accessToken: token } = a.creds;
    if (!media.length) throw new Error('Instagram cần ít nhất 1 ảnh hoặc video');
    const mk = (extra) => jfetch(`${base()}/${igUserId}/media`, { method: 'POST', body: form({ ...extra, access_token: token }) });
    let creation;
    if (media.length === 1) {
      const m = media[0];
      creation = await mk(m.type === 'video' ? { media_type: 'REELS', video_url: m.url, caption: text } : { image_url: m.url, caption: text });
    } else {
      const kids = [];
      for (const m of media.slice(0, 10)) {
        const k = await mk(m.type === 'video' ? { media_type: 'VIDEO', video_url: m.url, is_carousel_item: true } : { image_url: m.url, is_carousel_item: true });
        kids.push(k.id);
      }
      for (const k of kids) await waitReady(k, token);
      creation = await mk({ media_type: 'CAROUSEL', children: kids.join(','), caption: text });
    }
    await waitReady(creation.id, token);
    const pub = await jfetch(`${base()}/${igUserId}/media_publish`, { method: 'POST', body: form({ creation_id: creation.id, access_token: token }) });
    const info = await jfetch(`${base()}/${pub.id}?` + form({ fields: 'permalink', access_token: token })).catch(() => ({}));
    return { id: pub.id, url: info.permalink || '' };
  },

  async listComments(a, remoteId) {
    const r = await jfetch(`${base()}/${remoteId}/comments?` + form({ fields: 'id,text,username,timestamp', limit: 50, access_token: a.creds.accessToken }));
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
    const r = await jfetch(`${base()}/${comment.id}/replies`, { method: 'POST', body: form({ message: text, access_token: a.creds.accessToken }) });
    return { id: r.id };
  },
};
