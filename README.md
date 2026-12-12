<div align="center">
  <img src="./logo.svg" alt="E-Sách Logo" width="104" height="104" />
  <h1>E-Sách</h1>
  <p>
    <strong>Ứng dụng đọc, quản lý &amp; ghi chép học tập đa nền tảng cho cả sách EPUB và tài liệu PDF</strong>
    <br />
    Nhẹ · Nhanh · 100% Offline-first · Kiến trúc tách biệt EPUB &amp; PDF
  </p>

  <p>
    <a href="https://github.com/viet15t12/e-sach/releases/latest">
      <img src="https://img.shields.io/github/v/release/viet15t12/e-sach?style=flat-square&color=f97316" alt="Latest Release" />
    </a>
    <a href="https://github.com/viet15t12/e-sach/actions/workflows/release.yml">
      <img src="https://img.shields.io/github/actions/workflow/status/viet15t12/e-sach/release.yml?style=flat-square&label=build" alt="Release Build" />
    </a>
    <img src="https://img.shields.io/badge/Tauri-2.0-24C8D8?style=flat-square&logo=tauri&logoColor=white" alt="Tauri 2" />
    <img src="https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black" alt="React 19" />
    <img src="https://img.shields.io/badge/PDF-Range_206_%2B_lopdf-DC2626?style=flat-square" alt="PDF Engine" />
    <img src="https://img.shields.io/badge/SQLite-Offline--first-003B57?style=flat-square&logo=sqlite&logoColor=white" alt="SQLite" />
  </p>

  <p>
    <a href="#tong-quan">Tổng quan</a> ·
    <a href="#phan-he-sach-epub">Phân hệ EPUB</a> ·
    <a href="#phan-he-tai-lieu-pdf">Phân hệ PDF</a> ·
    <a href="#kien-truc-he-thong">Kiến trúc</a> ·
    <a href="#tai-ve--cai-dat">Tải về</a> ·
    <a href="#phim-tat">Phím tắt</a> ·
    <a href="#phat-trien-cuc-bo">Phát triển</a>
  </p>

  <br />
  <img src="./docs/assets/hero-banner.jpg" alt="Tổng quan ứng dụng E-Sách EPUB & PDF" width="100%" />
</div>

---

<a id="tong-quan"></a>
## Tổng quan

**E-Sách** là ứng dụng desktop mã nguồn mở (Linux / Windows / macOS) được thiết kế chuyên biệt cho sinh viên, kỹ sư và người tự học thường xuyên làm việc với **sách kỹ thuật EPUB** và **tài liệu, giáo trình, bản vẽ PDF dung lượng lớn (50–300 MB)**.

Thay vì ép chung EPUB và PDF vào một khuôn mẫu, **E-Sách** tách biệt hoàn toàn hai phân hệ ngay từ lớp cơ sở dữ liệu, giao thức truyền tải file đến giao diện làm việc — giúp mỗi định dạng đạt hiệu năng và trải nghiệm đọc tối ưu nhất:

| Tiêu chí | Phân hệ Sách EPUB | Phân hệ Tài liệu PDF (v1.1.0) |
|---|---|---|
| **Tổ chức thư viện** | Cây danh mục nhiều cấp (1 sách thuộc nhiều danh mục) | Cây thư mục ảo kiểu File Explorer + kéo thả 2 chiều |
| **Động cơ hiển thị** | `foliate-js` (EPUB CFI, phân trang 1–2 cột, cuộn liên tục) | `pdfjs-dist` (Web Worker + Virtualization + LRU Canvas Pool) |
| **Truyền tải file** | IPC đọc file gọn nhẹ | Custom Protocol `esach-pdf://` hỗ trợ **HTTP Range (`206`)** |
| **Đọc song song** | Đọc tập trung + Image Lightbox phóng to sơ đồ | **Mở nhiều tab PDF song song** giữ nguyên vị trí neo cuộn |
| **Ghi chép & Đánh dấu** | 6 màu highlight, 3 kiểu, ghi chú Markdown, Tag, xuất `.md/.html/.json` | Chú thích không phá huỷ (Highlight, Gạch, Note, Text Box, Vẽ tay, Hình khối, Chữ ký), Tẩy nét, Undo/Redo |
| **Chỉnh sửa & Sao lưu** | Sao lưu `.zip` (LWW) | Quản lý trang (`lopdf`), Ghép PDF đa định dạng (`PDF/PNG/JPG/WebP/TXT/MD`), Flatten Export tiếng Việt, Sao lưu `.json` (LWW) |

