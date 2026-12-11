# SPEC: Phần mềm đọc EPUB (Tauri)

> Tên app: **E-Sách** (có thể đổi sau)
> Nền tảng: **Tauri 2**, chỉ **desktop** (Linux / Windows / macOS)
> Trạng thái: Bản nháp v0.3
> Thay đổi so với v0.2: chốt UI bằng **Tailwind CSS + shadcn/ui (Radix UI)**; đặt tên app **E-Sách**
> Thay đổi so với v0.1: chốt React + foliate-js + desktop; **tạm hoãn liên kết Google** (chỉ chừa điểm mở rộng, xem mục 9)

---

## 1. Mục tiêu

Ứng dụng desktop để **đọc và học từ file EPUB**, tập trung vào:

- Giao diện đọc thân thiện, dễ chịu cho mắt, tuỳ chỉnh được.
- **Highlight nhiều màu**, mỗi màu có thể mang một ý nghĩa riêng.
- **Ghi chú nhiều loại** (ghi chú gắn vào đoạn highlight, bookmark, ghi chú tự do theo sách, ghi chú theo chương, tag).
- Dữ liệu lưu cục bộ, có **xuất/nhập sao lưu** thủ công.
- Thiết kế sẵn chỗ để **sau này thêm đăng nhập Google và đồng bộ Google Drive** mà không phải đổi kiến trúc (mục 9).

### Không nằm trong phạm vi (v1)

- Liên kết tài khoản Google, đồng bộ Google Drive (hoãn, xem mục 9).
- Định dạng khác EPUB (PDF, MOBI, AZW3...).
- Cửa hàng sách / tải sách online.
- Bản mobile.
- Chia sẻ ghi chú với người khác.
- DRM (sách có DRM không mở được).

---

## 2. Người dùng mục tiêu

- Người tự học, sinh viên, người đọc tài liệu kỹ thuật bằng EPUB.
- Cần đánh dấu và ghi chú nhiều trong khi đọc, và xem lại sau.

---

## 3. Công nghệ đã chốt

| Thành phần | Lựa chọn | Ghi chú |
|---|---|---|
| Shell | **Tauri 2** | Backend Rust, frontend web, chỉ build desktop |
| Frontend | **React + TypeScript** (Vite) | State: Zustand |
| UI | **Tailwind CSS + shadcn/ui** (trên nền **Radix UI**) | Component được copy vào dự án (`src/components/ui/`), tự sửa được; icon: `lucide-react`; theme sáng/tối bằng CSS variables |
| Render EPUB | **foliate-js** | Hỗ trợ CFI, phân trang, theme, overlay highlight (`overlayer`) |
| CSDL cục bộ | **SQLite** (`rusqlite` hoặc `tauri-plugin-sql`) | Thư viện, highlight, ghi chú, tiến độ |
| Đóng gói | Tauri bundler | AppImage/deb/rpm, msi, dmg |

> Lưu ý: foliate-js là thư viện JavaScript thuần (web component `<foliate-view>`), nên cần một lớp bọc mỏng (wrapper) để dùng trong React: giữ một `ref` tới `<foliate-view>`, lắng nghe các sự kiện (`relocate`, `load`, `create-overlay`, `show-annotation`...) và đẩy vào store.

---

## 4. Tính năng

### 4.1 Thư viện (Library)

- Thêm sách: nút "Thêm sách", kéo thả file `.epub`, hoặc thêm cả thư mục.
- Đọc metadata: tiêu đề, tác giả, ngôn ngữ, ảnh bìa, mô tả.
- Nhận diện sách bằng **hash SHA-256 của file** (khoá ổn định giữa các máy, cần cho đồng bộ sau này).
- Hiển thị dạng lưới bìa hoặc danh sách; tìm kiếm, sắp xếp (gần đọc, tên, tác giả, ngày thêm).
- Bộ sưu tập / tag, trạng thái (chưa đọc, đang đọc, đã đọc), thanh tiến độ trên bìa.
- Xoá sách khỏi thư viện (tuỳ chọn: giữ hoặc xoá ghi chú).

### 4.2 Giao diện đọc

