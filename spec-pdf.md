# SPEC: Phân hệ Đọc, Quản lý & Chỉnh sửa PDF cơ bản (Độc lập EPUB)

> Thuộc ứng dụng: **E-Sách** (phân hệ độc lập song song với EPUB)
> Nền tảng: **Tauri 2**, desktop (Linux / Windows / macOS)
> Trạng thái: v0.2 — đã chốt 3 quyết định mục 9; **khung P0 đã dựng** (xem `docs/P0-ghep-vao-du-an.md`)
> Nguyên tắc cốt lõi: **Tốc độ load nhanh nhất có thể** và **Tách biệt hoàn toàn với phân hệ EPUB** (CSDL, mã nguồn, giao diện, lưu trữ)

---

## 1. Mục tiêu

Xây dựng phân hệ **Tài liệu PDF** hoạt động độc lập bên trong E-Sách (chuyển đổi qua mục riêng trên thanh điều hướng bên trái), tập trung vào 3 trụ cột:

1. **Quản lý file PDF bằng hệ thống thư mục ảo riêng**: tổ chức tài liệu theo cây thư mục nhiều cấp, kéo thả di chuyển, tìm kiếm nhanh mà không phụ thuộc cấu trúc thư mục thật của hệ điều hành và không trộn lẫn với thư viện sách EPUB.
2. **Đọc PDF tốc độ cao**: mở trang đầu gần như tức thì kể cả với file nặng (50–300 MB), cuộn mượt, tìm kiếm toàn văn, giữ bộ nhớ thấp.
3. **Chú thích & Edit PDF cơ bản**: đánh dấu, ghi chú không phá huỷ file gốc (lưu ở SQLite), thao tác trang (xoay, xoá, sắp xếp, tách, gộp) và xuất file PDF mới có nhúng chú thích.

### Nguyên tắc độc lập với EPUB

| Lớp hệ thống | Phân hệ EPUB (hiện có) | Phân hệ PDF (mới) |
|---|---|---|
| Điều hướng UI | `Thư viện` (EPUB) + `Ghi chú` | `Tài liệu PDF` (workspace riêng biệt) |
| Frontend code | `src/features/library/`, `reader/`, `notes/` | `src/features/pdf/` |
| State & API | `useAppStore.ts`, `src/lib/api.ts` | `usePdfStore.ts`, `src/lib/pdfApi.ts` |
| Backend Rust | `src-tauri/src/epub/`, `commands/*.rs` | `src-tauri/src/pdf/`, `commands/pdf.rs` |
| Bảng SQLite | `books`, `categories`, `highlights`, `notes`, `progress` | Tiền tố `pdf_*` (`pdf_folders`, `pdf_documents`, `pdf_progress`, `pdf_annotations`, `pdf_bookmarks`) |
| Truyền tải file | `read_book_file` (đọc nguyên file qua IPC) | Custom Protocol `esach-pdf://` hỗ trợ **HTTP Range (`206 Partial Content`)** |
| Thư mục lưu trữ | `app_data_dir/books/` | `app_data_dir/pdf_vault/` & `app_data_dir/pdf_thumbs/` |

> Việc tách biệt tuyệt đối đảm bảo: thêm hoặc sửa phân hệ PDF **không làm vỡ** bất kỳ tính năng EPUB, migration cũ hay luồng backup hiện tại nào; đồng thời có thể bật/tắt hoặc tách thành ứng dụng riêng trong tương lai.

### Không nằm trong phạm vi (v1)

- **Sửa trực tiếp văn bản có sẵn trong PDF** (direct text reflow kiểu Adobe Acrobat) — bản chất PDF lưu glyph theo tọa độ và font subset, rất dễ lỗi font tiếng Việt & vỡ bố cục.
- OCR nhận diện chữ từ PDF scan (có thể cân nhắc giai đoạn sau).
- Ký số điện tử theo chuẩn chứng thư số (PKI / USB Token).
- Mở PDF có mật khẩu DRM phức tạp (chỉ hỗ trợ mở PDF đặt mật khẩu chuẩn nếu người dùng nhập đúng mật khẩu).

