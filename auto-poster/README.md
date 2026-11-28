# Auto Poster – Đăng bài tự động đa sàn

Web app + server nhỏ (Node 20+, **không cần cài thư viện nào**) để:
- ✍️ **Tạo content bằng code, miễn phí**: mẫu câu mở bài/kêu gọi + ý chính chị nhập, tự chia theo giới hạn từng nền tảng. Cú pháp `{chị|anh|bạn}` mỗi lần đăng tự đổi câu chữ. (Muốn viết hay hơn có thể bật Claude AI trong Cài đặt, mặc định TẮT nên không tốn token.)
- 🖼️ Đính kèm **ảnh / video** (tải lên hoặc dán link)
- 🚀 **Đăng ngay hoặc hẹn giờ** lên nhiều tài khoản cùng lúc bằng API chính thức
- 💬 **Quét comment**, trả lời theo **luật từ khoá** chị tự đặt (CSKH), chị duyệt rồi gửi hoặc bật tự gửi sau vài phút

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

## Để các sàn không quét/khoá kênh
- Chỉ dùng **API chính thức**, không giả lập trình duyệt, không đăng nhập bằng mật khẩu.
- Tự **giãn cách** 30 phút giữa 2 bài, tối đa 6 bài/24 giờ/tài khoản, **lệch giờ ngẫu nhiên** vài phút khi hẹn giờ. Đến giờ mà chưa đủ giãn cách thì tool dời bài chứ không đăng dồn.
- **Chặn đăng trùng** cùng nội dung trên cùng tài khoản; dùng `{a|b}` để mỗi bài khác câu chữ.
- Trả lời comment **trễ 2-8 phút**, tối đa 15 lượt/giờ, bỏ qua comment có link/spam, không tự trả lời ca khiếu nại/hoàn tiền.
- Các mức này chỉnh ở Cài đặt → 🛡️. Không ai đảm bảo tuyệt đối 100%, nhưng đây là cách đăng an toàn nhất. Nên đăng nội dung thật, đừng đăng cùng 1 bài/1 link lên mọi kênh liên tục.

## An toàn
- Có mật khẩu đăng nhập; token không bao giờ gửi lại ra trình duyệt (hiện `••••••`).
- Không tự đăng lại mục lỗi (tránh đăng trùng); chị bấm **Đăng lại mục lỗi**.
- Trả lời comment mặc định **chỉ soạn nháp**. Khi bật tự gửi, ca khiếu nại/hoàn tiền/không khớp luật vẫn dừng chờ chị duyệt.
- Server sập giữa lúc đăng: bài được đánh dấu lỗi để chị kiểm tra, không tự đăng lại.

## Ảnh/video AI (Higgsfield, Canva…)
Higgsfield hiện chỉ nối được qua Claude (MCP), server này chưa gọi trực tiếp được. Quy trình: AI ở tab Soạn bài cho sẵn prompt ảnh/video → tạo bằng Higgsfield/Canva → tải file lên bước 3. Khi Higgsfield có API key riêng, chỉ cần thêm 1 adapter trong `lib/`.