> **Quyền riêng tư & Offline-first:** 100% dữ liệu lưu cục bộ trên máy bằng SQLite, không yêu cầu tài khoản, không kết nối mạng, không thu thập telemetry.

---

<a id="phan-he-sach-epub"></a>
## Phân hệ Sách EPUB

### Thư viện thông minh & Không gian Ghi chú Markdown

<p align="center">
  <img src="./docs/assets/epub-library-showcase.jpg" alt="Thư viện EPUB và Không gian Ghi chú Markdown" width="100%" />
</p>

- **Nhập sách linh hoạt**: chọn file `.epub` lẻ, chọn cả thư mục hoặc **kéo thả** trực tiếp vào cửa sổ; tự động trích metadata, ảnh bìa và chống trùng lặp bằng **SHA-256**.
- **Phân loại đa cấp**: tạo cây danh mục không giới hạn độ sâu; gán một cuốn sách vào nhiều danh mục cùng lúc; lọc theo trạng thái (`Chưa đọc` / `Đang đọc` / `Đã đọc`) và mục *Tiếp tục đọc*.
- **Ghi chú xuyên sách**: tổng hợp toàn bộ highlight, bookmark và ghi chú Markdown theo Tag hoặc theo sách; xuất nhanh ra **Markdown (`.md`)**, **HTML (`.html`)** hoặc **JSON (`.json`)**.
- **Sao lưu & Khôi phục `.zip`**: xuất gói sao lưu (tuỳ chọn kèm file `.epub`) và gộp thông minh trên máy khác theo `updated_at` (Last-Writer-Wins).

### Trình đọc EPUB tối ưu cho sách kỹ thuật

<p align="center">
  <img src="./docs/assets/epub-reader-showcase.jpg" alt="Trình đọc EPUB 2 cột, Highlight nhiều màu và Image Lightbox" width="100%" />
</p>

- **Hiển thị chuẩn xác bằng `foliate-js`**: hỗ trợ **1 trang**, **2 trang song song** và **cuộn liên tục**; tuỳ chỉnh font (Serif / Sans / Mono / Hệ thống), cỡ chữ, giãn dòng, căn lề và độ rộng vùng đọc tới `100%`.
- **Tách riêng giao diện app và trang sách**: khung ứng dụng Sáng / Tối / Theo hệ thống độc lập với nền trang đọc (**Sáng / Sepia / Tối**).
- **Highlight 6 màu tuỳ chỉnh nhãn**: 3 kiểu đánh dấu (nền màu, gạch chân, gạch lượn sóng), neo bền vững bằng **EPUB CFI**.
- **Image Lightbox**: bấm vào hình minh hoạ, sơ đồ hoặc SVG trong sách để phóng to nổi ở giữa màn hình (zoom tới `400%`, kéo di chuyển, tải ảnh, chuyển nhanh các hình trong chương) mà không làm nhảy trang.
- **Điều hướng mượt**: tìm kiếm toàn văn (`Ctrl+F`), lịch sử nhảy trang (`Alt+←`/`Alt+→`), lật trang bằng lăn chuột hoặc **2 nút hông chuột (Back/Forward)**, kèm **menu chuột phải** riêng.

---

<a id="phan-he-tai-lieu-pdf"></a>
## Phân hệ Tài liệu PDF