---

## 2. Kiến trúc công nghệ tối ưu tốc độ load

### 2.1 Tại sao không đọc PDF giống cách đọc EPUB?

File EPUB thường chỉ 1–5 MB nên có thể đọc toàn bộ `Vec<u8>` qua Tauri `invoke` (`read_book_file`). Ngược lại, file PDF (đặc biệt sách kỹ thuật, bản vẽ, tài liệu scan) thường nặng **50–300 MB**. Nếu đọc toàn bộ file qua IPC vào RAM WebView rồi mới render sẽ gây treo UI 2–5 giây và tốn gấp đôi bộ nhớ.

### 2.2 Công nghệ đã chốt (Nhanh nhất & gọn nhẹ đa nền tảng)

| Thành phần | Lựa chọn | Vai trò & Lý do chọn |
|---|---|---|
| Truyền tải file siêu nhanh | **Tauri Custom URI Protocol (`esach-pdf://`) + HTTP Range (`206 Partial Content`)** | Trình đọc chỉ tải đúng phần bảng mục lục (`xref`) và byte của trang đang xem (~100–500 KB) thay vì tải cả file 200 MB. |
| Render PDF | **`pdfjs-dist` (Mozilla PDF.js) chạy trong Web Worker** | Parse PDF hoàn toàn ngoài luồng UI chính; hỗ trợ chuẩn `range` request, TextLayer (bôi đen/tìm kiếm), Outline, hoạt động đồng nhất trên Linux (WebKitGTK), Windows (WebView2) và macOS (WKWebView) mà không cần đóng gói binary C++. |
| Virtualization | **Viewport Virtualizer + LRU Canvas Pool** | Chỉ render canvas các trang đang nhìn thấy (`±2` trang lân cận) và tự giải phóng bộ nhớ canvas các trang xa -> mở PDF 1.000 trang vẫn nhẹ RAM. |
| Metadata & Edit trang (Native) | **`lopdf` (Rust)** | Đọc nhanh số trang, tiêu đề, tác giả và thực hiện xoay/xoá/sắp xếp/tách/gộp trang trực tiếp trên đĩa bằng Rust — nhanh gấp nhiều lần JS, không đẩy file lớn qua WebView. |
| Xuất PDF có nhúng chú thích | **`pdf-lib` + `@pdf-lib/fontkit`** (lazy-loaded) | Chỉ nạp khi người dùng bấm "Xuất PDF"; hỗ trợ nhúng font TTF tiếng Việt chuẩn Unicode cho text box, vẽ tay, highlight, ảnh chữ ký. |
| Thumbnail bìa | **Cache ảnh WebP/PNG trên đĩa (`pdf_thumbs/`)** | Tạo 1 lần khi mở/import trang 1, các lần sau tải tức thì ở thư viện mà không cần mở lại file PDF. |

### 2.3 So sánh phương án nâng cấp trong tương lai (`pdfium-render`)

- **`pdfjs-dist` + Range Protocol (chọn cho v1)**: Mở trang đầu `< 200 ms` cho file 100 MB, không cần đóng gói thư viện C++ (`libpdfium.so` / `pdfium.dll` / `libpdfium.dylib`), CI/CD giữ nguyên độ đơn giản.
- **`pdfium-render` (dự phòng v2+)**: Động cơ C++ của Chrome, nhanh hơn nữa với PDF scan độ phân giải siêu cao (> 500 MB). Frontend sẽ giao tiếp qua lớp trừu tượng `PdfEngineAdapter` để có thể thay thế engine render sau này mà không đổi UI hay CSDL.

### 2.4 5 kỹ thuật bắt buộc để đạt tốc độ load tối đa