- Chế độ hiển thị: **phân trang** hoặc **cuộn liên tục**; 1 trang / 2 trang.
- Mục lục (TOC) dạng sidebar, nhảy chương nhanh.
- Tuỳ chỉnh: font chữ, cỡ chữ, giãn dòng, lề, căn lề, độ rộng cột.
- Theme: Sáng, Tối, Sepia, và theme tuỳ chỉnh; tự theo theme hệ thống.
- Hiển thị tiến độ (% và vị trí), thời gian đọc ước tính còn lại.
- Phím tắt: lật trang, mục lục, tìm kiếm, tạo highlight, bật/tắt sidebar.
- Tìm kiếm trong sách (full-text), danh sách kết quả, nhảy tới vị trí.
- Nhớ vị trí đọc cuối cùng (lưu dưới dạng **EPUB CFI**).
- Chế độ tập trung (ẩn toàn bộ UI).
- Hỗ trợ ảnh, bảng, code block, công thức (MathML), ngôn ngữ RTL cơ bản.

### 4.3 Highlight nhiều màu

- Bôi đen văn bản → hiện **thanh công cụ nổi** (floating toolbar) với các nút màu.
- Bảng màu mặc định (6 màu): vàng, xanh lá, xanh dương, hồng, cam, tím.
- Mỗi màu có **nhãn ý nghĩa do người dùng đặt** (ví dụ: vàng = quan trọng, xanh lá = ví dụ, hồng = chưa hiểu).
- Đổi màu, xoá highlight bằng cách bấm vào đoạn đã highlight.
- Kiểu đánh dấu: nền tô màu, gạch chân, gạch dưới lượn sóng (tuỳ chọn).
- Highlight bền vững qua các lần đổi cỡ chữ / theme (neo bằng CFI + đoạn văn bản trích dẫn để phục hồi nếu CFI lệch).
- Panel "Highlight & Ghi chú" của sách: lọc theo màu, theo chương, tìm kiếm, bấm để nhảy tới vị trí.

### 4.4 Ghi chú nhiều loại

| Loại | Mô tả |
|---|---|
| **Ghi chú gắn highlight** | Nhập ghi chú cho một đoạn đã bôi đen |
| **Bookmark** | Đánh dấu một vị trí / trang, có thể đặt tên |
| **Ghi chú tự do (sách)** | Trang ghi chú riêng cho cả cuốn sách (tóm tắt, câu hỏi) |
| **Ghi chú theo chương** | Ghi chú gắn với một chương trong TOC |
| **Tag** | Gắn tag cho highlight/ghi chú để lọc xuyên sách |

- Soạn thảo ghi chú bằng **Markdown** (xem trước trực tiếp).
- Xem tổng hợp ghi chú **toàn thư viện**: lọc theo sách, màu, tag, loại, ngày.
- **Xuất ghi chú**: Markdown, HTML, JSON (theo từng sách hoặc toàn bộ).

### 4.5 Sao lưu cục bộ (thay cho đồng bộ ở v1)

- **Xuất sao lưu**: một file `.zip` chứa dữ liệu (highlight, ghi chú, bookmark, tag, tiến độ, cài đặt) dạng JSON; EPUB đính kèm là tuỳ chọn.
- **Nhập sao lưu**: đọc file `.zip`, khớp sách bằng hash, gộp theo từng bản ghi (bản có `updated_at` mới hơn thắng).
- Có thể dùng file này để chuyển dữ liệu giữa các máy, kể cả khi chưa có đồng bộ Google.
- Định dạng JSON của bản sao lưu **dùng chung schema** với dữ liệu đồng bộ sau này (mục 9), nên không phải làm lại.

---

## 5. Mô hình dữ liệu (SQLite)

Giữ các trường `updated_at`, `deleted_at` (tombstone) và `device_id` ngay từ đầu, vì chúng là nền tảng cho nhập sao lưu và đồng bộ sau này.

