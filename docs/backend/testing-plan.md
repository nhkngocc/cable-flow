# Kế hoạch kiểm thử schema và quyền

Chỉ chạy trên Supabase cục bộ cô lập. Không dùng dự án từ xa làm nơi thử SQL. Tạo fixtures người dùng Auth cho anonymous, Staff A, Staff B, Admin và hồ sơ inactive. Tạo catalogue, tồn, enquiry và quote mẫu. Kiểm tra mỗi ca trên trạng thái độc lập và xác minh cả dữ liệu sau lỗi.

| Ca | Kết quả mong đợi |
|---|---|
| Migration schema | Khởi tạo được trên Supabase cục bộ mới; liệt kê đủ bảng, FK, index, generated columns, RLS. Grant ứng dụng mặc định bị thu hồi. |
| Anonymous/inactive | Không đọc được hàng nội bộ hoặc gọi thành công lệnh nghiệp vụ. |
| Staff A xem/sửa enquiry của B | Đọc được và sửa qua lệnh hợp lệ; actor lưu là A. Staff đọc được giá vốn. |
| Quyền Admin | Staff bị từ chối sửa role, catalogue, rules và activate tồn; Admin active thực hiện được qua lệnh đã duyệt. Không có quyền DELETE qua API. |
| Leo thang và giả mạo | Role/actor do client gửi bị bỏ qua hoặc từ chối. Thay metadata Auth hoặc nút demo không cấp Admin. |
| Enquiry nhiều dòng | Hai dòng giữ thứ tự và ID ổn định. Vị trí trùng bị từ chối. Transition sai và sửa enquiry đã archive bị từ chối qua command. |
| Regenerate | A đã chốt, B rejected. Tạo lại B giữ nguyên A; history B còn; chặn batch nhắm vào A. Hai gợi ý current cùng item vi phạm unique. |
| Nhập tồn | CSV đúng bốn cột `ma_cap,so_loi,tiet_dien,ton_kho_m` ánh xạ được vào catalogue và lô tồn. Tồn âm, biến thể lạ, số dòng không khớp hoặc import lỗi không thay lô active. Hai transaction cạnh tranh không thể tạo hai lô active. Báo giá không trừ hoặc đặt giữ tồn. |
| Dòng tồn trùng | Nạp CSV có hai dòng cùng mã, số lõi và tiết diện, kể cả hai cách ghi tương đương sau chuẩn hóa. Báo lỗi chỉ rõ các dòng trùng, không cộng dồn, không kích hoạt lô lỗi và giữ nguyên lô đang hoạt động. |
| Báo giá nhiều dòng | Seed các dòng chốt theo thứ tự, thêm một dòng manual, snapshot sau finalize không đổi. Sửa tạo version mới. DTO khách hàng loại giá vốn/markup. |
| Công thức | Cost 1.001 và markup 15% cho đơn giá 1.151 VND; 2,5 đơn vị cho thành tiền 2.878 VND. Kiểm tra subtotal cộng nhiều dòng, VAT cấu hình trong fixture, trường âm, thiếu và giá trị thập phân biên. |
| FK và lịch sử | Từ chối attachment/reply khác enquiry, decision/suggestion khác item hoặc variant, quote line nối qua enquiry khác; giữ dữ liệu lịch sử khi archive. |
| Đồng thời | Hai client gửi cùng expectedRevision. Một lệnh thành công, lệnh còn lại nhận revision_conflict; không mất dữ liệu. Kiểm tra khóa và rollback khi lỗi một phần. |

Ca workflow/RLS đầy đủ chỉ chạy sau khi có policy và command cục bộ tương ứng. Trạng thái Phase 3 chưa thực thi migration. Kết quả build và Auth health của Phase 2 không xác minh tính đúng của schema hoặc quyền bảng.

## CF-005

- Chạy `node --test tests/inventory.test.mjs` và `node scripts/test-quote.mjs` từ checkout.
- Trong Supabase cô lập, dùng PostgreSQL 15+ có schema Auth và hai role chuẩn `anon`, `authenticated`. Dùng DSN của database cô lập với `psql -v ON_ERROR_STOP=1 -f supabase/migrations/20261210000100_cableflow_schema.sql` rồi `psql -v ON_ERROR_STOP=1 -f supabase/tests/cf005_core.sql`. Fixture tự rollback. Chưa chạy hai lệnh này trong CF-005.
- Kiểm tra bổ sung sau khi Phase 4 được nối với Auth thật gồm phiên Staff/Admin riêng, token hết hạn, vô hiệu hóa hồ sơ, tự nâng quyền, và kiểm tra quyền trên Storage. Sau khi nối Phase 5, kiểm tra lại nhiều phiên người dùng và export từ dữ liệu truy vấn.

## Kết quả PostgreSQL cô lập và Auth Phase 4

