import { useCallback, useEffect, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  RotateCcw,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";

export interface LightboxRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface LightboxImageItem {
  src: string;
  alt: string;
  caption: string;
  originRect: LightboxRect;
  naturalWidth: number;
  naturalHeight: number;
  isSvg: boolean;
}

interface ImageLightboxProps {
  images: LightboxImageItem[];
  initialIndex: number;
  onClose: () => void;
}

const MIN_SCALE = 1;
const MAX_SCALE = 4;
const ANIM_MS = 220;

export function ImageLightbox({ images, initialIndex, onClose }: ImageLightboxProps) {
  const [index, setIndex] = useState(initialIndex);
  const [scale, setScale] = useState(1);
  const [translate, setTranslate] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [phase, setPhase] = useState<"entering" | "open" | "closing">("entering");
  const [flipTransform, setFlipTransform] = useState<string | null>(null);

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const dragStartRef = useRef<{ x: number; y: number; tx: number; ty: number } | null>(null);
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchStartRef = useRef<{ dist: number; scale: number } | null>(null);

  const current = images[index] ?? images[0];
  const prefersReducedMotion =
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const computeFlipFromOrigin = useCallback(
    (origin: LightboxRect): string | null => {
      if (prefersReducedMotion || !imgRef.current) return null;
      const target = imgRef.current.getBoundingClientRect();
      if (target.width <= 0 || target.height <= 0 || origin.width <= 0 || origin.height <= 0) {
        return null;
      }
      const dx = origin.left + origin.width / 2 - (target.left + target.width / 2);
      const dy = origin.top + origin.height / 2 - (target.top + target.height / 2);
      const sx = origin.width / target.width;
      const sy = origin.height / target.height;
      const s = Math.min(sx, sy);
      return `translate(${dx}px, ${dy}px) scale(${s})`;
    },
    [prefersReducedMotion],
  );

  // Trigger FLIP enter animation once image layout is ready
  useEffect(() => {
    if (prefersReducedMotion) {
      setPhase("open");
      return;
    }
    let raf1 = 0;
    let raf2 = 0;
    raf1 = requestAnimationFrame(() => {
      const initial = computeFlipFromOrigin(current.originRect);
      setFlipTransform(initial);
      raf2 = requestAnimationFrame(() => {
        setFlipTransform(null);
        setPhase("open");
      });
    });
    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
    };
    // Only run FLIP enter on initial mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Focus trap & initial focus
  useEffect(() => {
    closeBtnRef.current?.focus();
  }, []);

  const triggerClose = useCallback(() => {
    if (phase === "closing") return;
    setScale(1);
    setTranslate({ x: 0, y: 0 });
    setPhase("closing");
    if (!prefersReducedMotion) {
      const back = computeFlipFromOrigin(current.originRect);
      setFlipTransform(back);
    }
    window.setTimeout(() => {
      onClose();
    }, prefersReducedMotion ? 100 : ANIM_MS);
  }, [computeFlipFromOrigin, current.originRect, onClose, phase, prefersReducedMotion]);

  const resetZoom = useCallback(() => {
    setScale(1);
    setTranslate({ x: 0, y: 0 });
  }, []);

  const stepImage = useCallback(
    (delta: 1 | -1) => {
      if (images.length <= 1) return;
      resetZoom();
      setIndex((prev) => (prev + delta + images.length) % images.length);
    },
    [images.length, resetZoom],
  );

  const zoomBy = useCallback((delta: number) => {
    setScale((prev) => {
      const next = Math.max(MIN_SCALE, Math.min(MAX_SCALE, Number((prev + delta).toFixed(2))));
      if (next <= 1) setTranslate({ x: 0, y: 0 });
      return next;
    });
  }, []);

  // Keyboard navigation + focus trap inside dialog
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        triggerClose();
      } else if (e.key === "ArrowLeft" && images.length > 1) {
        e.preventDefault();
        stepImage(-1);
      } else if (e.key === "ArrowRight" && images.length > 1) {
        e.preventDefault();
        stepImage(1);
      } else if (e.key === "+" || e.key === "=") {
        e.preventDefault();
        zoomBy(0.35);
      } else if (e.key === "-") {
        e.preventDefault();
        zoomBy(-0.35);
      } else if (e.key === "0") {
        e.preventDefault();
        resetZoom();
      } else if (e.key === "Tab" && dialogRef.current) {
        const focusables = dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])',
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown, { capture: true });
    return () => window.removeEventListener("keydown", onKeyDown, { capture: true });
  }, [images.length, resetZoom, stepImage, triggerClose, zoomBy]);

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.deltaY === 0) return;
    const step = e.deltaY < 0 ? 0.25 : -0.25;
    zoomBy(step);
  };

  const handleDoubleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (scale > 1.05) {
      resetZoom();
      return;
    }
    const img = imgRef.current;
    if (img && img.clientWidth > 0 && current.naturalWidth > img.clientWidth) {
      const actualScale = Math.min(MAX_SCALE, current.naturalWidth / img.clientWidth);
      setScale(Math.max(1.75, Number(actualScale.toFixed(2))));
    } else {
      setScale(2);
    }
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size === 2) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      pinchStartRef.current = { dist, scale };
      dragStartRef.current = null;
      setIsDragging(false);
    } else if (pointersRef.current.size === 1 && scale > 1) {
      dragStartRef.current = {
        x: e.clientX,
        y: e.clientY,
        tx: translate.x,
        ty: translate.y,
      };
      setIsDragging(true);
    }
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!pointersRef.current.has(e.pointerId)) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size === 2 && pinchStartRef.current) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      if (pinchStartRef.current.dist > 0) {
        const nextScale = Math.max(
          MIN_SCALE,
          Math.min(MAX_SCALE, pinchStartRef.current.scale * (dist / pinchStartRef.current.dist)),
        );
        setScale(nextScale);
        if (nextScale <= 1) setTranslate({ x: 0, y: 0 });
      }
      return;
    }

    if (dragStartRef.current && scale > 1) {
      const dx = e.clientX - dragStartRef.current.x;
      const dy = e.clientY - dragStartRef.current.y;
      setTranslate({
        x: dragStartRef.current.tx + dx,
        y: dragStartRef.current.ty + dy,
      });
    }
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) {
      pinchStartRef.current = null;
    }
    if (pointersRef.current.size === 0) {
      dragStartRef.current = null;
      setIsDragging(false);
    }
  };

  const handleDownload = async () => {
    try {
      const res = await fetch(current.src);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const ext = current.isSvg
        ? "svg"
        : blob.type.includes("png")
          ? "png"
          : blob.type.includes("webp")
            ? "webp"
            : "jpg";
      const safeName = (current.caption || current.alt || `image-${index + 1}`)
        .slice(0, 48)
        .replace(/[^a-zA-Z0-9\u00C0-\u024F\u1E00-\u1EFF_-]+/g, "_");
      const a = document.createElement("a");
      a.href = url;
      a.download = `${safeName || "image"}.${ext}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      // ignore download error
    }
  };

  const backdropVisible = phase === "open";
  const imageTransform = flipTransform
    ? flipTransform
    : `translate(${translate.x}px, ${translate.y}px) scale(${scale})`;

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={current.caption || current.alt || "Xem hình phóng to"}
      onWheel={handleWheel}
      onClick={triggerClose}
      style={{
        transition: prefersReducedMotion ? "opacity 100ms ease" : `opacity ${ANIM_MS}ms ease`,
        opacity: backdropVisible ? 1 : 0,
      }}
      className="fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-black/80 backdrop-blur-xs select-none"
    >
      {/* Top Toolbar */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="fixed top-4 right-4 z-20 flex items-center gap-1 rounded-xl border border-white/15 bg-neutral-900/90 p-1.5 text-neutral-100 shadow-xl"
      >
        {images.length > 1 && (
          <span className="px-2 text-xs font-medium tabular-nums text-neutral-300">
            {index + 1} / {images.length}
          </span>
        )}

        <button
          type="button"
          title="Thu nhỏ (-)"
          aria-label="Thu nhỏ"
          onClick={() => zoomBy(-0.35)}
          disabled={scale <= MIN_SCALE}
          className="rounded-lg p-1.5 hover:bg-white/15 disabled:opacity-35"
        >
          <ZoomOut className="h-4 w-4" />
        </button>

        <span className="w-11 text-center text-xs font-medium tabular-nums">
          {Math.round(scale * 100)}%
        </span>

        <button
          type="button"
          title="Phóng to (+)"
          aria-label="Phóng to"
          onClick={() => zoomBy(0.35)}
          disabled={scale >= MAX_SCALE}
          className="rounded-lg p-1.5 hover:bg-white/15 disabled:opacity-35"
        >
          <ZoomIn className="h-4 w-4" />
        </button>

        <button
          type="button"
          title="Về vừa khung (0)"
          aria-label="Về vừa khung"
          onClick={resetZoom}
          className="rounded-lg p-1.5 hover:bg-white/15"
        >
          <RotateCcw className="h-4 w-4" />
        </button>

        <button
          type="button"
          title="Tải ảnh xuống"
          aria-label="Tải ảnh xuống"
          onClick={() => void handleDownload()}
          className="rounded-lg p-1.5 hover:bg-white/15"
        >
          <Download className="h-4 w-4" />
        </button>

        <div className="mx-0.5 h-4 w-px bg-white/15" />

        <button
          ref={closeBtnRef}
          type="button"
          title="Đóng (Esc)"
          aria-label="Đóng hình phóng to"
          onClick={triggerClose}
          className="rounded-lg p-1.5 hover:bg-white/15"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Previous / Next image buttons */}
      {images.length > 1 && (
        <>
          <button
            type="button"
            title="Hình trước (←)"
            aria-label="Hình trước"
            onClick={(e) => {
              e.stopPropagation();
              stepImage(-1);
            }}
            className="fixed top-1/2 left-4 z-20 -translate-y-1/2 rounded-full border border-white/15 bg-neutral-900/80 p-2.5 text-white shadow-lg hover:bg-neutral-800"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button
            type="button"
            title="Hình sau (→)"
            aria-label="Hình sau"
            onClick={(e) => {
              e.stopPropagation();
              stepImage(1);
            }}
            className="fixed top-1/2 right-4 z-20 -translate-y-1/2 rounded-full border border-white/15 bg-neutral-900/80 p-2.5 text-white shadow-lg hover:bg-neutral-800"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </>
      )}

      {/* Main Image Stage (light backing keeps transparent diagrams/SVGs readable in dark mode) */}
      <div
        onClick={(e) => e.stopPropagation()}
        onDoubleClick={handleDoubleClick}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        style={{
          transform: imageTransform,
          transition:
            isDragging || pinchStartRef.current || prefersReducedMotion
              ? "none"
              : `transform ${ANIM_MS}ms cubic-bezier(0.2, 0.8, 0.2, 1)`,
          cursor: scale > 1 ? "move" : "pointer",
          touchAction: "none",
        }}
        className="flex max-h-[88vh] max-w-[90vw] items-center justify-center rounded-lg bg-white p-2 shadow-2xl"
      >
        <img
          ref={imgRef}
          src={current.src}
          alt={current.alt || current.caption}
          draggable={false}
          className="max-h-[84vh] max-w-[88vw] object-contain"
        />
      </div>

      {/* Caption */}
      {(current.caption || current.alt) && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="fixed bottom-4 left-1/2 z-20 max-w-[80vw] -translate-x-1/2 rounded-lg border border-white/15 bg-neutral-900/90 px-4 py-2 text-center text-xs leading-relaxed text-neutral-100 shadow-lg"
        >
          {current.caption || current.alt}
        </div>
      )}
    </div>
  );
}

