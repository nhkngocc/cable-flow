# Chuẩn bị dữ liệu tham chiếu Phase 3

## Tồn kho

Chỉ chạy với nguồn thật sau khi Project Owner duyệt rõ tệp nguồn, cấu hình đọc và đích đầu ra. Chạy trong Terminal cục bộ, bên ngoài Codex hoặc công cụ AI, trên máy ngắt mạng. Dùng một thư mục đầu ra riêng tư, ngoài checkout và ngoài thư mục đồng bộ. Không dán lệnh chứa đường dẫn thật, nội dung CSV hoặc lỗi từ công cụ khác vào chat.

Ví dụ với đường dẫn giữ chỗ và Python 3.9 trở lên. Thay bằng đường dẫn giả lập trước khi thử. Khi được duyệt, dùng đường dẫn đầy đủ đến nguồn được duyệt và chỉ định dấu phân cách hoặc bảng mã theo cấu hình xuất CSV.

```sh
cd '/duong-dan-cuc-bo/cable-flow-official'
python3 -B scripts/sanitize_inventory.py \
  --input '/duong-dan-cuc-bo/inventory.csv' \
  --output '/thu-muc-rieng/cableflow-inventory-profile.json'
```

Mặc định CSV dùng dấu phẩy và UTF-8, hỗ trợ BOM. Có thể chọn `--delimiter semicolon` hoặc `--delimiter tab`, và `--encoding utf-16` hoặc `--encoding cp1258`. Đầu ra cần là một đường dẫn mới. Chương trình chỉ đọc nguồn, không gọi mạng, không in dữ liệu lên stdout và tạo JSON với quyền `0600` trên macOS. Giữ JSON cục bộ đến khi Project Owner kiểm tra và duyệt nội dung cụ thể được chia sẻ.

Script nhận ba trường nghiệp vụ `product_code`, `product_name` và `stock_quantity`. Đây là tên logic dùng trong đầu ra và bộ thử. Nếu tiêu đề nguồn khác, thêm `--headers 'Mã sản phẩm' 'Tên sản phẩm' 'Số lượng tồn'` theo thứ tự mã, tên, lượng, thay bằng tiêu đề thực đã được chủ dữ liệu xác nhận. Các tiêu đề nguồn, ô thực và tên tệp không được ghi vào báo cáo. Công cụ profiling bốn cột cũ không dùng cho định dạng này.

Báo cáo cho biết vị trí cột, nhãn logic, các khoảng số đếm về ô thiếu, kiểu dữ liệu, đơn vị xuất hiện và định dạng. Cột ngoài ánh xạ chỉ hiện vị trí. Dòng sai số cột không tham gia thống kê theo cột. Với dưới 10 bản ghi, báo cáo bỏ thống kê cột và các chỉ số bản ghi chi tiết. Mọi số đếm 0 đến 4 nằm cùng một khoảng. Ví dụ luôn là dữ liệu hư cấu. Hậu tố đơn vị là quan sát định dạng, chưa xác nhận đơn vị nghiệp vụ.

Công cụ đếm lượt dư sau lần xuất hiện đầu tiên của dòng giống hệt và của mã không trống giống hệt, sau khi parser CSV tách các ô. Ô chứa mã không được đổi hoa thường, bỏ khoảng trắng hoặc ghép mã để thống kê trùng. Công cụ giữ tập dòng và mã trong RAM. Đây là bước mô tả, không áp dụng chính sách nhập tồn.

Khoảng số đếm, vị trí cột và mẫu thiếu vẫn có thể tiết lộ thông tin vận hành khi kết hợp nguồn khác. Owner rà soát toàn bộ JSON và thông tin có thể suy ngược trước khi chia sẻ. Khi cần, chỉ chia sẻ một tập chỉ số đã được duyệt.

## Mẫu yêu cầu khách hàng

Với tập mẫu nhỏ, dùng rà soát thủ công ngoại tuyến sau khi được duyệt. Chủ dữ liệu đọc nguồn và lập checklist nhu cầu bằng danh sách trường đã được duyệt, ví dụ loại cáp, số lõi, tiết diện, đơn vị và yêu cầu giao hàng. Giữ checklist ở cấp tập dữ liệu. Bỏ tên, liên hệ, mã đơn, khách hàng, giá, thời gian và địa chỉ thực, câu trích dẫn, tệp đính kèm, số đếm nhóm nhỏ và tổ hợp hiếm có thể nhận diện. Tự viết ví dụ hư cấu bao phủ các trường và trường hợp thiếu, không sửa trực tiếp câu chữ khách hàng. Owner duyệt checklist và ví dụ trước khi gửi cho agent. Script tồn kho chỉ dành cho CSV tồn kho.
