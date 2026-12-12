// Component hiển thị 1 trang PDF ảo hoá: skeleton đúng tỉ lệ + Canvas render theo DPR +
// TextLayer (bôi đen/copy chữ) + bôi sáng từ khoá Ctrl+F + giải phóng canvas khi ra khỏi vùng đệm.

import { useEffect, useRef, useState } from "react";
import * as pdfjsLib from "pdfjs-dist";
import type { RenderTask } from "pdfjs-dist";
import { type PdfEngineAdapter, type PdfPageSize } from "@/features/pdf/engine/pdfEngine";
import {
  type CreatePdfAnnotationInput,
  type PdfAnnotation,
  type UpdatePdfAnnotationInput,
} from "@/lib/pdfApi";
import { PdfAnnotationLayer } from "./PdfAnnotationLayer";
import { type PdfAnnotationTool } from "./annotationUtils";

interface PdfPageCanvasProps {
  docId: string;
  engine: PdfEngineAdapter;
  pageNumber: number;
  scale: number;
  rotation: number;
  shouldRender: boolean;
  searchQuery?: string;
  activeMatchIndexInPage?: number | null;
  annotations?: PdfAnnotation[];
  activeTool?: PdfAnnotationTool;
  activeColor?: string;
  pendingImageDataUrl?: string | null;
  onCreateAnnotation?: (input: CreatePdfAnnotationInput) => Promise<PdfAnnotation | null>;
  onUpdateAnnotation?: (input: UpdatePdfAnnotationInput) => Promise<void>;
  onDeleteAnnotation?: (id: string) => Promise<void>;
  onConsumePendingImage?: () => void;
  isPageBookmarked?: boolean;
  onToggleBookmark?: () => void;
  onFitWidth?: () => void;
  onFitPage?: () => void;
  onRotate?: () => void;
}

/** Bôi sáng các đoạn khớp từ khoá tìm kiếm bên trong TextLayer mà không phá vỡ toạ độ span. */
function applySearchHighlights(
  container: HTMLDivElement,
  rawQuery: string,
  activeMatchIndex: number | null,
) {
  // Khôi phục lại text gốc trước khi bôi sáng mới
  const spans = container.querySelectorAll<HTMLSpanElement>("span[data-orig-text]");
  for (const span of spans) {
    span.textContent = span.dataset.origText ?? "";
  }

  const q = rawQuery.trim().toLowerCase();
  if (!q) return;

  const allSpans = container.querySelectorAll<HTMLSpanElement>("span");
  let matchCounter = 0;

  for (const span of allSpans) {
    const orig = span.dataset.origText ?? span.textContent ?? "";
    if (!orig) continue;
    if (span.dataset.origText === undefined) {
      span.dataset.origText = orig;
    }

    const lower = orig.toLowerCase();
    let idx = lower.indexOf(q);
    if (idx === -1) continue;

    const frag = document.createDocumentFragment();
    let cursor = 0;
    while (idx !== -1) {
      if (idx > cursor) {
        frag.appendChild(document.createTextNode(orig.slice(cursor, idx)));
      }
      const mark = document.createElement("mark");
      const isActive = activeMatchIndex !== null && matchCounter === activeMatchIndex;
      mark.className = isActive ? "esach-pdf-search-hit-active" : "esach-pdf-search-hit";
      mark.textContent = orig.slice(idx, idx + q.length);
      frag.appendChild(mark);
      matchCounter += 1;
      cursor = idx + q.length;
      idx = lower.indexOf(q, cursor);
    }
    if (cursor < orig.length) {
      frag.appendChild(document.createTextNode(orig.slice(cursor)));
    }
    span.textContent = "";
    span.appendChild(frag);
  }
}