1. **Streaming theo byte (`206 Partial Content`)**: cấu hình `pdfjs-dist` với `disableAutoFetch: true`, `disableStream: false`, `rangeChunkSize: 65536` (64 KB).
2. **Tách Web Worker riêng**: bundler Vite đóng gói `pdf.worker.min.mjs` riêng để không chặn main thread khi mở trang hoặc tìm kiếm.
3. **Render 2 pha (Progressive)**: hiển thị ngay khung trang (skeleton đúng tỉ lệ width/height) -> render độ phân giải vừa đủ -> nâng nét theo `devicePixelRatio` khi dừng cuộn/zoom.
4. **LRU Canvas Cache (tối đa 7–10 trang trong RAM)**: huỷ `canvas.width = 0` khi trang ra khỏi vùng đệm để tránh rò rỉ bộ nhớ trên WebKitGTK.
5. **Import bất đồng bộ**: khi kéo thả hàng trăm file PDF, backend Rust tính SHA-256 + đọc metadata (`lopdf`) trên worker thread pool, đẩy tiến độ về UI theo lô.

---

## 3. Tính năng chi tiết

### 3.1 Hệ thống thư mục ảo riêng (Virtual Folder System)

- **Cấu trúc cây thư mục ảo**:
  - Tạo, đổi tên, xoá, lồng thư mục không giới hạn độ sâu (mô hình 1 file thuộc 1 thư mục ảo giống File Explorer / Zotero; kèm mục đặc biệt: *Tất cả tài liệu*, *Mở gần đây*, *Yêu thích*, *Chưa phân loại*).
  - **Kéo thả (Drag & Drop)**: kéo file PDF từ máy tính trực tiếp vào một thư mục ảo bất kỳ; kéo file hoặc thư mục con sang thư mục ảo khác để sắp xếp lại.
  - Đổi tên hiển thị của tài liệu trong app mà không cần đổi tên file thật.
- **Chế độ quản lý file gốc trên đĩa (tuỳ chọn trong cài đặt PDF)**:
  - **Chế độ Kho nội bộ (`vault`, khuyến nghị mặc định)**: copy file vào `app_data_dir/pdf_vault/<sha256>.pdf` -> không bao giờ gãy link, an toàn khi edit trang.
  - **Chế độ Tham chiếu (`link`)**: chỉ lưu `file_path` gốc để tiết kiệm dung lượng ổ cứng với kho PDF nặng; hiển thị cảnh báo + nút "Định vị lại file" nếu file gốc bị di chuyển ngoài OS.
- **Chống trùng lặp**: nhận diện file bằng **SHA-256** (tính nhanh dạng streaming trong Rust).
- **Hiển thị & Tìm kiếm**: chế độ Lưới (thumbnail trang 1) / Danh sách (tên, số trang, dung lượng, ngày mở, tiến độ); tìm kiếm theo tên/tác giả/thư mục; sắp xếp theo gần mở, tên, ngày thêm, dung lượng.

### 3.2 Trình đọc PDF tốc độ cao

- **Chế độ hiển thị**:
  - Cuộn liên tục (1 trang hoặc 2 trang song song cho sách/tạp chí).
  - Từng trang đơn (lật trang bằng phím mũi tên hoặc cuộn).
- **Zoom & Điều hướng**:
  - Phóng to/thu nhỏ `25% – 400%` (`Ctrl + lăn chuột`, `+`/`-`), chế độ nhanh *Vừa chiều ngang (Fit Width)* và *Vừa khung trang (Fit Page)*.
  - Nhập số trang nhảy trực tiếp, lịch sử quay lại/tiến tới (`Alt+←` / `Alt+→`).
  - Xoay góc nhìn tạm thời (không sửa file).
- **Sidebar trình đọc**:
  - **Mục lục (Outline/TOC)** dạng cây đọc từ cấu trúc PDF.
  - **Thumbnail trang** (lazy load) để lướt nhanh và làm giao diện cho Edit trang.
  - **Danh sách chú thích & Bookmark** lọc theo loại/màu.
