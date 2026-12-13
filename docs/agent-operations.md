# Nhật ký điều phối CableFlow

| ID | Mục tiêu | Agent thực sự tham gia | Trạng thái |
|---|---|---|---|
| CF-MA-001 | Thiết lập subagent native và chạy thử chỉ đọc | Manager, `git_audit`, `phase3_docs_audit` | Đã thiết lập cục bộ, chờ review |

- Git audit xác minh `feature/backend` tại `15555c7`, đi trước upstream cục bộ một commit, không có staged changes trước setup.
- Audit tài liệu xác minh năm tài liệu Phase 3 và một bản nháp migration bằng tên tệp và tiêu đề. Không dùng dữ liệu tham chiếu.
- Tệp setup gồm `AGENTS.md`, `.codex/config.toml`, sáu profile trong `.codex/agents/` và nhật ký này. Hai lượt thử dùng subagent native của phiên hiện tại; chưa thử nạp profile trong một phiên Codex mới.
- Chỉ đọc mã và metadata không mật trong lượt thử. Không thực thi SQL, sửa Supabase hoặc thay đổi Git từ xa.
- Bước kế tiếp: Project Owner review setup; chỉ tiếp tục Phase 3 khi được duyệt.

## Nhật ký phê duyệt

| Phạm vi | Quyết định |
|---|---|
| Checkpoint Phase 2 | Đã duyệt commit cục bộ và tạo `15555c7`. Phê duyệt này không gồm push. |
| CF-MA-001 | Yêu cầu hiện tại cho phép tạo tệp setup cục bộ và chạy hai lượt thử chỉ đọc. Không gồm commit hoặc triển khai. |
| Phase 3 tiếp theo | Chưa duyệt tiếp tục trong lượt setup. |

## Tiếp tục Phase 3

| ID | Kết quả | Agent thực sự tham gia |
|---|---|---|
| CF-MA-001 | Project Owner xác nhận đã hoàn tất setup. | Xem lượt thiết lập ở trên. |
| CF-MA-002 | Theo xác nhận của Project Owner, kiểm thử chỉ đọc trong Codex CLI đã đạt. Cả sáu hồ sơ được nhận diện và hai hồ sơ đã chạy. | Hai hồ sơ CLI, chưa có tên trong thông tin bàn giao. |
| CF-003 | Theo xác nhận của Project Owner, khâu chuẩn bị nguồn tham chiếu đã hoàn tất. | Thông tin bàn giao chưa nêu tên agent thực thi. |
| CF-003 — Khử nhạy cảm | Chuẩn bị công cụ và hướng dẫn. Chờ duyệt thao tác trên nguồn thật và duyệt đầu ra trước khi phân tích schema. | Manager triển khai và kiểm thử. Native `research_data` rà soát kiểm soát tiết lộ. Native `backend` đối chiếu hợp đồng CSV và đề xuất ca kiểm thử. |

- Tệp mới gồm `scripts/sanitize_inventory.py` và `docs/backend/reference-data-sanitization.md`.
- Python 3.9, chỉ dùng thư viện chuẩn. Kiểm thử giả lập đạt với BOM, dấu chấm phẩy, ô có dấu phân cách và xuống dòng, trùng hàng và trùng khóa, phân biệt 0 với thiếu, hàng sai độ rộng, cột lạ, JSON xác định, quyền tệp, bảo toàn nguồn, từ chối ghi đè và lỗi không lộ ô gốc.
- Project Owner đã duyệt phương pháp chuẩn bị; chưa duyệt đọc nguồn mật. Chưa xử lý nguồn thật hoặc xác nhận định dạng thực tế. Tập enquiry nhỏ dùng phương pháp rà soát ngoại tuyến bởi chủ dữ liệu.
- Sau khi Owner duyệt đầu ra đã khử nhạy cảm, đối chiếu cấu trúc với bản nháp Phase 3 và xin duyệt mọi thay đổi schema.

