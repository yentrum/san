// TikTok: Content Posting API (tải file lên trực tiếp, 1 chunk). Chưa có API đọc/trả lời comment.
import { jfetch, sleep } from '../http.js';
import { readMedia } from '../media.js';

const API = () => process.env.TIKTOK_API || 'https://open.tiktokapis.com';

async function refresh(a, ctx) {
  const { clientKey, clientSecret, refreshToken } = a.creds;
  const r = await jfetch(`${API()}/v2/oauth/token/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_key: clientKey, client_secret: clientSecret, grant_type: 'refresh_token', refresh_token: refreshToken }),
  });
  if (!r.access_token) throw new Error('TikTok không cấp access token mới: ' + JSON.stringify(r).slice(0, 200));
  ctx?.updateCreds?.({ accessToken: r.access_token, refreshToken: r.refresh_token || refreshToken });
  return r.access_token;
}

export default {
  id: 'tiktok',
  label: 'TikTok',
  caps: { image: false, video: true, comments: false, needsVideo: true },
  fields: [
    { key: 'clientKey', label: 'Client Key' },
    { key: 'clientSecret', label: 'Client Secret', secret: true },
    { key: 'refreshToken', label: 'Refresh Token', secret: true, help: 'Scope: video.publish (hoặc video.upload để đẩy vào hộp nháp)' },
    { key: 'privacy', label: 'Quyền xem', default: 'SELF_ONLY', help: 'App chưa được TikTok duyệt chỉ đăng được SELF_ONLY. Sau duyệt đổi thành PUBLIC_TO_EVERYONE.' },
  ],

  async verify(a, ctx) {
    const t = await refresh(a, ctx);
    const r = await jfetch(`${API()}/v2/user/info/?fields=display_name`, { headers: { Authorization: `Bearer ${t}` } });
    return `TikTok: ${r.data?.user?.display_name || '(không rõ)'}`;
  },

  async publish(a, { text, title, media = [] }, ctx) {
    const video = media.find((m) => m.type === 'video');
    if (!video) throw new Error('TikTok cần 1 video');
    const t = await refresh(a, ctx);
    const file = await readMedia(video.url);
    const init = await jfetch(`${API()}/v2/post/publish/video/init/`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json; charset=UTF-8' },
      body: JSON.stringify({
        post_info: { title: (title || text || '').slice(0, 2200), privacy_level: a.creds.privacy || 'SELF_ONLY', disable_comment: false },
        source_info: { source: 'FILE_UPLOAD', video_size: file.size, chunk_size: file.size, total_chunk_count: 1 },
      }),
    });
    if (init.error?.code && init.error.code !== 'ok') throw new Error('TikTok: ' + init.error.message);
    const { publish_id, upload_url } = init.data;
    await jfetch(upload_url, { method: 'PUT', timeout: 600000, headers: { 'Content-Type': file.type, 'Content-Length': String(file.size), 'Content-Range': `bytes 0-${file.size - 1}/${file.size}` }, body: file.buffer });
    for (let i = 0; i < 30; i++) {
      await sleep(Number(process.env.POLL_MS || 4000));
      const s = await jfetch(`${API()}/v2/post/publish/status/fetch/`, { method: 'POST', headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ publish_id }) });
      const st = s.data?.status;
      if (st === 'PUBLISH_COMPLETE') return { id: s.data.publicaly_available_post_id?.[0] || publish_id, url: '' };
      if (st === 'FAILED') throw new Error('TikTok đăng thất bại: ' + (s.data.fail_reason || 'không rõ'));
    }
    return { id: publish_id, url: '', note: 'TikTok vẫn đang xử lý, kiểm tra lại trong app' };
  },
};