- **Tìm kiếm toàn văn (`Ctrl+F`)**: tìm trên TextLayer theo từng trang (chạy nền không đơ UI), bôi sáng từ khớp và nhảy qua lại giữa các kết quả.
- **Bảo vệ mắt**: chế độ màu trang **Gốc (Sáng)**, **Sepia (Giấy ấm)**, **Tối (Dark invert thông minh giữ dịu mắt)**.
- **Lưu trạng thái đọc tự động**: lưu trang hiện tại, vị trí cuộn tương đối (`scroll_ratio`), mức zoom và chế độ xem vào `pdf_progress`.

### 3.3 Chú thích & Ghi chú (Không phá huỷ file gốc)

Toàn bộ chú thích được lưu trong SQLite (`pdf_annotations`) dưới dạng **tọa độ chuẩn hoá `0..1`** theo kích thước trang gốc, nên luôn khớp chính xác ở mọi mức zoom và không làm thay đổi hash file gốc:

| Loại chú thích | Mô tả |
|---|---|
| **Highlight / Gạch chân / Gạch ngang** | Bôi đen trên TextLayer -> hiện thanh công cụ chọn màu (6 màu mặc định) + gắn ghi chú Markdown. |
| **Ghi chú dính (Sticky Note)** | Bấm đặt ghim tại một tọa độ trên trang, mở popup nhập Markdown. |
| **Text Box (Chèn chữ mới)** | Chèn đoạn văn bản mới lên trang (tuỳ chỉnh cỡ chữ, màu sắc, nền trong suốt/trắng để điền form). |
| **Vẽ tay (Freehand Ink)** | Bút vẽ / bút dạ quang (lưu dạng tập điểm SVG path đã đơn giản hoá Ramer–Douglas–Peucker để nhẹ). |
| **Hình khối cơ bản** | Khung chữ nhật, mũi tên, đường thẳng để đánh dấu sơ đồ/bảng biểu. |
| **Chèn ảnh / Chữ ký** | Chèn ảnh PNG trong suốt (chữ ký tay) tại vị trí và kích thước tuỳ chọn. |
| **Bookmark trang** | Đánh dấu nhanh trang hiện tại kèm tiêu đề tuỳ chọn. |

### 3.4 Edit PDF cơ bản (Thao tác trang & Xuất file)

1. **Quản lý & Sắp xếp trang** (mở chế độ lưới thumbnail toàn màn hình, xử lý bằng **`lopdf` phía Rust**):
   - **Xoay trang**: xoay 90° / 180° / 270° cho 1 hoặc nhiều trang được chọn.
   - **Xoá trang**: xoá 1 hoặc nhiều trang.
   - **Sắp xếp lại thứ tự**: kéo thả thumbnail để đổi vị trí trang.
   - **Tách PDF (Split / Extract)**: tách theo khoảng trang (ví dụ `1-10, 15, 20-25`) thành file PDF mới và tuỳ chọn thêm ngay vào thư mục ảo hiện tại.
   - **Gộp PDF (Merge)**: chọn nhiều file PDF trong thư mục ảo (hoặc từ máy tính), sắp xếp thứ tự rồi gộp thành 1 file PDF mới.
2. **Xuất file PDF kèm chú thích (Flatten Export)**:
   - Xuất bản sao PDF mới đã nhúng vĩnh viễn toàn bộ Highlight, Text Box (font Unicode tiếng Việt), nét vẽ tay, hình khối và chữ ký (`pdf-lib` + `fontkit`).
   - Hỗ trợ "Lưu thành bản mới" (mặc định an toàn) hoặc "Lưu đè file hiện tại" (tự tạo bản backup tạm trước khi ghi đè, cập nhật lại `hash` và ánh xạ lại tọa độ nếu chỉ xoay/sắp xếp trang).