## CF-004 — Đề xuất Core Backend

- Manager xác minh checkout chính thức và checkpoint Phase 2. Native Backend rà soát SQL. Native Frontend/QA rà soát demo và kiểm thử công thức trên dữ liệu giả lập.
- Thêm lộ trình Phase 3–7 và đề xuất schema. Cập nhật sanitizer và hướng dẫn cho mã/tên/lượng theo yêu cầu mới. Chưa sửa schema, UI, RLS hoặc migration.
- Bộ thử CSV giả lập đạt. Đã tái hiện sai lệch làm tròn PDF/Excel ở mức tính toán, chưa tạo tệp xuất. Chưa chạy migration hoặc mở nguồn thật.
- Chờ duyệt schema và các quyết định nghiệp vụ/quyền trong lộ trình. Phê duyệt xử lý/confidential và môi trường test là các bước riêng.

## CF-005 — Triển khai phần backend đã duyệt

- Manager xác minh checkout và triển khai adapter CSV. Native Backend chuẩn bị migration và fixture SQL. Native Quote triển khai tính toán và sửa xuất báo giá trên giao diện demo hiện có.
- Tồn kho theo snapshot đầy đủ, lịch sử Staff/Admin, RPC kích hoạt dành cho Admin, mã trùng từ chối cả lô. Bản nháp SQL phân biệt tồn 0 và thiếu. Báo giá giá vốn nhập tay, NULL ở draft, cảnh báo tồn và giá 0, giới hạn mỗi item một dòng mỗi phiên bản. Hai bộ xuất dùng chung phép tính thập phân và projection khách hàng.
- Test Node tồn/báo giá, build Vite trong checkout tạm và xác minh tệp PDF/XLSX giả lập đã đạt. SQL chưa chạy vì thiếu PostgreSQL/Supabase cô lập. Chưa nối Auth thật hoặc workflow demo với backend.
- Chờ môi trường cô lập để chạy SQL rồi tiếp tục Auth và tích hợp. Quyền feedback, vòng đời tệp và chuyển trạng thái vẫn chờ Owner. Không xử lý dữ liệu thật hoặc kết nối Supabase từ xa.

## Phase 4 — Xác minh CF-005 và nền tảng Auth/RLS

- Manager dựng PostgreSQL 17.5 cô lập trong bộ nhớ qua PGlite 0.3.15 đã kiểm tra SHA-512. Native QA/Security rà soát RLS và đề xuất các ca thử. Không dùng môi trường từ xa hoặc dữ liệu thật.
- Migration và toàn bộ fixture CF-005 đạt. Fixture Phase 4 đạt cho Staff đọc giá vốn/tổng báo giá nhóm, chỉnh enquiry có ghi actor/revision, chặn sửa trạng thái/actor, chặn nâng quyền qua metadata, và từ chối inactive, tài khoản chưa có profile và anonymous.
- Thêm dịch vụ Supabase Auth, bài kiểm thử SDK với HTTP giả lập và harness PostgreSQL có thể chạy lại. GoTrue và Storage chưa được kiểm thử đầu cuối. Chưa nối Auth vào demo hoặc cấp quyền ngoài phạm vi đã duyệt.
- Bước kế tiếp là xác minh với Supabase cô lập có Auth thật và nối luồng đã duyệt, đồng thời giữ chốt riêng cho quyền feedback, storage lifecycle và chuyển trạng thái.

## Phase 4 — GoTrue/RLS đầu cuối và màn hình đăng nhập

