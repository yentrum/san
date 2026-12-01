/* Yến Trùm Edit — giọng AI của chính chị (nhân bản giọng qua ElevenLabs, đọc kịch bản, phụ đề khớp từng chữ) */
(function () {
  const Y = window.Y;
  const API = 'https://api.elevenlabs.io/v1';
  Y.VOICE_MODELS = { eleven_v3: 'Eleven v3 (tự nhiên, nhiều cảm xúc nhất)', eleven_turbo_v2_5: 'Turbo v2.5 (nhanh, khớp phụ đề từng chữ)', eleven_flash_v2_5: 'Flash v2.5 (nhanh nhất, rẻ nhất)' };
  Y.SAMPLE_READ = 'Chào cả nhà, mình là Yến Trùm. Hôm nay mình chia sẻ với các chị em seller và affiliate một mẹo dùng AI cực kỳ đơn giản. Trước đây mình mất cả buổi sáng để viết mô tả sản phẩm, quay video rồi cắt ghép. Bây giờ chỉ cần mười lăm phút là xong. Các bạn có tin không? Thật ra không khó đâu. Quan trọng nhất là mình phải làm đều mỗi ngày, ra video đều, trả lời khách nhanh. Ai làm được thì đơn về đều đặn, còn ai bỏ ngang thì rất tiếc. Nếu thấy hay thì lưu lại, mai mình nói tiếp phần hai nhé. Một, hai, ba, bốn, năm. Sáu mươi phần trăm. Một trăm hai mươi nghìn đồng.';

  async function err(r) { let m = r.status + ''; try { const j = await r.json(); m = (j.detail && (j.detail.message || j.detail.status || JSON.stringify(j.detail))) || m; } catch (e) {} if (r.status === 401) m = 'Key ElevenLabs sai hoặc hết hạn.'; else if (/can_not_use_instant_voice_cloning|subscription|upgrade/i.test(m)) m = 'Gói ElevenLabs của chị chưa có nhân bản giọng (cần gói Starter trở lên).'; return new Error('ElevenLabs: ' + m); }

  // nhân bản giọng nhanh (Instant Voice Cloning) từ 1 hoặc nhiều file mẫu
  Y.cloneVoice = async function (key, blobs, name) {
    const fd = new FormData(); fd.append('name', name || 'Giọng Yến Trùm'); fd.append('remove_background_noise', 'true');
    fd.append('description', 'Giọng của chính chủ tài khoản, tiếng Việt');
    blobs.forEach((b, i) => fd.append('files', b, b.name || `mau-${i + 1}.${(b.type || '').includes('wav') ? 'wav' : 'webm'}`));
    const r = await fetch(API + '/voices/add', { method: 'POST', headers: { 'xi-api-key': key }, body: fd });
    if (!r.ok) throw await err(r);
    return (await r.json()).voice_id;
  };

  // gom ký tự có thời gian thành từ
  function charsToWords(al, offset) {
    const ch = al.characters || [], st = al.character_start_times_seconds || [], en = al.character_end_times_seconds || [], out = [];
    let cur = null;
    for (let i = 0; i < ch.length; i++) {
      if (/\s/.test(ch[i])) { if (cur) { out.push(cur); cur = null; } continue; }
      if (!cur) cur = { w: '', t0: st[i] + offset, t1: en[i] + offset };
      cur.w += ch[i]; cur.t1 = en[i] + offset;
    }
    if (cur) out.push(cur);
    return out;
  }
  const b64ToBlob = (b64, type) => { const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return new Blob([u], { type }); };
  // chia kịch bản dài thành đoạn ~ 600 ký tự theo câu
  function chunks(text) { const sents = text.replace(/\s+/g, ' ').trim().match(/[^.!?…]+[.!?…]*\s*/g) || [text], out = []; let c = ''; for (const s of sents) { if ((c + s).length > 600 && c) { out.push(c.trim()); c = ''; } c += s; } if (c.trim()) out.push(c.trim()); return out; }

  // đọc kịch bản bằng giọng đã nhân bản -> { blob, words }
  Y.speakAs = async function (key, voiceId, text, opt, onMsg) {
    const o = Object.assign({ model: 'eleven_turbo_v2_5', stability: 0.45, similarity: 0.9, style: 0.25, speed: 1 }, opt || {});
    const parts = chunks(text), bufs = [], words = []; let t = 0, prevText = '';
    for (let i = 0; i < parts.length; i++) {
      onMsg && onMsg(`Đang đọc bằng giọng của chị… ${i + 1}/${parts.length}`);
      const body = { text: parts[i], model_id: o.model, voice_settings: { stability: o.stability, similarity_boost: o.similarity, style: o.style, use_speaker_boost: true, speed: o.speed } };
      if (o.model !== 'eleven_v3') { body.language_code = 'vi'; if (prevText) body.previous_text = prevText.slice(-300); if (parts[i + 1]) body.next_text = parts[i + 1].slice(0, 300); }
      let blob = null, al = null;
      const r = await fetch(`${API}/text-to-speech/${encodeURIComponent(voiceId)}/with-timestamps?output_format=mp3_44100_128`, { method: 'POST', headers: { 'xi-api-key': key, 'content-type': 'application/json' }, body: JSON.stringify(body) });
      if (r.ok) { const j = await r.json(); blob = b64ToBlob(j.audio_base64, 'audio/mpeg'); al = j.alignment || j.normalized_alignment; }
      else {
        if (r.status === 401) throw await err(r);
        const r2 = await fetch(`${API}/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_128`, { method: 'POST', headers: { 'xi-api-key': key, 'content-type': 'application/json' }, body: JSON.stringify(body) });
        if (!r2.ok) throw await err(r2); blob = await r2.blob();
      }
      const buf = await Y.ac().decodeAudioData(await blob.arrayBuffer());
      if (al) words.push(...charsToWords(al, t));
      else { const w = Y.alignScript(parts[i], buf); words.push(...w.map((x) => ({ w: x.w, t0: x.t0 + t, t1: x.t1 + t }))); }
      bufs.push(buf); t += buf.duration + 0.12; prevText += ' ' + parts[i];
    }
    // ghép các đoạn, nghỉ 0,12 giây giữa đoạn
    const sr = bufs[0].sampleRate, len = Math.ceil(t * sr), out = Y.ac().createBuffer(1, len, sr); let off = 0;
    for (const b of bufs) { const d = b.getChannelData(0); out.getChannelData(0).set(d, off); off += d.length + Math.round(0.12 * sr); }
    return { buf: out, words };
  };
})();
