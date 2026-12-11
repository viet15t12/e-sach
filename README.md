<div align="center">
  <img src="./logo.svg" alt="E-Sách Logo" width="112" height="112" />
  <h1>E-Sách</h1>
  <p><strong>Ứng dụng đọc và học từ sách EPUB trên máy tính — nhẹ, nhanh, offline-first.</strong></p>
  <p>
    <a href="https://github.com/viet15t12/e-sach/releases/latest">
      <img src="https://img.shields.io/github/v/release/viet15t12/e-sach?style=flat-square&color=f97316" alt="Latest Release" />
    </a>
    <a href="https://github.com/viet15t12/e-sach/actions/workflows/release.yml">
      <img src="https://img.shields.io/github/actions/workflow/status/viet15t12/e-sach/release.yml?style=flat-square&label=build" alt="Release Build" />
    </a>
    <img src="https://img.shields.io/badge/Tauri-2.0-24C8D8?style=flat-square&logo=tauri&logoColor=white" alt="Tauri 2" />
    <img src="https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black" alt="React 19" />
    <img src="https://img.shields.io/badge/SQLite-Offline--first-003B57?style=flat-square&logo=sqlite&logoColor=white" alt="SQLite" />
  </p>
</div>

---

## Giới thiệu

**E-Sách** là phần mềm desktop chuyên dụng cho việc **đọc và ghi chép học tập từ file EPUB** (tài liệu kỹ thuật, sách chuyên ngành, sách học tập), được xây dựng bằng **Tauri 2 (Rust)**, **React + TypeScript** và **`foliate-js`**.

Toàn bộ thư viện, highlight, ghi chú và tiến độ đọc đều lưu cục bộ bằng **SQLite**, hoạt động hoàn toàn offline và không thu thập dữ liệu người dùng.

---

## Tính năng nổi bật

### Thư viện & Phân loại nhiều cấp
- Thêm file `.epub` lẻ, chọn cả thư mục hoặc **kéo thả** trực tiếp vào cửa sổ.
- Tự động đọc metadata (tiêu đề, tác giả, ngôn ngữ), trích ảnh bìa và nhận diện sách bằng **SHA-256** để chống trùng lặp.
- **Cây danh mục nhiều cấp** không giới hạn độ sâu; một cuốn sách có thể thuộc nhiều danh mục cùng lúc.
- Mục **Tiếp tục đọc**, chế độ xem lưới/danh sách, tìm kiếm, sắp xếp, lọc theo trạng thái (`Chưa đọc` / `Đang đọc` / `Đã đọc`) và menu chuột phải.

### Trình đọc EPUB thân thiện
- Render chuẩn bằng **`foliate-js`** hỗ trợ cả **Phân trang (1 trang / chia 2 trang)** và **Cuộn liên tục**.
- Mục lục (TOC) dạng cây, thanh kéo tiến độ mượt, hiển thị vị trí & thời gian đọc ước tính còn lại, lịch sử nhảy trang (`Alt+←` / `Alt+→`).
- Tuỳ chỉnh font chữ (Serif / Sans / Mono / Hệ thống), cỡ chữ (`Ctrl + lăn chuột` hoặc `+`/`-`), giãn dòng, căn lề, độ rộng vùng đọc đến toàn màn hình (`100%`).
- **Tách riêng giao diện ứng dụng và trang sách**: hỗ trợ Sáng / Tối / Theo hệ thống cho khung ứng dụng, độc lập với nền trang sách (Sáng / Sepia / Tối).
- **Image Lightbox**: bấm vào hình/sơ đồ/SVG trong sách để phóng to nổi ở giữa màn hình (hiệu ứng FLIP, zoom tới 400%, kéo di chuyển, tải ảnh, chuyển hình trong chương) mà không làm nhảy trang hay reflow chữ.
- **Tìm kiếm toàn văn (full-text)** trong sách (`Ctrl+F` hoặc `/`) với tuỳ chọn phân biệt hoa/thường và khớp nguyên từ.
- Lật trang nhanh bằng phím mũi tên, **lăn chuột**, hoặc **2 nút hông chuột (Back / Forward)**.

### Highlight nhiều màu & Ghi chú Markdown
- **6 màu highlight mặc định** có thể tự đặt nhãn ý nghĩa (vd: *Quan trọng*, *Ví dụ*, *Chưa hiểu*...), 3 kiểu đánh dấu (nền tô màu, gạch chân, gạch lượn sóng), neo bền vững bằng **EPUB CFI**.
- **Ghi chú đa dạng**: ghi chú gắn vào highlight, bookmark vị trí, ghi chú theo chương và ghi chú tự do cho cả cuốn sách.
- Soạn thảo **Markdown** có xem trước trực tiếp, gắn **Tag** xuyên sách.
- Tổng hợp và lọc ghi chú toàn thư viện; **xuất ghi chú** ra **Markdown (`.md`)**, **HTML (`.html`)** hoặc **JSON (`.json`)**.