- Manager dựng stack Supabase native cô lập, áp dụng migration và kiểm thử GoTrue/PostgREST bằng tài khoản Staff/Admin tổng hợp. Native QA/Security rà soát cách tách dữ liệu và quyền demo khỏi luồng Supabase.
- SDK trên GoTrue thật đạt cho mật khẩu đúng/sai, hai phiên riêng, vai trò từ profile, Staff sửa enquiry nhóm và xem giá vốn, Admin kích hoạt tồn, Staff đọc lịch sử, từ chối nâng quyền và truy cập ẩn danh/vô hiệu hóa.
- Nối form đăng nhập hiện có trong chế độ local được bật tường minh; phiên trong bộ nhớ và giữ nguyên localStorage demo. Thêm bộ thử `scripts/test-local-supabase.mjs` và hướng dẫn.
- Chưa nối dữ liệu nghiệp vụ màn hình với database hoặc cấp quyền Storage, feedback hay chuyển trạng thái. Bước tiếp theo là Phase 5 trong phạm vi được duyệt. Không truy cập máy chủ Supabase từ xa hoặc dữ liệu thật.
- Kiểm thử Chrome trên form thật đã đạt cho Staff/Admin, đăng xuất, tải lại và tách mode demo. Stack thử không chạy Storage hoặc các tính năng ngoài phạm vi.

## Phase 5 — Tích hợp Core Backend cục bộ

- Manager nối màn hình và service Supabase, hoàn tất và kiểm thử RPC. Native Backend chuẩn bị migration. Native Inventory nối màn hình kho và adapter; Manager tiếp nhận, đối chiếu và chạy test.
- Các luồng kho, enquiry nhiều mục, hội thoại, xác nhận thủ công, bản nháp và chốt báo giá ghi vào stack Supabase cục bộ. Staff/Admin dùng dữ liệu nhóm theo quyền đã duyệt. Demo tách biệt.
- Migration được áp dụng trên stack thử. Bộ thử GoTrue/PostgREST đạt cho xung đột revision, lịch sử nhập, xác nhận khi tồn 0, giá thiếu/0, tổng chính xác, khóa bản đã chốt và phiên bản mới.
- Giữ chốt riêng cho Storage, feedback, chuyển trạng thái và triển khai thật. Không dùng dữ liệu thật hoặc Supabase từ xa.
- Chrome E2E đạt luồng Admin/Staff và demo riêng. PDF/XLSX thật được tạo và đọc lại, tổng khớp và đã bỏ giá vốn/markup. PGlite chạy hai migration và bộ fixture Phase 3–4 đạt.

## Phase 7 — Hồi quy, bảo mật và kiểm thử đầu cuối

- Manager dựng stack Supabase native riêng, triển khai sửa lỗi và chạy test. Hai subagent native Backend/RLS và Frontend/QA rà soát độc lập chỉ đọc.
- Giữ quyền sửa enquiry qua RPC có kiểm tra revision. Đóng đường UPDATE trực tiếp. Căn chỉnh dữ liệu mã kho với UI, so sánh tồn theo thập phân chính xác. Chặn thao tác đang chờ sau khi đổi phiên phù hợp, xóa vùng in khi đăng xuất và ghim SheetJS bằng SHA-384 SRI.
- Node, PostgreSQL, GoTrue/PostgREST, Chrome Staff/Admin, hồi quy demo, sanitizer giả lập, build Vite và đọc lại PDF/XLSX đều đạt. Hai phiên cạnh tranh cùng revision chỉ có một yêu cầu thắng.
- Dùng dữ liệu giả lập và địa chỉ loopback. Giữ chốt phê duyệt riêng cho Storage, feedback, chuyển trạng thái và triển khai.

## Tích hợp giao diện Sayuri với Phase 7

- Manager đối chiếu và tích hợp commit UI `3a047af` từ `main`. Native Frontend ghép demo nhiều mục, trình bày báo giá và logic tương thích dữ liệu demo cũ.
- Giao diện dùng Warm, tổng quan dạng hàng từ 1.101 px và dạng thẻ trên màn hình nhỏ. Chế độ Supabase local dùng bố cục bảng báo giá mới, giữ Auth, RLS, kiểm tra revision, xác nhận thủ công và tính thập phân chính xác. Không đổi migration.
- Demo giữ lớp dữ liệu riêng. Lần mở đầu đọc dữ liệu v3 và chuyển sang v4 mà không ghi đè v3. Demo vẫn tạo báo giá thủ công trước khi xác nhận mã.
- Chrome kiểm tra Admin nhập CSV, Staff tra kho, hai phiên xem/sửa enquiry, báo giá, xem tổng ngay trên form và xuất PDF/XLSX. Đọc lại hai tệp xác nhận số tiền khớp và dữ liệu nội bộ không xuất hiện. Build Vite, bộ thử Node và SQL đều đạt.
- Chỉ dùng stack Supabase loopback và dữ liệu giả lập. Không commit, push hay deploy.

