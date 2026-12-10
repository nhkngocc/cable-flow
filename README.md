# CableFlow – Hệ thống báo giá kỹ thuật

Prototype giao diện cho Đông Nguyên Gia (COMM2592 – Digital Media Studio 4).
Bản dev: dữ liệu mẫu, chưa có backend, đăng nhập không cần tài khoản.

## Chạy trên máy
- VS Code: cài extension **Live Server**, chuột phải `index.html` → *Open with Live Server*.
- Hoặc mở thẳng `index.html` bằng trình duyệt.

## Cấu trúc
```
assets/logo-dng*.png  Logo DNG (bản màu cam và bản trắng)
index.html            Khung trang, nạp CSS/JS theo thứ tự
css/styles.css        Toàn bộ giao diện (màu, chip trạng thái, responsive)
js/data.js            11 thông số, trạng thái, catalogue & tồn kho mẫu
js/extract.js         Trích thông số từ tin nhắn (quy tắc, mô phỏng AI)
js/state.js           Dữ liệu mẫu + lưu localStorage
js/utils.js           Hàm tiện ích, chip, toast, icon
js/recommend.js       Kiểm tra tồn kho (không tự sinh số), trạng thái In Stock / Insufficient / Out of Stock
js/items.js           Danh sách cáp khách yêu cầu (nhiều dòng), chọn mã phù hợp, dịch vụ gợi ý lại theo lô (RecAPI)
js/message.js         Soạn tin nhắn hỏi lại khách, tô sáng đoạn trích
js/views/*.js         Từng màn hình: shell, login, list, new, workspace, admin
js/app.js             Router (#/...) và xử lý sự kiện – nạp sau cùng
```

## Luồng màn hình
`#/login` → `#/enquiries` → `#/new` → `#/enquiry/<mã>/1..4` (1 kiểm tra thông tin · 2 hỏi lại khách · 3 gợi ý mã cáp · 4 xác nhận & báo giá)

### Bước 3 – Cable Recommendations
- Mỗi loại cáp khách yêu cầu là một dòng, giữ đúng thứ tự gốc và ID cố định (IT-1, IT-2…).
- Dòng còn đủ hàng (In Stock) có Yes / No. Dòng Insufficient hoặc Out of Stock giữ nguyên, không có Yes/No.
- Bấm No cho một hoặc nhiều dòng → nút "Regenerate N Suggestions" gửi **một request** chỉ gồm các dòng bị loại, kèm yêu cầu gốc và các mã đã loại trước đó.
- Kết quả chỉ áp vào đúng các dòng đã gửi; dòng đã Yes và dòng khác không bị thay đổi. Mỗi mã mới được kiểm tra lại với catalogue và tồn kho.
- Không còn mã phù hợp: hiện "No suitable alternative found". Lỗi: giữ gợi ý cũ và trạng thái bị loại, có nút Thử lại.
- Trạng thái dòng: pending, confirmed, rejected, regenerating. Có thể đổi Yes sang No trước khi chốt.

### Bước 4 – Báo giá nhiều dòng
- Tự đưa các mã đã Yes vào bảng (đúng thứ tự). "+ Add Cable" thêm mã thủ công (không cần có trong kho, ghi tình trạng hàng).
- Giá bán = giá vốn × (1 + LN/100) (LN tính trên giá vốn), làm tròn đến đồng; chọn VAT 0/5/8/10%.
- Dòng thiếu giá vốn không được tính là 0 đ; tổng chỉ hiện khi đủ dữ liệu. Kiểm tra dữ liệu trước khi xuất.
- Excel/PDF gửi khách không có giá vốn và % lợi nhuận; Excel giữ công thức để sửa tiếp.

Từ Tổng quan có thể mở Quản trị (`#/admin`) để cập nhật tồn kho và quy tắc chọn cáp.

## Ghi chú bản dev
- Nhận file PDF/ảnh nhưng chưa đọc nội dung (cần backend + AI API).
- File tồn kho Excel/CSV đọc ngay trên trình duyệt bằng SheetJS (tải từ CDN khi cần).
- Báo giá: mẫu tạm, giá vốn do nhân viên nhập. Xuất Excel và PDF (in từ trình duyệt).
- Gợi ý mã cáp và gợi ý lại đang chạy bằng quy tắc trong trình duyệt (`RecAPI` trong js/items.js), chưa gọi AI thật. Khi có backend, thay thân hàm `RecAPI.regenerate` bằng request tới API với cùng định dạng.
- File Excel báo giá có công thức (thành tiền, cộng, VAT) nên sửa trực tiếp trong Excel được.
- Dữ liệu lưu trong localStorage của từng trình duyệt.
- Giao diện duy nhất: bản cam (Warm Editorial) trong css/styles.css. Đã bỏ giao diện Minimal Monochrome và nút chọn giao diện. Trang Tổng quan hiển thị danh sách dạng hàng trên màn hình rộng, dạng thẻ trên điện thoại/tablet.

## Deploy
Mỗi lần push lên nhánh `main`, Vercel tự build lại và cập nhật link.
