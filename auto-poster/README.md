# Auto Poster – Đăng bài tự động đa sàn

Web app + server nhỏ (Node 20+, **không cần cài thư viện nào**) để:
- ✍️ **AI viết content** riêng cho từng nền tảng (Claude API) + gợi ý prompt ảnh/video
- 🖼️ Đính kèm **ảnh / video** (tải lên hoặc dán link)
- 🚀 **Đăng ngay hoặc hẹn giờ** lên nhiều tài khoản cùng lúc bằng API chính thức
- 💬 **Quét comment**, AI soạn trả lời theo giọng page (CSKH), chị duyệt rồi gửi hoặc bật tự gửi

| Nền tảng | Đăng | Comment/CSKH |
|---|---|---|
| Facebook Page | chữ, ảnh, nhiều ảnh, video, **Reels** | ✅ |
| Instagram | ảnh, carousel, **Reels** | ✅ |
| Threads | chữ, ảnh, video | ✅ |
| YouTube Shorts | video | ✅ |
| TikTok | video | ❌ (TikTok chưa mở API) |

## Chạy
```bash
cd auto-poster
cp .env.example .env      # điền ADMIN_PASSWORD, ANTHROPIC_API_KEY, PUBLIC_BASE_URL
set -a; . ./.env; set +a
node server.js            # mở http://localhost:3000
npm test                  # chạy thử luồng với server giả lập
```
Để chạy 24/7 (hẹn giờ + quét comment) hãy đặt server trên VPS/Render/Railway… có HTTPS. Dữ liệu ở `data/` (cần giữ ổ đĩa lâu dài).

**PUBLIC_BASE_URL** bắt buộc khi đăng ảnh/video lên Facebook, Instagram, Threads: các nền tảng này tự tải file từ link công khai của server chị. YouTube/TikTok thì server đẩy file thẳng lên.

## Kết nối từng nền tảng (tab 🔌 Tài khoản)
Mỗi nền tảng cần chị tự tạo "app" ở trang dành cho nhà phát triển và lấy token. Tool chỉ lưu và dùng token, không tự xin được token thay chị.

- **Facebook / Instagram / Threads** (developers.facebook.com): tạo app → thêm quyền ghi ở từng ô trong form → lấy token Page/IG dài hạn. Quyền dùng ở production cần Meta duyệt (App Review); với page của chính mình, để app ở chế độ Development là dùng được ngay.
- **YouTube** (console.cloud.google.com): bật YouTube Data API v3 → OAuth client → lấy refresh token với scope `youtube.upload` + `youtube.force-ssl`. Dự án chưa qua audit thì video bị khoá riêng tư.
- **TikTok** (developers.tiktok.com): bật Content Posting API, scope `video.publish`. App chưa được duyệt chỉ đăng được chế độ riêng tư (SELF_ONLY).

## An toàn
- Có mật khẩu đăng nhập; token không bao giờ gửi lại ra trình duyệt (hiện `••••••`).
- Không tự đăng lại mục lỗi (tránh đăng trùng); chị bấm **Đăng lại mục lỗi**.
- Trả lời comment mặc định **chỉ soạn nháp**. Khi bật tự gửi, ca khiếu nại/hoàn tiền/không chắc vẫn dừng chờ chị duyệt.
- Server sập giữa lúc đăng: bài được đánh dấu lỗi để chị kiểm tra, không tự đăng lại.

## Ảnh/video AI (Higgsfield, Canva…)
Higgsfield hiện chỉ nối được qua Claude (MCP), server này chưa gọi trực tiếp được. Quy trình: AI ở tab Soạn bài cho sẵn prompt ảnh/video → tạo bằng Higgsfield/Canva → tải file lên bước 3. Khi Higgsfield có API key riêng, chỉ cần thêm 1 adapter trong `lib/`.