## CF-009 — Nghiệm thu tích hợp Warm UI và Core Backend

- Manager kiểm thử cùng hai subagent native QA. Chạy Chrome, GoTrue/PostgREST, PostgreSQL và Node. Môi trường chỉ dùng dữ liệu giả lập và loopback.
- Sửa giải mã CSV lỗi, bảo vệ form chưa lưu, phân biệt ghi thành công với lỗi tải lại, xử lý SDK mất phiên và ngắt tên dài. Không đổi schema, phân quyền hay thiết kế.
- Chi tiết và bằng chứng ở [báo cáo CF-009](backend/uat-report.md). Snapshot UAT được phục hồi. Vite và Supabase tiếp tục chạy để kiểm thử thủ công.

## Xem trước stocklist Excel cục bộ

- Manager thêm CLI backend chỉ đọc. Cột B mở khối riêng, kể cả giá trị lặp. Lấy ô L cuối có dữ liệu, đọc dấu phẩy thập phân và dùng kết quả công thức đã lưu. Báo ô cuối thiếu, lỗi hoặc chưa có kết quả thay vì lùi về tồn cũ.
- Kiểm tra Python với XLSX giả lập. CLI mặc định chỉ xuất số đếm, tùy chọn xem tối đa 20 vị trí và trạng thái, không xuất giá vốn hoặc mã nguồn. Dùng môi trường Python đã có openpyxl. Chưa chạy CLI này với workbook thật hoặc nối database.

## Admin xem trước và xác nhận snapshot local

- Thêm CLI backend xác thực token qua GoTrue loopback và kiểm tra profile Admin đang hoạt động. Chỉ gửi GET, không dùng khóa service. Xác nhận dry-run theo SHA-256 của đúng dữ liệu được đọc. Giữ riêng từng khối, không kích hoạt snapshot hoặc ghi lịch sử.
- Bộ Python đạt 11 ca với workbook và phản hồi Auth giả lập. Chưa xác minh CLI mới với GoTrue thật hoặc workbook chính thức.

- Kiểm thử GoTrue/PostgREST thật trên stack loopback chỉ có schema Auth và fixture profile. Admin active xem trước và xác nhận đúng checksum qua terminal. Staff có metadata Admin, Admin inactive và token sai bị từ chối. Excel giả lập giữ hai khối cùng B, đọc dấu phẩy thập phân và từ chối tệp bị đổi hoặc ô cuối cần xác nhận. Chỉ tạo dữ liệu Auth giả lập, không có bảng tồn kho trong stack này.

## Lưu Excel private và kích hoạt snapshot local

- Manager thêm CLI Admin xác thực local, so SHA-256, lưu nguyên Excel vào bucket private và gọi RPC service-only. Snapshot/khối có vùng lưu riêng. Ràng buộc giữ một phiên bản active và lưu phiên bản trước.
- E2E trên Supabase local với workbook giả lập đạt cho quyền Staff/Admin, checksum, hai khối cùng B, lượng 37,8 m, truy cập Storage/RPC bị chặn qua client, retry cùng tệp, phiên bản mới và rollback.
- Không tải hoặc import workbook chính thức. UI và luồng kho CSV cũ được giữ. Xem [hướng dẫn backend](backend/private-master-stock.md).

## Tra tồn Staff qua snapshot private

