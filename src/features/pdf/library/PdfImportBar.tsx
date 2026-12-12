// Thanh công cụ nhập PDF (file / thư mục), chọn chế độ Kho nội bộ vs Tham chiếu,
// tìm kiếm, sắp xếp và chuyển đổi Lưới / Danh sách.

import { open } from "@tauri-apps/plugin-dialog";
import {
  Archive,
  Download,
  FolderInput,
  Layers,
  LayoutGrid,
  Link2,
  List,
  Plus,
  Search,
  Upload,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { type PdfStorageMode } from "@/lib/pdfApi";
import { type PdfLibraryLayout, type PdfSortKey } from "@/store/usePdfStore";

interface PdfImportBarProps {
  query: string;
  sortBy: PdfSortKey;
  layout: PdfLibraryLayout;
  storageMode: PdfStorageMode;
  importing: boolean;
  onQueryChange: (q: string) => void;
  onSortChange: (sort: PdfSortKey) => void;
  onLayoutChange: (layout: PdfLibraryLayout) => void;
  onStorageModeChange: (mode: PdfStorageMode) => void;
  onImportPaths: (paths: string[]) => Promise<void>;
  onOpenMerge: () => void;
  onExportBackup: () => Promise<void>;
  onImportBackup: () => Promise<void>;
}

export function PdfImportBar({
  query,
  sortBy,
  layout,
  storageMode,
  importing,
  onQueryChange,
  onSortChange,
  onLayoutChange,
  onStorageModeChange,
  onImportPaths,
  onOpenMerge,
  onExportBackup,
  onImportBackup,
}: PdfImportBarProps) {
  async function pickFiles() {
    const picked = await open({
      multiple: true,
      filters: [{ name: "PDF", extensions: ["pdf"] }],
    });
    if (!picked) return;
    await onImportPaths(Array.isArray(picked) ? picked : [picked]);
  }

  async function pickFolder() {
    const picked = await open({
      directory: true,
      multiple: true,
    });
    if (!picked) return;
    await onImportPaths(Array.isArray(picked) ? picked : [picked]);
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button size="sm" disabled={importing} onClick={() => void pickFiles()}>
        <Plus className="h-4 w-4" />
        <span>Thêm PDF…</span>
      </Button>

      <Button
        variant="outline"
        size="sm"
        disabled={importing}
        onClick={() => void pickFolder()}
        title="Chọn thư mục chứa nhiều file PDF (quét đệ quy)"
      >
        <FolderInput className="h-4 w-4" />
        <span>Thêm thư mục…</span>
      </Button>

      <Button
        variant="outline"
        size="sm"
        onClick={onOpenMerge}
        title="Ghép PDF đa định dạng (theo thứ tự file hoặc theo từng trang)"
      >
        <Layers className="h-4 w-4" />
        <span>Ghép PDF</span>
      </Button>

      <div className="flex items-center rounded-md border border-input bg-muted/40 p-0.5">
        <button
          type="button"
          onClick={() => void onExportBackup()}
          title="Xuất sao lưu kho PDF (.json, không kèm file PDF gốc)"
          className="rounded p-1.5 text-muted-foreground transition-colors hover:bg-background hover:text-foreground"
        >
          <Download className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => void onImportBackup()}
          title="Nhập sao lưu kho PDF (.json, gộp Last-Writer-Wins)"
          className="rounded p-1.5 text-muted-foreground transition-colors hover:bg-background hover:text-foreground"
        >
          <Upload className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Chế độ lưu file: Kho nội bộ (vault) vs Tham chiếu (link) */}
      <div
        className="flex items-center rounded-md border border-input bg-muted/40 p-0.5 text-xs"
        title={
          storageMode === "vault"
            ? "Kho nội bộ: sao chép PDF vào thư mục app, không bao giờ gãy link"
            : "Tham chiếu: giữ nguyên file gốc trên đĩa để tiết kiệm dung lượng"
        }
      >
        <button
          type="button"
          onClick={() => onStorageModeChange("vault")}
          className={`flex items-center gap-1 rounded px-2 py-1 transition-colors ${
            storageMode === "vault"
              ? "bg-background font-medium text-foreground shadow-xs"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <Archive className="h-3.5 w-3.5" />
          <span>Kho</span>
        </button>
        <button
          type="button"
          onClick={() => onStorageModeChange("link")}
          className={`flex items-center gap-1 rounded px-2 py-1 transition-colors ${
            storageMode === "link"
              ? "bg-background font-medium text-foreground shadow-xs"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <Link2 className="h-3.5 w-3.5" />
          <span>Liên kết</span>
        </button>
      </div>

      {/* Ô tìm kiếm */}
      <div className="relative min-w-44 flex-1">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
        <input
          type="text"
          placeholder="Tìm theo tên, tác giả hoặc thư mục…"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          className="w-full rounded-md border border-input bg-background py-1.5 pl-8 pr-3 text-sm outline-none focus:ring-1 focus:ring-ring"
        />
      </div>

      {/* Sắp xếp */}
      <select
        value={sortBy}
        onChange={(e) => onSortChange(e.target.value as PdfSortKey)}
        aria-label="Sắp xếp tài liệu"
        className="rounded-md border border-input bg-background px-2.5 py-1.5 text-xs text-foreground outline-none focus:ring-1 focus:ring-ring"
      >
        <option value="recent">Mở gần đây</option>
        <option value="title">Tên (A–Z)</option>
        <option value="added">Ngày thêm</option>
        <option value="size">Dung lượng</option>
      </select>

      {/* Chuyển chế độ Lưới / Danh sách */}
      <div className="flex items-center rounded-md border border-input bg-muted/40 p-0.5">
        <button
          type="button"
          onClick={() => onLayoutChange("grid")}
          title="Chế độ Lưới"
          className={`rounded p-1.5 transition-colors ${
            layout === "grid"
              ? "bg-background text-foreground shadow-xs"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <LayoutGrid className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onLayoutChange("list")}
          title="Chế độ Danh sách"
          className={`rounded p-1.5 transition-colors ${
            layout === "list"
              ? "bg-background text-foreground shadow-xs"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <List className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

