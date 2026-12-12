<div align="center">
  <img src="./logo.svg" alt="E-Sách Logo" width="108" height="108" />
  <h1>E-Sách</h1>
  <p><strong>Ứng dụng đọc, quản lý & học tập từ sách EPUB và tài liệu PDF trên máy tính — nhẹ, nhanh, offline-first.</strong></p>
  <p>
    <a href="https://github.com/viet15t12/e-sach/releases/latest">
      <img src="https://img.shields.io/github/v/release/viet15t12/e-sach?style=flat-square&color=f97316" alt="Latest Release" />
    </a>
    <a href="https://github.com/viet15t12/e-sach/actions/workflows/release.yml">
      <img src="https://img.shields.io/github/actions/workflow/status/viet15t12/e-sach/release.yml?style=flat-square&label=build" alt="Release Build" />
    </a>
    <img src="https://img.shields.io/badge/Tauri-2.0-24C8D8?style=flat-square&logo=tauri&logoColor=white" alt="Tauri 2" />
    <img src="https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black" alt="React 19" />
    <img src="https://img.shields.io/badge/PDF.js_%2B_lopdf-Range_206-DC2626?style=flat-square" alt="PDF Engine" />
    <img src="https://img.shields.io/badge/SQLite-Offline--first-003B57?style=flat-square&logo=sqlite&logoColor=white" alt="SQLite" />
  </p>
  <br />
  <img src="./docs/assets/hero-banner.jpg" alt="E-Sách Desktop EPUB & PDF Reader" width="100%" />
</div>

---

## Giới thiệu

**E-Sách** là phần mềm desktop đa nền tảng (Linux / Windows / macOS) chuyên dụng cho việc **đọc, quản lý và ghi chép học tập** từ cả **sách EPUB** lẫn **tài liệu PDF nặng (50–300 MB)**, được xây dựng bằng **Tauri 2 (Rust)**, **React 19 + TypeScript** và **SQLite**.

Kể từ **v1.1.0**, E-Sách tích hợp **phân hệ Tài liệu PDF hoàn toàn độc lập với EPUB** (CSDL bảng `pdf_*`, kho lưu trữ `pdf_vault/`, custom protocol `esach-pdf://` hỗ trợ HTTP Range `206 Partial Content`, state & giao diện riêng) — đảm bảo mở trang đầu gần như tức thì, nhẹ RAM và không làm ảnh hưởng dữ liệu EPUB hiện có.

Toàn bộ thư viện, thư mục ảo, highlight, chú thích và tiến độ đọc đều lưu cục bộ bằng **SQLite**, hoạt động **100% offline** và không thu thập dữ liệu người dùng.

---

## Phân hệ Tài liệu PDF (Mới ở v1.1.0)

<p align="center">
  <img src="./docs/assets/pdf-features-showcase.jpg" alt="Tính năng phân hệ PDF của E-Sách" width="100%" />
</p>

### 1. Quản lý kho PDF bằng Cây thư mục ảo kiểu File Explorer
- **Cây thư mục ảo đa cấp** (tạo, lồng thư mục con, đổi tên, xoá, kéo thả sắp xếp file & thư mục con, breadcrumb điều hướng, menu chuột phải đầy đủ).
- **4 mục đặc biệt**: *Tất cả tài liệu*, *Mở gần đây*, *Yêu thích*, *Chưa phân loại*.
- **Kéo thả trực tiếp từ hệ điều hành** cả file `.pdf` lẻ lẫn thư mục nhiều cấp (quét đệ quy), chống trùng lặp bằng **SHA-256**.
- **2 chế độ quản lý file gốc**:
  - **Kho nội bộ (`vault`, mặc định)**: sao chép an toàn vào `pdf_vault/<sha256>.pdf`, không bao giờ gãy link.
  - **Tham chiếu (`link`)**: giữ nguyên vị trí file gốc trên đĩa để tiết kiệm dung lượng, có cảnh báo & nút **Định vị lại file** nếu file bị di chuyển ngoài OS.
- Hiển thị chế độ **Lưới** (biểu tượng SVG nhẹ, không tốn RAM render bìa nền) và **Danh sách**, tìm kiếm theo tên/tác giả/thư mục, sắp xếp linh hoạt.

