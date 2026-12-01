/* YT Studio – cảnh trám (B-roll): đặt cảnh trám đúng chỗ, tạo ảnh bằng OpenAI, tạo video bằng Veo (Gemini API) */
(function () {
  const Y = window.Y;
  const GEM = 'https://generativelanguage.googleapis.com/v1beta';
  Y.BROLL_AI = {
    image: { name: 'Ảnh AI (OpenAI, như ChatGPT)', cost: 'khoảng 0,04–0,07 USD mỗi ảnh', key: 'openai' },
    'veo-3.0-fast-generate-001': { name: 'Video AI Veo 3 Fast (Google)', cost: 'khoảng 0,15 USD mỗi giây, ~1,2 USD mỗi clip 8 giây', key: 'gemini' },
    'veo-3.0-generate-001': { name: 'Video AI Veo 3 (Google, đẹp nhất)', cost: 'khoảng 0,40 USD mỗi giây, ~3,2 USD mỗi clip 8 giây', key: 'gemini' },
  };
  const STYLE = 'Cảnh minh hoạ chân thực kiểu quay điện thoại cho video TikTok dọc 9:16 của một chủ shop online người Việt. Ánh sáng tự nhiên, màu sáng, sạch sẽ. Không có chữ, không logo, không watermark.';
  Y.brollPrompt = (text) => `${STYLE} Nội dung cần minh hoạ: "${text}".`;

  // chọn các đoạn lời cần minh hoạ: ưu tiên đoạn hình đứng yên lâu, cách nhau đều
  Y.brollSlots = function (n, script) {
    const caps = Y.P.clips.filter((c) => c.type === 'caption').sort((a, b) => a.start - b.start), dur = Y.duration();
    if (caps.length) {
      const start = Math.min(4, dur / 4), step = Math.max(6, (dur - start - 3) / n), out = [];
      for (let t = start; t < dur - 3 && out.length < n; t += step) {
        const near = caps.filter((c) => c.start >= t - 0.5 && c.start < t + 5).slice(0, 3); if (!near.length) continue;
        out.push({ t: near[0].start, text: near.map((c) => c.text).join(' ') });
      }
      return out;
    }
    const sents = (script || '').replace(/\s+/g, ' ').match(/[^.!?…]+[.!?…]*/g) || [];
    const k = Math.max(1, Math.floor(sents.length / n)), out = [];
    for (let i = 0; i < sents.length && out.length < n; i += k) out.push({ t: null, text: sents.slice(i, i + k).join(' ').trim() });
    return out;
  };

  /* ===== ảnh: OpenAI Images ===== */
  Y.genImageOpenAI = async function (key, prompt) {
    const r = await fetch('https://api.openai.com/v1/images/generations', { method: 'POST', headers: { Authorization: 'Bearer ' + key, 'content-type': 'application/json' }, body: JSON.stringify({ model: 'gpt-image-1', prompt, size: '1024x1536', quality: 'medium', n: 1 }) });
    if (!r.ok) { let m = r.status + ''; try { m = (await r.json()).error.message; } catch (e) {} throw new Error('OpenAI báo lỗi: ' + m); }
    const j = await r.json(), b64 = j.data && j.data[0] && j.data[0].b64_json; if (!b64) throw new Error('OpenAI không trả ảnh.');
    const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
    return new Blob([u], { type: 'image/png' });
  };

  /* ===== video: Veo qua Gemini API (chạy lâu, phải chờ) ===== */
  Y.genVideoVeo = async function (key, prompt, model, onMsg) {
    const H = { 'x-goog-api-key': key, 'content-type': 'application/json' };
    const r = await fetch(`${GEM}/models/${model}:predictLongRunning`, { method: 'POST', headers: H, body: JSON.stringify({ instances: [{ prompt }], parameters: { aspectRatio: '9:16' } }) });
    if (!r.ok) { let m = r.status + ''; try { m = (await r.json()).error.message; } catch (e) {} throw new Error('Veo báo lỗi: ' + m); }
    let op = await r.json(); const t0 = Date.now();
    while (!op.done) {
      if (Date.now() - t0 > 6 * 60 * 1000) throw new Error('Veo tạo quá lâu (hơn 6 phút), chị thử lại sau.');
      onMsg && onMsg(`Veo đang tạo video… ${Math.round((Date.now() - t0) / 1000)} giây`);
      await new Promise((res) => setTimeout(res, 8000));
      const p = await fetch(`${GEM}/${op.name}`, { headers: { 'x-goog-api-key': key } }); if (!p.ok) throw new Error('Không hỏi được tiến độ Veo (' + p.status + ').');
      op = await p.json();
    }
    if (op.error) throw new Error('Veo báo lỗi: ' + op.error.message);
    const resp = op.response || {}, sample = ((resp.generateVideoResponse || resp).generatedSamples || resp.generatedVideos || [])[0];
    const uri = sample && sample.video && sample.video.uri; if (!uri) throw new Error('Veo không trả video (có thể nội dung bị chặn, chị đổi câu khác).');
    const v = await fetch(uri, { headers: { 'x-goog-api-key': key } }); if (!v.ok) throw new Error('Không tải được video Veo (' + v.status + ').');
    return new Blob([await v.arrayBuffer()], { type: 'video/mp4' });
  };

  // tạo n cảnh trám bằng AI, lưu vào kho với mốc thời gian muốn chèn
  Y.genBroll = async function (engine, n, script, keys, onMsg) {
    const slots = Y.brollSlots(n, script); if (!slots.length) throw new Error('Chưa có phụ đề hay kịch bản để biết cần minh hoạ gì.');
    const made = [];
    for (let i = 0; i < slots.length; i++) {
      const s = slots[i], prompt = Y.brollPrompt(s.text);
      onMsg && onMsg(`Đang tạo cảnh trám ${i + 1}/${slots.length}…`);
      const blob = engine === 'image' ? await Y.genImageOpenAI(keys.openai, prompt) : await Y.genVideoVeo(keys.gemini, prompt, engine, (m) => onMsg && onMsg(`Cảnh ${i + 1}/${slots.length}: ${m}`));
      const tag = s.t != null ? ` @${s.t.toFixed(1)}s` : '';
      const m = await Y.addMediaBlob(blob, `Cảnh trám AI${tag} ${s.text.slice(0, 40)}`, engine === 'image' ? 'image' : 'video');
      made.push(m);
    }
    return made;
  };

  // đặt cảnh trám lên timeline: cảnh có mốc thì đặt đúng mốc, còn lại rải đều vào chỗ hình đứng yên lâu
  Y.placeBroll = function (opt) {
    const S = Y.style, B = S.broll || { every: 14, min: 3, max: 6 }, dur = Y.duration(), list = Y.brollMedia();
    Y.P.clips = Y.P.clips.filter((c) => !(c.trackId !== 'main' && Y.media[c.mediaId] && /^Cảnh trám /.test(Y.media[c.mediaId].name)));
    if (!list.length || dur < 6) return 0;
    const tr = Y.trackFor('video', 0, 0.01), used = [];
    const free = (t, d) => !used.some(([a, b]) => t < b + 1.5 && t + d > a - 1.5);
    const put = (m, t) => {
      const d = Math.min(B.max, Math.max(B.min, m.type === 'video' ? m.dur : B.min + 0.5), dur - t - 0.5); if (d < 1.5 || !free(t, d)) return false;
      const cover = Math.max(Y.P.w / (m.w || Y.P.w), Y.P.h / (m.h || Y.P.h)), contain = Math.min(Y.P.w / (m.w || Y.P.w), Y.P.h / (m.h || Y.P.h));
      const c = Y.makeClip(m.type === 'video' ? 'video' : 'image', { trackId: tr.id, mediaId: m.id, start: t, dur: d });
      c.tf.s = (2 * cover) / contain; c.vol = 0; c.anim = { in: 'fade', out: 'fade', d: 0.2 };
      if (m.type === 'image') c.kb = used.length % 2 ? [1.08, 1] : [1, 1.08]; // ảnh tĩnh thì trôi chậm cho có sức sống
      Y.P.clips.push(c); used.push([t, t + d]); return true;
    };
    const anchored = list.filter((m) => /@(\d+(?:\.\d+)?)s/.test(m.name)).sort((a, b) => (a.type === 'video' ? 0 : 1) - (b.type === 'video' ? 0 : 1)), rest = list.filter((m) => !anchored.includes(m));
    for (const m of anchored) put(m, Math.max(0.5, Math.min(dur - 2, +m.name.match(/@(\d+(?:\.\d+)?)s/)[1])));
    const start = (opt && opt.hook ? S.hook.sec + 1 : 3);
    let k = 0;
    for (let t = Math.max(start, 4); t < dur - 3 && k < rest.length; t += 1) { if (free(t, B.min) && (!used.length || used.every(([a]) => Math.abs(a - t) >= B.every * 0.7))) { if (put(rest[k], t)) { k++; t += B.every - 1; } } }
    return used.length;
  };
})();
