import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, Monitor, Palette, Type, Edit3, Keyboard, DatabaseBackup } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useSettingsStore } from "@/store/useSettingsStore";
import { useBackupStore } from "@/store/useBackupStore";
import { useI18n, useI18nStore } from "@/store/useI18nStore";
import { LANGUAGES } from "@/i18n/languages";
import { cn } from "@/lib/utils";

interface SettingsDialogProps {
  isOpen: boolean;
  onClose: () => void;
}

const SECTIONS = [
  { id: "general", labelKey: "settings.nav.general", icon: Monitor },
  { id: "appearance", labelKey: "settings.nav.appearance", icon: Palette },
  { id: "fonts", labelKey: "settings.nav.fonts", icon: Type },
  { id: "editor", labelKey: "settings.nav.editor", icon: Edit3 },
  { id: "backup", labelKey: "settings.nav.backup", icon: DatabaseBackup },
  { id: "shortcuts", labelKey: "settings.nav.shortcuts", icon: Keyboard },
];





export function SettingsPanel({ isOpen, onClose }: SettingsDialogProps) {
  const { t } = useI18n();
  const [activeSection, setActiveSection] = useState("general");
  const { general, appearance, editor, setGeneral, setAppearance, setEditor } = useSettingsStore();
  const themeMode = useThemeStore((s) => s.themeMode);
  const themeId = useThemeStore((s) => s.themeId);
  const accentId = useThemeStore((s) => s.accentId);
  const setThemeMode = useThemeStore((s) => s.setThemeMode);
  const setTheme = useThemeStore((s) => s.setTheme);
  const setAccent = useThemeStore((s) => s.setAccent);
  const layoutThemeId = useThemeStore((s) => s.layoutThemeId);
  const setLayoutTheme = useThemeStore((s) => s.setLayoutTheme);
  const hasVipThemes = useAuthStore((s) => s.entitlements.includes("themes.vip"));

  useEffect(() => {
    if (!isOpen) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 bg-black/40 backdrop-blur-sm"
            onClick={onClose}
          />
          <div className="absolute inset-6 flex items-center justify-center pointer-events-none">
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              transition={{ duration: 0.15 }}
              role="dialog"
              aria-modal="true"
              aria-label={t("settings.ariaLabel")}
              className="pointer-events-auto flex rounded-xl border border-border bg-card shadow-panel overflow-hidden"
              style={{
                width: 700,
                height: "min(80vh, calc(100vh - 48px))",
                maxWidth: "calc(100vw - 48px)",
              }}
            >
            <div className="flex w-48 shrink-0 flex-col border-r border-border bg-muted/20 p-2">
              {SECTIONS.map((section) => (
                <button
                  key={section.id}
                  onClick={() => setActiveSection(section.id)}
                  className={cn(
                    "flex items-center gap-2 rounded-lg px-3 py-2 text-sm transition-colors",
                    activeSection === section.id
                      ? "bg-muted text-foreground font-medium"
                      : "text-muted-foreground hover:bg-muted/50"
                  )}
                >
                  <section.icon size={16} />
                  {t(section.labelKey)}
                </button>
              ))}
            </div>

            <div className="flex flex-1 flex-col overflow-hidden">
              <div className="flex items-center justify-between border-b border-border px-4 py-3">
                <h2 className="text-sm font-semibold text-foreground">
                  {t(SECTIONS.find((s) => s.id === activeSection)?.labelKey ?? "settings.ariaLabel")}
                </h2>
                <button
                  onClick={onClose}
                  className="flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
                  aria-label={t("settings.close")}
                >
                  <X size={16} />
                </button>
              </div>
              <ScrollArea className="flex-1 p-4">
                {activeSection === "general" && (
                  <div className="space-y-4">
                    <SettingsSection title={t("settings.general.title")}>
                      <SettingsRow label={t("settings.general.language")} description={t("settings.general.languageDesc")}>
                        <select className="rounded-md border border-input bg-background px-2 py-1 text-sm text-foreground" value={general.language} onChange={(e) => useI18nStore.getState().setLanguage(e.target.value)}>
                          {LANGUAGES.map((lang) => (
                            <option key={lang.code} value={lang.code}>{lang.nativeName} ({lang.name})</option>
                          ))}
                        </select>
                      </SettingsRow>
                      <SettingsRow label={t("settings.general.autoUpdate")} description={t("settings.general.autoUpdateDesc")}>
                        <Switch checked={general.autoUpdate} onCheckedChange={(c) => setGeneral({ autoUpdate: c })} />
                      </SettingsRow>
                      <SettingsRow label={t("settings.general.telemetry")} description={t("settings.general.telemetryDesc")}>
                        <Switch checked={general.telemetry} onCheckedChange={(c) => setGeneral({ telemetry: c })} />
                      </SettingsRow>
                      <SettingsRow label={t("settings.general.startup")} description={t("settings.general.startupDesc")}>
                        <select className="rounded-md border border-input bg-background px-2 py-1 text-sm text-foreground" value={general.startupBehavior} onChange={(e) => setGeneral({ startupBehavior: e.target.value as "new-document" | "restore" | "blank" })}>
                          <option value="new-document">{t("settings.general.newDocument")}</option>
                          <option value="restore">{t("settings.general.restoreLastSession")}</option>
                          <option value="blank">{t("settings.general.blank")}</option>
                        </select>
                      </SettingsRow>
                    </SettingsSection>
                  </div>
                )}

                {activeSection === "appearance" && (
                  <div className="space-y-4">
                    <SettingsSection title={t("settings.appearance.window")}>
                      <SettingsRow label={t("settings.appearance.cornerRadius")} description={t("settings.appearance.cornerRadiusDesc")}>
                        <input type="range" min="4" max="24" value={appearance.cornerRadius} onChange={(e) => setAppearance({ cornerRadius: parseInt(e.target.value) })} className="w-24" />
                      </SettingsRow>
                      <SettingsRow label={t("settings.appearance.animationSpeed")} description={t("settings.appearance.animationSpeedDesc")}>
                        <select className="rounded-md border border-input bg-background px-2 py-1 text-sm text-foreground" value={appearance.animationSpeed} onChange={(e) => setAppearance({ animationSpeed: e.target.value as "off" | "reduced" | "normal" | "fast" })}>
                          <option value="off">{t("settings.appearance.off")}</option>
                          <option value="reduced">{t("settings.appearance.reduced")}</option>
                          <option value="normal">{t("settings.appearance.normal")}</option>
                          <option value="fast">{t("settings.appearance.fast")}</option>
                        </select>
                      </SettingsRow>
                      <SettingsRow label={t("settings.appearance.statusBar")} description={t("settings.appearance.showStatusBarDesc")}>
                        <Switch checked={appearance.showStatusBar} onCheckedChange={(c) => setAppearance({ showStatusBar: c })} />
                      </SettingsRow>
                    </SettingsSection>
                  </div>
                )}

                {activeSection === "editor" && (
                  <div className="space-y-4">
                    <SettingsSection title={t("settings.editor.behaviorTitle")}>
                      <SettingsRow label={t("settings.editor.tabSize")} description={t("settings.editor.tabSizeDesc")}>
                        <select className="rounded-md border border-input bg-background px-2 py-1 text-sm text-foreground" value={editor.tabSize} onChange={(e) => setEditor({ tabSize: parseInt(e.target.value) })}>
                          {[2, 4, 6, 8].map((n) => <option key={n} value={n}>{n}</option>)}
                        </select>
                      </SettingsRow>
                      <SettingsRow label={t("settings.editor.wordWrap")} description={t("settings.editor.wordWrapDesc")}>
                        <Switch checked={editor.wordWrap} onCheckedChange={(c) => setEditor({ wordWrap: c })} />
                      </SettingsRow>
                      <SettingsRow label={t("settings.editor.lineNumbers")} description={t("settings.editor.lineNumbersDesc")}>
                        <Switch checked={editor.lineNumbers} onCheckedChange={(c) => setEditor({ lineNumbers: c })} />
                      </SettingsRow>
                      <SettingsRow label={t("settings.editor.minimap")} description={t("settings.editor.minimapDesc")}>
                        <Switch checked={editor.minimap} onCheckedChange={(c) => setEditor({ minimap: c })} />
                      </SettingsRow>
                      <SettingsRow label={t("settings.editor.spellCheck")} description={t("settings.editor.spellCheckDesc")}>
                        <Switch checked={editor.spellCheck} onCheckedChange={(c) => setEditor({ spellCheck: c })} />
                      </SettingsRow>
                    </SettingsSection>
                    <SettingsSection title={t("settings.editor.saveTitle")}>
                      <SettingsRow label={t("settings.editor.autoSave")} description={t("settings.editor.autoSaveDesc")}>
                        <Switch checked={editor.autoSave} onCheckedChange={(c) => setEditor({ autoSave: c })} />
                      </SettingsRow>
                      {editor.autoSave && (
                        <SettingsRow label={t("settings.editor.autoSaveDelay")} description={t("settings.editor.autoSaveDelayDesc")}>
                          <select className="rounded-md border border-input bg-background px-2 py-1 text-sm text-foreground" value={editor.autoSaveDelay} onChange={(e) => setEditor({ autoSaveDelay: parseInt(e.target.value) })}>
                            <option value={1000}>{t("settings.editor.autoSaveDelayValue", { count: 1 })}</option>
                            <option value={3000}>{t("settings.editor.autoSaveDelayValue", { count: 3 })}</option>
                            <option value={5000}>{t("settings.editor.autoSaveDelayValue", { count: 5 })}</option>
                            <option value={10000}>{t("settings.editor.autoSaveDelayValue", { count: 10 })}</option>
                          </select>
                        </SettingsRow>
                      )}
                    </SettingsSection>
                  </div>
                )}

                {activeSection === "backup" && <BackupSettingsSection />}

                {activeSection === "shortcuts" && (
                  <div className="space-y-4">
                    <SettingsSection title={t("settings.shortcuts.title")}>
                      {useSettingsStore.getState().shortcuts.map((sc, idx) => (
                        <div key={idx} className="flex items-center justify-between py-1">
                          <span className="text-sm text-foreground">{sc.labelKey ? t(sc.labelKey) : sc.label}</span>
                          <kbd className="rounded border border-border bg-muted px-2 py-0.5 text-xs font-mono text-muted-foreground">
                            {[sc.ctrl && "Ctrl", sc.shift && "Shift", sc.alt && "Alt", sc.key].filter(Boolean).join("+")}
                          </kbd>
                        </div>
                      ))}
                    </SettingsSection>
                  </div>
                )}

              </ScrollArea>
            </div>
          </motion.div>
          </div>
        </div>
      )}
    </AnimatePresence>
  );
}