### 2. Trình đọc PDF tốc độ cao & Mở nhiều tab song song
- **Streaming theo byte (`esach-pdf://` + HTTP Range `206 Partial Content`)**: chỉ tải bảng `xref` và chunk `64 KB` của trang đang xem — mở PDF 100–300 MB gần như tức thì.
- **Mở nhiều file PDF song song theo tab (`PdfTabBar`)**: chuyển đổi tức thì giữa *Thư viện PDF* và nhiều tài liệu đang mở (`Ctrl+Tab`, `Ctrl+W`, chuột giữa để đóng) mà vẫn **giữ nguyên vị trí neo cuộn, zoom và góc xoay** của từng tab.
- **Ảo hoá + LRU Canvas Pool**: chỉ render vùng đệm `±2` trang quanh viewport và tự giải phóng canvas (`canvas.width = 0`), giữ RAM WebView nhẹ ngay cả với tài liệu hàng trăm trang.
- **3 chế độ xem**: Cuộn liên tục 1 trang, 2 trang song song, Từng trang đơn; Zoom `25%–400%` (`Ctrl + lăn chuột`), *Vừa ngang*, *Vừa khung trang*, xoay góc nhìn tạm thời `90°`, lịch sử `Alt+←` / `Alt+→`.
- **Sidebar**: Mục lục (Outline/TOC) dạng cây, Thumbnail trang lazy-load, và Panel Ghi chú & Bookmark lọc theo loại/màu.
- **Tìm kiếm toàn văn (`Ctrl+F`)** chạy nền không đơ UI, bôi sáng từ khớp trên `TextLayer`, hỗ trợ mở PDF có mật khẩu và 3 chế độ bảo vệ mắt (**Sáng / Sepia / Tối**).

### 3. Chú thích không phá huỷ, Tẩy nét & Undo/Redo
- Toàn bộ chú thích lưu ở SQLite theo **toạ độ chuẩn hoá `0..1`** (khớp chính xác ở mọi mức zoom, không làm thay đổi hash file PDF gốc):
  - **Highlight / Gạch chân / Gạch ngang** (6 màu mặc định + ghi chú Markdown).
  - **Ghi chú dính (Sticky Note)**, **Text Box** (nền trắng hoặc trong suốt).
  - **Vẽ tay (Freehand Ink)** tối ưu điểm bằng thuật toán **Ramer–Douglas–Peucker**, **Hình khối** (Khung chữ nhật, Mũi tên, Đường thẳng).
  - **Chèn Chữ ký tay / Ảnh** (bảng ký PNG nền trong suốt hoặc chọn ảnh PNG/JPG, kéo di chuyển tự do).
- **Công cụ Tẩy nét**: bấm hoặc rê chuột để xoá nhanh Highlight, Gạch chân, Gạch ngang, đường vẽ tay và hình khối.
- **Hoàn tác / Làm lại (`Ctrl+Z` / `Ctrl+Y`)** lưu tới 50 thao tác gần nhất + **Bookmark trang** + **menu chuột phải** riêng trên trang PDF.

### 4. Edit PDF cơ bản, Ghép đa định dạng & Sao lưu riêng
- **Quản lý & Sửa trang (`lopdf` phía Rust)**: xoay 90°/180°/270°, xoá trang, kéo thả đổi thứ tự, **chèn trang trắng A4**, **tách PDF theo khoảng trang** (vd: `1-5, 8, 12-15`), lưu thành bản mới hoặc lưu đè an toàn (tự động ánh xạ lại số trang của chú thích & bookmark).
- **Ghép PDF đa định dạng (`PdfMergeModal`)**:
  - **Ghép theo thứ tự file**: ghép liền mạch **PDF, PNG, JPG/JPEG, WebP, TXT, Markdown (`.md`)** (tự chuyển ảnh & văn bản tiếng Việt sang trang A4).
  - **Ghép theo từng trang**: bung từng trang của mọi file đã chọn để kéo thả sắp xếp, xoay 90°, **xoá trang** và **chèn thêm 1 trang trắng** ở bất kỳ vị trí nào.
