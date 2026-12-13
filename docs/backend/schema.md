# CableFlow Phase 3 — Thiết kế schema

**Trạng thái CF-005:** Bản migration cục bộ triển khai các quyết định đã duyệt, kèm kiểm thử SQL giả lập chưa chạy. RPC kích hoạt tồn, các quyền đọc đã xác nhận và edit trường cơ bản của enquiry đã được định nghĩa. Auth thật, lệnh ghi đa bảng, trạng thái, quyền feedback và vòng đời tệp thuộc các bước sau. Dùng [ERD](erd.md), [ma trận quyền](permissions.md), [ánh xạ demo](data-mapping.md) và [kế hoạch kiểm thử](testing-plan.md) cùng tài liệu này.

## Từ điển dữ liệu

Các ID nội bộ là UUID. Các cột audit dạng `*_by` tham chiếu `profiles.id`. Thời gian dùng `timestamptz` và hiển thị theo múi giờ ở UI. `created_at` là thời điểm tạo bản ghi. `updated_at` có giá trị lúc tạo và được lệnh cập nhật đặt lại cùng actor. Cột không ghi tùy chọn là bắt buộc. Danh sách cột và kiểu chính xác nằm trong migration.

| Bảng | Cột | Ý nghĩa |
|---|---|---|
| profiles | id, display_name, role, active, created_at, updated_at | ID Auth, tên hiển thị, staff/admin, trạng thái thành viên và thời điểm tạo/sửa hồ sơ. |
| enquiries | id, reference, customer_name, contact_name?, channel, original_message? | ID, mã YC duy nhất, khách hàng, liên hệ tùy chọn, kênh tiếp nhận và nội dung nhận ban đầu. |
| enquiries | status, follow_up_draft?, follow_up_sent_at?, archived_at?, revision | Trạng thái nghiệp vụ, nháp hỏi thêm, thời điểm đánh dấu gửi, thời điểm lưu trữ và số phiên bản dùng chống ghi đè. |
| enquiries | created_by, updated_by, created_at, updated_at | Người tạo, người sửa gần nhất và hai mốc thời gian tương ứng. |
| enquiry_items | id, enquiry_id, position, original_requirement, requested_cable_code?, interpreted_requirements | ID dòng, yêu cầu cha, vị trí gốc 1-based, nguyên văn dòng, mã khách yêu cầu và checklist theo hợp đồng JSON. |
| enquiry_items | created_by, updated_by, created_at, updated_at | Người và thời điểm tạo/sửa dòng. |
| enquiry_replies | id, enquiry_id, direction, body?, created_by, created_at | ID tin nhắn đến/đi, yêu cầu cha, nội dung tùy chọn cho phản hồi chỉ có tệp, người ghi nhận và thời điểm. |
| enquiry_attachments | id, enquiry_id, reply_id?, filename, mime_type, byte_size, storage_object_path?, created_by, created_at | Metadata tệp gốc hoặc phản hồi, đường dẫn Storage tùy chọn, người và thời điểm ghi nhận. FK kép buộc reply thuộc cùng enquiry. |
| cable_variants | id, code, cores, section_mm2, specs, catalogue_reference?, archived_at?, updated_by, created_at, updated_at | Biến thể catalogue theo mã chuẩn hóa, số lõi và mm². Lưu thông số có cấu trúc, nguồn catalogue, ngày lưu trữ và thông tin lần sửa. |
| inventory_products | id, product_code, product_name | Sản phẩm theo mã duy nhất, phân biệt hoa thường, tên hiện tại. |
| stock_imports | id, filename, status, row_count, created_by, created_at, activated_at?, activated_by? | Danh tính bộ tồn, tên tệp, trạng thái xử lý, số bản ghi hợp lệ, người tạo/kích hoạt và thời điểm. |
| stock_levels | import_id, product_id, product_name, available_m | Khóa kép bộ tồn và sản phẩm, kèm tên tại thời điểm nhập. Số mét có sẵn ở lô đó. Thiếu dòng có nghĩa chưa có dữ liệu, khác với dòng có tồn bằng 0. |
| cable_rules | id, rule_key, label, parameters, source_reference?, enabled, updated_by, created_at, updated_at | ID, khóa logic ổn định, tên, tham số JSON, nguồn, trạng thái bật và thông tin sửa. |
| cable_suggestions | id, item_id, variant_id, state, reason, rejection_reason?, evidence, stock_import_id?, product_id?, available_m_snapshot?, created_by, created_at | Phương án cho một dòng, biến thể có trong catalogue, trạng thái, giải thích chấm/chê, nguồn và dữ liệu đối chiếu, số tồn đã dùng và thông tin tạo. FK kép gắn tồn với đúng sản phẩm. |
| cable_decisions | id, item_id, suggestion_id?, variant_id?, product_id?, reason?, snapshot, confirmed_by, confirmed_at, reopened_at?, reopened_by? | Quyết định xác nhận, gợi ý nguồn nếu có, sản phẩm hoặc biến thể đã chốt, lý do, snapshot, người và thời điểm chốt/mở lại. FK ba thành phần gắn gợi ý với đúng dòng và biến thể. |
| enquiry_feedback | id, enquiry_id, item_id?, body, created_by, created_at | Phản hồi nội bộ. Quyền client mặc định từ chối chờ duyệt. |
| quote_references | enquiry_id, reference | Mã báo giá cố định của một enquiry qua các phiên bản. |
| quotes | id, enquiry_id, reference, version, status, currency, vat_percent, customer_snapshot, revision | Định danh bản báo giá, yêu cầu cha, mã BG, số phiên bản, trạng thái, VND, VAT nhập theo cấu hình được duyệt, thông tin khách tại thời điểm lập và số phiên bản dùng chống ghi đè. |
| quotes | created_by, updated_by, created_at, updated_at, finalized_at? | Người tạo/sửa và thời điểm tạo/sửa/chốt phiên bản. |
| quote_lines | id, enquiry_id, quote_id, position, source, item_id?, decision_id?, description, unit, quantity | Định danh và vị trí dòng, nguồn confirmed/manual, liên kết tới dòng và quyết định, mô tả snapshot, đơn vị và số lượng. FK kép ngăn nối sang yêu cầu khác. |
| quote_lines | cost_unit?, markup_percent, selling_unit_price?, line_total? | Giá vốn nhập tay, NULL khi còn thiếu, % cộng trên giá vốn, đơn giá bán sinh từ công thức và thành tiền sinh từ số lượng. |