function SettingsSection({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-3">
      <div>
        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{title}</h3>
        {description && <p className="mt-0.5 text-xs text-muted-foreground/80">{description}</p>}
      </div>
      <div className="space-y-2">{children}</div>
    </div>
  );
}

function SettingsRow({ label, description, children }: { label: string; description: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between rounded-lg border border-border bg-background/50 px-3 py-2">
      <div className="flex-1">
        <p className="text-sm text-foreground">{label}</p>
        <p className="text-xs text-muted-foreground">{description}</p>
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

function BackupSettingsSection() {
  const { t } = useI18n();
  const settings = useBackupStore((s) => s.settings);
  const setSettings = useBackupStore((s) => s.setSettings);
  const runBackup = useBackupStore((s) => s.runBackup);
  const lastBackupAt = useBackupStore((s) => s.lastBackupAt);

  return (
    <div className="space-y-4">
      <SettingsSection title={t("settings.backup.title")}>
        <SettingsRow label={t("settings.backup.autoBackup")} description={t("settings.backup.autoBackupDesc")}>
          <Switch checked={settings.enabled} onCheckedChange={(c) => setSettings({ enabled: c })} />
        </SettingsRow>
        {settings.enabled && (
          <SettingsRow label={t("settings.backup.interval")} description={t("settings.backup.intervalDesc")}>
            <select
              className="rounded-md border border-input bg-background px-2 py-1 text-sm text-foreground"
              value={settings.intervalMinutes}
              onChange={(e) => setSettings({ intervalMinutes: parseInt(e.target.value) })}
              aria-label={t("settings.backup.interval")}
            >
              <option value={5}>{t("settings.backup.intervalValue", { count: 5 })}</option>
              <option value={15}>{t("settings.backup.intervalValue", { count: 15 })}</option>
              <option value={30}>{t("settings.backup.intervalValue", { count: 30 })}</option>
              <option value={60}>{t("settings.backup.intervalValue", { count: 60 })}</option>
            </select>
          </SettingsRow>
        )}
        <SettingsRow
          label={t("settings.backup.lastBackup")}
          description={lastBackupAt ? new Date(lastBackupAt).toLocaleString() : t("settings.backup.noBackupYet")}
        >
          <button
            onClick={runBackup}
            className="flex h-8 items-center gap-1.5 rounded-md bg-primary px-3 text-sm text-primary-foreground hover:opacity-90 transition-opacity"
          >
            <DatabaseBackup size={14} />
            {t("settings.backup.backUpNow")}
          </button>
        </SettingsRow>
      </SettingsSection>
      <div className="rounded-md border border-border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
        {t("settings.backup.note")}
      </div>
    </div>
  );
}
