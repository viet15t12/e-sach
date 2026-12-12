// Sidebar trình đọc PDF (P2): tab Mục lục (Outline/TOC) dạng cây và tab Thumbnail trang (lazy-load).

import { useEffect, useRef, useState } from "react";
import type { RenderTask } from "pdfjs-dist";
import {
  Bookmark,
  ChevronDown,
  ChevronRight,
  Grid2x2,
  ListTree,
  MessageSquareText,
  Trash2,
} from "lucide-react";
import {
  type PdfEngineAdapter,
  type PdfOutlineItem,
} from "@/features/pdf/engine/pdfEngine";
import { type PdfAnnotation, type PdfBookmark } from "@/lib/pdfApi";
import { PDF_ANNOTATION_COLORS } from "./annotationUtils";

interface PdfSidebarProps {
  engine: PdfEngineAdapter;
  outline: PdfOutlineItem[];
  annotations: PdfAnnotation[];
  bookmarks: PdfBookmark[];
  currentPage: number;
  rotation: number;
  onJumpToPage: (page: number) => void;
  onDeleteAnnotation: (id: string) => Promise<void>;
  onDeleteBookmark: (id: string) => Promise<void>;
}

type SidebarTab = "outline" | "thumbnails" | "annotations";

const ANN_TYPE_LABELS: Record<string, string> = {
  highlight: "Highlight",
  underline: "Gạch chân",
  strikeout: "Gạch ngang",
  note: "Ghi chú",
  textbox: "Text Box",
  ink: "Vẽ tay",
  shape: "Hình khối",
  image: "Ảnh/Chữ ký",
};

function LazyThumbItem({
  engine,
  pageNumber,
  active,
  rotation,
  onClick,
}: {
  engine: PdfEngineAdapter;
  pageNumber: number;
  active: boolean;
  rotation: number;
  onClick: () => void;
}) {
  const hostRef = useRef<HTMLButtonElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        setVisible(entries[0]?.isIntersecting ?? false);
      },
      { rootMargin: "240px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!visible) {
      if (canvas) {
        canvas.width = 0;
        canvas.height = 0;
      }
      return;
    }
    if (!canvas) return;

    let cancelled = false;
    let renderTask: RenderTask | null = null;

    async function draw() {
      try {
        const page = await engine.getPage(pageNumber);
        if (cancelled) return;
        const totalRotation = (page.rotate + rotation) % 360;
        const base = page.getViewport({ scale: 1, rotation: totalRotation });
        const scale = 136 / base.width;
        const viewport = page.getViewport({ scale, rotation: totalRotation });

        const target = canvasRef.current;
        if (!target || cancelled) return;
        target.width = Math.max(1, Math.floor(viewport.width));
        target.height = Math.max(1, Math.floor(viewport.height));

        const ctx = target.getContext("2d", { alpha: false });
        if (!ctx) return;
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, target.width, target.height);

        renderTask = page.render({ canvasContext: ctx, canvas: target, viewport });
        await renderTask.promise;
      } catch {
        // ignore cancellation
      }
    }

    void draw();
    return () => {
      cancelled = true;
      if (renderTask) {
        try {
          renderTask.cancel();
        } catch {
          // ignore
        }
      }
    };
  }, [engine, pageNumber, rotation, visible]);

  return (
    <button
      ref={hostRef}
      type="button"
      onClick={onClick}
      className={`flex flex-col items-center gap-1.5 rounded-md border p-2 transition-colors ${
        active
          ? "border-primary bg-primary/10 ring-1 ring-primary"
          : "border-border/60 bg-card hover:border-primary/40 hover:bg-accent/40"
      }`}
    >
      <div className="flex min-h-28 w-full items-center justify-center overflow-hidden rounded bg-white shadow-xs">
        <canvas ref={canvasRef} className="max-w-full" />
      </div>
      <span className={`text-[11px] ${active ? "font-semibold text-foreground" : "text-muted-foreground"}`}>
        {pageNumber}
      </span>
    </button>
  );
}

