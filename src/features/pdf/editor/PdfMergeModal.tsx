// Trình Ghép PDF đa định dạng (P4):
// 1. Ghép theo thứ tự file: hỗ trợ PDF, PNG, JPG/JPEG, WebP, TXT, Markdown (.md).
// 2. Ghép theo từng trang: bung toàn bộ trang từ các file đã chọn, cho phép kéo thả đổi vị trí,
//    xoay 90°, xoá trang bất kỳ và chèn thêm 1 trang trắng A4 ở bất kỳ vị trí nào.

import { useState } from "react";
import { open, save } from "@tauri-apps/plugin-dialog";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  FileImage,
  FilePlus2,
  FileText,
  Files,
  Layers,
  Plus,
  RotateCw,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { pdfApi, type PdfDocument } from "@/lib/pdfApi";
import { PdfFileSvg } from "@/features/pdf/library/PdfIcons";
import {
  type MergePageItem,
  type MergeSourceItem,
  type MergeSourceKind,
} from "./pdfExportFlatten";

function detectMergeKind(filePath: string): MergeSourceKind | null {
  const ext = filePath.split(".").pop()?.toLowerCase() ?? "";
  if (ext === "pdf") return "pdf";
  if (ext === "png") return "png";
  if (ext === "jpg" || ext === "jpeg") return "jpg";
  if (ext === "webp") return "webp";
  if (ext === "txt" || ext === "md" || ext === "markdown") return "text";
  return null;
}

interface PdfMergeModalProps {
  libraryDocs: PdfDocument[];
  activeFolderId: string | null;
  onClose: () => void;
  onMerged: () => Promise<void>;
}