```sql
books(
  id TEXT PRIMARY KEY,          -- UUID
  hash TEXT UNIQUE NOT NULL,    -- SHA-256 của file epub
  title TEXT, author TEXT, language TEXT,
  cover_path TEXT, file_path TEXT,
  added_at INTEGER, last_opened_at INTEGER,
  status TEXT                   -- unread | reading | finished
);

progress(
  book_id TEXT PRIMARY KEY, cfi TEXT, percent REAL,
  updated_at INTEGER, device_id TEXT
);

highlights(
  id TEXT PRIMARY KEY, book_id TEXT,
  cfi_range TEXT, quote TEXT, chapter TEXT,
  color TEXT, style TEXT,
  created_at INTEGER, updated_at INTEGER, deleted_at INTEGER,
  device_id TEXT
);

notes(
  id TEXT PRIMARY KEY, book_id TEXT,
  type TEXT,                    -- highlight_note | bookmark | book | chapter
  highlight_id TEXT NULL, cfi TEXT NULL, chapter TEXT NULL,
  title TEXT, body_md TEXT,
  created_at INTEGER, updated_at INTEGER, deleted_at INTEGER,
  device_id TEXT
);

tags(id TEXT PRIMARY KEY, name TEXT UNIQUE);
item_tags(item_id TEXT, item_type TEXT, tag_id TEXT);

color_labels(color TEXT PRIMARY KEY, label TEXT, hex TEXT, sort INTEGER);

settings(key TEXT PRIMARY KEY, value TEXT, updated_at INTEGER);

app_meta(
  key TEXT PRIMARY KEY, value TEXT   -- schema_version, device_id, ...
);
```

---

## 6. Kiến trúc

```
┌────────────────────────── Tauri App (desktop) ────────────────┐
│ Frontend (WebView, React + TS)                                │
│  - UI: Library, Reader, Notes panel, Settings                 │
│  - <foliate-view> render EPUB, overlay highlight              │
│  - State store (Zustand)                                      │
│            │  invoke() / events                               │
│ ──────────▼───────────────────────────────────────────────── │
│ Backend (Rust)                                                │
│  - commands: library, annotations, settings, backup           │
│  - db: SQLite (migrations)                                    │
│  - epub: đọc metadata, hash, trích bìa                        │
│  - backup: xuất/nhập zip, gộp bản ghi                         │
│  - [dành chỗ] sync: SyncProvider (xem mục 9)                  │
└───────────────────────────────────────────────────────────────┘
```

**Nguyên tắc**

- Mọi thay đổi ghi vào SQLite trước (offline-first).
- Frontend chỉ nói chuyện với Rust qua một lớp `api` mỏng (`src/lib/api.ts`), không gọi `invoke` rải rác trong component. Việc này giúp thêm tính năng đồng bộ sau này mà không sửa UI.
- File EPUB cung cấp cho WebView qua custom protocol / `convertFileSrc`, cấu hình `capabilities` tối thiểu.

---

## 7. Cấu trúc thư mục dự kiến

```
epub-reader/
├── spec.md
├── src/                     # frontend React
│   ├── components/ui/       # component shadcn/ui (Button, Dialog, Popover, Tabs...)
│   ├── lib/api.ts           # lớp gọi backend (invoke)
│   ├── lib/utils.ts         # hàm cn() của shadcn
│   ├── features/reader/     # wrapper foliate-js, highlight overlay
│   ├── features/library/
│   ├── features/notes/
│   ├── features/settings/
│   ├── store/               # Zustand
│   └── App.tsx
├── src-tauri/
│   ├── src/
│   │   ├── main.rs
│   │   ├── commands/
│   │   ├── db/ (migrations)
│   │   ├── epub/
│   │   ├── backup/
│   │   └── sync/            # để trống / trait SyncProvider, chưa triển khai
│   ├── capabilities/
│   └── tauri.conf.json
└── package.json
```

---

## 8. Yêu cầu phi chức năng

- **Hiệu năng**: mở sách < 2 giây (sách ~10 MB); thư viện 1.000 sách vẫn mượt (lazy load bìa).
- **Offline-first**: toàn bộ chức năng v1 chạy không cần mạng.
- **Bảo mật**: CSP chặt; nội dung EPUB chạy trong iframe sandbox, không cho script trong sách thực thi.
- **Riêng tư**: không telemetry; dữ liệu chỉ nằm trên máy người dùng.
- **Dung lượng**: bản cài nhỏ (lợi thế của Tauri).
- **Khả năng truy cập**: điều hướng bằng bàn phím, độ tương phản đủ, hỗ trợ cỡ chữ lớn; Radix UI cung cấp sẵn focus management và ARIA cho dialog, menu, popover.
- **i18n**: giao diện Việt / Anh.

