// Kiểu payload chuẩn hoá 0..1 và tiện ích chú thích PDF (bao gồm Ramer–Douglas–Peucker cho vẽ tay).

export type PdfAnnotationTool =
  | "select"
  | "note"
  | "textbox"
  | "ink"
  | "eraser"
  | "rect"
  | "arrow"
  | "line"
  | "image";

export const PDF_ANNOTATION_COLORS = [
  { hex: "#FDE047", label: "Vàng" },
  { hex: "#86EFAC", label: "Xanh lá" },
  { hex: "#93C5FD", label: "Xanh dương" },
  { hex: "#F9A8D4", label: "Hồng" },
  { hex: "#FDBA74", label: "Cam" },
  { hex: "#D8B4FE", label: "Tím" },
] as const;

export interface NormRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface NormPoint {
  x: number;
  y: number;
}

export interface HighlightPayload {
  rects: NormRect[];
}

export interface NotePayload {
  x: number;
  y: number;
}

export interface TextBoxPayload {
  x: number;
  y: number;
  w: number;
  h: number;
  fontSize: number; // điểm pt tương đối ở zoom 1.0
  bg: "transparent" | "white";
}

export interface InkPayload {
  points: NormPoint[];
  strokeWidth: number;
}

export interface ShapePayload {
  kind: "rect" | "arrow" | "line";
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  strokeWidth: number;
}

export interface ImagePayload {
  x: number;
  y: number;
  w: number;
  h: number;
  dataUrl: string;
}

export function safeParsePayload<T>(json: string): T | null {
  try {
    return JSON.parse(json) as T;
  } catch {
    return null;
  }
}

/** Đơn giản hoá tập điểm nét vẽ tay theo thuật toán Ramer–Douglas–Peucker (spec mục 3.3). */
export function rdpSimplify(points: NormPoint[], epsilon = 0.0025): NormPoint[] {
  if (points.length <= 2) return points;

  let maxDist = 0;
  let maxIdx = 0;
  const first = points[0];
  const last = points[points.length - 1];

  for (let i = 1; i < points.length - 1; i++) {
    const d = pointToSegmentDistance(points[i], first, last);
    if (d > maxDist) {
      maxDist = d;
      maxIdx = i;
    }
  }

  if (maxDist > epsilon) {
    const left = rdpSimplify(points.slice(0, maxIdx + 1), epsilon);
    const right = rdpSimplify(points.slice(maxIdx), epsilon);
    return [...left.slice(0, -1), ...right];
  }
  return [first, last];
}

function pointToSegmentDistance(p: NormPoint, a: NormPoint, b: NormPoint): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(p.x - a.x, p.y - a.y);
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq));
  const projX = a.x + t * dx;
  const projY = a.y + t * dy;
  return Math.hypot(p.x - projX, p.y - projY);
}

/** Chuyển tập điểm 0..1 sang chuỗi SVG path trên viewBox 0 0 1000 1000. */
export function pointsToSvgPath(points: NormPoint[]): string {
  if (points.length === 0) return "";
  const first = points[0];
  let d = `M ${(first.x * 1000).toFixed(1)} ${(first.y * 1000).toFixed(1)}`;
  for (let i = 1; i < points.length; i++) {
    d += ` L ${(points[i].x * 1000).toFixed(1)} ${(points[i].y * 1000).toFixed(1)}`;
  }
  return d;
}

export function clamp01(v: number): number {
  return Math.min(1, Math.max(0, v));
}

