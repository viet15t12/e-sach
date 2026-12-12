// Entry point của phân hệ PDF. P0: khung tối thiểu để import, liệt kê và kiểm tra
// protocol Range trên nền tảng hiện tại. P1/P2 sẽ thay thân bằng Library/Reader thật.
import { useEffect, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { FolderPlus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { usePdfStore } from "@/store/usePdfStore";

const fmtSize = (n: number) =>
  n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;

export default function PdfWorkspace() {
  const s = usePdfStore();
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");

  useEffect(() => {
    void s.refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
    await s.createFolder(trimmed);
    setNewFolderName("");
    setCreatingFolder(false);
  }

  return (
    <div className="flex h-full gap-4">
      <aside className="flex w-56 shrink-0 flex-col border-r border-border pr-4">
        <div className="mb-3 flex items-center justify-between">
          <strong className="text-sm font-semibold">Tài liệu PDF</strong>
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            title="Tạo thư mục mới"
            onClick={() => setCreatingFolder((v) => !v)}
          >
            <FolderPlus className="h-4 w-4" />
          </Button>
        </div>

        {creatingFolder && (
          <form onSubmit={(e) => void submitNewFolder(e)} className="mb-3 flex flex-col gap-1.5">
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
              className="w-full rounded-md border border-input bg-background px-2.5 py-1.5 text-sm outline-none focus:ring-1 focus:ring-ring"
            />
            <div className="flex justify-end gap-1.5">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 px-2 text-xs"
                onClick={() => {
                  setCreatingFolder(false);
                  setNewFolderName("");
                }}
              >
                Huỷ
              </Button>
              <Button type="submit" size="sm" className="h-7 px-2.5 text-xs">
                Tạo
              </Button>
            </div>
          </form>
        )}

        <ul className="flex flex-1 flex-col gap-1 overflow-y-auto">
          <li>
            <button
              type="button"
              onClick={() => void s.setActiveFolder(null)}
              className={`w-full rounded-md px-2.5 py-1.5 text-left text-sm transition-colors ${
                s.activeFolderId === null
                  ? "bg-secondary font-medium text-secondary-foreground"
                  : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
              }`}
            >
              Tất cả tài liệu
            </button>
          </li>
          {s.folders.map((f) => (
            <li key={f.id} style={{ paddingLeft: f.parentId ? 12 : 0 }}>
              <button
                type="button"
                onClick={() => void s.setActiveFolder(f.id)}
                className={`w-full truncate rounded-md px-2.5 py-1.5 text-left text-sm transition-colors ${
                  s.activeFolderId === f.id
                    ? "bg-secondary font-medium text-secondary-foreground"
                    : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
                }`}
              >
                {f.name}
              </button>
            </li>
          ))}
        </ul>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col gap-3 overflow-y-auto">
        <div className="flex items-center gap-2">
          <Button size="sm" onClick={() => void pickFiles()}>
            <Plus className="h-4 w-4" />
            <span>Thêm PDF…</span>
          </Button>
          <input
            type="text"
            placeholder="Tìm theo tên/tác giả…"
            value={s.query}
            onChange={(e) => void s.setQuery(e.target.value)}
            className="flex-1 rounded-md border border-input bg-background px-3 py-1.5 text-sm outline-none focus:ring-1 focus:ring-ring"
          />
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

        {s.documents.length === 0 && !s.loading ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            Chưa có tài liệu. Bấm “Thêm PDF…” để bắt đầu.
          </p>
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
              {s.documents.map((d) => (
                <tr key={d.id} className="border-b border-border/50 hover:bg-muted/30">
                  <td className="py-2 pr-3 font-medium">{d.title}</td>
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
