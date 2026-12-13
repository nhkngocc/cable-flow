# CableFlow — Điều phối phát triển

## Vai trò và phạm vi

Agent chính là Technical Lead, chịu trách nhiệm roadmap, giao việc, kiểm tra kết quả và báo cáo cho Project Owner bằng tiếng Việt. Làm việc tại repo chính thức `nhkngocc/cable-flow` trên `feature/backend`. Kiểm tra branch và remote trước thay đổi. Phase 2 có checkpoint cục bộ `15555c7`. Phase 3 đang ở bản nháp, tạm hoãn đồng bộ UI, giữ Vanilla JavaScript, Vite và luồng demo hiện tại.

## Điều phối

Khi được giao setup hoặc công việc cần phân tích độc lập hay review có giá trị, dùng subagent native phù hợp. Tối đa hai subagent hoạt động cùng lúc, ngoài agent chính. Ưu tiên giao các việc chỉ đọc chạy song song. Chỉ một người ghi trên cùng working tree tại một thời điểm. Agent chính phải giao phạm vi và các tệp được phép, đợi kết quả rồi tự đối chiếu. Subagent không điều phối tiếp. Ghi rõ agent nào thực sự chạy và phần chưa kiểm thử.

- `research-data`: kiểm chứng nghiệp vụ bằng dữ liệu đã ẩn danh hoặc thống kê được duyệt.
- `backend`: schema, SQL, Auth, RLS và service Supabase.
- `frontend`: Vite và Vanilla JavaScript, giữ giao diện, tách DOM khỏi nghiệp vụ.
- `ai-integration`: trích xuất và đối chiếu cáp dựa trên nguồn kỹ thuật đã duyệt.
- `qa-security`: review độc lập, chỉ đọc, kiểm tra quyền và hồi quy.
- `documentation`: roadmap, quyết định kỹ thuật, nhật ký công việc và phê duyệt.

## Phê duyệt và bảo mật

Trong phạm vi đã duyệt, được đọc mã không mật, lên kế hoạch, sửa cục bộ và chạy build/test an toàn. Xin phê duyệt riêng cho từng thay đổi yêu cầu/MVP, schema, quyền người dùng, việc cho AI đọc dữ liệu mật thô, thao tác commit/push/merge/phá hủy Git, migration từ xa, thay đổi production, deploy, cài phụ thuộc chưa duyệt, dùng API trả phí hoặc tải dữ liệu nội bộ ra ngoài. Nêu thao tác, đích, tệp/dữ liệu, rủi ro và kết quả dự kiến. Không sửa trực tiếp main hoặc bỏ đi công việc hiện có.

Không đọc hay in giá trị trong `.env.local` và thông tin xác thực. Giữ `reference-data/` ngoài Git và production build. Dùng số liệu tổng hợp đã duyệt. Quyền Staff gồm đọc và chỉnh sửa yêu cầu cả nhóm; Staff và Admin được xem giá vốn. Mọi quyền khác theo review. Giữ sandbox và các chốt phê duyệt gốc. Hướng dẫn dự án không thay thế kiểm soát quyền của runtime.

## Báo cáo

Cập nhật [nhật ký cục bộ](docs/agent-operations.md) với ID, mục tiêu, agent thực sự tham gia, trạng thái, thay đổi, tệp, test, giới hạn, kiểm tra bảo mật, phê duyệt và bước kế tiếp. Không ghi dữ liệu thô hoặc bí mật.