---

## 9. Hướng mở rộng (HOÃN): Google & Drive

> Mục này chỉ là **điểm neo** để phát triển sau. Chưa làm trong v1. Khi bắt đầu, sửa lại spec và bổ sung chi tiết.

**Ý tưởng dự kiến**

- Đăng nhập Google bằng OAuth 2.0 + PKCE (loopback `127.0.0.1`), token lưu trong keyring của hệ điều hành.
- Đồng bộ qua Google Drive, thư mục ẩn `appDataFolder` (scope `drive.appdata`).
- Dữ liệu đồng bộ: highlight, ghi chú, bookmark, tag, tiến độ, cài đặt; file EPUB là tuỳ chọn.
- Gộp theo từng bản ghi (last-writer-wins theo `updated_at`, tombstone cho xoá).

**Những chỗ đã chừa sẵn trong v1**

| Điểm neo | Nằm ở đâu |
|---|---|
| Trường `updated_at`, `deleted_at`, `device_id` | Các bảng dữ liệu (mục 5) |
| `hash` làm khoá sách xuyên máy | Bảng `books` |
| Schema JSON dùng chung cho sao lưu và đồng bộ | Mục 4.5 |
| Lớp `api.ts` và thư mục `src-tauri/src/sync/` | Mục 6, 7 |
| Giao diện `SyncProvider` (trait) trong Rust: `pull()`, `push()`, `status()` | Thư mục `sync/`, chỉ khai báo |
| Mục "Tài khoản & Đồng bộ" trong Cài đặt | Ẩn hoặc hiện dạng "Sắp có" |

**Câu hỏi để quyết khi quay lại**

1. Có đồng bộ file EPUB không, hay chỉ ghi chú?
2. Chiến lược xử lý xung đột: LWW đủ hay cần CRDT?
3. Tạo project Google Cloud, màn hình consent ở chế độ "Testing" sẽ giới hạn người dùng thử và token hết hạn sau 7 ngày, cần chuyển "In production" khi phát hành.

---

## 10. Lộ trình (milestones)

| Mốc | Nội dung | Kết quả |
|---|---|---|
| **M0** | Khởi tạo Tauri 2 + React/Vite, SQLite + migrations, lớp `api.ts` | Khung dự án chạy được |
| **M1** | Thư viện + mở EPUB bằng foliate-js, TOC, theme/font, lưu vị trí đọc | Đọc được sách |
| **M2** | Highlight nhiều màu + panel highlight | Đánh dấu bền vững |
| **M3** | Ghi chú (Markdown), bookmark, tag, xuất Markdown | Ghi chú đầy đủ |
| **M4** | Tìm kiếm trong sách, phím tắt, hoàn thiện UX | Bản dùng thật offline |
| **M5** | Xuất/nhập sao lưu `.zip`, đóng gói AppImage/deb/rpm/msi/dmg | **v1.0** |
| **M6+** | (Hoãn) Google OAuth + đồng bộ Drive, theo mục 9 | v1.x |

---

## 11. Rủi ro & lưu ý

- **Neo highlight**: CFI có thể lệch nếu EPUB khác phiên bản; lưu thêm `quote` để định vị lại.
- **foliate-js trong React**: là web component và không có kiểu TypeScript đầy đủ; cần wrapper riêng và khai báo kiểu tối thiểu. Kiểm tra giấy phép (MIT) và theo dõi thay đổi API vì thư viện phát triển nhanh.
- **WebView khác nhau**: WebKitGTK (Linux), WebView2 (Windows), WKWebView (macOS) có khác biệt render; cần test trên cả ba nền tảng, đặc biệt CSS và phân cột.
- **Bản quyền**: nếu sau này đồng bộ file EPUB lên Drive, để tuỳ chọn và tắt mặc định.

---

## 12. Câu hỏi còn mở

1. Có cần tính năng học thêm (tra từ điển, dịch đoạn bôi đen, tạo flashcard từ highlight) không?
2. Ngôn ngữ mặc định của giao diện: tiếng Việt hay tiếng Anh?
3. Tên "E-Sách" đã chốt chưa (cần tên không dấu cho tên gói/identifier, ví dụ `e-sach`, `com.example.esach`)?