### 3.5 Sao lưu cục bộ (Độc lập với backup EPUB)

- Xuất/nhập gói `.json` hoặc `.zip` riêng cho phân hệ PDF gồm: cây thư mục ảo (`pdf_folders`), danh mục tài liệu (`pdf_documents` khớp theo `hash`), tiến độ (`pdf_progress`), chú thích (`pdf_annotations`) và bookmark (`pdf_bookmarks`).
- Mặc định **không đính kèm file PDF gốc** để gói sao lưu nhẹ (chỉ vài trăm KB – vài MB); hỗ trợ gộp bản ghi theo `updated_at` (Last-Writer-Wins).

---

## 4. Mô hình dữ liệu SQLite độc lập

Triển khai qua migration mới (`src-tauri/src/db/migrations/003_pdf_module.sql`), **không sửa đổi** bất kỳ bảng nào của EPUB:

```sql
-- Migration 003: Independent PDF Virtual Folders, Reader & Basic Edit

CREATE TABLE IF NOT EXISTS pdf_folders (
  id TEXT PRIMARY KEY,              -- UUID
  name TEXT NOT NULL,
  parent_id TEXT,                   -- NULL = thư mục gốc
  sort INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER,
  device_id TEXT,
  FOREIGN KEY (parent_id) REFERENCES pdf_folders(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS pdf_documents (
  id TEXT PRIMARY KEY,              -- UUID
  hash TEXT UNIQUE NOT NULL,        -- SHA-256 của file PDF
  folder_id TEXT,                   -- NULL = Chưa phân loại (Root)
  title TEXT NOT NULL,
  author TEXT,
  page_count INTEGER NOT NULL DEFAULT 0,
  file_size INTEGER NOT NULL DEFAULT 0,
  storage_mode TEXT NOT NULL DEFAULT 'vault' CHECK (storage_mode IN ('vault', 'link')),
  file_path TEXT NOT NULL,          -- Đường dẫn trong pdf_vault hoặc đường dẫn gốc
  thumb_path TEXT,                  -- Ảnh thumbnail trang 1 đã cache
  is_favorite INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'unread' CHECK (status IN ('unread', 'reading', 'finished')),
  added_at INTEGER NOT NULL,
  last_opened_at INTEGER,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER,
  device_id TEXT,
  FOREIGN KEY (folder_id) REFERENCES pdf_folders(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS pdf_progress (
  doc_id TEXT PRIMARY KEY,
  page INTEGER NOT NULL DEFAULT 1,
  scroll_ratio REAL NOT NULL DEFAULT 0,
  zoom REAL NOT NULL DEFAULT 1.0,
  view_mode TEXT NOT NULL DEFAULT 'continuous', -- continuous | single | double
  updated_at INTEGER NOT NULL,
  device_id TEXT,
  FOREIGN KEY (doc_id) REFERENCES pdf_documents(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS pdf_annotations (
  id TEXT PRIMARY KEY,
  doc_id TEXT NOT NULL,
  page INTEGER NOT NULL,            -- 1-based page number
  type TEXT NOT NULL CHECK (
    type IN ('highlight', 'underline', 'strikeout', 'note', 'textbox', 'ink', 'shape', 'image')
  ),
  color TEXT NOT NULL DEFAULT '#FDE047',
  opacity REAL NOT NULL DEFAULT 0.4,
  payload_json TEXT NOT NULL,       -- Tọa độ chuẩn hoá 0..1 (rects, points, bbox, fontSize...)
  quote TEXT,                       -- Đoạn text trích dẫn (nếu bôi đen)
  body_md TEXT NOT NULL DEFAULT '', -- Nội dung ghi chú / nội dung textbox
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER,
  device_id TEXT,
  FOREIGN KEY (doc_id) REFERENCES pdf_documents(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS pdf_bookmarks (
  id TEXT PRIMARY KEY,
  doc_id TEXT NOT NULL,
  page INTEGER NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER,
  device_id TEXT,
  FOREIGN KEY (doc_id) REFERENCES pdf_documents(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_pdf_folders_parent ON pdf_folders(parent_id);
CREATE INDEX IF NOT EXISTS idx_pdf_documents_folder ON pdf_documents(folder_id);
CREATE INDEX IF NOT EXISTS idx_pdf_documents_last_opened ON pdf_documents(last_opened_at);
CREATE INDEX IF NOT EXISTS idx_pdf_annotations_doc_page ON pdf_annotations(doc_id, page);
CREATE INDEX IF NOT EXISTS idx_pdf_bookmarks_doc ON pdf_bookmarks(doc_id);
```

