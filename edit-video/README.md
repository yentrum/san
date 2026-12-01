# Yến Trùm Edit – phần mềm edit video riêng của Yến Trùm

Chạy **hoàn toàn trên trình duyệt** (máy tính và điện thoại), không cần cài đặt, không cần máy chủ. Video không bị gửi đi đâu, trừ khi chị bật phụ đề Whisper.

Mở `edit-video/index.html` (hoặc link GitHub Pages `/edit-video/`) bằng Chrome hoặc Safari bản mới.

## Cài như ứng dụng
- **iPhone/iPad**: mở link bằng Safari → nút Chia sẻ → **Thêm vào MH chính** → Thêm. Biểu tượng "YT Edit" nằm trên màn hình chính, mở toàn màn hình.
- **Android/máy tính (Chrome, Edge)**: bấm "Cài đặt" khi app hỏi, hoặc menu ⋮ → Cài đặt ứng dụng.
- Có service worker nên lần sau mở nhanh, mạng yếu vẫn vào được app (phụ đề Whisper vẫn cần mạng).

## Bố cục (giống trình dựng timeline quen thuộc)
- **Thanh trái**: Tự động · Phương tiện · Âm thanh · Văn bản · Nhãn dán · Hiệu ứng · Chuyển cảnh · Phụ đề · Bộ lọc · Điều chỉnh · Phong cách · Cài đặt
- **Giữa**: màn hình xem, chạm vào chữ/ảnh để chọn, kéo để đổi chỗ
- **Phải**: thuộc tính của clip đang chọn (Cơ bản, Âm thanh, Tốc độ, Hoạt ảnh, Màu, Chuyển cảnh, Chữ)
- **Dưới**: timeline nhiều track, công cụ Tách · Xoá · Nhân đôi · Đóng băng · Cắt lặng · Tốc độ, phóng to/thu nhỏ
- Điện thoại: thanh công cụ nằm dưới, bảng chỉnh trượt lên từ đáy

## ✨ Tự động edit kiểu Yến Trùm (một nút)
1. Cắt khoảng lặng, ấp úng
2. Đổi khung zoom xen kẽ (punch-in) + zoom nhấn từ khoá
3. Làm rõ giọng, lọc màu
4. Phụ đề chạy từng từ, tô màu từ khoá (dán kịch bản miễn phí, hoặc Whisper nếu có OpenAI key)
5. Chữ hook 3 giây đầu, kết video "Thả tim & Follow", logo góc
6. Nhạc nền tự sinh + hiệu ứng âm thanh (không bản quyền)

Xong vẫn chỉnh từng chỗ trên timeline, bấm ↶ để quay lại.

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
Mục **Phong cách** giữ toàn bộ thông số (màu, zoom, nhịp cắt, phụ đề, hook, SFX, nhạc, logo). Bản đầu là **thông số đoán**, chưa đo từ video mẫu. Có thể:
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
js/auto.js    tự động edit, phụ đề (Whisper / kịch bản), học nhịp video mẫu
js/ui.js      giao diện, timeline, bảng thuộc tính
```
