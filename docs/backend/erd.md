# CableFlow ERD

Các quan hệ audit qua `profiles` được lược trong hình để dễ đọc, xem [từ điển](schema.md). Khóa ghép xuyên bảng được ghi dưới sơ đồ.

```mermaid
erDiagram
 AUTH_USERS ||--o| PROFILES : provisions
 PROFILES ||--o{ ENQUIRIES : creates
 ENQUIRIES ||--o{ ENQUIRY_ITEMS : contains
 ENQUIRIES ||--o{ ENQUIRY_REPLIES : exchanges
 ENQUIRIES ||--o{ ENQUIRY_ATTACHMENTS : has
 ENQUIRY_REPLIES o|--o{ ENQUIRY_ATTACHMENTS : includes
 ENQUIRY_ITEMS ||--o{ CABLE_SUGGESTIONS : has
 CABLE_VARIANTS ||--o{ CABLE_SUGGESTIONS : proposes
 STOCK_IMPORTS ||--o{ STOCK_LEVELS : contains
 INVENTORY_PRODUCTS ||--o{ STOCK_LEVELS : quantifies
 STOCK_LEVELS o|--o{ CABLE_SUGGESTIONS : grounds
 CABLE_RULES }o..o{ CABLE_SUGGESTIONS : evidence_snapshot
 ENQUIRY_ITEMS ||--o{ CABLE_DECISIONS : has
 CABLE_VARIANTS o|--o{ CABLE_DECISIONS : selects
 INVENTORY_PRODUCTS o|--o{ CABLE_DECISIONS : selects
 ENQUIRIES ||--o{ ENQUIRY_FEEDBACK : receives
 CABLE_SUGGESTIONS o|--o{ CABLE_DECISIONS : informs
 ENQUIRIES ||--o| QUOTE_REFERENCES : identifies
 QUOTE_REFERENCES ||--o{ QUOTES : versions
 QUOTES ||--o{ QUOTE_LINES : contains
 ENQUIRY_ITEMS o|--o{ QUOTE_LINES : originates
 CABLE_DECISIONS o|--o{ QUOTE_LINES : snapshots
```

PK mặc định là `id`, ngoại trừ `stock_levels(import_id, product_id)`. `profiles.id` cũng là FK tới `auth.users.id`. Các FK ghép:

- Attachment `(enquiry_id, reply_id)` → reply `(enquiry_id,id)`.
- Suggestion `(stock_import_id, product_id)` → stock level `(import_id,product_id)`.
- Decision `(item_id, suggestion_id, variant_id)` → suggestion `(item_id,id,variant_id)`.
- Quote `(enquiry_id, reference)` → mã dự trữ cho enquiry.
- Quote line `(enquiry_id, quote_id)` → quote; `(enquiry_id, item_id)` → item; `(item_id,decision_id)` → decision.
- Rule → suggestion là tham chiếu logic qua snapshot evidence. Không có FK trực tiếp.
