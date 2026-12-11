import { AlignJustify, AlignLeft, Minus, Plus, X } from "lucide-react";
import {
  READER_FONTS,
  READER_THEMES,
} from "@/features/reader/readerStyles";
import type {
  ReaderFontFamily,
  ReaderSettings,
  ReaderTheme,
} from "@/store/useAppStore";

interface AppearancePanelProps {
  settings: ReaderSettings;
  onChange: (patch: Partial<ReaderSettings>) => void;
  onClose: () => void;
  style?: React.CSSProperties;
}

export function AppearancePanel({
  settings,
  onChange,
  onClose,
  style,
}: AppearancePanelProps) {
  return (
    <div
      style={style}
      className="absolute top-14 right-4 z-30 w-80 rounded-xl border p-4 shadow-xl space-y-4"
    >
      <div className="flex items-center justify-between">
        <span className="text-sm font-semibold">Giao diện đọc</span>
        <button
          type="button"
          aria-label="Đóng bảng tuỳ chỉnh"
          onClick={onClose}
          className="rounded p-1 opacity-70 hover:opacity-100"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Theme */}
      <div className="space-y-1.5">
        <label className="text-xs font-medium opacity-75">Chủ đề</label>
        <div className="grid grid-cols-3 gap-2">
          {(Object.keys(READER_THEMES) as ReaderTheme[]).map((key) => {
            const t = READER_THEMES[key];
            const active = settings.theme === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => onChange({ theme: key })}
                style={{ backgroundColor: t.bg, color: t.fg, borderColor: t.border }}
                className={`rounded-md border px-2 py-2 text-xs font-medium transition-all ${
                  active ? "ring-2 ring-blue-500" : "opacity-85 hover:opacity-100"
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Flow & Columns */}
      <div className="space-y-1.5">
        <label className="text-xs font-medium opacity-75">Bố cục</label>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => onChange({ flow: "paginated" })}
            className={`rounded-md border px-2 py-1.5 text-xs font-medium ${
              settings.flow === "paginated" ? "ring-2 ring-blue-500" : "opacity-75"
            }`}
          >
            Phân trang
          </button>
          <button
            type="button"
            onClick={() => onChange({ flow: "scrolled" })}
            className={`rounded-md border px-2 py-1.5 text-xs font-medium ${
              settings.flow === "scrolled" ? "ring-2 ring-blue-500" : "opacity-75"
            }`}
          >
            Cuộn liên tục
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2 pt-1">
          <button
            type="button"
            onClick={() => onChange({ flow: "paginated", columns: 1 })}
            className={`rounded-md border px-2 py-1.5 text-xs font-medium ${
              settings.flow === "paginated" && settings.columns === 1
                ? "ring-2 ring-blue-500"
                : "opacity-75"
            }`}
          >
            1 trang
          </button>
          <button
            type="button"
            onClick={() => onChange({ flow: "paginated", columns: 2 })}
            className={`rounded-md border px-2 py-1.5 text-xs font-medium ${
              settings.flow === "paginated" && settings.columns === 2
                ? "ring-2 ring-blue-500"
                : "opacity-75"
            }`}
          >
            2 trang (chia đôi)
          </button>
        </div>
      </div>

      {/* Font family */}
      <div className="space-y-1.5">
        <label className="text-xs font-medium opacity-75">Font chữ</label>
        <div className="grid grid-cols-4 gap-1.5">
          {(Object.keys(READER_FONTS) as ReaderFontFamily[]).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => onChange({ fontFamily: key })}
              className={`rounded-md border px-2 py-1.5 text-xs font-medium ${
                settings.fontFamily === key ? "ring-2 ring-blue-500" : "opacity-75"
              }`}
            >
              {READER_FONTS[key].label}
            </button>
          ))}
        </div>
      </div>

      {/* Font size */}
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium opacity-75">Cỡ chữ</span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-label="Giảm cỡ chữ"
            onClick={() => onChange({ fontSize: Math.max(13, settings.fontSize - 1) })}
            className="rounded border p-1 hover:bg-black/5"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <span className="w-11 text-center text-xs tabular-nums">{settings.fontSize}px</span>
          <button
            type="button"
            aria-label="Tăng cỡ chữ"
            onClick={() => onChange({ fontSize: Math.min(28, settings.fontSize + 1) })}
            className="rounded border p-1 hover:bg-black/5"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Line height */}
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium opacity-75">Giãn dòng</span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-label="Giảm giãn dòng"
            onClick={() =>
              onChange({
                lineHeight: Math.max(1.2, Number((settings.lineHeight - 0.1).toFixed(2))),
              })
            }
            className="rounded border p-1 hover:bg-black/5"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <span className="w-11 text-center text-xs tabular-nums">
            {settings.lineHeight.toFixed(2)}
          </span>
          <button
            type="button"
            aria-label="Tăng giãn dòng"
            onClick={() =>
              onChange({
                lineHeight: Math.min(2.2, Number((settings.lineHeight + 0.1).toFixed(2))),
              })
            }
            className="rounded border p-1 hover:bg-black/5"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Column width */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium opacity-75">Độ rộng vùng đọc</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label="Thu hẹp cột"
              onClick={() =>
                onChange({
                  maxWidth:
                    settings.maxWidth === 0
                      ? 1440
                      : Math.max(560, settings.maxWidth - 80),
                })
              }
              className="rounded border p-1 hover:bg-black/5"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <span className="w-12 text-center text-xs tabular-nums">
              {settings.maxWidth === 0 ? "100%" : `${settings.maxWidth}px`}
            </span>
            <button
              type="button"
              aria-label="Mở rộng cột"
              onClick={() =>
                onChange({
                  maxWidth:
                    settings.maxWidth === 0
                      ? 0
                      : settings.maxWidth >= 1600
                        ? 0
                        : settings.maxWidth + 80,
                })
              }
              className="rounded border p-1 hover:bg-black/5"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          {[
            { label: "Vừa", value: 960 },
            { label: "Rộng", value: 1280 },
            { label: "Rất rộng", value: 1520 },
            { label: "Toàn bộ", value: 0 },
          ].map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => onChange({ maxWidth: preset.value })}
              className={`rounded-md border px-1.5 py-1 text-[11px] font-medium ${
                settings.maxWidth === preset.value ? "ring-2 ring-blue-500" : "opacity-75"
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      {/* Alignment */}
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium opacity-75">Căn lề</span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            aria-label="Căn trái"
            onClick={() => onChange({ textAlign: "left" })}
            className={`rounded border p-1.5 ${
              settings.textAlign === "left" ? "ring-2 ring-blue-500" : "opacity-75"
            }`}
          >
            <AlignLeft className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            aria-label="Căn đều"
            onClick={() => onChange({ textAlign: "justify" })}
            className={`rounded border p-1.5 ${
              settings.textAlign === "justify" ? "ring-2 ring-blue-500" : "opacity-75"
            }`}
          >
            <AlignJustify className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}

