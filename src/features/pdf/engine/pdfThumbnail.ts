// Sinh thumbnail trang 1 cho tài liệu PDF bằng pdfjs-dist (Web Worker + Range 206)
// rồi lưu cache lên đĩa qua `pdf_save_thumbnail`. Giới hạn đồng thời tối đa 2 tác vụ
// và giải phóng canvas ngay để giữ RAM thấp trên WebKitGTK.

import * as pdfjsLib from "pdfjs-dist";
import { pdfApi, pdfDocUrl } from "@/lib/pdfApi";

let workerConfigured = false;
function ensureWorker() {
  if (workerConfigured) return;
  pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
    "pdfjs-dist/build/pdf.worker.min.mjs",
    import.meta.url,
  ).toString();
  workerConfigured = true;
}

const MAX_CONCURRENCY = 2;
const inFlight = new Set<string>();
const failedIds = new Set<string>();
const queue: { docId: string; onSaved?: (thumbPath: string) => void }[] = [];
let activeCount = 0;

function canvasToBytes(canvas: HTMLCanvasElement): Promise<Uint8Array | null> {
  return new Promise((resolve) => {
    canvas.toBlob(
      (blob) => {
        if (blob && blob.size > 0) {
          void blob.arrayBuffer().then((ab) => resolve(new Uint8Array(ab)));
          return;
        }
        // Fallback PNG nếu WebView không hỗ trợ mã hoá WebP
        canvas.toBlob(
          (pngBlob) => {
            if (!pngBlob) {
              resolve(null);
              return;
            }
            void pngBlob.arrayBuffer().then((ab) => resolve(new Uint8Array(ab)));
          },
          "image/png",
        );
      },
      "image/webp",
      0.82,
    );
  });
}

async function generateOne(docId: string): Promise<string | null> {
  ensureWorker();
  const loadingTask = pdfjsLib.getDocument({
    url: pdfDocUrl(docId),
    disableAutoFetch: true,
    disableStream: false,
    rangeChunkSize: 65536,
  });

  let pdfDoc: pdfjsLib.PDFDocumentProxy | null = null;
  const canvas = document.createElement("canvas");
  try {
    pdfDoc = await loadingTask.promise;
    const page = await pdfDoc.getPage(1);
    const baseViewport = page.getViewport({ scale: 1 });
    const targetWidth = 320;
    const scale = Math.min(targetWidth / baseViewport.width, 480 / baseViewport.height);
    const viewport = page.getViewport({ scale: Math.max(scale, 0.2) });

    canvas.width = Math.max(1, Math.round(viewport.width));
    canvas.height = Math.max(1, Math.round(viewport.height));

    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) return null;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await page.render({ canvasContext: ctx, canvas, viewport }).promise;
    page.cleanup();

    const bytes = await canvasToBytes(canvas);
    if (!bytes || bytes.length === 0) return null;
    return await pdfApi.saveThumbnail(docId, bytes);
  } catch {
    failedIds.add(docId);
    return null;
  } finally {
    // Giải phóng bộ nhớ canvas và tài liệu ngay lập tức (spec mục 2.4)
    canvas.width = 0;
    canvas.height = 0;
    if (pdfDoc) {
      await pdfDoc.cleanup().catch(() => {});
    }
    await loadingTask.destroy().catch(() => {});
  }
}

function pumpQueue() {
  while (activeCount < MAX_CONCURRENCY && queue.length > 0) {
    const job = queue.shift()!;
    activeCount += 1;
    void generateOne(job.docId)
      .then((savedPath) => {
        if (savedPath && job.onSaved) {
          job.onSaved(savedPath);
        }
      })
      .finally(() => {
        inFlight.delete(job.docId);
        activeCount -= 1;
        pumpQueue();
      });
  }
}

/** Đưa một tài liệu vào hàng đợi sinh thumbnail nếu chưa có trên đĩa. */
export function enqueuePdfThumbnail(docId: string, onSaved?: (thumbPath: string) => void) {
  if (inFlight.has(docId) || failedIds.has(docId)) return;
  inFlight.add(docId);
  queue.push({ docId, onSaved });
  pumpQueue();
}

/** Xoá trạng thái lỗi khi người dùng định vị lại file gốc (relink). */
export function resetThumbnailFailure(docId: string) {
  failedIds.delete(docId);
}