<p align="center">
  <img src="./docs/assets/pdf-features-showcase.jpg" alt="Ba trụ cột của phân hệ PDF: Thư mục ảo, Chú thích & Chỉnh sửa trang" width="100%" />
</p>

### 1. Cây thư mục ảo kiểu File Explorer
- Tổ chức tài liệu theo **cây thư mục ảo đa cấp** (tạo, lồng, đổi tên, xoá, kéo thả file & thư mục con, breadcrumb điều hướng, menu chuột phải đầy đủ) cùng 4 mục đặc biệt: *Tất cả tài liệu*, *Mở gần đây*, *Yêu thích*, *Chưa phân loại*.
- **Kéo thả trực tiếp từ hệ điều hành** cả file `.pdf` lẻ lẫn thư mục nhiều cấp (quét đệ quy), chống trùng lặp bằng **SHA-256**.
- **2 chế độ lưu trữ**: **Kho nội bộ (`vault`, mặc định)** an toàn không gãy link, hoặc **Tham chiếu (`link`)** tiết kiệm dung lượng kèm cảnh báo & nút **Định vị lại file** nếu file gốc bị di chuyển.
- Hiển thị chế độ **Lưới** (biểu tượng SVG nhẹ, mở tức thì) và **Danh sách**, lọc & sắp xếp tức thì.

### 2. Trình đọc tốc độ cao & Mở nhiều tab song song
- **Mở nhiều file PDF song song theo tab**: chuyển đổi tức thì giữa *Thư viện PDF* và nhiều tài liệu đang mở (`Ctrl+Tab`, `Ctrl+W`, chuột giữa để đóng) mà vẫn **giữ chính xác vị trí neo cuộn, zoom và góc xoay**.
- **Hiển thị linh hoạt**: Cuộn liên tục 1 trang, 2 trang song song, Từng trang đơn; Zoom `25%–400%` (`Ctrl + lăn chuột`), *Vừa ngang*, *Vừa khung trang*, xoay góc nhìn tạm thời `90°`, mở được PDF đặt mật khẩu chuẩn.
- **Sidebar & Tìm kiếm**: Mục lục (Outline/TOC) dạng cây, Thumbnail trang lazy-load, Panel Ghi chú lọc theo loại & màu, tìm kiếm toàn văn `Ctrl+F` chạy nền không đơ UI và 3 chế độ màu bảo vệ mắt (**Sáng / Sepia / Tối**).

### 3. Chú thích không phá huỷ, Tẩy nét & Undo/Redo
- Lưu toàn bộ chú thích trong SQLite theo **toạ độ chuẩn hoá `0..1`** (luôn khớp ở mọi mức zoom, không làm đổi hash file gốc):
  - **Highlight / Gạch chân / Gạch ngang** (6 màu + ghi chú Markdown).
  - **Ghi chú dính (Sticky Note)**, **Text Box** (nền trắng hoặc trong suốt).
  - **Vẽ tay (Freehand Ink)** tối ưu điểm bằng thuật toán **Ramer–Douglas–Peucker**, **Hình khối** (Khung, Mũi tên, Đường thẳng).
  - **Chữ ký tay / Ảnh**: ký trực tiếp trên canvas PNG trong suốt hoặc chọn ảnh PNG/JPG, kéo di chuyển tự do.
- **Tẩy nét thông minh**: bấm hoặc rê chuột để xoá nhanh Highlight, Gạch chân, Gạch ngang, đường vẽ tay và hình khối; hỗ trợ **Hoàn tác / Làm lại (`Ctrl+Z` / `Ctrl+Y`)** tới 50 thao tác gần nhất, **Bookmark trang** và **menu chuột phải** riêng.

