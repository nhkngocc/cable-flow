# Lộ trình Core Backend CableFlow

**CF-004 — Phase 3.** Đề xuất ngày 10/12/2026. Các bản nháp schema và SQL hiện hành còn phản ánh giả định tồn kho bốn cột. Tài liệu này đề nghị thay đổi để Owner duyệt trước khi sửa schema hoặc chạy migration. Phase 1 đã hoàn tất theo bàn giao và Phase 2 có checkpoint `15555c7` tại checkout.

| Phase | Phạm vi | Điều kiện hoàn tất |
|---|---|---|
| 3 | Chốt mô hình sản phẩm, kho, enquiry, xác nhận thủ công, báo giá và feedback. Chuẩn bị migration sau phê duyệt. | Chạy được từ database sạch trong Supabase cô lập với dữ liệu giả lập. Kiểm tra toàn vẹn, trùng, liên kết cùng enquiry, rollback và lịch sử. |
| 4 | Supabase Auth thật, role Staff/Admin, RLS, RPC ghi và Storage private. | Kiểm tra account Staff, Admin, inactive và phiên chưa đăng nhập. Kiểm tra chống tự nâng quyền, giả actor, truy cập tệp và lệnh cập nhật tồn trái quyền. |
| 5 | Tách domain, service và adapter Supabase/demo. Nối lần lượt kho, enquiry nhiều dòng, tin nhắn/tệp, chốt cáp thủ công, báo giá/PDF/Excel, feedback và audit. | Luồng thật sử dụng được qua màn hình hiện có, giữ dữ liệu demo riêng. Kiểm tra xung đột đa người dùng với revision. |
| 6 | Hoãn AI. Luồng chính dùng lựa chọn thủ công. | Demo ghi rõ phần mô phỏng khi tích hợp. |
| 7 | Hồi quy, bảo mật và kiểm thử E2E không AI trên môi trường cô lập. | Staff xử lý enquiry nhiều dòng đến báo giá, Admin nhập và đối chiếu kho. Tệp xuất khớp tổng và không có giá vốn/markup. |

## Đề xuất schema để phê duyệt

| Phạm vi | Đề xuất |
|---|---|
| Sản phẩm và tồn | Thêm sản phẩm tồn kho với ID, mã và tên, hỗ trợ tìm kiếm theo mã/tên. Tách khỏi `cable_variants` và quy tắc kỹ thuật. Lưu lượng tồn theo `import_id + product_id`, ghi nguồn phiên bản, thời điểm và người nhập. Giữ lịch sử immutable. Nếu chọn cập nhật từng phần, phân biệt tệp cập nhật với snapshot kết quả có thể truy lại. Kích hoạt nguyên tử, lô lỗi giữ nguyên tồn hiện hành, thể hiện riêng lượng 0 và chưa có số liệu. Báo giá chỉ đọc tồn. |
| Enquiry và hội thoại | Giữ `enquiry_items` nhiều dòng và revision. Đề xuất timeline tin đến/đi, nháp tách khỏi bản đã gửi, gắn metadata tệp với đúng enquiry và đúng thông điệp. Storage private ở Phase 4. |
| Chọn cáp và lịch sử | Cho phép quyết định thủ công theo sản phẩm mà không cần gợi ý hay cấu hình kỹ thuật bắt buộc. Lưu snapshot, actor và thời điểm xác nhận/mở lại. Giữ quan hệ theo item khi tạo dòng báo giá. Tách feedback có cấu trúc khỏi nhật ký sự kiện nghiệp vụ. |
| Báo giá | Giữ nhiều dòng nguồn confirmed/manual, số lượng, đơn vị và giá vốn nhập từng dòng. Giá bán theo công thức đã duyệt. Ràng buộc một mã BG thuộc duy nhất một enquiry qua mọi phiên bản. Giữ bản đã chốt bất biến. Cùng một phép tính decimal và cùng bộ trường khách hàng cho cả PDF và Excel. Ánh xạ trường theo danh sách cho phép, loại giá vốn và markup ngay trước tầng xuất. |

## Quyết định cần Owner

1. **Tồn kho.** Xác nhận đơn vị của stock quantity, dùng chung hay theo sản phẩm, và quan hệ với đơn vị báo giá. Xác nhận mã phân biệt hoa thường/khoảng trắng hay dùng chuẩn hóa cụ thể và cách xử lý mã trùng. Đề xuất từ chối toàn lô khi trùng sau chuẩn hóa đã duyệt. Chọn snapshot toàn bộ hay cập nhật từng phần, và xác nhận ý nghĩa mã vắng khi nhập. Chốt khi nào thiếu tồn hoặc khác đơn vị chỉ cảnh báo hay chặn báo giá.
2. **Báo giá.** Đề xuất VND làm tròn đơn giá bán đến đồng, làm tròn thành tiền từng dòng, cộng subtotal và làm tròn VAT một lần trên subtotal. Chốt giữ draft có thể thiếu giá vốn tới lúc finalize hay yêu cầu giá vốn ngay khi lưu, giá vốn 0 có hợp lệ hay không, và có cho tách một item thành nhiều dòng báo giá không.
3. **Quyền và vòng đời.** Giữ Staff xem/sửa enquiry cả nhóm, Staff/Admin xem giá vốn, Admin quản lý nhập tồn, và từ chối truy cập nội bộ nếu chưa xác thực. Chốt quyền xem lịch sử tồn, quyền feedback, quyền và thời hạn lưu/xóa tệp, cùng điều kiện chuyển trạng thái enquiry. Tách review RLS và quyền ghi sau khi schema được duyệt.
4. **Áp dụng schema.** Duyệt phạm vi đề xuất trước khi sửa bản nháp SQL. Môi trường kiểm thử cần Supabase cục bộ cô lập hoặc môi trường kiểm thử được duyệt. Các công cụ `psql`, `pg_ctl`, `docker` và `supabase` chưa tìm thấy trong PATH của phiên kiểm tra. Chưa chạy SQL.

