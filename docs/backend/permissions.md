# Phân quyền và RLS đề xuất

Phạm vi một công ty. Staff và Admin đang hoạt động được xem và chỉnh sửa yêu cầu của cả nhóm. Migration CF-005 bật RLS và cấp các quyền đọc đã xác nhận, cùng RPC kích hoạt tồn cho Admin active. Từ Phase 7, Staff/Admin sửa thông tin enquiry qua RPC có kiểm tra phiên bản. Các hàng ghi dưới dạng mục tiêu vẫn chờ service hoặc phê duyệt quyền.

| Thao tác | Chưa đăng nhập hoặc hồ sơ inactive | Staff | Admin |
|---|---|---|---|
| Đọc hồ sơ cá nhân | Từ chối | Cho phép | Cho phép |
| Quản lý hồ sơ, vai trò, tài khoản | Từ chối | Từ chối | Qua service quản trị |
| Đọc/tạo/chỉnh sửa yêu cầu, mục, phản hồi, metadata | Từ chối | Cả nhóm | Cả nhóm |
| Đọc sản phẩm và chi tiết lịch sử tồn | Từ chối | Cho phép | Cho phép |
| Nhập và kích hoạt tồn | Từ chối | Từ chối | Qua RPC Admin |
| Xem gợi ý, tạo lại và chốt mã | Từ chối | Cả nhóm | Cả nhóm |
| Đọc giá vốn, lập/sửa/xuất báo giá | Từ chối | Cả nhóm | Cả nhóm |
| Feedback và vòng đời tệp đính kèm | Từ chối | Chờ duyệt | Chờ duyệt |
| Xóa vĩnh viễn | Từ chối | Từ chối | Từ chối |

## Thiết kế policy và quyền

- Dùng `auth.uid()` đối chiếu hồ sơ active. Dữ liệu role hoặc metadata do client tự gửi không quyết định quyền. Nếu dùng hàm kiểm tra role dạng SECURITY DEFINER để tra `profiles` không bị đệ quy RLS, đặt ở schema riêng, khóa search_path và quyền EXECUTE theo danh sách. Kiểm tra hồ sơ active ở mỗi lệnh để việc vô hiệu hóa có hiệu lực ngay.
- Chỉ cấp `SELECT` cho các bảng và nhóm đã review. Kết hợp RLS hồ sơ active, scope cả nhóm và giới hạn dataset theo trạng thái. Staff và Admin được đọc chi tiết lịch sử tồn. Các bảng catalogue kỹ thuật, rules, suggestions, attachments và feedback vẫn mặc định từ chối. Không cấp xóa trực tiếp hoặc cấp quyền update `profiles.role` cho client.
- Đề xuất dùng RPC/endpoint cho lệnh ghi cần điều phối nhiều bảng. Lệnh lấy actor từ Auth, xác thực role, kiểm tra revision và khóa hàng; từng quan hệ cha-con kiểm tra bằng FK và lệnh kiểm tra. Nếu RPC chạy quyền nâng cao, bắt buộc kiểm tra role và actor trong RPC, thu hồi EXECUTE mặc định và khóa search_path. Quản lý tài khoản Auth thực hiện qua server riêng có kiểm tra Admin.
- Kiểm tra không thể tạo hồ sơ Admin, thay actor hoặc mở rộng quyền qua payload. Nút demo đổi vai trò không ảnh hưởng Auth. Frontend chỉ dùng publishable key. Xuất khách hàng dùng projection riêng, không serialize nguyên bản ghi.
- Review tách ba phần: grants/RLS đọc, RPC quyền ghi, rồi Auth UI. Không chạy policy thử trên production.

Phase 7 thu hồi UPDATE trực tiếp trên enquiry để không thể bỏ qua kiểm tra phiên bản hoặc chỉnh enquiry đã lưu trữ. Các quyền đọc và sửa nghiệp vụ đã duyệt giữ nguyên qua RPC.
