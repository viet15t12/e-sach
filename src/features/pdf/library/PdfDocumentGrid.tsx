// Hiển thị danh sách thư mục con + tài liệu PDF theo chế độ Lưới (thumbnail trang 1)
// hoặc Danh sách (tên, tác giả, số trang, dung lượng, ngày mở, tiến độ), kèm breadcrumb,
// kéo thả, đổi tên, yêu thích, xoá, định vị lại file bị mất (link mode) và kiểm tra Range.

import { useEffect, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import {
  Activity,
  AlertTriangle,
  BookOpen,
  Check,
  ChevronRight,
  Clock,
  FolderSearch,
  HardDrive,
  Inbox,
  Link2,
  Pencil,
  Star,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { type PdfDocument, type PdfFolder } from "@/lib/pdfApi";
import { type PdfLibraryLayout, type PdfNavView } from "@/store/usePdfStore";
import { DRAG_DOC_MIME, DRAG_FOLDER_MIME, FolderSvg, PdfFileSvg } from "./PdfIcons";

const fmtSize = (n: number) =>
  n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;

const fmtDate = (ms: number | null) => {
  if (!ms) return "—";
  const d = new Date(ms);
  return d.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" });
};

/** Khung biểu tượng SVG nhẹ cho file PDF ở chế độ Lưới (không render ảnh trang 1). */
function PdfCardVisual({ doc }: { doc: PdfDocument }) {
  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-muted/25 transition-colors group-hover:bg-muted/40">
      <PdfFileSvg className="h-14 w-14 transition-transform group-hover:scale-105" />
      <span className="text-[11px] font-medium text-muted-foreground">
        {doc.pageCount > 0 ? `${doc.pageCount} trang` : "PDF"}
      </span>
    </div>
  );
}

interface PdfDocumentGridProps {
  layout: PdfLibraryLayout;
  activeView: PdfNavView;
  breadcrumb: PdfFolder[];
  childFolders: PdfFolder[];
  documents: PdfDocument[];
  folderMap: Map<string, PdfFolder>;
  loading: boolean;
  onSelectSpecialView: (view: Exclude<PdfNavView, "folder">) => void;
  onOpenFolder: (id: string) => void;
  onOpenDocument: (id: string) => void;
  onMoveDocument: (docId: string, folderId: string | null) => Promise<void>;
  onMoveFolder: (folderId: string, parentId: string | null) => Promise<void>;
  onRenameDocument: (id: string, title: string) => Promise<void>;
  onToggleFavorite: (id: string) => Promise<void>;
  onDeleteDocument: (id: string) => Promise<void>;
  onRelinkDocument: (id: string, newPath: string) => Promise<void>;
  onRunProbe: (id: string) => Promise<void>;
}

export function PdfDocumentGrid({
  layout,
  activeView,
  breadcrumb,
  childFolders,
  documents,
  folderMap,
  loading,
  onSelectSpecialView,
  onOpenFolder,
  onOpenDocument,
  onMoveDocument,
  onMoveFolder,
  onRenameDocument,
  onToggleFavorite,
  onDeleteDocument,
  onRelinkDocument,
  onRunProbe,
}: PdfDocumentGridProps) {
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const [docMenu, setDocMenu] = useState<{ doc: PdfDocument; x: number; y: number } | null>(null);

  useEffect(() => {
    if (!docMenu) return;
    const close = () => setDocMenu(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("click", close);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("click", close);
      window.removeEventListener("keydown", onKey);
    };
  }, [docMenu]);

  function openDocContextMenu(e: React.MouseEvent, doc: PdfDocument) {
    e.preventDefault();
    e.stopPropagation();
    setDocMenu({
      doc,
      x: Math.min(e.clientX, window.innerWidth - 220),
      y: Math.min(e.clientY, window.innerHeight - 260),
    });
  }

  async function submitRename(e: React.FormEvent, id: string) {
    e.preventDefault();
    const trimmed = renameValue.trim();
    if (!trimmed) return;
    await onRenameDocument(id, trimmed);
    setRenamingId(null);
    setRenameValue("");
  }

  async function handleRelink(docId: string) {
    const picked = await open({
      multiple: false,
      filters: [{ name: "PDF", extensions: ["pdf"] }],
    });
    if (!picked || Array.isArray(picked)) return;
    await onRelinkDocument(docId, picked);
  }

  function handleDragOver(e: React.DragEvent, targetKey: string) {
    const types = e.dataTransfer.types;
    if (types.includes(DRAG_DOC_MIME) || types.includes(DRAG_FOLDER_MIME)) {
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
      if (dropTarget !== targetKey) setDropTarget(targetKey);
    }
  }

  function handleDrop(e: React.DragEvent, targetFolderId: string | null) {
    e.preventDefault();
    setDropTarget(null);
    const docId = e.dataTransfer.getData(DRAG_DOC_MIME);
    if (docId) {
      void onMoveDocument(docId, targetFolderId);
      return;
    }
    const draggedFolderId = e.dataTransfer.getData(DRAG_FOLDER_MIME);
    if (draggedFolderId && draggedFolderId !== targetFolderId) {
      void onMoveFolder(draggedFolderId, targetFolderId);
    }
  }

  const viewHeader = () => {
    if (activeView === "recent") {
      return (
        <span className="flex items-center gap-1.5 font-medium text-foreground">
          <Clock className="h-3.5 w-3.5 text-indigo-500" />
          Mở gần đây
        </span>
      );
    }
    if (activeView === "favorites") {
      return (
        <span className="flex items-center gap-1.5 font-medium text-foreground">
          <Star className="h-3.5 w-3.5 text-amber-500" />
          Yêu thích
        </span>
      );
    }
    if (activeView === "uncategorized") {
      return (
        <span className="flex items-center gap-1.5 font-medium text-foreground">
          <Inbox className="h-3.5 w-3.5 text-muted-foreground" />
          Chưa phân loại
        </span>
      );
    }
    return (
      <>
        <button
          type="button"
          onClick={() => onSelectSpecialView("all")}
          onDragOver={(e) => handleDragOver(e, "__bc_root__")}
          onDragLeave={() => {
            if (dropTarget === "__bc_root__") setDropTarget(null);
          }}
          onDrop={(e) => handleDrop(e, null)}
          className={`flex items-center gap-1 rounded px-1.5 py-0.5 transition-colors hover:bg-accent hover:text-foreground ${
            dropTarget === "__bc_root__" ? "bg-primary/15 ring-2 ring-primary" : ""
          }`}
        >
          <HardDrive className="h-3.5 w-3.5 text-sky-500" />
          <span>Tất cả tài liệu</span>
        </button>
        {breadcrumb.map((f) => (
          <span key={f.id} className="flex items-center gap-1">
            <ChevronRight className="h-3.5 w-3.5 opacity-60" />
            <button
              type="button"
              onClick={() => onOpenFolder(f.id)}
              onDragOver={(e) => handleDragOver(e, `__bc_${f.id}`)}
              onDragLeave={() => {
                if (dropTarget === `__bc_${f.id}`) setDropTarget(null);
              }}
              onDrop={(e) => handleDrop(e, f.id)}
              className={`flex items-center gap-1 rounded px-1.5 py-0.5 transition-colors hover:bg-accent hover:text-foreground ${
                dropTarget === `__bc_${f.id}` ? "bg-primary/15 ring-2 ring-primary" : ""
              }`}
            >
              <FolderSvg className="h-3.5 w-3.5" />
              <span className="font-medium text-foreground">{f.name}</span>
            </button>
          </span>
        ))}
      </>
    );
  };

  return (
    <div className="flex flex-1 flex-col gap-3">
      {/* Breadcrumb */}
      <div className="flex items-center justify-between gap-2 rounded-md border border-border/70 bg-muted/25 px-2.5 py-1.5 text-xs text-muted-foreground">
        <div className="flex flex-wrap items-center gap-1">{viewHeader()}</div>
        <span className="shrink-0 text-[11px]">
          {documents.length} tài liệu
          {childFolders.length > 0 ? ` · ${childFolders.length} thư mục` : ""}
        </span>
      </div>

      {/* Trạng thái trống */}
      {childFolders.length === 0 && documents.length === 0 && !loading ? (
        <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border py-14 text-center text-sm text-muted-foreground">
          <PdfFileSvg className="h-11 w-11 opacity-75" />
          <p className="font-medium text-foreground/80">Chưa có tài liệu PDF nào ở đây</p>
          <p className="text-xs">
            Bấm “Thêm PDF…”, “Thêm thư mục…” hoặc kéo thả file/thư mục từ máy tính vào đây.
          </p>
        </div>
      ) : layout === "grid" ? (
        /* ================= CHẾ ĐỘ LƯỚI ================= */
        <div className="grid grid-cols-[repeat(auto-fill,minmax(175px,1fr))] gap-3.5">
          {childFolders.map((f) => {
            const isDropping = dropTarget === `card-${f.id}`;
            return (
              <div
                key={`folder-${f.id}`}
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData(DRAG_FOLDER_MIME, f.id);
                  e.dataTransfer.effectAllowed = "move";
                }}
                onDragOver={(e) => handleDragOver(e, `card-${f.id}`)}
                onDragLeave={() => {
                  if (dropTarget === `card-${f.id}`) setDropTarget(null);
                }}
                onDrop={(e) => handleDrop(e, f.id)}
                onClick={() => onOpenFolder(f.id)}
                className={`group flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-border bg-card p-4 text-center transition-all hover:border-primary/40 hover:bg-accent/40 ${
                  isDropping ? "bg-primary/15 ring-2 ring-primary" : ""
                }`}
              >
                <FolderSvg className="h-14 w-14 transition-transform group-hover:scale-105" />
                <span className="line-clamp-2 w-full text-sm font-medium">{f.name}</span>
                <span className="text-[11px] text-muted-foreground">Thư mục</span>
              </div>
            );
          })}

          {documents.map((d) => {
            const folderName = d.folderId ? folderMap.get(d.folderId)?.name : null;
            return (
              <div
                key={d.id}
                draggable
                onContextMenu={(e) => openDocContextMenu(e, d)}
                onDragStart={(e) => {
                  e.dataTransfer.setData(DRAG_DOC_MIME, d.id);
                  e.dataTransfer.effectAllowed = "move";
                }}
                className="group relative flex flex-col overflow-hidden rounded-lg border border-border bg-card transition-all hover:border-primary/40 hover:shadow-sm"
              >
                {/* Biểu tượng SVG nhẹ cho file PDF — bấm để mở trình đọc */}
                <div
                  onClick={() => {
                    if (d.fileExists) onOpenDocument(d.id);
                  }}
                  className={`relative h-32 w-full overflow-hidden border-b border-border/60 ${
                    d.fileExists ? "cursor-pointer" : ""
                  }`}
                >
                  <PdfCardVisual doc={d} />

                  {/* Nút Yêu thích góc trên phải */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void onToggleFavorite(d.id);
                    }}
                    title={d.isFavorite ? "Bỏ yêu thích" : "Đánh dấu yêu thích"}
                    className={`absolute right-1.5 top-1.5 rounded-full p-1.5 backdrop-blur-xs transition-all ${
                      d.isFavorite
                        ? "bg-background/85 text-amber-500 opacity-100 shadow-xs"
                        : "bg-background/70 text-muted-foreground opacity-0 hover:text-amber-500 group-hover:opacity-100"
                    }`}
                  >
                    <Star className={`h-3.5 w-3.5 ${d.isFavorite ? "fill-amber-500" : ""}`} />
                  </button>

                  {/* Nhãn chế độ tham chiếu */}
                  {d.storageMode === "link" && (
                    <span
                      title={`File tham chiếu: ${d.filePath}`}
                      className="absolute left-1.5 top-1.5 flex items-center gap-0.5 rounded bg-background/85 px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground shadow-xs"
                    >
                      <Link2 className="h-2.5 w-2.5" />
                      Link
                    </span>
                  )}

                  {/* Cảnh báo file gốc bị mất (chế độ link) */}
                  {!d.fileExists && (
                    <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-1 bg-amber-500/95 px-2 py-1 text-[11px] font-medium text-amber-950">
                      <span className="flex items-center gap-1 truncate">
                        <AlertTriangle className="h-3 w-3 shrink-0" />
                        Mất file gốc
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleRelink(d.id)}
                        className="shrink-0 rounded bg-amber-950/15 px-1.5 py-0.5 text-[10px] underline hover:bg-amber-950/25"
                      >
                        Định vị lại
                      </button>
                    </div>
                  )}
                </div>

                {/* Thông tin tài liệu */}
                <div className="flex flex-1 flex-col gap-1 p-2.5">
                  {renamingId === d.id ? (
                    <form
                      onSubmit={(e) => void submitRename(e, d.id)}
                      className="flex items-center gap-1"
                    >
                      <input
                        autoFocus
                        type="text"
                        value={renameValue}
                        onChange={(e) => setRenameValue(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Escape") setRenamingId(null);
                        }}
                        className="min-w-0 flex-1 rounded border border-input bg-background px-1.5 py-0.5 text-xs outline-none focus:ring-1 focus:ring-ring"
                      />
                      <button type="submit" className="rounded p-0.5 text-emerald-600 hover:bg-accent">
                        <Check className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setRenamingId(null)}
                        className="rounded p-0.5 text-muted-foreground hover:bg-accent"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </form>
                  ) : (
                    <h3
                      title={d.title}
                      onClick={() => {
                        if (d.fileExists) onOpenDocument(d.id);
                      }}
                      className={`line-clamp-2 text-xs font-semibold leading-snug text-foreground ${
                        d.fileExists ? "cursor-pointer hover:text-primary" : ""
                      }`}
                    >
                      {d.title}
                    </h3>
                  )}

                  {d.author && (
                    <p className="truncate text-[11px] text-muted-foreground">{d.author}</p>
                  )}

                  <div className="mt-auto flex items-center justify-between pt-1 text-[11px] text-muted-foreground">
                    <span>
                      {d.pageCount > 0 ? `${d.pageCount} tr.` : "—"} · {fmtSize(d.fileSize)}
                    </span>
                    {folderName && activeView !== "folder" && (
                      <span className="max-w-20 truncate rounded bg-muted px-1 py-0.5 text-[10px]">
                        {folderName}
                      </span>
                    )}
                  </div>

                  {/* Hàng thao tác nhanh */}
                  <div className="mt-1 flex items-center justify-between border-t border-border/50 pt-1.5">
                    {confirmDeleteId === d.id ? (
                      <div className="flex w-full items-center justify-between text-[11px]">
                        <span className="text-destructive">Xoá PDF này?</span>
                        <div className="flex gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmDeleteId(null);
                              void onDeleteDocument(d.id);
                            }}
                            className="rounded bg-destructive/15 px-1.5 py-0.5 font-medium text-destructive hover:bg-destructive/25"
                          >
                            Xoá
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="rounded px-1.5 py-0.5 text-muted-foreground hover:bg-accent"
                          >
                            Huỷ
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-center gap-0.5">
                          <button
                            type="button"
                            onClick={() => {
                              setRenamingId(d.id);
                              setRenameValue(d.title);
                            }}
                            title="Đổi tên hiển thị"
                            className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void onRunProbe(d.id)}
                            title="Kiểm tra Range 206"
                            className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
                          >
                            <Activity className="h-3.5 w-3.5" />
                          </button>
                          {!d.fileExists && (
                            <button
                              type="button"
                              onClick={() => void handleRelink(d.id)}
                              title="Định vị lại file gốc"
                              className="rounded p-1 text-amber-500 hover:bg-amber-500/15"
                            >
                              <FolderSearch className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(d.id)}
                          title="Xoá tài liệu"
                          className="rounded p-1 text-muted-foreground hover:bg-destructive/15 hover:text-destructive"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* ================= CHẾ ĐỘ DANH SÁCH ================= */
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs text-muted-foreground">
              <th className="py-2 pr-3 font-medium">Tên</th>
              <th className="py-2 pr-3 font-medium">Tác giả</th>
              <th className="py-2 pr-3 font-medium">Trang</th>
              <th className="py-2 pr-3 font-medium">Dung lượng</th>
              <th className="py-2 pr-3 font-medium">Mở gần đây</th>
              <th className="py-2 pr-3 font-medium">Tiến độ</th>
              <th className="py-2 text-right font-medium" />
            </tr>
          </thead>
          <tbody>
            {childFolders.map((f) => {
              const isDropping = dropTarget === `row-${f.id}`;
              return (
                <tr
                  key={`folder-${f.id}`}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData(DRAG_FOLDER_MIME, f.id);
                    e.dataTransfer.effectAllowed = "move";
                  }}
                  onDragOver={(e) => handleDragOver(e, `row-${f.id}`)}
                  onDragLeave={() => {
                    if (dropTarget === `row-${f.id}`) setDropTarget(null);
                  }}
                  onDrop={(e) => handleDrop(e, f.id)}
                  onClick={() => onOpenFolder(f.id)}
                  className={`cursor-pointer border-b border-border/50 transition-colors hover:bg-muted/40 ${
                    isDropping ? "bg-primary/15 ring-2 ring-primary" : ""
                  }`}
                >
                  <td className="py-2 pr-3">
                    <div className="flex items-center gap-2.5 font-medium">
                      <FolderSvg className="h-5 w-5 shrink-0" />
                      <span className="truncate">{f.name}</span>
                    </div>
                  </td>
                  <td className="py-2 pr-3 text-muted-foreground">—</td>
                  <td className="py-2 pr-3 text-muted-foreground">—</td>
                  <td className="py-2 pr-3 text-xs text-muted-foreground">Thư mục</td>
                  <td className="py-2 pr-3 text-muted-foreground">—</td>
                  <td className="py-2 pr-3 text-muted-foreground">—</td>
                  <td className="py-2 text-right" />
                </tr>
              );
            })}

            {documents.map((d) => {
              const progressLabel =
                d.progressPage && d.pageCount > 0
                  ? `${d.progressPage}/${d.pageCount}`
                  : d.progressPage
                    ? `Tr. ${d.progressPage}`
                    : "—";
              return (
                <tr
                  key={d.id}
                  draggable
                  onContextMenu={(e) => openDocContextMenu(e, d)}
                  onDragStart={(e) => {
                    e.dataTransfer.setData(DRAG_DOC_MIME, d.id);
                    e.dataTransfer.effectAllowed = "move";
                  }}
                  className="group border-b border-border/50 transition-colors hover:bg-muted/30"
                >
                  <td className="py-2 pr-3">
                    <div className="flex items-center gap-2.5">
                      <PdfFileSvg className="h-5 w-5 shrink-0" />
                      {renamingId === d.id ? (
                        <form
                          onSubmit={(e) => void submitRename(e, d.id)}
                          className="flex flex-1 items-center gap-1"
                        >
                          <input
                            autoFocus
                            type="text"
                            value={renameValue}
                            onChange={(e) => setRenameValue(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Escape") setRenamingId(null);
                            }}
                            className="min-w-0 flex-1 rounded border border-input bg-background px-2 py-0.5 text-sm outline-none focus:ring-1 focus:ring-ring"
                          />
                          <button type="submit" className="rounded p-1 text-emerald-600 hover:bg-accent">
                            <Check className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setRenamingId(null)}
                            className="rounded p-1 text-muted-foreground hover:bg-accent"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </form>
                      ) : (
                        <div className="flex min-w-0 flex-1 items-center gap-2">
                          <button
                            type="button"
                            disabled={!d.fileExists}
                            onClick={() => onOpenDocument(d.id)}
                            className="truncate text-left font-medium hover:text-primary hover:underline disabled:cursor-not-allowed disabled:no-underline disabled:opacity-60"
                          >
                            {d.title}
                          </button>
                          {d.storageMode === "link" && (
                            <Link2
                              className="h-3.5 w-3.5 shrink-0 text-muted-foreground"
                              aria-label="Chế độ tham chiếu"
                            />
                          )}
                          {!d.fileExists && (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => void handleRelink(d.id)}
                              className="h-6 border-amber-500/60 px-2 text-[11px] text-amber-600 hover:bg-amber-500/15 dark:text-amber-400"
                            >
                              <AlertTriangle className="h-3 w-3" />
                              Định vị lại file
                            </Button>
                          )}
                        </div>
                      )}
                    </div>
                  </td>
                  <td className="py-2 pr-3 text-muted-foreground">{d.author ?? "—"}</td>
                  <td className="py-2 pr-3 text-muted-foreground">{d.pageCount || "—"}</td>
                  <td className="py-2 pr-3 text-muted-foreground">{fmtSize(d.fileSize)}</td>
                  <td className="py-2 pr-3 text-xs text-muted-foreground">
                    {fmtDate(d.lastOpenedAt)}
                  </td>
                  <td className="py-2 pr-3 text-xs text-muted-foreground">{progressLabel}</td>
                  <td className="py-2 text-right">
                    {confirmDeleteId === d.id ? (
                      <div className="inline-flex items-center gap-1 text-xs">
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmDeleteId(null);
                            void onDeleteDocument(d.id);
                          }}
                          className="rounded bg-destructive/15 px-2 py-0.5 font-medium text-destructive hover:bg-destructive/25"
                        >
                          Xoá
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="rounded px-1.5 py-0.5 text-muted-foreground hover:bg-accent"
                        >
                          Huỷ
                        </button>
                      </div>
                    ) : (
                      <div className="inline-flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => void onToggleFavorite(d.id)}
                          title={d.isFavorite ? "Bỏ yêu thích" : "Yêu thích"}
                          className={`rounded p-1.5 transition-colors hover:bg-accent ${
                            d.isFavorite ? "text-amber-500" : "text-muted-foreground"
                          }`}
                        >
                          <Star className={`h-3.5 w-3.5 ${d.isFavorite ? "fill-amber-500" : ""}`} />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRenamingId(d.id);
                            setRenameValue(d.title);
                          }}
                          title="Đổi tên hiển thị"
                          className="rounded p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void onRunProbe(d.id)}
                          title="Kiểm tra Range 206"
                          className="rounded p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground"
                        >
                          <Activity className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(d.id)}
                          title="Xoá tài liệu"
                          className="rounded p-1.5 text-muted-foreground hover:bg-destructive/15 hover:text-destructive"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}

      {/* Menu chuột phải cho tài liệu PDF */}
      {docMenu && (
        <div
          onClick={(e) => e.stopPropagation()}
          style={{ left: docMenu.x, top: docMenu.y }}
          className="fixed z-50 w-52 rounded-lg border border-border bg-popover p-1 text-xs text-popover-foreground shadow-xl"
        >
          <button
            type="button"
            disabled={!docMenu.doc.fileExists}
            onClick={() => {
              onOpenDocument(docMenu.doc.id);
              setDocMenu(null);
            }}
            className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left hover:bg-accent disabled:opacity-40"
          >
            <BookOpen className="h-3.5 w-3.5 text-muted-foreground" />
            <span>Mở đọc PDF</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setRenamingId(docMenu.doc.id);
              setRenameValue(docMenu.doc.title);
              setDocMenu(null);
            }}
            className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left hover:bg-accent"
          >
            <Pencil className="h-3.5 w-3.5 text-muted-foreground" />
            <span>Đổi tên hiển thị</span>
          </button>
          <button
            type="button"
            onClick={() => {
              void onToggleFavorite(docMenu.doc.id);
              setDocMenu(null);
            }}
            className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left hover:bg-accent"
          >
            <Star
              className={`h-3.5 w-3.5 ${
                docMenu.doc.isFavorite ? "fill-amber-500 text-amber-500" : "text-muted-foreground"
              }`}
            />
            <span>{docMenu.doc.isFavorite ? "Bỏ yêu thích" : "Đánh dấu yêu thích"}</span>
          </button>
          {docMenu.doc.folderId && (
            <button
              type="button"
              onClick={() => {
                void onMoveDocument(docMenu.doc.id, null);
                setDocMenu(null);
              }}
              className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left hover:bg-accent"
            >
              <Inbox className="h-3.5 w-3.5 text-muted-foreground" />
              <span>Chuyển về Chưa phân loại</span>
            </button>
          )}
          {!docMenu.doc.fileExists && (
            <button
              type="button"
              onClick={() => {
                void handleRelink(docMenu.doc.id);
                setDocMenu(null);
              }}
              className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-amber-600 hover:bg-amber-500/15 dark:text-amber-400"
            >
              <FolderSearch className="h-3.5 w-3.5" />
              <span>Định vị lại file gốc…</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              void onRunProbe(docMenu.doc.id);
              setDocMenu(null);
            }}
            className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left hover:bg-accent"
          >
            <Activity className="h-3.5 w-3.5 text-muted-foreground" />
            <span>Kiểm tra Range 206</span>
          </button>
          <div className="my-1 border-t border-border/70" />
          <button
            type="button"
            onClick={() => {
              void onDeleteDocument(docMenu.doc.id);
              setDocMenu(null);
            }}
            className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-destructive hover:bg-destructive/15"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Xoá tài liệu</span>
          </button>
        </div>
      )}
    </div>
  );
}

