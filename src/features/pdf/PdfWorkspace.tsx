// Entry point của phân hệ PDF. P0: khung tối thiểu để import, liệt kê và kiểm tra
// protocol Range trên nền tảng hiện tại. P1/P2 sẽ thay thân bằng Library/Reader thật.
import { useEffect } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { usePdfStore } from "../../store/usePdfStore";

const fmtSize = (n: number) =>
  n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;

export default function PdfWorkspace() {
  const s = usePdfStore();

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

  return (
    <div style={{ display: "flex", height: "100%", fontFamily: "system-ui, sans-serif" }}>
      <aside style={{ width: 220, borderRight: "1px solid #8884", padding: 12, overflow: "auto" }}>
        <strong>Tài liệu PDF</strong>
        <ul style={{ listStyle: "none", padding: 0, margin: "12px 0" }}>
          <li>
            <button
              onClick={() => void s.setActiveFolder(null)}
              style={{ fontWeight: s.activeFolderId === null ? 700 : 400 }}
            >
              Tất cả tài liệu
            </button>
          </li>
          {s.folders.map((f) => (
            <li key={f.id} style={{ paddingLeft: f.parentId ? 12 : 0 }}>
              <button
                onClick={() => void s.setActiveFolder(f.id)}
                style={{ fontWeight: s.activeFolderId === f.id ? 700 : 400 }}
              >
                {f.name}
              </button>
            </li>
          ))}
        </ul>
        <button
          onClick={() => {
            const name = window.prompt("Tên thư mục mới");
            if (name) void s.createFolder(name);
          }}
        >
          + Thư mục
        </button>
      </aside>

      <main style={{ flex: 1, padding: 12, overflow: "auto" }}>
        <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
          <button onClick={() => void pickFiles()}>Thêm PDF…</button>
          <input
            placeholder="Tìm theo tên/tác giả"
            value={s.query}
            onChange={(e) => void s.setQuery(e.target.value)}
            style={{ flex: 1 }}
          />
        </div>

        {s.importProgress && (
          <p>
            Đang import {s.importProgress.done}/{s.importProgress.total}…
          </p>
        )}
        {s.lastImportMessage && <p>{s.lastImportMessage}</p>}
        {s.error && <pre style={{ color: "crimson", whiteSpace: "pre-wrap" }}>{s.error}</pre>}

        {s.probe && (
          <pre style={{ background: "#8881", padding: 8 }}>
            {s.probe.ok ? "✅ Range 206 hoạt động" : "❌ Range có vấn đề"}
            {"\n"}
            {JSON.stringify(s.probe, null, 2)}
          </pre>
        )}

        {s.documents.length === 0 && !s.loading ? (
          <p>Chưa có tài liệu. Bấm “Thêm PDF…” để bắt đầu.</p>
        ) : (
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr style={{ textAlign: "left" }}>
                <th>Tên</th>
                <th>Tác giả</th>
                <th>Trang</th>
                <th>Dung lượng</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {s.documents.map((d) => (
                <tr key={d.id}>
                  <td>{d.title}</td>
                  <td>{d.author ?? "—"}</td>
                  <td>{d.pageCount || "—"}</td>
                  <td>{fmtSize(d.fileSize)}</td>
                  <td>
                    <button onClick={() => void s.runProbe(d.id)}>Kiểm tra Range</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </main>
    </div>
  );
}