- **Xuất PDF kèm chú thích (Flatten Export)**: lazy-load `pdf-lib` + `@pdf-lib/fontkit` kèm font TrueType tiếng Việt Unicode nhúng sẵn.
- **Sao lưu / Khôi phục JSON độc lập**: xuất/gộp toàn bộ cây thư mục ảo, tiến độ, chú thích và bookmark theo quy tắc Last-Writer-Wins (`updated_at`).

---

## Kiến trúc luồng tải PDF siêu tốc

<p align="center">
  <img src="./docs/assets/pdf-architecture.jpg" alt="Kiến trúc streaming PDF Range 206 của E-Sách" width="100%" />
</p>

---

## Phân hệ Sách EPUB

### Thư viện & Phân loại nhiều cấp
- Thêm file `.epub` lẻ, chọn cả thư mục hoặc **kéo thả** trực tiếp vào cửa sổ; nhận diện sách bằng **SHA-256** chống trùng lặp.
- **Cây danh mục nhiều cấp** không giới hạn độ sâu; một cuốn sách có thể thuộc nhiều danh mục cùng lúc.
- Mục **Tiếp tục đọc**, chế độ xem lưới/danh sách, tìm kiếm, sắp xếp, lọc theo trạng thái (`Chưa đọc` / `Đang đọc` / `Đã đọc`) và menu chuột phải.

### Trình đọc EPUB thân thiện
- Render chuẩn bằng **`foliate-js`** hỗ trợ cả **Phân trang (1 trang / chia 2 trang)** và **Cuộn liên tục**, kèm **menu chuột phải** riêng (ẩn menu Reload/Inspect mặc định của WebKit).
- Mục lục (TOC) dạng cây, thanh kéo tiến độ mượt, hiển thị thời gian đọc ước tính còn lại, lịch sử nhảy trang (`Alt+←` / `Alt+→`).
- Tuỳ chỉnh font chữ (Serif / Sans / Mono / Hệ thống), cỡ chữ (`Ctrl + lăn chuột`), giãn dòng, căn lề, nền trang sách độc lập (**Sáng / Sepia / Tối**).
- **Image Lightbox**: bấm vào hình/sơ đồ/SVG để phóng to nổi ở giữa màn hình (zoom tới 400%, kéo di chuyển, tải ảnh) mà không làm nhảy trang.
- **Highlight nhiều màu & Ghi chú Markdown**: 6 màu tuỳ chỉnh nhãn, 3 kiểu đánh dấu neo bằng **EPUB CFI**, gắn Tag xuyên sách, xuất ra **Markdown / HTML / JSON**, sao lưu/khôi phục `.zip` (LWW).

---

## Tải về & Cài đặt