### 4. Edit PDF cơ bản, Ghép đa định dạng & Sao lưu độc lập
- **Quản lý & Sửa trang (`lopdf` phía Rust)**: xoay 90°/180°/270°, xoá trang, kéo thả sắp xếp thứ tự, **chèn trang trắng A4**, **tách PDF theo khoảng trang** (`1-5, 8, 12-15`), lưu bản mới hoặc lưu đè an toàn (tự động ánh xạ lại số trang của chú thích & bookmark).
- **Ghép PDF đa định dạng**:
  - **Ghép theo thứ tự file**: hỗ trợ ghép liền mạch **PDF, PNG, JPG/JPEG, WebP, TXT, Markdown (`.md`)** (tự dàn trang A4 chuẩn Unicode tiếng Việt).
  - **Ghép theo từng trang**: bung từng trang từ các file đã chọn để kéo thả sắp xếp, xoay, **xoá trang** và **chèn thêm 1 trang trắng** ở bất kỳ vị trí nào.
- **Xuất PDF kèm chú thích (Flatten Export)**: lazy-load `pdf-lib` + `@pdf-lib/fontkit` với font TrueType hỗ trợ đầy đủ tiếng Việt Unicode nhúng sẵn.
- **Sao lưu / Khôi phục JSON độc lập**: xuất và gộp thư mục ảo, tiến độ, chú thích & bookmark theo `hash` (Last-Writer-Wins).

---

<a id="kien-truc-he-thong"></a>
## Kiến trúc hệ thống

<p align="center">
  <img src="./docs/assets/pdf-architecture.jpg" alt="Kiến trúc streaming PDF Range 206 của E-Sách" width="100%" />
</p>

### Vì sao E-Sách mở PDF 100–300 MB trong tích tắc?
1. **HTTP Range Streaming (`esach-pdf://`)**: Rust dùng `File::seek` chỉ đọc đúng chunk `64 KB` cần thiết (bảng `xref` + trang đang xem) trả về `206 Partial Content` thay vì nạp cả file vào RAM.
2. **Web Worker tách biệt**: `pdf.worker.min.mjs` giải mã PDF hoàn toàn ngoài luồng UI chính.
3. **Viewport Virtualization + LRU Canvas Pool**: chỉ giữ tối đa 9 canvas quanh vùng nhìn thấy và giải phóng `canvas.width = 0` ngay khi cuộn xa.
4. **Lazy-load nặng**: `pdf-lib` + `fontkit` được tách thành chunk riêng, chỉ nạp khi bấm *Xuất PDF* hoặc *Ghép PDF*.
5. **Ghi file nguyên tử (Atomic Write)**: mọi thao tác ghi/sửa/import PDF đều ghi ra `.tmp` rồi `rename` để chống hỏng file khi mất điện.

### Ngăn xếp công nghệ

| Lớp | Công nghệ |
|---|---|
| **Desktop Shell** | Tauri 2 (Rust), Custom URI Protocol `esach-pdf://` |
| **Frontend** | React 19, TypeScript, Vite, Tailwind CSS v4, Radix UI, `lucide-react` |
| **State Management** | Zustand (`useAppStore` độc lập với `usePdfStore`) |
| **EPUB Engine** | `foliate-js` (`<foliate-view>`, `Overlayer`, EPUB CFI) |
| **PDF Engine** | `pdfjs-dist` (Worker + TextLayer), `lopdf` (Rust native), `pdf-lib` + `@pdf-lib/fontkit` |
| **Cơ sở dữ liệu** | SQLite (`rusqlite` bundled, WAL mode, tách biệt bảng EPUB & `pdf_*`) |
| **CI/CD** | GitHub Actions đóng gói tự động `.rpm`, `.deb`, `.exe` |

---

<a id="tai-ve--cai-dat"></a>
## Tải về & Cài đặt