export function PdfSidebar({
  engine,
  outline,
  annotations,
  bookmarks,
  currentPage,
  rotation,
  onJumpToPage,
  onDeleteAnnotation,
  onDeleteBookmark,
}: PdfSidebarProps) {
  const [tab, setTab] = useState<SidebarTab>(outline.length > 0 ? "outline" : "thumbnails");
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [colorFilter, setColorFilter] = useState<string | null>(null);

  // Tự chuyển sang Mục lục nếu outline tải xong có nội dung
  useEffect(() => {
    if (outline.length > 0) setTab("outline");
  }, [outline.length]);

  function renderOutline(items: PdfOutlineItem[], depth = 0) {
    return items.map((item) => {
      const hasChildren = item.items.length > 0;
      const isCollapsed = !!collapsed[item.id];
      const isActive = item.page === currentPage;

      return (
        <li key={item.id}>
          <div
            className={`flex items-center gap-1 rounded-md px-1.5 py-1 text-xs transition-colors ${
              isActive
                ? "bg-secondary font-medium text-secondary-foreground"
                : "text-foreground/85 hover:bg-accent"
            }`}
            style={{ paddingLeft: `${depth * 12 + 6}px` }}
          >
            <button
              type="button"
              onClick={() => setCollapsed((p) => ({ ...p, [item.id]: !p[item.id] }))}
              className={`flex h-4 w-4 shrink-0 items-center justify-center rounded hover:bg-background/60 ${
                hasChildren ? "opacity-75" : "invisible"
              }`}
            >
              {isCollapsed ? (
                <ChevronRight className="h-3 w-3" />
              ) : (
                <ChevronDown className="h-3 w-3" />
              )}
            </button>

            <button
              type="button"
              disabled={item.page === null}
              onClick={() => {
                if (item.page !== null) onJumpToPage(item.page);
              }}
              className="flex min-w-0 flex-1 items-center justify-between gap-2 text-left disabled:opacity-50"
            >
              <span className="truncate">{item.title}</span>
              {item.page !== null && (
                <span className="shrink-0 text-[10px] text-muted-foreground">{item.page}</span>
              )}
            </button>
          </div>
          {hasChildren && !isCollapsed && (
            <ul>{renderOutline(item.items, depth + 1)}</ul>
          )}
        </li>
      );
    });
  }

  const pageNumbers = Array.from({ length: engine.numPages }, (_, i) => i + 1);

  const filteredAnnotations = annotations.filter((a) => {
    if (typeFilter !== "all") {
      if (typeFilter === "markup") {
        if (a.type !== "highlight" && a.type !== "underline" && a.type !== "strikeout") return false;
      } else if (a.type !== typeFilter) {
        return false;
      }
    }
    if (colorFilter && a.color.toLowerCase() !== colorFilter.toLowerCase()) return false;
    return true;
  });

  const totalNotesCount = annotations.length + bookmarks.length;

  return (
    <aside className="flex w-68 shrink-0 flex-col border-r border-border bg-card">
      <div className="flex border-b border-border p-1.5 text-xs">
        <button
          type="button"
          onClick={() => setTab("outline")}
          className={`flex flex-1 items-center justify-center gap-1 rounded-md py-1.5 transition-colors ${
            tab === "outline"
              ? "bg-secondary font-medium text-secondary-foreground"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <ListTree className="h-3.5 w-3.5" />
          <span>Mục lục</span>
        </button>
        <button
          type="button"
          onClick={() => setTab("thumbnails")}
          className={`flex flex-1 items-center justify-center gap-1 rounded-md py-1.5 transition-colors ${
            tab === "thumbnails"
              ? "bg-secondary font-medium text-secondary-foreground"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <Grid2x2 className="h-3.5 w-3.5" />
          <span>Trang</span>
        </button>
        <button
          type="button"
          onClick={() => setTab("annotations")}
          className={`flex flex-1 items-center justify-center gap-1 rounded-md py-1.5 transition-colors ${
            tab === "annotations"
              ? "bg-secondary font-medium text-secondary-foreground"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <MessageSquareText className="h-3.5 w-3.5" />
          <span>Ghi chú{totalNotesCount > 0 ? ` (${totalNotesCount})` : ""}</span>
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-2">
        {tab === "outline" ? (
          outline.length === 0 ? (
            <p className="py-8 text-center text-xs text-muted-foreground">
              Tài liệu này không có mục lục (Outline).
            </p>
          ) : (
            <ul className="flex flex-col gap-0.5">{renderOutline(outline)}</ul>
          )
        ) : tab === "thumbnails" ? (
          <div className="grid grid-cols-1 gap-2.5 px-4">
            {pageNumbers.map((p) => (
              <LazyThumbItem
                key={p}
                engine={engine}
                pageNumber={p}
                active={p === currentPage}
                rotation={rotation}
                onClick={() => onJumpToPage(p)}
              />
            ))}
          </div>
        ) : (
          <div className="flex flex-col gap-3 text-xs">
            {/* Danh sách Bookmark trang */}
            {bookmarks.length > 0 && (
              <div>
                <div className="mb-1.5 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <Bookmark className="h-3 w-3 text-amber-500" />
                  <span>Bookmark ({bookmarks.length})</span>
                </div>
                <ul className="flex flex-col gap-1">
                  {bookmarks.map((bm) => (
                    <li
                      key={bm.id}
                      className="group flex items-center justify-between gap-1 rounded-md border border-border/60 bg-muted/25 px-2 py-1.5 hover:bg-accent/50"
                    >
                      <button
                        type="button"
                        onClick={() => onJumpToPage(bm.page)}
                        className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                      >
                        <Bookmark className="h-3 w-3 shrink-0 fill-amber-500 text-amber-500" />
                        <span className="truncate font-medium">
                          {bm.title || `Trang ${bm.page}`}
                        </span>
                        <span className="shrink-0 text-[10px] text-muted-foreground">
                          Tr. {bm.page}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDeleteBookmark(bm.id)}
                        title="Xoá bookmark"
                        className="rounded p-0.5 text-muted-foreground opacity-0 hover:bg-destructive/15 hover:text-destructive group-hover:opacity-100"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Bộ lọc chú thích theo loại & màu */}
            <div className="flex flex-col gap-1.5 border-t border-border/60 pt-2">
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className="w-full rounded border border-input bg-background px-2 py-1 text-xs outline-none"
              >
                <option value="all">Tất cả chú thích ({annotations.length})</option>
                <option value="markup">Highlight / Gạch chân / Gạch ngang</option>
                <option value="note">Ghi chú dính</option>
                <option value="textbox">Text Box</option>
                <option value="ink">Vẽ tay</option>
                <option value="shape">Hình khối</option>
                <option value="image">Ảnh / Chữ ký</option>
              </select>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setColorFilter(null)}
                  className={`rounded px-1.5 py-0.5 text-[10px] ${
                    colorFilter === null
                      ? "bg-secondary font-medium text-secondary-foreground"
                      : "text-muted-foreground hover:bg-accent"
                  }`}
                >
                  Mọi màu
                </button>
                {PDF_ANNOTATION_COLORS.map((c) => (
                  <button
                    key={c.hex}
                    type="button"
                    title={c.label}
                    onClick={() => setColorFilter(colorFilter === c.hex ? null : c.hex)}
                    style={{ backgroundColor: c.hex }}
                    className={`h-3.5 w-3.5 rounded-full border ${
                      colorFilter === c.hex
                        ? "scale-110 border-foreground ring-1 ring-ring"
                        : "border-black/20"
                    }`}
                  />
                ))}
              </div>
            </div>

            {/* Danh sách chú thích */}
            {filteredAnnotations.length === 0 ? (
              <p className="py-6 text-center text-muted-foreground">
                Chưa có chú thích nào khớp bộ lọc.
              </p>
            ) : (
              <ul className="flex flex-col gap-1.5">
                {filteredAnnotations.map((ann) => (
                  <li
                    key={ann.id}
                    className="group rounded-md border border-border/60 bg-muted/20 p-2 hover:border-primary/40 hover:bg-accent/40"
                  >
                    <div className="mb-1 flex items-center justify-between gap-1">
                      <button
                        type="button"
                        onClick={() => onJumpToPage(ann.page)}
                        className="flex items-center gap-1.5 text-left font-medium"
                      >
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full border border-black/20"
                          style={{ backgroundColor: ann.color }}
                        />
                        <span>{ANN_TYPE_LABELS[ann.type] ?? ann.type}</span>
                        <span className="text-[10px] font-normal text-muted-foreground">
                          · Trang {ann.page}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDeleteAnnotation(ann.id)}
                        title="Xoá chú thích"
                        className="rounded p-0.5 text-muted-foreground opacity-0 hover:bg-destructive/15 hover:text-destructive group-hover:opacity-100"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                    {ann.quote && (
                      <p
                        onClick={() => onJumpToPage(ann.page)}
                        className="mb-1 line-clamp-2 cursor-pointer border-l-2 border-primary/50 pl-1.5 italic text-muted-foreground"
                      >
                        “{ann.quote}”
                      </p>
                    )}
                    {ann.bodyMd && (
                      <p
                        onClick={() => onJumpToPage(ann.page)}
                        className="line-clamp-3 cursor-pointer text-foreground/90"
                      >
                        {ann.bodyMd}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}

