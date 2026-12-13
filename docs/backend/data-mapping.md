# Ánh xạ dữ liệu demo và schema

## Nguồn hiện tại

`public/js/state.js` giữ `S`, được serialize vào `cableflow_dev_v3`. `public/js/app.js` xử lý workflow và persistence. `public/js/recommend.js` xếp hạng cáp và tra kho. `public/js/utils.js` tính báo giá và nạp SheetJS theo nhu cầu. Demo có một checklist, một quyết định và một dòng báo giá mỗi yêu cầu; tồn mẫu còn có fallback sinh số giả. Tệp đính kèm chỉ có metadata. Vai trò demo được chọn trong UI.

| Hiện tại | Đích đề xuất và giới hạn |
|---|---|
| `S.user.r`, `S.user.email` | Demo giữ nguyên. Backend dùng Auth và `profiles`. Không cấp role thật dựa trên demo. |
| `S.seq`, `e.id`, `cust`, `contact`, `src`, `date`, `msg`, `status` | UUID và mã tham chiếu do backend cấp. Ánh xạ thông tin khách và trạng thái. Thời gian demo dạng hiển thị, thiếu năm/múi giờ; không suy diễn timestamp hoặc người tạo thật. |
| `e.f`, `e.draft`, `e.sent` | Checklist thành một item nếu sau này nhập dữ liệu cũ. JSON dùng field key hiện tại, mỗi giá trị gồm `value`, `state` (miss/ai/ok/na) và `sourceText` tùy chọn. Lưu mã khách yêu cầu và nguyên văn riêng. Giữ nháp ở enquiry. Boolean sent không đủ để khôi phục timestamp. |
| `e.replies`, `e.files`, `replies[].files` | Replies và attachment metadata, gắn đúng cha. Không có dữ liệu nhị phân để nhập. |
| `CAT`, `STOCK`, `S.stock.map`, `S.rules` | Catalogue thực và quy tắc sau đối chiếu. Kho mẫu hoặc số fallback không nhập vào backend. File kho thật trở thành lô riêng sau khi xác thực. |
| `options(e)`, `e.selected`, `e.decision`, `e.hist` | Gợi ý có nguồn rõ ràng ghi theo item. Chỉ xem xét nhập quyết định đủ căn cứ. Nhật ký demo là text hiển thị, không chuyển thành audit đáng tin cậy. |
| `e.qf`, `e.quote` | Form demo vẫn là draft cục bộ. Báo giá lịch sử có thể ánh xạ một dòng trong đợt nhập có duyệt. Trường `margin` hiện dùng như markup trên giá vốn. Kết quả cũ có thể khác nếu làm tròn theo quy ước mới, nên cần giữ snapshot hoặc kiểm tra lại trước khi nhập. |
| `S.tab`, `S.q`, `NEW`, `REPLY`, theme | Trạng thái UI ở trình duyệt. Không thuộc database nghiệp vụ. |

## Chuẩn CSV tồn kho CF-005

| Trường logic | Ánh xạ |
|---|---|
| `product_code` | Mã duy nhất của `inventory_products`. |
| `product_name` | Tên sản phẩm hiện tại và tên được lưu lại từng snapshot. |
| `stock_quantity` | `stock_levels.available_m`, số mét dạng thập phân. |

Adapter `src/inventory.mjs` hỗ trợ ánh xạ tiêu đề tường minh, kiểm tra CSV và gửi lượng dưới dạng chuỗi đến RPC. Tất cả lỗi cấp lô từ chối kích hoạt. Tên cột ở đây là tên logic. Tệp master là nguồn của snapshot đầy đủ. Cơ chế nhập giả lập cũ vẫn thuộc demo và chưa được nối với RPC. Không nhập dữ liệu mẫu vào backend thật.

Báo giá demo dùng phép tính thập phân chung, đã xuất được nhiều dòng qua DTO nhưng form demo hiện vẫn tạo một dòng. Khung SQL hỗ trợ nhiều mục enquiry và dòng báo giá manual. Bộ nối màn hình với Supabase vẫn thuộc Phase 5.
