# Kho workbook chính thức và snapshot riêng

Luồng dùng Supabase local qua HTTP tại 127.0.0.1. CLI chạy từ thư mục `scripts/` trên backend. Cần Python có openpyxl, stack local có Auth, PostgREST và Storage, cùng migration `20261211000200_private_master_stock.sql`. Cấp `CF_LOCAL_API_URL`, `CF_LOCAL_PUBLIC_KEY` và riêng cho bước kích hoạt là `CF_LOCAL_SERVICE_KEY` trong tiến trình backend. Không đặt khóa service trong biến Vite hoặc Git.

1. Chạy `python3 scripts/review_master_snapshot.py /duong-dan/gia-lap.xlsx`. Nhập access token Admin local qua dấu nhắc kín. Đối chiếu số khối, trạng thái và SHA-256. CLI chỉ hiển thị số đếm và tối đa 20 vị trí.
2. Khi Admin đồng ý với bản xem trước, chạy `python3 scripts/activate_master_snapshot.py /duong-dan/gia-lap.xlsx --confirm-sha256 SHA256_DA_XEM`. CLI xác thực Admin active, so checksum, đọc cột L cuối từng khối và dừng nếu còn ô lỗi. Số hàng bắt đầu phân biệt các khối trong cùng snapshot, kể cả khi cột B lặp.
3. Backend lưu nguyên bytes theo checksum trong bucket private `dng-master-stock`. Chỉ vai trò service của backend được đọc tệp hoặc gọi lệnh kích hoạt. PostgreSQL kiểm tra lại Admin active, tệp và quyền trước khi ghi. Một giao dịch retire bản cũ và tạo phiên bản active mới, kèm người kích hoạt và thời điểm.
4. Gửi lại đúng workbook hiện hành trả `already_active`. Checksum của bản đã bị thay thế trả `historical` và vẫn giữ nguyên bản hiện hành. Nếu upload thành công nhưng chưa xác nhận được giao dịch, tệp vẫn ở private để lần sau đối chiếu lại. Lệnh thử lại xác minh bytes trước khi dùng tệp đã có.

Snapshot mới nằm trong `stock_master_private`. Records chuẩn hóa gồm mã nguồn, vị trí khối, ô chốt và lượng theo mét. Giá và các cột khác chỉ ở tệp gốc được bảo vệ. Luồng CSV của Admin tiếp tục dùng dữ liệu riêng. Quyền tra cứu dữ liệu thật cần triển khai và duyệt riêng.

Đã kiểm thử trên Supabase local thật bằng Excel giả lập. Các ca gồm Admin active, Staff và Admin inactive bị từ chối, checksum sai, ô L lỗi, đọc đúng số dấu phẩy, mã B lặp, tệp private, retry, thay phiên bản và rollback. Chưa chạy bước kích hoạt với workbook chính thức.

## Tra cứu của Staff

Màn tồn kho và nút kiểm tra tồn trong enquiry của Staff dùng RPC `lookup_private_master_stock` để tra chính xác mã trong snapshot active. Mỗi khối trả một dòng gồm mã, trạng thái, số mét dạng chuỗi thập phân và ngày kích hoạt theo giờ Việt Nam. Mã vắng trong snapshot trả danh sách rỗng. Hai khối cùng mã vẫn hiển thị riêng. Màn Staff không gọi API lịch sử CSV, không có nút upload và không nhận URL tệp, giá vốn hay nhà cung cấp từ RPC.

Màn quản trị CSV của Admin và liên kết danh mục hiện có của thao tác xác nhận sản phẩm vẫn chạy theo cơ chế cũ. RPC mới không cấp quyền đọc bảng hoặc file private. Kiểm thử trên Supabase local dùng Excel giả lập, gồm hai khối 37,8 m và 0 m, không đọc dữ liệu snapshot đã retire, từ chối anon/inactive và truy cập tệp trực tiếp.

## Xác nhận khối tồn của Staff

Trong enquiry, Staff nhập mã, bấm kiểm tra tồn và chọn một khối trước khi xác nhận. Hai khối cùng mã có lựa chọn riêng, gồm số thứ tự theo thứ tự nguồn, trạng thái, số mét và ngày cập nhật. RPC tra tồn thường vẫn trả đúng bốn trường. RPC dùng riêng trong bước chọn khối bổ sung ID kỹ thuật của khối, không trả vị trí trong Excel, đường dẫn, giá vốn hoặc tên nhà cung cấp.

Backend kiểm tra quyền Staff active, revision và mục thuộc đúng enquiry. Nếu snapshot đã thay hoặc mã không khớp khối, yêu cầu bị từ chối. Quyết định giữ khóa ngoại đến đúng khối để xem lại sau khi snapshot thay đổi. Không trừ tồn. Admin vẫn xác nhận qua luồng catalogue CSV cũ. Bộ thử xác nhận quyền, khối lặp, lựa chọn tồn 0, đổi mã sau khi chọn, revision cũ và snapshot cũ trên Supabase local bằng Excel giả lập.

## Màn Admin local

Chạy `python3 scripts/master_stock_server.py --port 8765` với ba biến backend ở trên. Trong tiến trình Vite local, đặt `CF_LOCAL_STOCK_REVIEW_PORT=8765`, `VITE_CABLEFLOW_AUTH_MODE=local` và cấu hình URL/key công khai loopback như hướng dẫn Auth. Chạy Vite với `--host 127.0.0.1`. Proxy Vite chuyển yêu cầu đến backend Python qua loopback.

Trong mục tồn kho Admin, chọn Excel để xem số đếm và vị trí khối. Backend giữ mỗi bản xem trước hợp lệ trong bộ nhớ tối đa 15 phút, giới hạn bốn bản chờ. Bấm xác nhận để gửi checksum của bản đã xem. Backend kiểm tra Admin và checksum rồi mới ghi tệp vào Storage private và gọi RPC kích hoạt. Khi hết hạn hoặc khởi động lại backend, chọn lại tệp.
