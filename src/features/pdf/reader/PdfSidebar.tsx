// Sidebar trình đọc PDF (P2): tab Mục lục (Outline/TOC) dạng cây và tab Thumbnail trang (lazy-load).

import { useEffect, useRef, useState } from "react";
import type { RenderTask } from "pdfjs-dist";
import { ChevronDown, ChevronRight, Grid2x2, ListTree } from "lucide-react";
import {
  type PdfEngineAdapter,
  type PdfOutlineItem,
} from "@/features/pdf/engine/pdfEngine";

interface PdfSidebarProps {
  engine: PdfEngineAdapter;
  outline: PdfOutlineItem[];
  currentPage: number;
  rotation: number;
  onJumpToPage: (page: number) => void;
}

type SidebarTab = "outline" | "thumbnails";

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
  currentPage,
  rotation,
  onJumpToPage,
}: PdfSidebarProps) {
  const [tab, setTab] = useState<SidebarTab>(outline.length > 0 ? "outline" : "thumbnails");
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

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

  return (
    <aside className="flex w-64 shrink-0 flex-col border-r border-border bg-card">
      <div className="flex border-b border-border p-1.5 text-xs">
        <button
          type="button"
          onClick={() => setTab("outline")}
          className={`flex flex-1 items-center justify-center gap-1.5 rounded-md py-1.5 transition-colors ${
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
          className={`flex flex-1 items-center justify-center gap-1.5 rounded-md py-1.5 transition-colors ${
            tab === "thumbnails"
              ? "bg-secondary font-medium text-secondary-foreground"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <Grid2x2 className="h-3.5 w-3.5" />
          <span>Trang ({engine.numPages})</span>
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
        ) : (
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
        )}
      </div>
    </aside>
  );
}
