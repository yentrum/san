# YT STUDIO – MASTER EDITOR PRO – phần mềm edit video riêng của Yến Trùm

Chạy **hoàn toàn trên trình duyệt** (máy tính và điện thoại), không cần cài đặt, không cần máy chủ. Video không bị gửi đi đâu, trừ khi chị bật phụ đề Whisper.

Mở `edit-video/index.html` (hoặc link GitHub Pages `/edit-video/`) bằng Chrome hoặc Safari bản mới.

## Cài như ứng dụng
- **iPhone/iPad**: mở link bằng Safari → nút Chia sẻ → **Thêm vào MH chính** → Thêm. Biểu tượng "YT Studio" nằm trên màn hình chính, mở toàn màn hình.
- **Android/máy tính (Chrome, Edge)**: bấm "Cài đặt" khi app hỏi, hoặc menu ⋮ → Cài đặt ứng dụng.
- Có service worker nên lần sau mở nhanh, mạng yếu vẫn vào được app (phụ đề Whisper vẫn cần mạng).

## Bố cục (giống trình dựng timeline quen thuộc)
- **Thanh trái**: Tự động · Phương tiện · Âm thanh · Văn bản · Nhãn dán · Hiệu ứng · Chuyển cảnh · Phụ đề · Bộ lọc · Điều chỉnh · Phong cách · Cài đặt
- **Giữa**: màn hình xem, chạm vào chữ/ảnh để chọn, kéo để đổi chỗ
- **Phải**: thuộc tính của clip đang chọn (Cơ bản, Âm thanh, Tốc độ, Hoạt ảnh, Màu, Chuyển cảnh, Chữ)
- **Dưới**: timeline nhiều track, công cụ Tách · Xoá · Nhân đôi · Đóng băng · Cắt lặng · Tốc độ, phóng to/thu nhỏ
- Điện thoại: thanh công cụ nằm dưới, bảng chỉnh trượt lên từ đáy

## ✨ Tự động edit kiểu Yến Trùm (một nút)
0. Chọn **loại video**. Mặc định là **Theo video mẫu chị gửi**: đổi hình ~3 giây, zoom giật sát mặt ở câu nhấn, chữ in hoa Anton trắng viền đen + từ khoá vàng, tông sáng, mịn da, nhạc nhỏ chạy suốt, tự chèn cảnh trám. Các loại khác (chia sẻ kiến thức, đào tạo, bán hàng/review, storytelling): mỗi loại có nhịp cắt, độ zoom, chuyển cảnh, nhạc riêng.
1. Cắt khoảng lặng; cắt ấp úng "ờ, ừm"; cắt chữ nói lắp và câu nói hỏng rồi nói lại (chính xác khi có OpenAI key để Whisper nghe từng chữ, không có key thì chỉ cắt được "ờ, ừm" ngắn đứng riêng)
2. Chuyển cảnh mượt ở mỗi chỗ cắt (hoà + zoom nhẹ), zoom vào / zoom ra xen kẽ từng cảnh + zoom nhấn từ khoá
3. Làm rõ giọng, cân âm lượng giữa các đoạn; tự cân sáng & cân bằng trắng nhẹ tay để giữ màu da
4. Phụ đề tự động: nói đến đâu hiện chữ đến đó. Mặc định app nghe giọng miễn phí ngay trên máy (Whisper chạy trong trình duyệt, lần đầu tải bộ nghe); có OpenAI key thì dùng Whisper API chính xác hơn. Có kịch bản sẵn thì bật "Có kịch bản sẵn" để chữ đúng 100%.
5. Chữ hook 3 giây đầu. Không chèn logo, không chèn màn kết.
6. Nhạc nền tự sinh + hiệu ứng âm thanh (không bản quyền)
7. **🔍 Kiểm tra chất lượng & chấm điểm**: chấm /100 theo 8 nhóm (hook, cấu trúc, nhịp, hình, tiếng, phụ đề, thương hiệu, truyền tải) bằng những gì app đo được, kèm danh sách việc chị cần tự xem (ý nghĩa nội dung, chính tả, phụ đề che sản phẩm, cảnh rung).

Cảnh trám (mục Tự động → Cảnh trám), app tự chèn phủ kín 3–6 giây đúng đoạn lời, giọng vẫn chạy:
- Lấy từ máy: iPhone chọn Thư viện ảnh, hoặc Chọn tệp → Google Drive (cần app Google Drive). Máy tính chọn trong thư mục / ổ Google Drive cho máy tính.
- Tạo bằng AI theo lời nói: ảnh qua OpenAI Images (`gpt-image-1`, key OpenAI) hoặc video qua Veo 3 / Veo 3 Fast (Gemini API, key Google AI Studio có bật trả phí). Ảnh tĩnh tự trôi zoom chậm.

