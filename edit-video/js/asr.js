/* YT Studio – nghe giọng miễn phí ngay trên máy (Whisper chạy trong trình duyệt, không cần key) */
(function () {
  const Y = window.Y;
  const LIB = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.5.1';
  const phone = /iPhone|iPad|Android/i.test(navigator.userAgent);
  Y.LOCAL_ASR_MODEL = phone ? 'onnx-community/whisper-base' : 'onnx-community/whisper-small';
  let pipe = null, pipeModel = '';

  async function getPipe(onMsg) {
    if (pipe && pipeModel === Y.LOCAL_ASR_MODEL) return pipe;
    onMsg && onMsg('Đang tải bộ nghe giọng về máy (lần đầu hơi lâu, lần sau nhanh)…');
    const T = await import(LIB);
    const webgpu = !!navigator.gpu && !phone;
    pipe = await T.pipeline('automatic-speech-recognition', Y.LOCAL_ASR_MODEL, {
      device: webgpu ? 'webgpu' : 'wasm', dtype: webgpu ? 'fp32' : 'q8',
      progress_callback: (p) => { if (p.status === 'progress' && p.total && onMsg) onMsg(`Đang tải bộ nghe giọng… ${Math.round((p.loaded / p.total) * 100)}%`); },
    });
    pipeModel = Y.LOCAL_ASR_MODEL; return pipe;
  }
  async function to16kMono(buf) {
    const oc = new OfflineAudioContext(1, Math.ceil(buf.duration * 16000), 16000), s = oc.createBufferSource();
    s.buffer = buf; s.connect(oc.destination); s.start(); return (await oc.startRendering()).getChannelData(0);
  }
  // chia chữ trong mỗi đoạn theo độ dài để có thời gian từng chữ
  function chunksToWords(chunks) {
    const out = [];
    for (const c of chunks) {
      const toks = (c.text || '').trim().split(/\s+/).filter(Boolean); if (!toks.length) continue;
      const [a, b0] = c.timestamp || [0, 0], b = b0 == null || b0 <= a ? a + toks.length * 0.35 : b0;
      const W = toks.reduce((x, t) => x + t.length + 2, 0); let acc = 0;
      for (const t of toks) { const t0 = a + ((b - a) * acc) / W; acc += t.length + 2; out.push({ w: t, t0, t1: a + ((b - a) * acc) / W - 0.02 }); }
    }
    return out;
  }
  // nghe 1 AudioBuffer -> [{w,t0,t1}]
  Y.localTranscribe = async function (buf, onMsg) {
    const p = await getPipe(onMsg);
    onMsg && onMsg('Đang nghe và viết phụ đề ngay trên máy… (video 1 phút mất khoảng 1–2 phút)');
    const audio = await to16kMono(buf);
    const r = await p(audio, { language: 'vietnamese', task: 'transcribe', chunk_length_s: 30, stride_length_s: 5, return_timestamps: true });
    const words = chunksToWords(r.chunks || [{ text: r.text, timestamp: [0, buf.duration] }]);
    if (!words.length) throw new Error('Không nghe được lời nói nào.');
    return words;
  };
})();
