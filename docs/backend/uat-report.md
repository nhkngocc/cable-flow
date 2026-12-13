# CF-009 — Báo cáo nghiệm thu CableFlow

**Ngày:** 11/12/2026 (UTC+7). **Kết quả:** 59 nhóm ca, gồm **55 PASS**, **0 FAIL còn mở**, **0 BLOCKED**, **4 DEFERRED**. Một nhóm có thể gồm nhiều assert. Các lỗi đã tái hiện trước khi sửa được liệt kê riêng, không tính là lỗi mở sau kiểm thử lại.

**Phạm vi và môi trường.** Manager triển khai và kiểm thử. Native Frontend/QA và Backend/RLS rà soát độc lập ở chế độ chỉ đọc. Checkout chính thức `nhkngocc/cable-flow`, nhánh `feature/backend`, HEAD `15555c751b818b45dc30a300ac8fa67dc1baca58`. Chrome tự động hóa qua Playwright, chạy với tài khoản Staff/Admin giả lập và GoTrue/PostgREST thật. Dùng Vite UAT ([127.0.0.1:5173](http://127.0.0.1:5173/)) và bản build kiểm thử riêng trỏ cùng Supabase loopback `127.0.0.1:29384`. PostgreSQL nhúng chạy riêng cho fixture SQL. Chỉ tạo bản ghi CF-009. Các ca thay tồn khôi phục snapshot UAT sau khi thử. Giữ dịch vụ đang chạy.

## Ma trận ca thử

| Nhóm | Ca | Bước và kết quả mong đợi | Kết quả quan sát |
|---|---:|---|---|
| B01–B02 | 2 | Đăng nhập Staff/Admin, thử mật khẩu sai, mở route quản trị dưới Staff. | Hai vai trò đúng, mật khẩu sai bị từ chối và ô mật khẩu được xóa. Staff không có điều hướng hoặc thao tác quản trị. |
| B03–B06 | 4 | Admin tải lô đầy đủ và trường hợp mã trùng, giá trị sai/thiếu. Mở chi tiết lịch sử bằng cả hai role, tìm theo mã/tên. | Snapshot mới được kích hoạt. Ba lô lỗi không đổi snapshot. Cả hai role đọc lịch sử, Staff thấy tồn 0 và 0,0001 m, không có nút tải tệp. |
| B07–B10 | 4 | Staff sửa khách hàng và nội dung cáp, Admin đọc cùng dữ liệu, thử lưu từ dữ liệu cũ. Ghi tin nhắn và chốt thủ công khi tồn thấp. | Hai phiên thấy cùng dữ liệu. Bản cũ bị từ chối có thông báo. Chuỗi giống HTML trong tên/tin nhắn được hiển thị như văn bản. Tồn thấp cảnh báo và vẫn có thể chốt thủ công. |
| B11–B13 | 3 | Tạo dòng từ mã đã chốt và dòng thủ công. Đổi số lượng, giá vốn, markup, VAT. Thử giá thiếu, 0, âm và thập phân, sau đó chốt và xuất. | Nháp chấp nhận NULL/0. Chốt thiếu giá và lưu giá âm bị từ chối. Giá 101,125 cho tổng đúng 1.223,6125 đ với fixture tương ứng. Báo giá hợp lệ xuất được PDF và XLSX. |
| B14 (1/5/20) | 3 | Tạo từ form trống, lưu, quay về danh sách rồi mở lại. | Đủ đúng 1, 5 và 20 mục. |
| B15 | 1 | Nhập thay đổi rồi chuyển route, chọn ở lại. | Có cảnh báo, trường đang nhập giữ nguyên. |
| B16 | 5 | Mở danh sách tại 1920×1080, 1440×900, 768×1024, 390×844, 375×667. | Desktop/laptop dạng hàng, tablet/mobile dạng thẻ. Không có cuộn ngang toàn trang. |
| B17–B18 | 2 | Dịch đồng hồ trình duyệt qua hạn cục bộ để kích hoạt refresh, ngắt request REST và thử lại. | SDK gọi refresh tới GoTrue thật. Lỗi mạng có thông báo và nút tải lại phục hồi danh sách. |
| B19–B23 | 5 | Điều hướng mobile và reload. Đăng xuất, thử demo riêng, ghi lỗi JS và origin API. Tải CSV có byte UTF-8 lỗi. | Reload yêu cầu đăng nhập lại. Vùng in được xóa khi logout và không có token trong localStorage. Demo vẫn chạy riêng. Không có exception trang qua các luồng; Auth/REST chỉ đến loopback. CSV lỗi UTF-8 bị từ chối. |
| B24 | 5 | Mở báo giá đã chốt tại cả năm kích thước. | Không cuộn ngang toàn trang. |
| X01–X04 | 4 | Đăng nhập qua bàn phím, mô phỏng phản hồi chậm/rỗng, gây lỗi đọc sau một lần lưu thật, thử hai phiên cùng sửa nháp. | Focus chuyển email → mật khẩu, Enter đăng nhập. Có trạng thái tải/rỗng. Báo đúng đã lưu, chặn gửi lại đến khi tải lại, chỉ còn một nháp. Phiên cũ bị từ chối và giữ nội dung vừa nhập. |
| X05 | 5 | Cuộn trang chỉnh báo giá ở cả năm kích thước. | Sidebar desktop và thanh điều hướng mobile vẫn ở trong viewport. Bảng rộng cuộn trong khung của nó, không kéo rộng trang. |
| X06–X09 | 4 | Thu hồi refresh token của tài khoản tổng hợp và mô phỏng đồng hồ tới hạn. Kiểm tra tên dài, nút Back và nội dung CSV trông như công thức/HTML. | GoTrue từ chối refresh và UI quay về login có thông báo. Tên không có khoảng trắng ngắt dòng ở năm chiều rộng. Hủy Back giữ thay đổi. Tên sản phẩm dạng HTML hoặc `=2+3` hiển thị như văn bản. |
| R01–R04 | 4 | Chạy build production, 8 ca unit Auth/kho, bộ Node báo giá và demo v3→v4, ba migration và fixture PostgreSQL. | Tất cả đạt. |
| R05–R08 | 4 | Chạy lại GoTrue/PostgREST API với quyền thật và xung đột revision. Đọc tệp xuất. Xác minh snapshot UAT. Thử đăng nhập tài khoản vô hiệu hóa. | RLS, rollback, lịch sử và xung đột đều đạt. PDF/XLSX cùng subtotal **1.111**, VAT **111,1**, tổng **1.222,1**. Không xuất giá vốn/markup. Ô `=2+3` là chuỗi. Snapshot `uat-current.csv` được phục hồi. Tài khoản vô hiệu hóa bị chặn truy cập. |
| D01–D04 | 4 | Storage, Feedback, quy tắc chuyển trạng thái enquiry và AI. | **DEFERRED**. Chưa triển khai hoặc nghiệm thu trong lượt này. |

## Lỗi, nguyên nhân và kiểm thử lại

| ID | Mức | Tái hiện và nguyên nhân | Sửa và xác minh |
|---|---|---|---|
| CF009-01 | High | Upload CSV có byte UTF-8 lỗi. `File.text()` thay byte đó bằng ký tự thay thế rồi lô vẫn kích hoạt. | Giải mã UTF-8 nghiêm ngặt trước khi gửi. B23 chứng minh bị từ chối và snapshot không đổi. |
| CF009-02 | Medium | Gõ thông tin enquiry, đổi route rồi quay lại. Render dựng lại DOM và xóa nội dung. | Cảnh báo khi rời hoặc thay form có nội dung chưa lưu, cả khi dùng Back. B15 và X08 xác nhận hủy điều hướng giữ dữ liệu. |
| CF009-03 | Medium | Lưu nháp thành công rồi làm lỗi request đọc báo giá. Thông báo gộp lỗi tải với lỗi ghi và form cũ cho phép gửi lại. | Tách thông báo ghi khỏi tải, khóa điều khiển báo giá đến khi tải lại. X03 xác nhận vẫn chỉ có một nháp. Lỗi tải lịch sử sau upload cũng có thông báo riêng. |
| CF009-04 | Medium | Khi mất phiên vĩnh viễn, UI có thể còn shell cũ. Mã thiếu xử lý sự kiện SDK kết thúc phiên. | Dọn trạng thái UI khi SDK phát `SIGNED_OUT`. X06 dùng GoTrue thật sau khi thu hồi refresh token và xác nhận về màn login. |
| CF009-05 | Low | Tên khách 120 ký tự liền bị cắt ở danh sách desktop. Vùng nội dung khoảng 1.845 px trong ô 215 px. | Cho tên ngắt dòng, giữ bố cục Warm. X07 đo lại ở năm chiều rộng. |

## Bằng chứng và tệp sửa

- Bằng chứng cục bộ gồm ảnh trước và sau khi sửa, log kiểm thử trình duyệt và API, cùng bản xuất PDF/XLSX từ dữ liệu giả lập.
- Mã thay đổi: `css/styles.css`, `public/js/app.js`, `public/js/views/admin.js`, `public/js/views/local-workflows.js`, `src/local-auth.mjs`. Tài liệu: báo cáo này và `docs/agent-operations.md`. Không đổi migration hoặc quyền.

## Giới hạn và checkpoint

Đạt nghiệm thu cục bộ cho phần Core Backend đã duyệt. Kiểm tra trình duyệt gồm Chrome desktop và viewport giả lập, cùng điều hướng bàn phím cơ bản. Chưa chứng nhận WCAG hoặc kiểm thử thiết bị vật lý, trình duyệt khác hay production. Refresh được kiểm tra với đồng hồ trình duyệt dịch tiến và request GoTrue thật. Tab tải lại chủ đích bắt đăng nhập lại, vì token chỉ ở bộ nhớ. CDN tĩnh của SheetJS được thay bằng bản có cùng checksum khi chạy Chrome cô lập.

Đề xuất checkpoint gồm UI và các tệp xóa theme cũ, dịch vụ Core Backend, migration, kiểm thử, sanitizer, tài liệu và sửa lỗi CF-009. Có thể tách `.codex/` và `AGENTS.md` thành checkpoint riêng nếu nhóm muốn chia sẻ. Loại `.env.local`, dữ liệu tham chiếu, profiler bốn cột cũ, thông tin UAT, trạng thái Supabase tạm, log, ảnh và file xuất giả lập. Các tệp bằng chứng nằm ngoài repo và có thể mất khi hệ thống dọn thư mục tạm.

Thông điệp commit đề xuất: `feat: integrate and validate CableFlow core backend with Warm UI`. Chưa commit, push, merge hoặc deploy. Không dùng remote Supabase hay dữ liệu thật.