Tải bản phát hành mới nhất tại **[GitHub Releases](https://github.com/viet15t12/e-sach/releases/latest)**:

| Nền tảng | Định dạng | Lệnh / Hướng dẫn cài đặt |
|---|---|---|
| **Linux (Fedora / RHEL / openSUSE)** | `.rpm` | `sudo dnf install ./E-Sach-*.rpm` |
| **Linux (Ubuntu / Debian)** | `.deb` | `sudo apt install ./E-Sach_*.deb` |
| **Windows (10 / 11)** | `.exe` (NSIS) | Chạy trực tiếp file cài đặt |

---

<a id="phim-tat"></a>
## Phím tắt

| Phím / Thao tác | Phân hệ EPUB | Phân hệ PDF |
|---|---|---|
| `←` / `→`, `PageUp` / `PageDown`, `Space` | Lật trang trước / sau | Lật trang (chế độ trang đơn) |
| `Ctrl + Lăn chuột` hoặc `Ctrl +` / `-` / `0` | Tăng / giảm cỡ chữ | Zoom `25%–400%` / đặt lại `100%` |
| `Ctrl + F` | Tìm kiếm toàn văn trong sách | Tìm kiếm toàn văn chạy nền |
| `Alt + ←` / `Alt + →` | Lịch sử nhảy trang | Lịch sử nhảy trang |
| `Ctrl + Tab` / `Ctrl + W` | — | Chuyển tab PDF / Đóng tab hiện tại |
| `Ctrl + Z` / `Ctrl + Y` | — | Hoàn tác / Làm lại chú thích PDF |
| `T` / `N` / `B` / `H` / `F` | Mục lục / Ghi chú / Bookmark / Highlight / Tập trung | — |
| `Chuột phải` | Menu nhanh EPUB (Sao chép, Highlight, Bookmark, Mục lục…) | Menu nhanh PDF (Xoá/sửa chú thích, Thêm ghi chú, Text Box, Bookmark, Fit…) |

---

<a id="phat-trien-cuc-bo"></a>
## Phát triển cục bộ

### Yêu cầu môi trường
- **Node.js** `>= 20` và **npm**
- **Rust** toolchain (`rustc`, `cargo`)
- **Linux**: cài thêm thư viện hệ thống cho Tauri 2 (`webkit2gtk-4.1`, `gtk3`, `librsvg`, `libappindicator`).

### Chạy, kiểm thử & đóng gói
```bash
# 1. Cài đặt dependencies frontend
npm install

# 2. Chạy chế độ phát triển (Tauri + Vite HMR)
npm run tauri dev

# 3. Kiểm tra TypeScript & build production frontend
npm run typecheck && npm run build

# 4. Chạy toàn bộ 33 unit test Rust (EPUB, SQLite, Range 206, lopdf, Backup LWW)
cargo test --manifest-path src-tauri/Cargo.toml

# 5. Đóng gói bản phát hành desktop
npm run tauri build
```

---

## Lộ trình phát triển

- [x] **v1.0 — Phân hệ EPUB**: Thư viện, cây danh mục nhiều cấp, trình đọc `foliate-js`, Highlight 6 màu & Ghi chú Markdown, Tìm kiếm toàn văn, Image Lightbox, Sao lưu `.zip` LWW.
- [x] **v1.1 — Phân hệ PDF độc lập (P0 → P4)**:
  - `esach-pdf://` Range 206 streaming, cây thư mục ảo File Explorer, kéo thả OS & nội bộ, chế độ Kho/Liên kết.
  - Trình đọc `pdfjs-dist` đa tab giữ vị trí neo, Outline, `Ctrl+F`, 3 chế độ bảo vệ mắt.
  - Chú thích không phá huỷ, Tẩy nét, Undo/Redo (`Ctrl+Z`/`Ctrl+Y`), Bookmark, Menu chuột phải đồng bộ EPUB & PDF.
  - Quản lý trang (`lopdf`), Ghép PDF đa định dạng (theo file & theo trang + chèn trang trắng), Flatten Export tiếng Việt & Sao lưu JSON độc lập.
- [ ] **v1.2+**: Đồng bộ đám mây (Google Drive `appDataFolder`), OCR cho tài liệu PDF scan.