## Quy tắc nghiệp vụ cần thi hành bằng transaction

- **Yêu cầu:** Đề xuất `new → waiting` khi ghi nhận gửi hỏi thêm, `new/waiting → ready` khi checklist bắt buộc đã được xử lý, `ready → done` khi chốt theo tiêu chí đã duyệt, và `done → ready` qua lệnh mở lại có audit. Cho phép `ready → waiting` khi cần hỏi lại. Hành vi demo hiện cho phép xem gợi ý và chốt khi còn thiếu một số trường. Nhóm cần chốt điều kiện bắt buộc trước khi bật backend.
- **Chống ghi đè:** Mọi thao tác thay đổi cây enquiry phải kiểm tra `expectedRevision` và tăng revision của bản ghi cha trong cùng transaction. Tương tự với báo giá. Dùng timestamp và actor từ phía xác thực. Giữ thứ tự original item và dùng ID ổn định, tránh dùng chỉ số mảng làm ID.
- **Gợi ý:** Chỉ đề xuất biến thể trong catalogue. Lưu evidence đã thực sự dùng, ví dụ tiêu chí, quy tắc và nguồn catalogue. Giữ dòng bị từ chối trong lịch sử. Khi regenerate, khóa các item đích theo thứ tự ổn định, kiểm tra revision và xác nhận lại chưa chốt trước khi ghi phương án mới. Dòng đã chốt phải mở lại bằng lệnh riêng.
- **Tồn kho:** Hợp đồng CSV gồm mã sản phẩm, tên sản phẩm và lượng tồn theo mét. Mỗi lần nhập là snapshot đầy đủ của tệp master. Mã so sánh chính xác, có phân biệt hoa thường, từ chối mã có khoảng trắng ngoài. RPC chỉ Admin active được kích hoạt. Lô rỗng, không hợp lệ hoặc trùng mã bị từ chối trước khi đổi lô active. RPC chạy nguyên tử, giữ lô cũ và tên trong từng snapshot. Staff/Admin đọc chi tiết lịch sử. Mã vắng trong lô hiện tại có tồn chưa biết, khác với lượng 0. Thiếu tồn chỉ cảnh báo. Tạo hoặc chốt báo giá không ghi tồn.
- **Báo giá:** Dòng xác nhận liên kết một item trong mỗi phiên bản. Dòng thủ công độc lập. Giá vốn nhập tay, NULL khi bỏ trống và 0 là hợp lệ nhưng có cảnh báo. Chốt cần ít nhất một dòng và mọi dòng đều có giá vốn. Giá bán, thành tiền, subtotal, VAT và tổng dùng NUMERIC chính xác, không làm tròn đến đồng. Đầu vào giữ miền độ lớn trước đây với tối đa 3 chữ số lẻ cho số lượng và 4 cho giá vốn/markup/VAT; vượt giới hạn bị từ chối. View tổng nội bộ trả NULL cho bản nháp thiếu dòng hoặc thiếu giá. Bản đã chốt bất biến. Bản xuất dùng projection riêng đã bỏ giá vốn và markup. Excel giữ các số thập phân dưới dạng văn bản để tránh giới hạn 15 chữ số có nghĩa và phép tính dấu phẩy động.
- **Lưu trữ:** Dùng archive hoặc void; giữ FK để tránh xóa dây chuyền. Khóa giá trị nhận dạng của biến thể đã có tham chiếu bằng lệnh nghiệp vụ. Bản migration hiện chỉ kiểm tra ràng buộc cấu trúc; các transaction và quy tắc thời gian nêu trên chưa được cấp quyền hoặc triển khai.