export function PdfPageCanvas({
  docId,
  engine,
  pageNumber,
  scale,
  rotation,
  shouldRender,
  searchQuery = "",
  activeMatchIndexInPage = null,
  annotations = [],
  activeTool = "select",
  activeColor = "#FDE047",
  pendingImageDataUrl = null,
  onCreateAnnotation,
  onUpdateAnnotation,
  onDeleteAnnotation,
  onConsumePendingImage,
  isPageBookmarked = false,
  onToggleBookmark,
  onFitWidth,
  onFitPage,
  onRotate,
}: PdfPageCanvasProps) {
  const pageContainerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const textLayerRef = useRef<HTMLDivElement | null>(null);
  const [baseSize, setBaseSize] = useState<PdfPageSize>(() => engine.getDefaultPageSize());
  const [rendered, setRendered] = useState(false);
  const [textLayerVersion, setTextLayerVersion] = useState(0);

  // Tải kích thước thật của trang khi trang nằm trong vùng render
  useEffect(() => {
    if (!shouldRender) return;
    let cancelled = false;
    void engine.getPageSize(pageNumber).then((sz) => {
      if (!cancelled) setBaseSize(sz);
    });
    return () => {
      cancelled = true;
    };
  }, [engine, pageNumber, shouldRender]);

  // Kích thước hiển thị (CSS px) tính theo rotation và scale
  const rotated = rotation % 180 !== 0;
  const cssWidth = Math.round((rotated ? baseSize.height : baseSize.width) * scale);
  const cssHeight = Math.round((rotated ? baseSize.width : baseSize.height) * scale);

  // Render Canvas + TextLayer khi trang nằm trong vùng đệm; giải phóng khi rời vùng đệm
  useEffect(() => {
    const canvas = canvasRef.current;
    const textDiv = textLayerRef.current;

    if (!shouldRender) {
      engine.canvasPool.release(pageNumber);
      if (textDiv) textDiv.innerHTML = "";
      setRendered(false);
      return;
    }

    if (!canvas || !textDiv) return;

    let cancelled = false;
    let renderTask: RenderTask | null = null;
    let textLayerInstance: pdfjsLib.TextLayer | null = null;

    async function renderPage() {
      try {
        const page = await engine.getPage(pageNumber);
        if (cancelled) return;

        const totalRotation = (page.rotate + rotation) % 360;
        const viewport = page.getViewport({ scale, rotation: totalRotation });
        const dpr = Math.min(window.devicePixelRatio || 1, 2);

        const targetCanvas = canvasRef.current;
        if (!targetCanvas || cancelled) return;

        targetCanvas.width = Math.max(1, Math.floor(viewport.width * dpr));
        targetCanvas.height = Math.max(1, Math.floor(viewport.height * dpr));
        targetCanvas.style.width = `${Math.floor(viewport.width)}px`;
        targetCanvas.style.height = `${Math.floor(viewport.height)}px`;

        const ctx = targetCanvas.getContext("2d", { alpha: false });
        if (!ctx) return;

        ctx.save();
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, targetCanvas.width, targetCanvas.height);
        ctx.restore();

        const transform = dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined;
        renderTask = page.render({
          canvasContext: ctx,
          canvas: targetCanvas,
          viewport,
          transform,
        });
        await renderTask.promise;
        if (cancelled) return;

        engine.canvasPool.touch(pageNumber, targetCanvas, () => {
          setRendered(false);
        });
        setRendered(true);

        // Render TextLayer (cho phép bôi đen/copy chữ và tìm kiếm Ctrl+F)
        const targetTextDiv = textLayerRef.current;
        if (!targetTextDiv || cancelled) return;
        targetTextDiv.innerHTML = "";
        targetTextDiv.style.setProperty("--scale-factor", String(viewport.scale));
        targetTextDiv.style.setProperty("--total-scale-factor", String(viewport.scale));

        const textContent = await page.getTextContent();
        if (cancelled) return;

        textLayerInstance = new pdfjsLib.TextLayer({
          textContentSource: textContent,
          container: targetTextDiv,
          viewport,
        });
        await textLayerInstance.render();
        if (!cancelled) {
          setTextLayerVersion((v) => v + 1);
        }
      } catch (err: unknown) {
        if (
          typeof err === "object" &&
          err !== null &&
          "name" in err &&
          (err as { name?: string }).name === "RenderingCancelledException"
        ) {
          return;
        }
        // Bỏ qua lỗi khi đã huỷ
      }
    }

    void renderPage();

    return () => {
      cancelled = true;
      if (renderTask) {
        try {
          renderTask.cancel();
        } catch {
          // ignore
        }
      }
      if (textLayerInstance) {
        try {
          textLayerInstance.cancel();
        } catch {
          // ignore
        }
      }
    };
  }, [engine, pageNumber, scale, rotation, shouldRender]);

  // Dọn bộ nhớ canvas khi unmount hẳn
  useEffect(() => {
    return () => {
      engine.canvasPool.release(pageNumber);
    };
  }, [engine, pageNumber]);

  // Cập nhật highlight tìm kiếm trên TextLayer khi query hoặc vị trí match thay đổi
  useEffect(() => {
    const textDiv = textLayerRef.current;
    if (!textDiv || !shouldRender) return;
    applySearchHighlights(textDiv, searchQuery, activeMatchIndexInPage);
  }, [searchQuery, activeMatchIndexInPage, textLayerVersion, shouldRender]);

  return (
    <div
      ref={pageContainerRef}
      data-pdf-page={pageNumber}
      className="esach-pdf-page relative shrink-0 overflow-hidden select-none bg-white shadow-md"
      style={{ width: cssWidth, height: cssHeight }}
    >
      {!rendered && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-1 bg-muted/20 text-xs text-muted-foreground">
          <span>Trang {pageNumber}</span>
        </div>
      )}
      <canvas ref={canvasRef} className="block" />
      <div
        ref={textLayerRef}
        className="esach-pdf-text-layer absolute inset-0 z-10 overflow-clip select-text leading-none text-transparent"
      />
      {shouldRender && onCreateAnnotation && onUpdateAnnotation && onDeleteAnnotation && (
        <PdfAnnotationLayer
          docId={docId}
          pageNumber={pageNumber}
          scale={scale}
          pageContainerRef={pageContainerRef}
          annotations={annotations}
          activeTool={activeTool}
          activeColor={activeColor}
          pendingImageDataUrl={pendingImageDataUrl}
          onCreateAnnotation={onCreateAnnotation}
          onUpdateAnnotation={onUpdateAnnotation}
          onDeleteAnnotation={onDeleteAnnotation}
          onConsumePendingImage={onConsumePendingImage}
          isPageBookmarked={isPageBookmarked}
          onToggleBookmark={onToggleBookmark}
          onFitWidth={onFitWidth}
          onFitPage={onFitPage}
          onRotate={onRotate}
        />
      )}
    </div>
  );
}

