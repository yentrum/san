// Facebook Page: đăng bài chữ/ảnh/video/Reels + đọc & trả lời comment (Graph API chính thức)
import { jfetch, form, sleep } from '../http.js';

const base = () => process.env.GRAPH_BASE || `https://graph.facebook.com/${process.env.GRAPH_VERSION || 'v21.0'}`;
const videoBase = () => process.env.GRAPH_VIDEO_BASE || 'https://graph-video.facebook.com/' + (process.env.GRAPH_VERSION || 'v21.0');

export default {
  id: 'facebook',
  label: 'Facebook Page',
  caps: { image: true, video: true, comments: true, needsVideo: false },
  fields: [
    { key: 'pageId', label: 'Page ID' },
    { key: 'pageToken', label: 'Page Access Token (dài hạn)', secret: true, help: 'Quyền: pages_manage_posts, pages_read_engagement, pages_manage_engagement' },
  ],

  async verify(a) {
    const r = await jfetch(`${base()}/${a.creds.pageId}?` + form({ fields: 'name', access_token: a.creds.pageToken }));
    return `Page: ${r.name}`;
  },

  async publish(a, { text, media = [], format }) {
    const { pageId, pageToken: token } = a.creds;
    const videos = media.filter((m) => m.type === 'video');
    const images = media.filter((m) => m.type === 'image');

    if (videos.length && format === 'reel') {
      const start = await jfetch(`${base()}/${pageId}/video_reels`, { method: 'POST', body: form({ upload_phase: 'start', access_token: token }) });
      await jfetch(start.upload_url, { method: 'POST', headers: { Authorization: `OAuth ${token}`, file_url: videos[0].url } });
      await jfetch(`${base()}/${pageId}/video_reels`, {
        method: 'POST',
        body: form({ upload_phase: 'finish', video_id: start.video_id, video_state: 'PUBLISHED', description: text, access_token: token }),
      });
      return { id: start.video_id, url: `https://www.facebook.com/reel/${start.video_id}` };
    }
    if (videos.length) {
      const r = await jfetch(`${videoBase()}/${pageId}/videos`, { method: 'POST', timeout: 300000, body: form({ file_url: videos[0].url, description: text, access_token: token }) });
      return { id: r.id, url: `https://www.facebook.com/${r.id}` };
    }
    if (images.length === 1) {
      const r = await jfetch(`${base()}/${pageId}/photos`, { method: 'POST', body: form({ url: images[0].url, caption: text, access_token: token }) });
      const id = r.post_id || r.id;
      return { id, url: `https://www.facebook.com/${id}` };
    }
    if (images.length > 1) {
      const ids = [];
      for (const im of images.slice(0, 10)) {
        const r = await jfetch(`${base()}/${pageId}/photos`, { method: 'POST', body: form({ url: im.url, published: 'false', access_token: token }) });
        ids.push(r.id);
      }
      const body = form({ message: text, access_token: token });
      ids.forEach((id, i) => body.set(`attached_media[${i}]`, JSON.stringify({ media_fbid: id })));
      const r = await jfetch(`${base()}/${pageId}/feed`, { method: 'POST', body });
      return { id: r.id, url: `https://www.facebook.com/${r.id}` };
    }
    const r = await jfetch(`${base()}/${pageId}/feed`, { method: 'POST', body: form({ message: text, access_token: token }) });
    return { id: r.id, url: `https://www.facebook.com/${r.id}` };
  },

  async listComments(a, remoteId) {
    const r = await jfetch(`${base()}/${remoteId}/comments?` + form({ fields: 'id,message,from,created_time', filter: 'stream', limit: 50, access_token: a.creds.pageToken }));
    return (r.data || []).map((c) => ({
      id: c.id,
      text: c.message || '',
      author: c.from?.name || 'Khách',
      authorId: c.from?.id || '',
      createdAt: c.created_time,
      isOwn: c.from?.id === a.creds.pageId,
    }));
  },

  async reply(a, comment, text) {
    const r = await jfetch(`${base()}/${comment.id}/comments`, { method: 'POST', body: form({ message: text, access_token: a.creds.pageToken }) });
    return { id: r.id };
  },
};
