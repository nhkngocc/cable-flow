# CableFlow – Hệ thống báo giá kỹ thuật

Prototype giao diện cho Đông Nguyên Gia (COMM2592 – Digital Media Studio 4).
Bản dev: dữ liệu mẫu, chưa có backend, đăng nhập không cần tài khoản.

## Chạy trên máy

Cần Node.js tương thích với phiên bản Vite trong `package.json` và pnpm.

```sh
pnpm install --frozen-lockfile
pnpm run dev
pnpm run build
pnpm run preview
```

Mở URL mà Vite in ra trong terminal. `build` tạo thư mục `dist/`.
Chạy `preview` sau khi build để kiểm tra bản build cục bộ.

Dữ liệu demo lưu theo origin của trình duyệt. Dùng lại cùng hostname và cổng nếu muốn giữ cùng bộ dữ liệu giữa các lần chạy.

## Supabase client (Phase 2)

Tạo `.env.local` từ `.env.example`. Điền URL dự án và publishable key từ
Supabase Dashboard. Với dự án CableFlow, URL là
`https://yeqokhcpljzxcvwwobyk.supabase.co`.
Các biến `VITE_*` được đưa vào mã chạy trên trình duyệt. Chỉ dùng publishable
key, giữ secret key, service role key và mật khẩu database ở phía máy chủ.

Chạy `pnpm run check:supabase` để kiểm tra khởi tạo SDK và gọi Auth health
qua HTTP GET. Kết quả HTTP 2xx xác minh endpoint và key ở mức health check.
Luồng demo vẫn dùng localStorage. Khi thiếu cấu hình, client là `null`.
Sau khi đổi biến môi trường, khởi động lại Vite.

## Cấu trúc
```
public/assets/logo-dng*.png  Logo DNG (bản màu cam và bản trắng)
index.html            Khung trang, nạp CSS/JS theo thứ tự
css/styles.css        Toàn bộ giao diện (màu, chip trạng thái, responsive)
public/js/data.js            11 thông số, trạng thái, catalogue & tồn kho mẫu
public/js/extract.js         Trích thông số từ tin nhắn (quy tắc, mô phỏng AI)
public/js/state.js           Dữ liệu mẫu + lưu localStorage
public/js/utils.js           Hàm tiện ích, chip, toast, icon
public/js/recommend.js       Xếp hạng phương án cáp, kiểm tra tồn kho
public/js/message.js         Soạn tin nhắn hỏi lại khách, tô sáng đoạn trích
public/js/views/*.js         Từng màn hình: shell, login, list, new, workspace, admin
public/js/app.js             Router (#/...) và xử lý sự kiện – nạp sau cùng
```

## Luồng màn hình
`#/login` → `#/enquiries` → `#/new` → `#/enquiry/<mã>/1..4` (1 kiểm tra thông tin · 2 hỏi lại khách · 3 gợi ý mã cáp · 4 xác nhận & báo giá)

Từ Tổng quan có thể mở Quản trị (`#/admin`) để cập nhật tồn kho và quy tắc chọn cáp.

## Ghi chú bản dev
- Nhận file PDF/ảnh nhưng chưa đọc nội dung (cần backend + AI API).
- File tồn kho Excel/CSV đọc ngay trên trình duyệt bằng SheetJS (tải từ CDN khi cần).
- Báo giá: mẫu tạm, chỉ hàng có sẵn, giá vốn do nhân viên nhập. Xuất Excel và PDF (in từ trình duyệt).
- Độ tin cậy % ở bước 3 tính theo mức khớp quy tắc, chưa phải AI thật.
- File Excel báo giá có công thức (thành tiền, cộng, VAT) nên sửa trực tiếp trong Excel được.
- Dữ liệu lưu trong localStorage của từng trình duyệt.

## Deploy
Khi được duyệt triển khai, dùng `pnpm run build` để tạo output tĩnh trong `dist/`.