Zoom: chỉ đẩy chậm vào/ra ở đoạn có câu nhấn (từ khoá, số, câu cảm/hỏi) hoặc đoạn đứng lâu, cách nhau ≥ 7 giây; cú nhấn zoom thưa và mượt.

Mịn da: làm mềm cả khung (không nhận diện riêng khuôn mặt), chỉnh ở Điều chỉnh → Mịn da.

Chưa làm được trên trình duyệt: trang điểm, mịn da riêng vùng mặt, tracking đối tượng, tách nền AI, tự chèn B-roll, tự sắp xếp lại cảnh theo ý nghĩa.

Xong vẫn chỉnh từng chỗ trên timeline, bấm ↶ để quay lại.

## 🎙 Giọng AI của chính chị
Dùng khi không thu được tiếng: mục **Giọng AI** → dán key ElevenLabs (gói Starter trở lên) → thu 1–3 phút giọng ngay trong app hoặc tải file → "Tạo giọng của chị" → dán kịch bản → "Đọc cả bài". App đặt giọng lên timeline, tắt tiếng gốc (tuỳ chọn) và làm phụ đề khớp từng chữ. Giọng rất giống nếu mẫu sạch, nhưng không giống tuyệt đối. Que Studio dùng chung key và giọng này.

Ngoài ra: tải ảnh bìa (khung đang dừng) trong hộp Xuất video; Whisper được nhắc sẵn tên riêng (Yến Trùm, TikTok Shop, Shopee…) và từ khoá để nghe đúng hơn.

## Tính năng chỉnh tay
- Nhập video, ảnh, nhạc; lớp phủ (picture-in-picture); nền mờ khi video không phủ kín
- Tách, xoá, nhân đôi, kéo đổi chỗ, kéo mép để cắt, nam châm dồn sát track chính, hoàn tác/làm lại
- Tốc độ 0.25x–4x, âm lượng, hiện/tắt dần, tách âm thanh, tắt tiếng/ẩn track
- 10 kiểu chữ có sẵn, 10 font tiếng Việt, viền, nền, bóng, neon, hoạt ảnh vào/ra
- 32 nhãn dán, 11 hiệu ứng (nhấn zoom, rung, loé sáng, tim bay…), 9 chuyển cảnh, 10 bộ lọc, điều chỉnh màu
- Thu giọng lồng tiếng bằng micro
- Tỉ lệ 9:16, 16:9, 1:1, 4:5, 3:4
- Xuất MP4 (Chrome/Safari mới) 720p/1080p, 30/60 khung; tải phụ đề `.srt`; chia sẻ thẳng từ điện thoại
- Tự lưu dự án và video trong trình duyệt, mở lại vẫn còn

## Phong cách Yến Trùm
Mục **Phong cách** giữ toàn bộ thông số (màu, zoom, nhịp cắt, phụ đề, hook, SFX, nhạc, chuyển cảnh). Bản đầu là **thông số đoán**, chưa đo từ video mẫu. Có thể:
- **Học nhịp từ video mẫu**: app đo tốc độ đổi cảnh và khoảng nghỉ rồi áp vào.
- **Nạp `style-tokens.json`** sinh ra từ skill phân tích video mẫu.

## Ghi chú kỹ thuật
- Xuất video bằng cách phát lại và ghi, nên mất đúng bằng độ dài video. Giữ màn hình sáng, ở yên tab.
- Chrome trên máy tính/Android và Safari iOS 17+ xuất được MP4 (H.264). Trình duyệt cũ hơn ra WebM.
- OpenAI key chỉ lưu trong trình duyệt của máy đang dùng.

## Cấu trúc
```
index.html
css/app.css
js/lib.js     phong cách mặc định, kiểu chữ, bộ lọc, hiệu ứng, âm thanh tự sinh, dò giọng nói
js/engine.js  dự án, media, dựng khung hình, trộn âm, phát, xuất
js/auto.js    tự động edit, cắt ấp úng/câu lặp, phụ đề (Whisper / kịch bản), học nhịp video mẫu
js/asr.js     nghe giọng miễn phí trên máy (transformers.js + Whisper)
js/broll.js   cảnh trám: đặt đúng chỗ, tạo ảnh OpenAI, tạo video Veo
js/voice.js   nhân bản giọng chị (ElevenLabs), đọc kịch bản, phụ đề theo giọng AI
js/pro.js     kiểu dựng theo loại video, cân sáng/màu, cân âm lượng, kiểm tra & chấm điểm
js/ui.js      giao diện, timeline, bảng thuộc tính
```