### Sao lưu & Khôi phục cục bộ
- Xuất toàn bộ dữ liệu học tập (tuỳ chọn đính kèm file `.epub`) thành một file **`.zip`**.
- Nhập sao lưu trên máy khác: tự khớp sách bằng hash SHA-256 và gộp thông minh từng bản ghi theo thời gian cập nhật mới hơn (`updated_at`, Last-Writer-Wins).

---

## Tải về & Cài đặt

Tải bộ cài đặt mới nhất tại trang **[GitHub Releases](https://github.com/viet15t12/e-sach/releases/latest)**:

| Nền tảng | Định dạng | Ghi chú |
|---|---|---|
| **Linux (Fedora / RHEL / openSUSE)** | `.rpm` | `sudo dnf install ./E-Sach-*.rpm` |
| **Linux (Ubuntu / Debian)** | `.deb` | `sudo apt install ./E-Sach_*.deb` |
| **Windows (10 / 11)** | `.exe` (NSIS) | Chạy trực tiếp trình cài đặt |

---

## Phím tắt trong trình đọc

| Phím / Thao tác | Chức năng |
|---|---|
| `←` / `→`, `PageUp` / `PageDown`, `Space` | Lật trang trước / sau |
| `Lăn chuột` hoặc `Nút hông chuột (Back/Forward)` | Lật trang trước / sau (chế độ phân trang) |
| `Ctrl + Lăn chuột` hoặc `+` / `-` | Tăng / giảm cỡ chữ |
| `Ctrl + F` hoặc `/` | Tìm kiếm toàn văn trong sách |
| `T` | Bật / tắt Mục lục (TOC) |
| `N` | Bật / tắt panel Highlight & Ghi chú |
| `B` | Đánh dấu / bỏ Bookmark vị trí hiện tại |
| `H` | Tạo highlight nhanh đoạn đang bôi đen |
| `F` | Bật / tắt chế độ tập trung |
| `Alt + ←` / `Alt + →` | Quay lại / tiến tới lịch sử nhảy trang |
| `?` | Mở bảng tra cứu phím tắt |
| `Esc` | Đóng hộp thoại / thoát chế độ tập trung |

---

## Kiến trúc & Công nghệ

| Thành phần | Công nghệ |
|---|---|
| Shell desktop | **Tauri 2** (Rust) |
| Frontend | **React 19 + TypeScript + Vite** |
| Giao diện | **Tailwind CSS v4 + Radix UI + `lucide-react`** |
| State | **Zustand** |
| Render EPUB | **`foliate-js`** (`<foliate-view>`, `Overlayer`, EPUB CFI) |
| CSDL cục bộ | **SQLite** (`rusqlite` bundled + migrations) |
| Đóng gói CI/CD | **GitHub Actions** (`.deb`, `.rpm`, `.exe`) |

---

## Phát triển cục bộ

### Yêu cầu môi trường
- **Node.js** `>= 20` và **npm**
- **Rust** toolchain (`rustc`, `cargo`)
- Trên Linux cần thêm thư viện hệ thống cho Tauri 2 (`webkit2gtk-4.1`, `gtk3`, `librsvg`, `libappindicator`).

### Chạy ứng dụng
```bash
# Cài đặt thư viện frontend
npm install

# Chạy chế độ phát triển (Tauri + Vite HMR)
npm run tauri dev
```

### Kiểm thử & Build
```bash
# Kiểm tra TypeScript & build frontend
npm run build

# Chạy unit test backend Rust (SQLite, EPUB parser, backup LWW)
cargo test --manifest-path src-tauri/Cargo.toml

# Build gói cài đặt production
npm run tauri build
```

---

## Lộ trình

- [x] **M0**: Khởi tạo Tauri 2 + React/Vite, SQLite + migrations, lớp `api.ts`
- [x] **M1**: Thư viện + trình đọc EPUB bằng `foliate-js`, TOC, theme/font, lưu vị trí CFI
- [x] **M2**: Highlight nhiều màu, nhãn ý nghĩa tuỳ chỉnh, panel highlight
- [x] **M3**: Ghi chú Markdown, bookmark, tag, xuất Markdown / HTML / JSON
- [x] **M4**: Tìm kiếm toàn văn trong sách, phím tắt, chia 2 trang, Image Lightbox, danh mục nhiều cấp
- [x] **M5**: Sao lưu / khôi phục `.zip` (LWW), đóng gói tự động `.rpm` / `.deb` / `.exe` qua GitHub Actions (**v1.0**)
- [ ] **M6+**: Đăng nhập Google OAuth & đồng bộ Google Drive (`appDataFolder`)