---

## 5. Kiến trúc hệ thống & Luồng tải file nhanh

```
┌─────────────────────────── Tauri App (E-Sách) ────────────────────────────┐
│ Frontend (React 19 + TS) — Phân hệ PDF độc lập (src/features/pdf/)        │
│  ├── PdfLibraryView (Cây thư mục ảo + Lưới/Danh sách tài liệu)            │
│  ├── PdfReaderView (Virtualized Canvas + TextLayer + Annotation SVG)      │
│  ├── PdfPageOrganizer (Xoay, xoá, sắp xếp, tách, gộp trang)               │
│  ├── pdfjs-dist (Web Worker) ── HTTP Range (206) ──┐                      │
│  ├── pdf-lib (lazy) -> Flatten Annotations         │                      │
│  └── Zustand (usePdfStore) + src/lib/pdfApi.ts     │                      │
│             │ invoke() (chỉ metadata/CRUD/ops)     │ esach-pdf://doc/<id> │
│ ────────────▼──────────────────────────────────────▼───────────────────── │
│ Backend (Rust) — Module độc lập (src-tauri/src/pdf/)                      │
│  ├── protocol.rs  : Custom URI handler đọc file theo byte range (seek)    │
│  ├── metadata.rs  : SHA-256 streaming + đọc title/author/page_count       │
│  ├── page_ops.rs  : lopdf (rotate, delete, reorder, split, merge)         │
│  ├── vault.rs     : Quản lý pdf_vault/ và pdf_thumbs/                     │
│  └── commands/pdf.rs -> SQLite (bảng pdf_*)                               │
└───────────────────────────────────────────────────────────────────────────┘
```

**Luồng mở một file PDF 200 MB:**
1. User bấm mở tài liệu -> Frontend gọi `pdfApi.getDocument(id)` (chỉ vài KB JSON metadata + `pdf_progress`).
2. `pdfjs-dist` trong Web Worker gửi request `GET esach-pdf://localhost/doc/{id}` kèm header `Range: bytes=...`.
3. `protocol.rs` (Rust) dùng `File::seek` đọc đúng 64 KB cần thiết trả về `206 Partial Content`.
4. PDF.js chỉ giải mã trang đang đọc (`progress.page`) và vẽ lên Canvas -> **hiển thị trang đầu trong < 200 ms**.

> **Lưu ý URL theo nền tảng:** Linux/macOS dùng `esach-pdf://localhost/doc/<id>`, Windows/Android dùng `http://esach-pdf.localhost/doc/<id>`. Frontend luôn dựng URL bằng `convertFileSrc("doc/<id>", "esach-pdf")` (hàm `pdfDocUrl` trong `pdfApi.ts`) và CSP `connect-src` phải cho phép cả hai dạng. Phản hồi từ `protocol.rs` kèm `Access-Control-Allow-Origin: *` và `Access-Control-Expose-Headers: Content-Range, Content-Length, Accept-Ranges` để Web Worker của pdf.js đọc được header.
>
> **Giới hạn phản hồi:** mỗi phản hồi 206 tối đa **8 MiB** (`MAX_CHUNK`); request kiểu `bytes=0-` trên file lớn được cắt bớt, pdf.js tự xin tiếp. Tránh việc Rust nạp cả file 300 MB vào RAM.