Tải bộ cài đặt mới nhất tại trang **[GitHub Releases](https://github.com/viet15t12/e-sach/releases/latest)**:

| Nền tảng | Định dạng | Ghi chú |
|---|---|---|
| **Linux (Fedora / RHEL / openSUSE)** | `.rpm` | `sudo dnf install ./E-Sach-*.rpm` |
| **Linux (Ubuntu / Debian)** | `.deb` | `sudo apt install ./E-Sach_*.deb` |
| **Windows (10 / 11)** | `.exe` (NSIS) | Chạy trực tiếp trình cài đặt |

---

## Phím tắt

| Phím / Thao tác | EPUB | PDF |
|---|---|---|
| `←` / `→`, `PageUp` / `PageDown`, `Space` | Lật trang trước / sau | Lật trang (chế độ trang đơn) |
| `Ctrl + Lăn chuột` hoặc `Ctrl +` / `Ctrl -` / `Ctrl 0` | Tăng / giảm cỡ chữ | Phóng to / thu nhỏ (`25%–400%`) / `100%` |
| `Ctrl + F` | Tìm kiếm toàn văn | Tìm kiếm toàn văn (chạy nền) |
| `Alt + ←` / `Alt + →` | Lịch sử nhảy trang | Lịch sử nhảy trang |
| `Ctrl + Tab` / `Ctrl + W` | — | Chuyển tab PDF / Đóng tab hiện tại |
| `Ctrl + Z` / `Ctrl + Y` | — | Hoàn tác / Làm lại chú thích PDF |
| `T` / `N` / `B` / `H` / `F` | Mục lục / Ghi chú / Bookmark / Highlight / Tập trung | — |
| `Chuột phải` | Menu nhanh (Sao chép, Highlight, Bookmark, Mục lục…) | Menu nhanh (Xoá/sửa chú thích, Thêm ghi chú, Text Box, Bookmark, Fit…) |

---

## Công nghệ sử dụng

| Thành phần | Công nghệ |
|---|---|
| Shell desktop | **Tauri 2** (Rust) + Custom URI Protocol `esach-pdf://` (`Range 206`) |
| Frontend | **React 19 + TypeScript + Vite** |
| Giao diện | **Tailwind CSS v4 + Radix UI + `lucide-react`** |
| State | **Zustand** (`useAppStore` cho EPUB, `usePdfStore` cho PDF) |
| Render EPUB | **`foliate-js`** (`<foliate-view>`, `Overlayer`, EPUB CFI) |
| Render & Edit PDF | **`pdfjs-dist`** (Web Worker + Virtualization + LRU Pool), **`lopdf`** (Rust), **`pdf-lib` + `@pdf-lib/fontkit`** (lazy-load) |
| CSDL cục bộ | **SQLite** (`rusqlite` bundled + migrations tách biệt EPUB & `pdf_*`) |
| Đóng gói CI/CD | **GitHub Actions** (`.deb`, `.rpm`, `.exe`) |

---

## Phát triển cục bộ

### Yêu cầu môi trường
- **Node.js** `>= 20` và **npm**
- **Rust** toolchain (`rustc`, `cargo`)
- Trên Linux cần thư viện hệ thống cho Tauri 2 (`webkit2gtk-4.1`, `gtk3`, `librsvg`, `libappindicator`).

### Chạy & Kiểm thử
```bash
# Cài đặt thư viện frontend
npm install

# Chạy chế độ phát triển (Tauri + Vite HMR)
npm run tauri dev

# Kiểm tra TypeScript & build frontend
npm run typecheck && npm run build

# Chạy toàn bộ unit test backend Rust (EPUB + PDF + Range 206 + lopdf + Backup LWW)
cargo test --manifest-path src-tauri/Cargo.toml

# Build gói cài đặt production
npm run tauri build
```

---

## Lộ trình

### Phân hệ EPUB
- [x] **M0–M5**: Thư viện, danh mục nhiều cấp, trình đọc `foliate-js`, Highlight & Ghi chú Markdown, Tìm kiếm toàn văn, Image Lightbox, Sao lưu `.zip` LWW (**v1.0**)

### Phân hệ PDF độc lập
- [x] **P0**: Migration `003_pdf_module.sql`, Custom Protocol `esach-pdf://` (HTTP Range 206), `metadata.rs`, `vault.rs`
- [x] **P1**: Cây thư mục ảo kiểu File Explorer, kéo thả OS & nội bộ, chống trùng SHA-256, chế độ Kho/Liên kết, tìm kiếm & lọc
- [x] **P2**: Trình đọc `pdfjs-dist` (Web Worker + Virtualization + LRU Canvas Pool), mở nhiều tab song song giữ vị trí neo, Outline, `Ctrl+F`, 3 chế độ màu
- [x] **P3**: Chú thích không phá huỷ (Highlight/Gạch chân/Gạch ngang, Ghi chú dính, Text Box, Vẽ tay RDP, Hình khối, Chữ ký/Ảnh), Tẩy nét, Undo/Redo (`Ctrl+Z`/`Ctrl+Y`), Bookmark & Panel Ghi chú
- [x] **P4**: Quản lý trang (`lopdf`: xoay, xoá, sắp xếp, chèn trang trắng, tách), Ghép PDF đa định dạng (theo file & theo trang), Xuất PDF kèm chú thích (`pdf-lib` + font tiếng Việt) & Sao lưu JSON độc lập (**v1.1.0**)

### Kế hoạch tiếp theo
- [ ] **M6+**: Đồng bộ đám mây (Google Drive `appDataFolder`), OCR cho PDF scan
