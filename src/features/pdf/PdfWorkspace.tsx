// Entry point của phân hệ PDF. P0: khung thư mục ảo kiểu trình quản lý file +
// import, liệt kê và kiểm tra protocol Range 206. P1/P2 sẽ mở rộng thêm kéo thả,
// thumbnail và trình đọc pdf.js.
import { useEffect, useMemo, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import {
  ChevronDown,
  ChevronRight,
  FolderPlus,
  HardDrive,
  Plus,
  Search,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { type PdfFolder } from "@/lib/pdfApi";
import { usePdfStore } from "@/store/usePdfStore";

const fmtSize = (n: number) =>
  n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;

/** Icon thư mục kiểu trình quản lý file (vàng hổ phách, trạng thái đóng/mở). */
function FolderSvg({ open: isOpen, className = "h-4 w-4 shrink-0" }: { open?: boolean; className?: string }) {
  if (isOpen) {
    return (
      <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
        <path
          d="M3 6.5A2.5 2.5 0 0 1 5.5 4h3.67a2 2 0 0 1 1.49.67l1.17 1.33H18.5A2.5 2.5 0 0 1 21 8.5V10H5.5a2 2 0 0 0-1.92 1.45L3 13.5v-7Z"
          fill="#F59E0B"
        />
        <path
          d="M4.55 11.2A1.5 1.5 0 0 1 6 10h15.2a1.2 1.2 0 0 1 1.15 1.53l-1.9 6.65A2.5 2.5 0 0 1 18.05 20H4.5A2.5 2.5 0 0 1 2 17.5l2.55-6.3Z"
          fill="#FBBF24"
        />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        d="M3 6.5A2.5 2.5 0 0 1 5.5 4h3.67a2 2 0 0 1 1.49.67l1.17 1.33H18.5A2.5 2.5 0 0 1 21 8.5v9a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5v-11Z"
        fill="#FBBF24"
      />
      <path
        d="M3 8.5h18v9a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5v-9Z"
        fill="#F59E0B"
        fillOpacity="0.28"
      />
    </svg>
  );
}

/** Icon file PDF có góc gập và nhãn đỏ đặc trưng. */
function PdfFileSvg({ className = "h-5 w-5 shrink-0" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        d="M5 3.5A1.5 1.5 0 0 1 6.5 2H14l5 5v13.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 20.5v-17Z"
        fill="#FFFFFF"
        stroke="#DC2626"
        strokeWidth="1.4"
      />
      <path d="M14 2v4a1 1 0 0 0 1 1h4" fill="#FCA5A5" stroke="#DC2626" strokeWidth="1.2" />
      <rect x="3" y="12.5" width="15" height="6.5" rx="1.5" fill="#DC2626" />
      <text
        x="10.5"
        y="17.2"
        textAnchor="middle"
        fill="#FFFFFF"
        fontSize="5.2"
        fontWeight="700"
        fontFamily="system-ui, sans-serif"
      >
        PDF
      </text>
    </svg>
  );
}

interface FolderNode extends PdfFolder {
  children: FolderNode[];
}

function buildFolderTree(folders: PdfFolder[]): FolderNode[] {
  const map = new Map<string, FolderNode>();
  for (const f of folders) {
    map.set(f.id, { ...f, children: [] });
  }
  const roots: FolderNode[] = [];
  for (const node of map.values()) {
    if (node.parentId && map.has(node.parentId)) {
      map.get(node.parentId)!.children.push(node);
    } else {
      roots.push(node);
    }
  }
  return roots;
}

export default function PdfWorkspace() {
  const s = usePdfStore();
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  useEffect(() => {
    void s.refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const folderMap = useMemo(() => {
    const m = new Map<string, PdfFolder>();
    for (const f of s.folders) m.set(f.id, f);
    return m;
  }, [s.folders]);

  const tree = useMemo(() => buildFolderTree(s.folders), [s.folders]);

  // Đường dẫn breadcrumb cho thư mục đang chọn
  const breadcrumb = useMemo(() => {
    const chain: PdfFolder[] = [];
    let cur = s.activeFolderId ? folderMap.get(s.activeFolderId) : undefined;
    const seen = new Set<string>();
    while (cur && !seen.has(cur.id)) {
      seen.add(cur.id);
      chain.unshift(cur);
      cur = cur.parentId ? folderMap.get(cur.parentId) : undefined;
    }
    return chain;
  }, [s.activeFolderId, folderMap]);

  // Các thư mục con trực tiếp của thư mục hiện tại (hiển thị trong danh sách chính kiểu File Explorer)
  const childFolders = useMemo(
    () => s.folders.filter((f) => (f.parentId ?? null) === s.activeFolderId),
    [s.folders, s.activeFolderId],
  );

  function toggleExpand(id: string) {
    setExpanded((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  function openFolder(id: string | null) {
    if (id) {
      // Tự động mở rộng thư mục cha trên cây khi chọn
      setExpanded((prev) => {
        const next = { ...prev, [id]: true };
        let cur = folderMap.get(id);
        while (cur?.parentId) {
          next[cur.parentId] = true;
          cur = folderMap.get(cur.parentId);
        }
        return next;
      });
    }
    void s.setActiveFolder(id);
  }

  async function pickFiles() {
    const picked = await open({
      multiple: true,
      filters: [{ name: "PDF", extensions: ["pdf"] }],
    });
    if (!picked) return;
    await s.importPaths(Array.isArray(picked) ? picked : [picked]);
  }

  async function submitNewFolder(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = newFolderName.trim();
    if (!trimmed) return;
    const parentId = s.activeFolderId;
    await s.createFolder(trimmed);
    if (parentId) {
      setExpanded((prev) => ({ ...prev, [parentId]: true }));
    }
    setNewFolderName("");
    setCreatingFolder(false);
  }

  function renderTreeNodes(nodes: FolderNode[], depth = 0) {
    return nodes.map((node) => {
      const hasChildren = node.children.length > 0;
      const isExpanded = !!expanded[node.id];
      const isActive = s.activeFolderId === node.id;

      return (
        <li key={node.id}>
          <div
            className={`group flex items-center gap-1 rounded-md px-1.5 py-1 text-sm transition-colors ${
              isActive
                ? "bg-secondary font-medium text-secondary-foreground"
                : "text-foreground/80 hover:bg-accent hover:text-accent-foreground"
            }`}
            style={{ paddingLeft: `${depth * 14 + 6}px` }}
          >
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                toggleExpand(node.id);
              }}
              className={`flex h-4 w-4 shrink-0 items-center justify-center rounded hover:bg-background/50 ${
                hasChildren ? "opacity-70 hover:opacity-100" : "invisible"
              }`}
              aria-label={isExpanded ? "Thu gọn" : "Mở rộng"}
            >
              {isExpanded ? (
                <ChevronDown className="h-3.5 w-3.5" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5" />
              )}
            </button>

            <button
              type="button"
              onClick={() => openFolder(node.id)}
              className="flex min-w-0 flex-1 items-center gap-2 text-left"
            >
              <FolderSvg open={isActive || isExpanded} className="h-4 w-4 shrink-0" />
              <span className="truncate">{node.name}</span>
            </button>
          </div>

          {hasChildren && isExpanded && (
            <ul className="ml-3 border-l border-border/60 pl-0.5">
              {renderTreeNodes(node.children, depth + 1)}
            </ul>
          )}
        </li>
      );
    });
  }

  const activeFolderName = s.activeFolderId ? folderMap.get(s.activeFolderId)?.name : null;

  return (
    <div className="flex h-full gap-4">
      {/* Cây thư mục ảo kiểu File Explorer */}
      <aside className="flex w-60 shrink-0 flex-col border-r border-border pr-3">
        <div className="mb-2.5 flex items-center justify-between px-1">
          <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Thư mục PDF
          </span>
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            title={
              activeFolderName
                ? `Tạo thư mục con trong "${activeFolderName}"`
                : "Tạo thư mục gốc mới"
            }
            onClick={() => setCreatingFolder((v) => !v)}
          >
            <FolderPlus className="h-4 w-4" />
          </Button>
        </div>

        {creatingFolder && (
          <form
            onSubmit={(e) => void submitNewFolder(e)}
            className="mb-3 rounded-md border border-border bg-muted/30 p-2"
          >
            <div className="mb-1.5 truncate text-[11px] text-muted-foreground">
              Trong: <span className="font-medium text-foreground">{activeFolderName ?? "Gốc"}</span>
            </div>
            <input
              autoFocus
              type="text"
              placeholder="Tên thư mục mới…"
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  setCreatingFolder(false);
                  setNewFolderName("");
                }
              }}
              className="mb-2 w-full rounded border border-input bg-background px-2 py-1 text-xs outline-none focus:ring-1 focus:ring-ring"
            />
            <div className="flex justify-end gap-1">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-6 px-2 text-xs"
                onClick={() => {
                  setCreatingFolder(false);
                  setNewFolderName("");
                }}
              >
                Huỷ
              </Button>
              <Button type="submit" size="sm" className="h-6 px-2.5 text-xs">
                Tạo
              </Button>
            </div>
          </form>
        )}

        <nav className="flex-1 overflow-y-auto">
          <ul className="flex flex-col gap-0.5">
            <li>
              <button
                type="button"
                onClick={() => openFolder(null)}
                className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm transition-colors ${
                  s.activeFolderId === null
                    ? "bg-secondary font-medium text-secondary-foreground"
                    : "text-foreground/80 hover:bg-accent hover:text-accent-foreground"
                }`}
              >
                <HardDrive className="h-4 w-4 shrink-0 text-sky-500" />
                <span className="truncate">Tất cả tài liệu</span>
              </button>
            </li>
            {tree.length > 0 && <li className="my-1 border-t border-border/60" />}
            {renderTreeNodes(tree)}
          </ul>
        </nav>
      </aside>

      {/* Khung danh sách file & thư mục con */}
      <div className="flex min-w-0 flex-1 flex-col gap-3 overflow-y-auto">
        {/* Thanh công cụ + Breadcrumb */}
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" onClick={() => void pickFiles()}>
            <Plus className="h-4 w-4" />
            <span>Thêm PDF…</span>
          </Button>
          <div className="relative flex-1 min-w-48">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              placeholder="Tìm theo tên hoặc tác giả…"
              value={s.query}
              onChange={(e) => void s.setQuery(e.target.value)}
              className="w-full rounded-md border border-input bg-background py-1.5 pl-8 pr-3 text-sm outline-none focus:ring-1 focus:ring-ring"
            />
          </div>
        </div>

        {/* Breadcrumb đường dẫn thư mục */}
        <div className="flex items-center gap-1 rounded-md border border-border/70 bg-muted/25 px-2.5 py-1.5 text-xs text-muted-foreground">
          <button
            type="button"
            onClick={() => openFolder(null)}
            className="flex items-center gap-1 rounded px-1 py-0.5 hover:bg-accent hover:text-foreground"
          >
            <HardDrive className="h-3.5 w-3.5 text-sky-500" />
            <span>Tất cả tài liệu</span>
          </button>
          {breadcrumb.map((f) => (
            <span key={f.id} className="flex items-center gap-1">
              <ChevronRight className="h-3.5 w-3.5 opacity-60" />
              <button
                type="button"
                onClick={() => openFolder(f.id)}
                className="flex items-center gap-1 rounded px-1 py-0.5 hover:bg-accent hover:text-foreground"
              >
                <FolderSvg className="h-3.5 w-3.5" />
                <span className="font-medium text-foreground">{f.name}</span>
              </button>
            </span>
          ))}
        </div>

        {s.importProgress && (
          <p className="text-sm text-muted-foreground">
            Đang import {s.importProgress.done}/{s.importProgress.total}…
          </p>
        )}
        {s.lastImportMessage && (
          <p className="text-sm text-muted-foreground">{s.lastImportMessage}</p>
        )}
        {s.error && (
          <pre className="whitespace-pre-wrap rounded-md border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive">
            {s.error}
          </pre>
        )}

        {s.probe && (
          <pre className="overflow-x-auto rounded-md border border-border bg-muted/50 p-3 text-xs">
            {s.probe.ok ? "✅ Range 206 hoạt động" : "❌ Range có vấn đề"}
            {"\n"}
            {JSON.stringify(s.probe, null, 2)}
          </pre>
        )}

        {childFolders.length === 0 && s.documents.length === 0 && !s.loading ? (
          <div className="flex flex-col items-center justify-center gap-2 py-12 text-center text-sm text-muted-foreground">
            <PdfFileSvg className="h-10 w-10 opacity-70" />
            <p>Thư mục này chưa có tài liệu. Bấm “Thêm PDF…” để bắt đầu.</p>
          </div>
        ) : (
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted-foreground">
                <th className="py-2 pr-3 font-medium">Tên</th>
                <th className="py-2 pr-3 font-medium">Tác giả</th>
                <th className="py-2 pr-3 font-medium">Trang</th>
                <th className="py-2 pr-3 font-medium">Dung lượng</th>
                <th className="py-2 text-right font-medium" />
              </tr>
            </thead>
            <tbody>
              {childFolders.map((f) => (
                <tr
                  key={`folder-${f.id}`}
                  onClick={() => openFolder(f.id)}
                  className="cursor-pointer border-b border-border/50 transition-colors hover:bg-muted/40"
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
                  <td className="py-2 text-right" />
                </tr>
              ))}
              {s.documents.map((d) => (
                <tr
                  key={d.id}
                  className="border-b border-border/50 transition-colors hover:bg-muted/30"
                >
                  <td className="py-2 pr-3">
                    <div className="flex items-center gap-2.5 font-medium">
                      <PdfFileSvg className="h-5 w-5 shrink-0" />
                      <span className="truncate">{d.title}</span>
                    </div>
                  </td>
                  <td className="py-2 pr-3 text-muted-foreground">{d.author ?? "—"}</td>
                  <td className="py-2 pr-3 text-muted-foreground">{d.pageCount || "—"}</td>
                  <td className="py-2 pr-3 text-muted-foreground">{fmtSize(d.fileSize)}</td>
                  <td className="py-2 text-right">
                    <Button variant="outline" size="sm" onClick={() => void s.runProbe(d.id)}>
                      Kiểm tra Range
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