---

## 6. Cấu trúc thư mục dự kiến

```
e-sach/
├── spec.md                         # Spec EPUB (giữ nguyên)
├── spec-pdf.md                     # Spec PDF (file này)
├── src/
│   ├── lib/
│   │   ├── api.ts                  # API EPUB (giữ nguyên)
│   │   └── pdfApi.ts               # API riêng cho phân hệ PDF
│   ├── store/
│   │   ├── useAppStore.ts          # Thêm NavSection = "pdf" tối thiểu
│   │   └── usePdfStore.ts          # State độc lập cho thư mục ảo & reader PDF
│   └── features/
│       └── pdf/
│           ├── PdfWorkspace.tsx    # Entry point (chuyển giữa Library / Reader)
│           ├── library/
│           │   ├── VirtualFolderTree.tsx
│           │   ├── PdfDocumentGrid.tsx
│           │   └── PdfImportBar.tsx
│           ├── reader/
│           │   ├── PdfReaderView.tsx
│           │   ├── PdfPageCanvas.tsx      # Virtualized Canvas + TextLayer
│           │   ├── PdfAnnotationLayer.tsx # SVG overlay cho highlight/ink/textbox
│           │   ├── PdfToolbar.tsx
│           │   └── PdfSidebar.tsx         # Outline, Thumbnails, Annotations
│           ├── editor/
│           │   ├── PdfPageOrganizer.tsx   # Xoay/xoá/sắp xếp/tách/gộp
│           │   └── pdfExportFlatten.ts    # Lazy-load pdf-lib + fontkit
│           └── engine/
│               └── pdfEngine.ts           # Wrapper pdfjs-dist + LRU canvas pool
└── src-tauri/
    └── src/
        ├── db/migrations/
        │   └── 003_pdf_module.sql
        ├── commands/
        │   └── pdf.rs              # Toàn bộ Tauri commands cho PDF
        └── pdf/
            ├── mod.rs
            ├── protocol.rs         # Custom protocol esach-pdf:// (Range 206)
            ├── metadata.rs         # Hash SHA-256 + lopdf metadata
            ├── page_ops.rs         # lopdf rotate/delete/reorder/split/merge
            └── vault.rs            # Quản lý file kho nội bộ & thumbnail cache
```

---

## 7. Yêu cầu phi chức năng (KPI hiệu năng)

- **Thời gian hiển thị trang đầu (TTFP):**
  - File < 20 MB: `< 100 ms`
  - File 100 MB: `< 200 ms`
  - File 300 MB: `< 400 ms`
- **Bộ nhớ RAM (WebView):** `< 250 MB` khi cuộn liên tục qua tài liệu 500 trang (nhờ LRU canvas pool).
- **Thư mục ảo:** 2.000 tài liệu PDF & 200 thư mục ảo lồng nhau -> chuyển thư mục & lọc `< 30 ms`.
- **An toàn dữ liệu:** mọi thao tác ghi đè file PDF đều ghi ra file tạm (`.tmp`) rồi `rename` nguyên tử (atomic) để không làm hỏng PDF nếu mất điện/crash.
- **Offline-first & Bảo mật:** không kết nối mạng; vô hiệu hoá JavaScript nhúng bên trong file PDF (`isEvalSupported: false`).

---

## 8. Lộ trình triển khai (Milestones)