## MVP và phần hoãn

MVP gồm hồ sơ, enquiry nhiều dòng và checklist, tin nhắn và metadata, tồn theo phiên bản, xác nhận thủ công và báo giá nhiều dòng. Bảng feedback chưa cấp quyền client. Lưu tệp thật và tính năng AI thuộc các bước sau.

## Hợp đồng giữa các lớp và lộ trình

UI gửi command và nhận DTO/result. Domain thực hiện logic checklist, gợi ý hợp lệ, tính giá và kiểm tra transitions độc lập với DOM. Service theo cổng `auth`, `enquiries`, `stock`, `recommendations`, `quotations`; adapter demo và adapter Supabase dùng cùng hợp đồng. Repository/RPC ánh xạ camelCase sang SQL, trả lỗi phân loại như `forbidden`, `validation_failed`, `revision_conflict` và `not_found`.

Ví dụ command `confirmCable({enquiryId,itemId,variantId,suggestionId,reason,expectedRevision})` trả quyết định và revision mới. Regenerate nhận danh sách item bị từ chối, yêu cầu gốc, mã đã loại và revision; kết quả gắn stable item ID. Adapter AI tương lai nhận DTO đã lọc dữ liệu, trả danh sách mã để backend xác thực lại catalogue và tồn. Client không được dùng phản hồi AI để ghi tồn hoặc tự chốt.

- **Phase 4:** Xác nhận schema và conventions. Thêm quyền đọc/RLS và lệnh ghi theo danh sách cho phép. Kiểm thử SQL và quyền trên Supabase cục bộ riêng, tạo adapters và kiểm thử DTO bằng dữ liệu mẫu. Tách tích hợp Auth khỏi phần định nghĩa policies để review.
- **Phase 5:** Sau khi được duyệt, nối từng workflow vào các service bằng chế độ chọn rõ ràng, giữ demo. Kiểm thử trên staging được phê duyệt, rồi trình riêng kế hoạch dữ liệu, rollout và triển khai. Không tự nhập localStorage hoặc tự nối AI.