const KIND_BADGE: Record<MergeSourceKind, { label: string; color: string }> = {
  pdf: { label: "PDF", color: "bg-red-500/15 text-red-600 dark:text-red-400" },
  png: { label: "PNG", color: "bg-sky-500/15 text-sky-600 dark:text-sky-400" },
  jpg: { label: "JPG", color: "bg-sky-500/15 text-sky-600 dark:text-sky-400" },
  webp: { label: "WebP", color: "bg-sky-500/15 text-sky-600 dark:text-sky-400" },
  text: { label: "TXT/MD", color: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400" },
};

export function PdfMergeModal({
  libraryDocs,
  activeFolderId,
  onClose,
  onMerged,
}: PdfMergeModalProps) {
  const [mode, setMode] = useState<"by-file" | "by-page">("by-file");
  const [sources, setSources] = useState<MergeSourceItem[]>([]);
  const [pageItems, setPageItems] = useState<MergePageItem[]>([]);
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [addToLibrary, setAddToLibrary] = useState(true);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function appendSource(src: MergeSourceItem) {
    setError(null);
    let pageCount = src.pageCount;
    if (pageCount <= 0) {
      setStatus(`Đang đọc số trang của "${src.label}"…`);
      try {
        const mod = await import("./pdfExportFlatten");
        pageCount = await mod.inspectMergeSourcePages(src);
      } catch (e) {
        setError(`Không đọc được "${src.label}": ${e instanceof Error ? e.message : String(e)}`);
        setStatus(null);
        return;
      }
      setStatus(null);
    }

    const fullSrc: MergeSourceItem = { ...src, pageCount };
    setSources((prev) => [...prev, fullSrc]);

    // Tự động bổ sung các trang của file này vào danh sách ghép theo trang
    const newPages: MergePageItem[] = Array.from({ length: pageCount }, (_, idx) => ({
      id: `${fullSrc.id}-p-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      kind: "source",
      sourceId: fullSrc.id,
      sourceLabel: fullSrc.label,
      sourceKind: fullSrc.kind,
      pageIndex: idx,
      rotation: 0,
    }));
    setPageItems((prev) => [...prev, ...newPages]);
  }

  async function addFromLibrary(doc: PdfDocument) {
    await appendSource({
      id: `lib-${doc.id}-${Date.now()}`,
      label: doc.title,
      kind: "pdf",
      docId: doc.id,
      pageCount: doc.pageCount,
    });
  }

  async function addFromDisk() {
    const picked = await open({
      multiple: true,
      filters: [
        {
          name: "Tất cả định dạng hỗ trợ ghép",
          extensions: ["pdf", "png", "jpg", "jpeg", "webp", "txt", "md", "markdown"],
        },
        { name: "PDF", extensions: ["pdf"] },
        { name: "Hình ảnh", extensions: ["png", "jpg", "jpeg", "webp"] },
        { name: "Văn bản / Markdown", extensions: ["txt", "md", "markdown"] },
      ],
    });
    if (!picked) return;
    const list = Array.isArray(picked) ? picked : [picked];
    for (const filePath of list) {
      const kind = detectMergeKind(filePath);
      if (!kind) continue;
      const label = filePath.split(/[/\\]/).pop() ?? filePath;
      await appendSource({
        id: `disk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        label,
        kind,
        filePath,
        pageCount: kind === "png" || kind === "jpg" || kind === "webp" ? 1 : 0,
      });
    }
  }

  function removeSource(id: string) {
    setSources((prev) => prev.filter((s) => s.id !== id));
    setPageItems((prev) => prev.filter((p) => p.kind === "blank" || p.sourceId !== id));
  }

  function moveSource(index: number, delta: number) {
    const target = index + delta;
    if (target < 0 || target >= sources.length) return;
    setSources((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return next;
    });
  }

  function movePageItem(index: number, delta: number) {
    const target = index + delta;
    if (target < 0 || target >= pageItems.length) return;
    setPageItems((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return next;
    });
  }

  function insertBlankPage(afterIndex?: number) {
    const blank: MergePageItem = {
      id: `blank-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      kind: "blank",
    };
    setPageItems((prev) => {
      const next = [...prev];
      const idx = afterIndex !== undefined ? afterIndex + 1 : next.length;
      next.splice(idx, 0, blank);
      return next;
    });
  }

  function rotatePageItem(id: string) {
    setPageItems((prev) =>
      prev.map((p) =>
        p.id === id && p.kind === "source" ? { ...p, rotation: (p.rotation + 90) % 360 } : p,
      ),
    );
  }

  function deletePageItem(id: string) {
    setPageItems((prev) => prev.filter((p) => p.id !== id));
  }

  function syncPagesFromFileOrder() {
    const rebuilt: MergePageItem[] = [];
    for (const src of sources) {
      for (let idx = 0; idx < src.pageCount; idx++) {
        rebuilt.push({
          id: `${src.id}-p-${idx}-${Math.random().toString(36).slice(2, 5)}`,
          kind: "source",
          sourceId: src.id,
          sourceLabel: src.label,
          sourceKind: src.kind,
          pageIndex: idx,
          rotation: 0,
        });
      }
    }
    setPageItems(rebuilt);
  }

  async function handleMergeAndSave() {
    if (mode === "by-file" && sources.length === 0) {
      setError("Hãy thêm ít nhất 1 file để ghép.");
      return;
    }
    if (mode === "by-page" && pageItems.length === 0) {
      setError("Danh sách trang ghép đang trống.");
      return;
    }

    const outputPath = await save({
      defaultPath: "esach-merged.pdf",
      filters: [{ name: "PDF", extensions: ["pdf"] }],
    });
    if (!outputPath) return;

    setBusy(true);
    setError(null);
    setStatus("Đang ghép PDF…");
    try {
      const mod = await import("./pdfExportFlatten");
      const bytes =
        mode === "by-file"
          ? await mod.mergeSourcesByFileOrder(sources)
          : await mod.mergeByCustomPages(sources, pageItems);

      const res = await pdfApi.writeExportedFile(
        outputPath,
        bytes,
        addToLibrary ? (activeFolderId ?? "") : null,
      );
      setStatus(`Đã ghép thành công ${res.pageCount} trang → ${res.outputPath}`);
      if (addToLibrary) {
        await onMerged();
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setStatus(null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex h-[88vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-border bg-background text-foreground shadow-2xl"
      >
        {/* Header */}
        <header className="flex items-center justify-between border-b border-border bg-card px-4 py-3">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-primary" />
            <h2 className="text-sm font-semibold">Ghép PDF đa định dạng</h2>
            <span className="text-xs text-muted-foreground">
              (PDF, PNG, JPG, WebP, TXT, Markdown)
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-muted-foreground hover:bg-accent"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        {/* Body: 2 cột (Chọn nguồn bên trái | Danh sách ghép theo file / theo trang bên phải) */}
        <div className="flex min-h-0 flex-1 overflow-hidden">
          {/* Cột trái: Thêm từ máy tính & Chọn từ thư viện PDF */}
          <aside className="flex w-64 shrink-0 flex-col border-r border-border bg-card/50 p-3">
            <Button size="sm" className="mb-3 w-full" onClick={() => void addFromDisk()}>
              <Plus className="h-4 w-4" />
              <span>Thêm file từ máy tính…</span>
            </Button>

            <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Chọn từ kho PDF ({libraryDocs.length})
            </div>

            <div className="flex-1 overflow-y-auto">
              {libraryDocs.length === 0 ? (
                <p className="py-4 text-xs text-muted-foreground">Kho PDF chưa có tài liệu.</p>
              ) : (
                <ul className="flex flex-col gap-1">
                  {libraryDocs.map((d) => (
                    <li key={d.id}>
                      <button
                        type="button"
                        disabled={!d.fileExists}
                        onClick={() => void addFromLibrary(d)}
                        className="flex w-full items-center gap-2 rounded-md border border-transparent px-2 py-1.5 text-left text-xs hover:border-border hover:bg-accent disabled:opacity-50"
                      >
                        <PdfFileSvg className="h-4 w-4 shrink-0" />
                        <div className="min-w-0 flex-1">
                          <div className="truncate font-medium">{d.title}</div>
                          <div className="text-[10px] text-muted-foreground">
                            {d.pageCount > 0 ? `${d.pageCount} trang` : "PDF"}
                          </div>
                        </div>
                        <Plus className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </aside>

          {/* Cột phải: Chuyển chế độ Ghép theo thứ tự file / Ghép theo từng trang */}
          <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/25 px-4 py-2">
              <div className="flex items-center rounded-md border border-input bg-muted/50 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setMode("by-file")}
                  className={`flex items-center gap-1.5 rounded px-3 py-1 transition-colors ${
                    mode === "by-file"
                      ? "bg-background font-medium text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Files className="h-3.5 w-3.5" />
                  <span>Ghép theo thứ tự file ({sources.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMode("by-page")}
                  className={`flex items-center gap-1.5 rounded px-3 py-1 transition-colors ${
                    mode === "by-page"
                      ? "bg-background font-medium text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Layers className="h-3.5 w-3.5" />
                  <span>Ghép theo từng trang ({pageItems.length})</span>
                </button>
              </div>

              {mode === "by-page" && (
                <div className="flex items-center gap-1.5">
                  <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => insertBlankPage()}>
                    <FilePlus2 className="h-3.5 w-3.5" />
                    <span>+ Thêm 1 trang trắng</span>
                  </Button>
                  {sources.length > 0 && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 text-xs"
                      onClick={syncPagesFromFileOrder}
                      title="Khôi phục danh sách trang theo đúng thứ tự file"
                    >
                      Đặt lại theo file
                    </Button>
                  )}
                </div>
              )}
            </div>

            {status && (
              <div className="border-b border-emerald-500/30 bg-emerald-500/10 px-4 py-1.5 text-xs text-emerald-700 dark:text-emerald-400">
                {status}
              </div>
            )}
            {error && (
              <div className="border-b border-destructive/30 bg-destructive/10 px-4 py-1.5 text-xs text-destructive">
                {error}
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-4">
              {mode === "by-file" ? (
                sources.length === 0 ? (
                  <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-sm text-muted-foreground">
                    <Files className="h-10 w-10 opacity-50" />
                    <p>Chọn PDF từ kho bên trái hoặc bấm “Thêm file từ máy tính…”.</p>
                    <p className="text-xs">
                      Hỗ trợ ghép liền mạch: PDF, PNG, JPG/JPEG, WebP, TXT, Markdown.
                    </p>
                  </div>
                ) : (
                  <ul className="flex flex-col gap-2">
                    {sources.map((src, idx) => {
                      const badge = KIND_BADGE[src.kind];
                      return (
                        <li
                          key={src.id}
                          draggable
                          onDragStart={() => setDragIdx(idx)}
                          onDragOver={(e) => e.preventDefault()}
                          onDrop={() => {
                            if (dragIdx === null || dragIdx === idx) return;
                            setSources((prev) => {
                              const next = [...prev];
                              const [moved] = next.splice(dragIdx, 1);
                              next.splice(idx, 0, moved);
                              return next;
                            });
                            setDragIdx(null);
                          }}
                          className="flex items-center gap-3 rounded-lg border border-border bg-card px-3 py-2.5 text-sm shadow-xs"
                        >
                          <span className="w-6 text-center text-xs font-semibold text-muted-foreground">
                            {idx + 1}
                          </span>
                          {src.kind === "pdf" ? (
                            <PdfFileSvg className="h-5 w-5 shrink-0" />
                          ) : src.kind === "text" ? (
                            <FileText className="h-5 w-5 shrink-0 text-emerald-500" />
                          ) : (
                            <FileImage className="h-5 w-5 shrink-0 text-sky-500" />
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="truncate font-medium">{src.label}</div>
                            <div className="flex items-center gap-2 text-xs text-muted-foreground">
                              <span className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${badge.color}`}>
                                {badge.label}
                              </span>
                              <span>{src.pageCount} trang</span>
                            </div>
                          </div>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => moveSource(idx, -1)}
                              className="rounded p-1 text-muted-foreground hover:bg-accent disabled:opacity-30"
                              title="Lên trên"
                            >
                              <ArrowUp className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === sources.length - 1}
                              onClick={() => moveSource(idx, 1)}
                              className="rounded p-1 text-muted-foreground hover:bg-accent disabled:opacity-30"
                              title="Xuống dưới"
                            >
                              <ArrowDown className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => removeSource(src.id)}
                              className="rounded p-1 text-muted-foreground hover:bg-destructive/15 hover:text-destructive"
                              title="Bỏ file này"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )
              ) : pageItems.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-sm text-muted-foreground">
                  <Layers className="h-10 w-10 opacity-50" />
                  <p>Chưa có trang nào. Thêm file ở cột trái hoặc bấm “+ Thêm 1 trang trắng”.</p>
                </div>
              ) : (
                <div className="grid grid-cols-[repeat(auto-fill,minmax(160px,1fr))] gap-3">
                  {pageItems.map((item, idx) => (
                    <div
                      key={item.id}
                      draggable
                      onDragStart={() => setDragIdx(idx)}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={() => {
                        if (dragIdx === null || dragIdx === idx) return;
                        setPageItems((prev) => {
                          const next = [...prev];
                          const [moved] = next.splice(dragIdx, 1);
                          next.splice(idx, 0, moved);
                          return next;
                        });
                        setDragIdx(null);
                      }}
                      className="flex flex-col gap-2 rounded-lg border border-border bg-card p-2.5 text-xs shadow-xs hover:border-primary/40"
                    >
                      <div className="flex h-24 flex-col items-center justify-center gap-1 rounded border border-dashed border-border/80 bg-muted/25 p-2 text-center">
                        {item.kind === "blank" ? (
                          <>
                            <FilePlus2 className="h-6 w-6 text-muted-foreground" />
                            <span className="font-medium text-muted-foreground">Trang trắng A4</span>
                          </>
                        ) : (
                          <>
                            {item.sourceKind === "pdf" ? (
                              <PdfFileSvg className="h-7 w-7" />
                            ) : item.sourceKind === "text" ? (
                              <FileText className="h-7 w-7 text-emerald-500" />
                            ) : (
                              <FileImage className="h-7 w-7 text-sky-500" />
                            )}
                            <span className="line-clamp-1 font-medium" title={item.sourceLabel}>
                              {item.sourceLabel}
                            </span>
                            <span className="text-[10px] text-muted-foreground">
                              Trang {item.pageIndex + 1}
                              {item.rotation ? ` · ${item.rotation}°` : ""}
                            </span>
                          </>
                        )}
                      </div>

                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-semibold">#{idx + 1}</span>
                        <button
                          type="button"
                          onClick={() => insertBlankPage(idx)}
                          title="Chèn 1 trang trắng ngay sau trang này"
                          className="rounded px-1.5 py-0.5 text-[10px] text-muted-foreground hover:bg-accent hover:text-foreground"
                        >
                          + Trắng
                        </button>
                      </div>

                      <div className="flex items-center justify-between border-t border-border/50 pt-1">
                        <div className="flex items-center gap-0.5">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => movePageItem(idx, -1)}
                            className="rounded p-1 text-muted-foreground hover:bg-accent disabled:opacity-30"
                            title="Lùi trước"
                          >
                            <ArrowLeft className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === pageItems.length - 1}
                            onClick={() => movePageItem(idx, 1)}
                            className="rounded p-1 text-muted-foreground hover:bg-accent disabled:opacity-30"
                            title="Đẩy sau"
                          >
                            <ArrowRight className="h-3.5 w-3.5" />
                          </button>
                          {item.kind === "source" && (
                            <button
                              type="button"
                              onClick={() => rotatePageItem(item.id)}
                              className="rounded p-1 text-muted-foreground hover:bg-accent"
                              title="Xoay 90°"
                            >
                              <RotateCw className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => deletePageItem(item.id)}
                          className="rounded p-1 text-muted-foreground hover:bg-destructive/15 hover:text-destructive"
                          title="Xoá trang này"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <footer className="flex items-center justify-between border-t border-border bg-card px-4 py-2.5 text-xs">
          <label className="flex cursor-pointer items-center gap-1.5 text-muted-foreground">
            <input
              type="checkbox"
              checked={addToLibrary}
              onChange={(e) => setAddToLibrary(e.target.checked)}
            />
            <span>Tự thêm file PDF ghép vào thư mục ảo hiện tại</span>
          </label>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={onClose}>
              Đóng
            </Button>
            <Button size="sm" disabled={busy} onClick={() => void handleMergeAndSave()}>
              <Layers className="h-3.5 w-3.5" />
              <span>{busy ? "Đang ghép…" : "Ghép & Lưu PDF…"}</span>
            </Button>
          </div>
        </footer>
      </div>
    </div>
  );
}