| Mốc | Nội dung | Kết quả |
|---|---|---|
| **P0** | Migration `003_pdf_module.sql`, module Rust `pdf/` (`protocol.rs` hỗ trợ Range 206, `metadata.rs`, `vault.rs`), tab `Tài liệu PDF` trên sidebar | Hạ tầng độc lập, stream file PDF theo byte chạy được |
| **P1** | Cây thư mục ảo (`VirtualFolderTree`), import/kéo thả file & thư mục, chống trùng SHA-256, cache thumbnail, tìm kiếm & lọc | Quản lý kho PDF hoàn chỉnh |
| **P2** | Trình đọc `pdfjs-dist` (Web Worker + Virtualization + LRU pool), zoom, cuộn/1 trang/2 trang, Outline, `Ctrl+F`, lưu tiến độ, chế độ màu | Đọc PDF nặng mượt và nhanh |
| **P3** | Lớp chú thích không phá huỷ (Highlight, Sticky Note, Text Box, Vẽ tay, Hình khối, Chữ ký) + Bookmark + Panel chú thích | Học tập & đánh dấu đầy đủ trên PDF |
| **P4** | Edit cơ bản: Quản lý trang (`lopdf`: xoay, xoá, sắp xếp, tách, gộp) + Xuất PDF nhúng chú thích (`pdf-lib` + font tiếng Việt) + Backup riêng cho PDF | Hoàn thiện v1 phân hệ PDF |

---

## 9. Rủi ro & Câu hỏi cần chốt trước khi code

### Rủi ro kỹ thuật
- **Custom Protocol Range Request trên WebKitGTK (Linux) & WebView2 (Windows):** cần test sớm ở mốc **P0** để đảm bảo header `Accept-Ranges: bytes`, `Content-Range`, `Content-Length` và `206 Partial Content` hoạt động chuẩn trên cả 2 nền tảng.
- **PDF bị mã hoá nhẹ hoặc cấu trúc hỏng (non-linearized):** với file không linearized, `pdfjs-dist` cần 2–3 range request đầu tiên (cuối file để đọc `xref` -> đầu file); vẫn nhanh hơn rất nhiều so với tải toàn bộ file.
- **Định vị lại chú thích sau khi xoay/xoá/sắp xếp trang:** khi lưu đè bằng `page_ops`, backend cần trả về bảng ánh xạ trang cũ -> trang mới (`page_map`) để cập nhật lại cột `page` và góc xoay trong `pdf_annotations`.

### Quyết định đã chốt (v0.2)

1. **Chế độ lưu file mặc định = `vault`** (copy vào `pdf_vault/<sha256>.pdf`). Chế độ `link` vẫn có, bật tuỳ chọn khi import (tham số `mode` của `pdf_import_files`). Lý do: không gãy link, an toàn khi edit trang ở P4.
2. **Sidebar = thêm mục `Tài liệu PDF` ngang hàng `Thư viện` (EPUB)**, không dùng công tắc EPUB|PDF. Lý do: chỉ cần thêm `NavSection = "pdf"` vào `useAppStore.ts`, ít đụng code EPUB nhất và dễ tách module sau này.
3. **Font tiếng Việt = nhúng sẵn `Noto Sans` (subset Latin + Vietnamese)** trong app để dùng cho Text Box và xuất PDF (P3/P4). Giấy phép SIL OFL cho phép nhúng/phân phối; cần kèm file license trong bản đóng gói.

### Quyết định kỹ thuật bổ sung từ P0

- **`lopdf` >= 0.39**: `Document::load_metadata` (đọc title/author/số trang không parse toàn bộ nội dung) chỉ có từ 0.39; bản 0.34 không có.
- **Migration độc lập**: `PdfState::init` chạy `003_pdf_module.sql` (toàn bộ `IF NOT EXISTS`, idempotent) trên kết nối SQLite riêng (WAL, `foreign_keys=ON`), không đi qua bộ migration của EPUB.
- **Ghi file an toàn**: import vào vault ghi ra `<sha256>.pdf.tmp` rồi `rename`; `vault::cleanup_tmp` dọn file dở khi khởi động.
- **Tìm kiếm** `LIKE` có `ESCAPE` để `%` và `_` trong từ khoá không bị hiểu là ký tự đại diện.