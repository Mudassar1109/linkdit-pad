import { Sun, Moon, Settings } from "lucide-react";
import { cn } from "@/lib/utils";
import { useSettingsStore } from "@/store/useSettingsStore";
import { useThemeStore } from "@/store/useThemeStore";
import appLogo from "../../../src-tauri/icons/icon-32.png";
import { useI18n } from "@/store/useI18nStore";

/**
 * Lightweight application identity bar. Native window controls are provided
 * by the operating system so the app header does not duplicate them.
 */
export function TitleBar() {
  const { t } = useI18n();
  const resolvedMode = useThemeStore((s) => s.resolvedMode);
  const setThemeMode = useThemeStore((s) => s.setThemeMode);
  const toggleSettings = useSettingsStore((s) => s.toggle);

  return (
    <header
      data-tauri-drag-region
      className="typodocs-titlebar flex h-11 shrink-0 select-none items-center justify-between glass-surface border-b border-border/80"
    >
      <div data-tauri-drag-region className="flex min-w-0 items-center gap-3 px-3.5">
        <img
          src={appLogo}
          alt=""
          aria-hidden
          draggable={false}
          className="h-[21px] w-[21px] shrink-0 rounded-md object-contain shadow-sm ring-1 ring-border/50"
        />
        <span className="truncate text-[13px] font-bold tracking-[-0.02em] text-foreground">
          {t("titlebar.appName")}
        </span>
        <span className="hidden h-3 w-px shrink-0 bg-border/80 md:block" aria-hidden />
        <span className="hidden truncate text-[10px] font-medium tracking-wide text-muted-foreground md:block">
          {t("titlebar.tagline")}
        </span>
      </div>

      <div className="flex h-full shrink-0 items-center">
        <TitleBarButton
          label={t("titlebar.toggleTheme")}
          onClick={() => setThemeMode(resolvedMode === "dark" ? "light" : "dark")}
        >
          {resolvedMode === "dark" ? <Sun size={14} /> : <Moon size={14} />}
        </TitleBarButton>
        <TitleBarButton label={t("titlebar.settings")} onClick={toggleSettings}>
          <Settings size={14} />
        </TitleBarButton>
      </div>
    </header>
  );
}

function TitleBarButton({
  children,
  onClick,
  label,
}: {
  children: React.ReactNode;
  onClick: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className={cn(
        "flex h-full w-10 items-center justify-center text-muted-foreground transition-colors duration-150 hover:bg-muted hover:text-foreground"
      )}
    >
      {children}
    </button>
  );
}