- Manager thêm RPC theo mã chính xác cho Staff active. Trả đúng mã, trạng thái, lượng mét và ngày kích hoạt theo giờ Việt Nam. Khối lặp vẫn là dòng độc lập.
- Chuyển màn kho Staff và nút kiểm tra tồn trong enquiry sang RPC. Giữ quản trị CSV của Admin và liên kết xác nhận sản phẩm hiện có.
- Kiểm thử GoTrue/PostgREST/Storage và Chrome local với Excel giả lập. Không import workbook chính thức hoặc áp dụng từ xa.

## Staff xác nhận đúng khối từ snapshot private

- Manager thêm định danh kỹ thuật cho từng khối, RPC chọn và xác nhận Staff, lưu liên kết tới khối trong quyết định. RPC tra tồn bốn trường vẫn giữ nguyên. Admin dùng luồng catalogue CSV đã có.
- Migration chạy đạt từ database Supabase local mới. Kiểm thử API và Chrome với Excel giả lập xác nhận chọn đúng khối thứ hai khi cột B trùng, chặn snapshot/revision cũ, sai mã hoặc enquiry, không trừ tồn. Hồi quy Auth/RLS, enquiry và báo giá đạt.
- Không dùng workbook chính thức, Supabase từ xa hoặc triển khai.

## Admin xem trước và kích hoạt Excel từ UI local

- Thêm backend HTTP loopback và proxy Vite local. Admin xem số đếm/vị trí, xác nhận checksum rồi mới kích hoạt qua Storage private. Staff tiếp tục chọn đúng từng khối qua luồng enquiry.
- Phạm vi kiểm thử giới hạn ở tài khoản và workbook giả lập trên Supabase local.

## Kích hoạt Master Stocklist chính thức trên Supabase local

- Manager thực hiện theo phê duyệt của Project Owner. Backend xác nhận số đếm khớp với kết quả đã duyệt và mọi khối hợp lệ trước khi ghi. Giữ riêng từng khối.
- Kích hoạt phiên bản 8 trên stack Supabase cô lập. Đối chiếu lại số đếm trong database, checksum của tệp trong bucket private và việc từ chối tải qua URL public.
- Bước tiếp theo là nghiệm thu luồng Staff trên local. Không thay đổi schema hoặc Supabase remote.

## Khôi phục phiên Staff sau khi tải lại UI local

- Manager bật lưu phiên Supabase theo tab và xác minh lại tài khoản cùng hồ sơ active khi khởi động. Sau khi xác minh, UI giữ nguyên tuyến enquiry.
- Chrome và Supabase local đạt với enquiry giả lập và snapshot v8. Tải lại vẫn mở đúng enquiry, giữ hai lựa chọn gồm một khối hết hàng. Database giữ đúng liên kết đến v8. Đăng xuất rồi tải lại vẫn ở màn đăng nhập.

## Tên người lập trên báo giá PDF/XLSX local

- Manager điền tên đã xác minh từ hồ sơ đăng nhập khi UUID tài khoản trùng với người tạo báo giá. Tài khoản khác không đọc được hồ sơ người tạo theo RLS hiện tại.
- Chrome/Supabase local đạt cho enquiry giả lập liên kết với snapshot v8. Cả PDF và XLSX hiển thị tên Staff tạo báo giá và giữ đúng giá trị đã chốt.

## Tên người lập cho tài khoản được xem báo giá

- Manager cập nhật RPC chi tiết trả tên hồ sơ hiện tại của người tạo, dựa trên ID báo giá. Kiểm tra quyền đọc báo giá và giữ nguyên nhánh RLS của bảng hồ sơ.
- Trên Supabase local, Chrome xuất PDF/XLSX bằng Staff khác và Admin từ cùng một enquiry giả lập liên kết snapshot v8. Cả bốn tệp đúng tên người lập và tổng tiền. Kiểm thử anon, tài khoản inactive và đọc trực tiếp hồ sơ người khác đều bị chặn.
