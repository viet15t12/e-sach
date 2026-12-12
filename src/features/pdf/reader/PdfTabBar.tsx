// Thanh tab cho phân hệ PDF: cho phép mở nhiều file PDF song song và chuyển đổi nhanh
// giữa Thư viện (cây thư mục ảo) và từng tài liệu đang mở.

import { useEffect } from "react";
import { FolderTree, X } from "lucide-react";
import { PdfFileSvg } from "@/features/pdf/library/PdfIcons";
import { type PdfOpenTab } from "@/store/usePdfStore";

interface PdfTabBarProps {
  tabs: PdfOpenTab[];
  activeTabId: string | null; // null = Thư viện PDF
  onSelectLibrary: () => void;
  onSelectTab: (docId: string) => void;
  onCloseTab: (docId: string) => void;
}

export function PdfTabBar({
  tabs,
  activeTabId,
  onSelectLibrary,
  onSelectTab,
  onCloseTab,
}: PdfTabBarProps) {
  // Phím tắt Ctrl+W (đóng tab PDF hiện tại) và Ctrl+Tab (chuyển tab kế tiếp)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "w" && activeTabId) {
        e.preventDefault();
        onCloseTab(activeTabId);
        return;
      }
      if (e.ctrlKey && e.key === "Tab" && tabs.length > 0) {
        e.preventDefault();
        const order: (string | null)[] = [null, ...tabs.map((t) => t.docId)];
        const idx = order.indexOf(activeTabId);
        const delta = e.shiftKey ? -1 : 1;
        const next = order[(idx + delta + order.length) % order.length];
        if (next === null) onSelectLibrary();
        else onSelectTab(next);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [tabs, activeTabId, onSelectLibrary, onSelectTab, onCloseTab]);

  return (
    <div className="flex h-9 shrink-0 items-center gap-1 overflow-x-auto border-b border-border bg-muted/40 px-2 text-xs">
      {/* Tab cố định: Thư viện PDF (cây thư mục ảo) */}
      <button
        type="button"
        onClick={onSelectLibrary}
        className={`flex shrink-0 items-center gap-1.5 rounded-t-md border px-2.5 py-1.5 transition-colors ${
          activeTabId === null
            ? "border-border border-b-card bg-card font-medium text-foreground shadow-xs"
            : "border-transparent text-muted-foreground hover:bg-accent/60 hover:text-foreground"
        }`}
      >
        <FolderTree className="h-3.5 w-3.5 text-sky-500" />
        <span>Thư viện PDF</span>
      </button>

      {/* Các tab PDF đang mở */}
      {tabs.map((tab) => {
        const isActive = activeTabId === tab.docId;
        return (
          <div
            key={tab.docId}
            onClick={() => onSelectTab(tab.docId)}
            onMouseDown={(e) => {
              // Bấm chuột giữa để đóng tab nhanh
              if (e.button === 1) {
                e.preventDefault();
                onCloseTab(tab.docId);
              }
            }}
            title={tab.title}
            className={`group flex max-w-52 shrink-0 cursor-pointer items-center gap-1.5 rounded-t-md border px-2.5 py-1.5 transition-colors ${
              isActive
                ? "border-border border-b-card bg-card font-medium text-foreground shadow-xs"
                : "border-transparent text-muted-foreground hover:bg-accent/60 hover:text-foreground"
            }`}
          >
            <PdfFileSvg className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{tab.title}</span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onCloseTab(tab.docId);
              }}
              title="Đóng tab (Ctrl+W)"
              className="ml-0.5 rounded p-0.5 text-muted-foreground opacity-70 hover:bg-destructive/15 hover:text-destructive hover:opacity-100"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