## Kết quả phân tích và kiểm thử hiện tại

- Bản SQL draft đang khóa tồn theo biến thể và số mét, có cấu trúc nhiều dòng, quyền client mặc định từ chối. Các tài liệu schema/mapping cũ và importer demo vẫn mô tả bốn cột. Profiler đã chuyển sang ba trường và chỉ đọc dữ liệu giả lập.
- Demo đang lưu một dòng xác nhận/báo giá trong localStorage, còn phụ thuộc kết quả mô phỏng, và cố định đơn vị mét trong tệp xuất. Adapter mới cần độc lập với mô phỏng. Tích hợp Excel hiện tải script bên thứ ba lúc chạy. Rà soát cơ chế xuất trước khi dùng dữ liệu thật.
- Kiểm thử Node với hàm giá demo xác nhận giá vốn 100, markup 25%, lượng 2, VAT 10% cho tổng 275. Đã tái hiện chênh lệch theo cách tính hiện hành với giá vốn 101, markup 10%, lượng 10: PDF hiển thị thành tiền 1.111, Excel tính 1.110. Chưa tạo hoặc kiểm thử tệp xuất thực.
- Bộ thử Python giả lập xác nhận ánh xạ ba cột, tiêu đề đảo vị trí, trùng mã và trùng toàn dòng, thiếu so với 0, dòng lệch số cột, đầu ra xác định, tệp 0600, giữ nguồn, không ghi đè và lỗi không lộ chuỗi thử. Chưa xử lý dữ liệu mật.

## Quyết định và tiến độ CF-005

CF-005 thay thế các câu hỏi đã chốt ở trên. Tồn kho theo mét và snapshot toàn bộ, giữ lịch sử để Staff/Admin xem, chỉ Admin kích hoạt. Trùng mã làm hỏng toàn lô. Thiếu tồn chỉ cảnh báo và báo giá không ghi tồn. Định danh dùng mã chính xác, có phân biệt hoa thường. Báo giá dùng số thập phân chính xác, draft giữ NULL khi thiếu giá, giá 0 cảnh báo, và mỗi enquiry item có tối đa một dòng trong cùng phiên bản.

Đã chuẩn bị migration, SQL kiểm thử, adapter tồn và phép tính/bộ xuất báo giá demo. Thiếu PostgreSQL/Supabase cô lập để xác nhận migration và RLS. Sau khi SQL đạt, triển khai đăng nhập thật và lệnh ghi nghiệp vụ, sau đó nối màn hình hiện có vào adapter.

Các quyết định còn mở là thời hạn lưu/xóa attachment, vai trò được xem feedback và điều kiện chuyển trạng thái enquiry. Đề xuất giữ bucket private và không cấp xóa cho client, giữ feedback đóng cho tới khi chốt phạm vi đọc, và dùng lệnh có audit cho chuyển trạng thái sau khi Owner duyệt điều kiện.

## Xác minh CF-005 và khởi động Phase 4

CF-005 và chính sách RLS hiện có đã chạy đạt với PostgreSQL 17.5 nhúng và Auth SQL giả lập. Dịch vụ Auth SDK đã có và được thử với HTTP giả lập. Mốc tiếp theo là chạy GoTrue với hai tài khoản thật nhưng giả lập nghiệp vụ trong Supabase cô lập, rồi nối màn hình hiện có theo kế hoạch. PostgreSQL nhúng chưa kiểm tra phiên GoTrue, Storage hoặc nhiều kết nối thực. Các quyết định quyền feedback, vòng đời tệp và trạng thái vẫn để riêng.

### Kết quả GoTrue và PostgREST

GoTrue và PostgREST đã kiểm thử đầu cuối qua Supabase native cục bộ bằng tài khoản giả lập. Form đăng nhập hiện có đã nối với stack ở chế độ local bật tường minh. Luồng nghiệp vụ vẫn chạy với dữ liệu mẫu trong bộ nhớ để giữ tách biệt khỏi demo lưu trên trình duyệt. Bước tiếp theo là kết nối các thao tác Phase 5 đã được duyệt và quyết định quyền/lifecycle của Storage, feedback và trạng thái riêng.

## Phase 5 — Các luồng nghiệp vụ đã duyệt

Chế độ local nối kho, enquiry nhiều mục, tin nhắn đến/đi, xác nhận lựa chọn thủ công, lưu/chốt và xuất báo giá với Supabase. Thiết kế giao diện tiếp tục dùng các thành phần cũ, demo giữ dữ liệu và hành vi độc lập. Kiểm tra tồn là thao tác chủ động và thiếu tồn chỉ đưa ra cảnh báo. Nhật ký quyết định và phiên bản báo giá lưu theo bản ghi. Storage, feedback, đổi trạng thái, nghiệp vụ AI và triển khai thật thuộc phạm vi quyết định riêng.
