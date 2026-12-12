// Thanh công cụ trình đọc PDF (P2): điều hướng trang, lịch sử Alt+←/→,
// chế độ xem (cuộn 1 trang / 2 trang / trang đơn), zoom 25–400% + vừa ngang/trang,
// xoay góc nhìn tạm thời, chế độ màu bảo vệ mắt và bật tìm kiếm Ctrl+F.

import { useEffect, useState } from "react";
import {
  ArrowLeft,
  Bookmark,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Download,
  FileText,
  Highlighter,
  History,
  LayoutGrid,
  Maximize2,
  Minimize2,
  Moon,
  MoveHorizontal,
  PanelLeft,
  RotateCw,
  ScrollText,
  Search,
  Sun,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { type PdfColorMode } from "@/features/pdf/engine/pdfEngine";
import { type PdfViewMode } from "@/lib/pdfApi";

interface PdfToolbarProps {
  title: string;
  currentPage: number;
  numPages: number;
  zoom: number;
  viewMode: PdfViewMode;
  colorMode: PdfColorMode;
  sidebarOpen: boolean;
  searchOpen: boolean;
  annotateBarOpen: boolean;
  isPageBookmarked: boolean;
  canGoBack: boolean;
  canGoForward: boolean;
  onClose: () => void;
  onToggleSidebar: () => void;
  onToggleSearch: () => void;
  onToggleAnnotateBar: () => void;
  onToggleBookmark: () => void;
  onOpenOrganizer: () => void;
  onExportFlattened: () => void;
  exporting?: boolean;
  onGoBack: () => void;
  onGoForward: () => void;
  onGoToPage: (page: number) => void;
  onZoomChange: (zoom: number) => void;
  onFitWidth: () => void;
  onFitPage: () => void;
  onViewModeChange: (mode: PdfViewMode) => void;
  onRotate: () => void;
  onColorModeChange: (mode: PdfColorMode) => void;
}

export function PdfToolbar({
  title,
  currentPage,
  numPages,
  zoom,
  viewMode,
  colorMode,
  sidebarOpen,
  searchOpen,
  annotateBarOpen,
  isPageBookmarked,
  canGoBack,
  canGoForward,
  onClose,
  onToggleSidebar,
  onToggleSearch,
  onToggleAnnotateBar,
  onToggleBookmark,
  onOpenOrganizer,
  onExportFlattened,
  exporting = false,
  onGoBack,
  onGoForward,
  onGoToPage,
  onZoomChange,
  onFitWidth,
  onFitPage,
  onViewModeChange,
  onRotate,
  onColorModeChange,
}: PdfToolbarProps) {
  const [pageInput, setPageInput] = useState(String(currentPage));

  useEffect(() => {
    setPageInput(String(currentPage));
  }, [currentPage]);

  function commitPageInput(e: React.FormEvent) {
    e.preventDefault();
    const parsed = parseInt(pageInput, 10);
    if (!Number.isNaN(parsed) && parsed >= 1 && parsed <= numPages) {
      onGoToPage(parsed);
    } else {
      setPageInput(String(currentPage));
    }
  }

  const nextColorMode = (): PdfColorMode => {
    const order: PdfColorMode[] = ["light", "sepia", "dark"];
    return order[(order.indexOf(colorMode) + 1) % order.length];
  };

  return (
    <header className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-border bg-card px-3 text-sm">
      {/* Trái: Quay lại + Sidebar + Tiêu đề */}
      <div className="flex min-w-0 items-center gap-1.5">
        <Button variant="ghost" size="sm" onClick={onClose} title="Quay lại thư viện PDF">
          <ArrowLeft className="h-4 w-4" />
          <span className="hidden sm:inline">Thư viện</span>
        </Button>

        <Button
          variant={sidebarOpen ? "secondary" : "ghost"}
          size="icon"
          className="h-8 w-8"
          onClick={onToggleSidebar}
          title="Mục lục & Thumbnail trang"
        >
          <PanelLeft className="h-4 w-4" />
        </Button>

        <div className="mx-1 h-4 w-px bg-border" />

        <span className="max-w-44 truncate font-medium text-foreground md:max-w-64" title={title}>
          {title}
        </span>
      </div>

      {/* Giữa: Lịch sử + Điều hướng trang + Zoom */}
      <div className="flex items-center gap-1">
        {/* Lịch sử nhảy trang Alt+← / Alt+→ */}
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          disabled={!canGoBack}
          onClick={onGoBack}
          title="Quay lại vị trí trước (Alt+←)"
        >
          <History className="h-4 w-4 -scale-x-100" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          disabled={!canGoForward}
          onClick={onGoForward}
          title="Tiến tới vị trí sau (Alt+→)"
        >
          <History className="h-4 w-4" />
        </Button>

        <div className="mx-1 h-4 w-px bg-border" />

        {/* Điều hướng trang */}
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          disabled={currentPage <= 1}
          onClick={() => onGoToPage(Math.max(1, currentPage - (viewMode === "double" ? 2 : 1)))}
          title="Trang trước"
        >
          <ChevronLeft className="h-4 w-4" />
        </Button>

        <form onSubmit={commitPageInput} className="flex items-center gap-1 text-xs">
          <input
            type="text"
            inputMode="numeric"
            value={pageInput}
            onChange={(e) => setPageInput(e.target.value)}
            onBlur={() => setPageInput(String(currentPage))}
            aria-label="Số trang hiện tại"
            className="w-11 rounded border border-input bg-background px-1.5 py-1 text-center text-xs outline-none focus:ring-1 focus:ring-ring"
          />
          <span className="text-muted-foreground">/ {numPages || "—"}</span>
        </form>

        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          disabled={currentPage >= numPages}
          onClick={() =>
            onGoToPage(Math.min(numPages, currentPage + (viewMode === "double" ? 2 : 1)))
          }
          title="Trang sau"
        >
          <ChevronRight className="h-4 w-4" />
        </Button>

        <div className="mx-1 h-4 w-px bg-border" />

        {/* Zoom 25% – 400% */}
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          disabled={zoom <= 0.25}
          onClick={() => onZoomChange(Math.max(0.25, Math.round((zoom - 0.15) * 100) / 100))}
          title="Thu nhỏ (Ctrl -)"
        >
          <ZoomOut className="h-4 w-4" />
        </Button>
        <button
          type="button"
          onClick={() => onZoomChange(1.0)}
          title="Đặt lại 100% (Ctrl 0)"
          className="min-w-12 rounded px-1.5 py-1 text-center text-xs font-medium hover:bg-accent"
        >
          {Math.round(zoom * 100)}%
        </button>
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          disabled={zoom >= 4.0}
          onClick={() => onZoomChange(Math.min(4.0, Math.round((zoom + 0.15) * 100) / 100))}
          title="Phóng to (Ctrl +)"
        >
          <ZoomIn className="h-4 w-4" />
        </Button>

        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          onClick={onFitWidth}
          title="Vừa chiều ngang (Fit Width)"
        >
          <MoveHorizontal className="h-4 w-4" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          onClick={onFitPage}
          title="Vừa khung trang (Fit Page)"
        >
          {zoom > 1 ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
        </Button>
      </div>

      {/* Phải: Chế độ xem + Xoay + Chế độ màu + Tìm kiếm */}
      <div className="flex items-center gap-1">
        <div className="flex items-center rounded-md border border-input bg-muted/40 p-0.5">
          <button
            type="button"
            onClick={() => onViewModeChange("continuous")}
            title="Cuộn liên tục (1 trang)"
            className={`rounded p-1.5 transition-colors ${
              viewMode === "continuous"
                ? "bg-background text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <ScrollText className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onViewModeChange("double")}
            title="2 trang song song"
            className={`rounded p-1.5 transition-colors ${
              viewMode === "double"
                ? "bg-background text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Columns2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onViewModeChange("single")}
            title="Từng trang đơn"
            className={`rounded p-1.5 transition-colors ${
              viewMode === "single"
                ? "bg-background text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <FileText className="h-3.5 w-3.5" />
          </button>
        </div>

        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          onClick={onRotate}
          title="Xoay góc nhìn 90° (tạm thời)"
        >
          <RotateCw className="h-4 w-4" />
        </Button>

        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          onClick={() => onColorModeChange(nextColorMode())}
          title={`Màu trang: ${
            colorMode === "light" ? "Gốc (Sáng)" : colorMode === "sepia" ? "Giấy ấm (Sepia)" : "Tối (Dark)"
          }`}
        >
          {colorMode === "light" ? (
            <Sun className="h-4 w-4" />
          ) : colorMode === "sepia" ? (
            <BookOpen className="h-4 w-4 text-amber-500" />
          ) : (
            <Moon className="h-4 w-4 text-indigo-400" />
          )}
        </Button>

        <Button
          variant={annotateBarOpen ? "secondary" : "ghost"}
          size="icon"
          className="h-8 w-8"
          onClick={onToggleAnnotateBar}
          title="Công cụ chú thích (Highlight, Ghi chú, Text Box, Vẽ tay, Hình khối, Chữ ký)"
        >
          <Highlighter className="h-4 w-4" />
        </Button>

        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          onClick={onToggleBookmark}
          title={isPageBookmarked ? "Bỏ đánh dấu trang này" : "Đánh dấu trang này (Bookmark)"}
        >
          <Bookmark
            className={`h-4 w-4 ${isPageBookmarked ? "fill-amber-500 text-amber-500" : ""}`}
          />
        </Button>

        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          onClick={onOpenOrganizer}
          title="Quản lý & Sửa trang PDF (Xoay, Xoá, Sắp xếp, Chèn trang trắng, Tách)"
        >
          <LayoutGrid className="h-4 w-4" />
        </Button>

        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          disabled={exporting}
          onClick={onExportFlattened}
          title="Xuất PDF mới có nhúng chú thích (Flatten Export)"
        >
          <Download className="h-4 w-4" />
        </Button>

        <Button
          variant={searchOpen ? "secondary" : "ghost"}
          size="icon"
          className="h-8 w-8"
          onClick={onToggleSearch}
          title="Tìm kiếm trong tài liệu (Ctrl+F)"
        >
          <Search className="h-4 w-4" />
        </Button>
      </div>
    </header>
  );
}