Migration CF-005 và hai fixture SQL đã đạt trên PostgreSQL 17.5 nhúng (PGlite 0.3.15). Chạy lại bằng `node scripts/test-local-postgres.mjs /duong-dan/pglite/dist/index.js` với gói đã tải riêng ngoài repo. Harness tạo database trong bộ nhớ và mô phỏng phần SQL tối thiểu của Supabase Auth, gồm hai role, bảng `auth.users` và `auth.uid()`. Nó không mở cổng, không kết nối Supabase và không đọc cấu hình bí mật. Bộ thử kiểm tra phân quyền SQL thật; phát hành và xác minh token GoTrue, Supabase Storage và đồng thời nhiều kết nối cần môi trường Supabase cô lập riêng.

Chạy `node --test tests/auth.test.mjs` để kiểm tra luồng SDK với HTTP giả lập. Dịch vụ dùng `signInWithPassword`, `getUser` và `signOut`, đọc vai trò từ profile active theo UID, giữ mặc định phiên trong bộ nhớ và trả thông tin thành viên thay vì token. Màn hình demo chưa nối Auth. Không bật quyền Storage, feedback hoặc sửa trạng thái ở lượt này.

## Xác minh GoTrue và PostgREST cục bộ

Bộ thử `scripts/test-local-supabase.mjs` sử dụng Supabase SDK qua HTTP loopback và xác minh bằng tài khoản Staff/Admin tổng hợp. Thực hiện trên Supabase CLI native 3.6.0, PostgreSQL 17.12, GoTrue v2.199.0 và PostgREST v16.7. Hướng dẫn chạy ở [đăng nhập Supabase cục bộ](local-auth.md). Stack này không chứa môi trường Storage.

Chrome headless đã xác minh form với GoTrue thật, gồm mật khẩu sai/đúng, Staff không vào trang Admin, Admin thấy trang quản trị, đăng xuất, tải lại, từ chối cấu hình local sai và demo độc lập. Kiểm thử xác nhận phiên Auth không xuất hiện trong localStorage và khóa lưu demo không đổi.

## Phase 5 — Kho, enquiry và báo giá trên database cục bộ

Chạy lại bộ thử `scripts/test-local-supabase.mjs` sau khi áp dụng cả hai migration cho stack Supabase thử. Các ca Phase 5 kiểm tra hai phiên Staff/Admin đọc cùng enquiry, từ chối revision cũ, lưu nhiều mục và tin nhắn, xác nhận thủ công khi tồn bằng 0, lưu giá thiếu dưới dạng NULL, chặn chốt khi thiếu giá, tính tổng thập phân, tạo phiên bản mới, từ chối sửa phiên bản đã chốt và giữ nguyên số tồn.

Chrome headless đã chạy xuyên suốt với hai phiên Staff/Admin tổng hợp. Admin tải CSV, CSV trùng bị từ chối, Staff xem lịch sử và tìm hàng, hai phiên nhìn thấy cùng enquiry, Staff ghi tin nhắn và xác nhận sản phẩm tồn 0, lưu/chốt báo giá rồi xuất PDF/XLSX. Đọc lại hai file xác nhận subtotal 1.111, VAT 111,1 và tổng 1.222,1 VND, đồng thời vắng giá vốn và markup. Chế độ demo qua Chrome vẫn đăng nhập với bộ chọn vai trò riêng.

## Phase 7 — Hồi quy, bảo mật và đầu cuối

- Dựng stack Supabase native mới từ migration với PostgreSQL, GoTrue và PostgREST. Chỉ tạo Staff/Admin và dữ liệu giả lập.
- API và SQL đạt cho tranh chấp cùng revision trên enquiry/báo giá, liên kết sai enquiry, chặn UPDATE trực tiếp và tự nâng quyền, từ chối tệp và feedback, từ chối mã kho có ký tự điều khiển hoặc khoảng trắng biên, và giữ nguyên snapshot khi lô không hợp lệ. Constraint mã chỉ áp dụng khi ghi mới hoặc cập nhật; không quét lại lịch sử.
- Chrome đạt cho nhập kho, đọc lịch sử, tra mã/tên, cảnh báo tồn 0 và 0,0001 m, enquiry nhiều mục, tin nhắn, xác nhận, báo giá nháp/chốt, đăng xuất và demo độc lập.
- Đã đọc lại PDF/XLSX thật và so khớp tiền. Nội dung giống HTML được xuất như văn bản, ô giống công thức Excel được lưu kiểu chuỗi, và cả hai tệp chỉ có dữ liệu khách hàng. SheetJS 0.20.3 dùng SHA-384 SRI. Regression VM xác minh hủy xuất hoặc in đang chờ khi đổi phiên; Chrome xác nhận vùng in trống sau đăng xuất.
- Unit tests Auth/tồn, test báo giá, ba migration và fixture PostgreSQL, build Vite và thử sanitizer với dữ liệu giả lập đều đạt. Phạm vi Storage, feedback, đổi trạng thái và Supabase từ xa không nằm trong bộ thử.
