import { CloudOff, Database, Monitor, Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAppStore, type ThemeMode } from "@/store/useAppStore";

const THEME_OPTIONS: { id: ThemeMode; label: string; icon: typeof Sun }[] = [
  { id: "light", label: "Sáng", icon: Sun },
  { id: "dark", label: "Tối", icon: Moon },
  { id: "system", label: "Hệ thống", icon: Monitor },
];

export function SettingsView() {
  const theme = useAppStore((s) => s.theme);
  const setTheme = useAppStore((s) => s.setTheme);
  const appInfo = useAppStore((s) => s.appInfo);

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Cài đặt</h1>
        <p className="text-sm text-muted-foreground">
          Cấu hình giao diện, lưu trữ cục bộ và điểm mở rộng đồng bộ.
        </p>
      </div>

      <div className="rounded-lg border bg-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-medium">Giao diện ứng dụng</p>
            <p className="text-sm text-muted-foreground">
              Chọn Sáng, Tối hoặc tự động theo giao diện hệ thống (lưu vào SQLite)
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            {THEME_OPTIONS.map(({ id, label, icon: Icon }) => (
              <Button
                key={id}
                variant={theme === id ? "default" : "outline"}
                size="sm"
                onClick={() => void setTheme(id)}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{label}</span>
              </Button>
            ))}
          </div>
        </div>
      </div>

      <div className="rounded-lg border bg-card p-5 space-y-2">
        <div className="flex items-center gap-2 font-medium">
          <Database className="h-4 w-4 text-muted-foreground" />
          <span>Trạng thái cơ sở dữ liệu cục bộ</span>
        </div>
        {appInfo ? (
          <dl className="grid gap-1 text-sm text-muted-foreground">
            <div>
              <dt className="inline font-medium text-foreground">Phiên bản: </dt>
              <dd className="inline">{appInfo.version}</dd>
            </div>
            <div>
              <dt className="inline font-medium text-foreground">Schema: </dt>
              <dd className="inline">v{appInfo.schemaVersion}</dd>
            </div>
            <div>
              <dt className="inline font-medium text-foreground">Device ID: </dt>
              <dd className="inline font-mono text-xs">{appInfo.deviceId}</dd>
            </div>
            <div>
              <dt className="inline font-medium text-foreground">Đường dẫn DB: </dt>
              <dd className="inline font-mono text-xs break-all">{appInfo.dbPath}</dd>
            </div>
          </dl>
        ) : (
          <p className="text-sm text-muted-foreground">
            Đang chạy ở chế độ trình duyệt (không có runtime Tauri).
          </p>
        )}
      </div>

      <div className="rounded-lg border bg-card p-5 space-y-1 opacity-75">
        <div className="flex items-center gap-2 font-medium">
          <CloudOff className="h-4 w-4 text-muted-foreground" />
          <span>Tài khoản &amp; Đồng bộ</span>
          <span className="ml-2 rounded bg-secondary px-2 py-0.5 text-xs text-secondary-foreground">
            Sắp có
          </span>
        </div>
        <p className="text-sm text-muted-foreground">
          Liên kết Google và đồng bộ Google Drive được tạm hoãn cho phiên bản sau (M6+).
        </p>
      </div>
    </section>
  );
}

