# Phase 4 — Đăng nhập Supabase cục bộ

Chế độ mặc định của ứng dụng là demo. Để thử đăng nhập thật trên một stack Supabase cục bộ, cấp các biến Vite sau cho phiên chạy ứng dụng. Dùng khóa publishable của stack thử, không dùng khóa service hoặc secret trong biến Vite.

```sh
VITE_CABLEFLOW_AUTH_MODE=local \
VITE_CABLEFLOW_LOCAL_URL=http://127.0.0.1:54321 \
VITE_CABLEFLOW_LOCAL_PUBLISHABLE_KEY='LOCAL_PUBLISHABLE_KEY' \
pnpm dev --host 127.0.0.1
```

Thay `LOCAL_PUBLISHABLE_KEY` bằng khóa publishable của stack local. Cổng 54321 chỉ là ví dụ. Dùng API URL của stack thử. Chế độ này chỉ chấp nhận HTTP loopback 127.0.0.1 có cổng riêng. Form dùng email và mật khẩu do GoTrue xác thực, còn vai trò lấy từ `public.profiles` đang hoạt động. Form không có bộ chọn vai trò và phiên đăng nhập được giữ trong sessionStorage của tab. Khi tải lại trang, GoTrue và hồ sơ nội bộ xác minh lại phiên trước khi mở tuyến đang có, kể cả một enquiry cụ thể. Đăng xuất xóa phiên của tab. Trong Phase 5, kho, enquiry và báo giá ghi vào database của endpoint thử nghiệm này. Dữ liệu và phiên demo trên localStorage được giữ riêng. Chỉ sử dụng dữ liệu giả lập trong các ca kiểm thử thông thường. Snapshot chính thức trên local cần được duyệt riêng.

## Kiểm thử đầu cuối

Tạo stack Supabase riêng trong thư mục tạm với PostgreSQL, GoTrue và PostgREST. Chép toàn bộ migration cục bộ, gồm Phase 3, Phase 5 và Phase 7, vào stack thử này. Với CLI native trên Apple Silicon có thể dùng `supabase stack start --runtime native --eager --exclude realtime,storage,functions,studio,mail,analytics,pooler` sau khi bật stack mode và dùng `SUPABASE_HOME` riêng. Khóa thử nghiệm và database phải thuộc stack dùng một lần chuẩn bị cho test.

Chạy `node scripts/test-local-supabase.mjs` với ba biến môi trường `CF_LOCAL_API_URL`, `CF_LOCAL_PUBLIC_KEY` và `CF_LOCAL_SERVICE_KEY` lấy từ trạng thái của stack thử. Script kiểm tra origin loopback và từ chối chuyển hướng. Khóa service chỉ dùng trong tiến trình Node để tạo tài khoản và fixture tổng hợp. Mỗi lần chạy thêm dữ liệu giả lập mới. Dừng hoặc hủy riêng stack dùng một lần theo nhu cầu sau khi kiểm thử.

Chưa cấp quyền cho Storage, feedback hoặc chuyển trạng thái enquiry trong lượt này.
