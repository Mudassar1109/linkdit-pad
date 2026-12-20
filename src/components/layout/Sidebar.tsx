import { useState, useRef, useCallback } from "react";
import { motion } from "framer-motion";
import {
  Home, Clock, Bookmark, Search, Trash2,
  Command, Settings, UserRound, ChevronLeft, ChevronRight,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipTrigger, TooltipContent } from "@/components/ui/tooltip";
import { Separator } from "@/components/ui/separator";
import { useSettingsStore } from "@/store/useSettingsStore";
import { useCommandPaletteStore } from "@/store/useCommandPaletteStore";
import { useAuthStore } from "@/store/useAuthStore";
import { getAvatarUrl, getDisplayName } from "@/lib/auth/client";
import { useI18n } from "@/store/useI18nStore";
import { RecentDocuments } from "@/components/documents/RecentDocuments";
import { BookmarksPanel } from "@/components/bookmarks/BookmarksPanel";
import { SearchPanel } from "@/components/search/SearchPanel";
import { TrashPanel } from "@/components/trash/TrashPanel";

interface SidebarProps { onOpenProfile: () => void; }

interface SidebarNavItem {
  id: string;
  labelKey: string;
  icon: React.ElementType;
  view?: string;
  action?: () => void;
  tooltipKey?: string;
}

const DOC_NAV: SidebarNavItem[] = [
  { id: "home", labelKey: "sidebar.home", icon: Home, view: "recent" },
  { id: "recent", labelKey: "sidebar.recent", icon: Clock, view: "history" },
  { id: "bookmarks", labelKey: "sidebar.bookmarks", icon: Bookmark, view: "bookmarks" },
  { id: "search", labelKey: "sidebar.search", icon: Search, view: "search" },
  { id: "trash", labelKey: "sidebar.trash", icon: Trash2, view: "trash" },
];

const SYS_NAV: SidebarNavItem[] = [
  {
    id: "tools",
    labelKey: "sidebar.tools",
    icon: Command,
    action: () => useCommandPaletteStore.getState().toggle(),
    tooltipKey: "sidebar.commandPaletteTooltip",
  },
  {
    id: "settings",
    labelKey: "sidebar.settings",
    icon: Settings,
    action: () => useSettingsStore.getState().toggle(),
  },
  {
    id: "profile",
    labelKey: "sidebar.profile",
    icon: UserRound,

  },
];

const MIN_WIDTH = 430;
const MAX_WIDTH = 640;
const LEFT_NAV_WIDTH = 208; // polished navigation width
const RAIL_WIDTH = 44; // compact utility rail

function NavItemButton({
  item,
  isActive,
  onSelect,
  collapsed,
}: {
  item: SidebarNavItem;
  isActive: boolean;
  onSelect: () => void;
  collapsed: boolean;
}) {
  const Icon = item.icon;
  const { t } = useI18n();
  const authUser = useAuthStore((state) => state.user);
  const profileAvatar = item.id === "profile" && authUser ? getAvatarUrl(authUser) : null;
  const profileInitial = authUser ? getDisplayName(authUser).slice(0, 1).toUpperCase() : "";
  const label = item.id === "profile" && authUser ? getDisplayName(authUser) : t(item.labelKey);
  const tooltip = item.tooltipKey ? t(item.tooltipKey) : label;
  if (collapsed) {
    return (
      <Tooltip key={item.id}>
        <TooltipTrigger asChild>
          <button
            aria-label={label}
            onClick={onSelect}
            data-active={isActive}
            className={cn(
              "flex h-10 w-10 items-center justify-center rounded-xl transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              isActive
                ? "bg-primary/15 text-primary shadow-glow-sm"
                : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
            )}
          >
            {profileAvatar ? <img src={profileAvatar} alt="" className="h-5 w-5 rounded-full object-cover" /> : item.id === "profile" && authUser ? <span className="flex h-5 w-5 items-center justify-center rounded-full bg-primary/15 text-[10px] font-semibold text-primary">{profileInitial}</span> : <Icon size={16} />}
          </button>
        </TooltipTrigger>
        <TooltipContent side="right">{tooltip}</TooltipContent>
      </Tooltip>
    );
  }
  return (
    <Tooltip key={item.id}>
      <TooltipTrigger asChild>
        <button
          onClick={onSelect}
          data-active={isActive}
          aria-current={isActive ? "page" : undefined}
          className={cn(
            "group flex w-full items-center gap-2.5 rounded-lg px-2.5 py-[7px] text-[13px] font-medium",
            "transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            "text-left",
            isActive
              ? "bg-gradient-to-r from-primary/15 to-primary/5 text-primary shadow-glow-sm ring-1 ring-inset ring-primary/20"
              : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
          )}
        >
          {profileAvatar ? <img src={profileAvatar} alt="" className="h-5 w-5 shrink-0 rounded-full object-cover" /> : item.id === "profile" && authUser ? <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/15 text-[10px] font-semibold text-primary">{profileInitial}</span> : <Icon
            size={16}
            className={cn(
              "shrink-0 transition-colors duration-150",
              isActive ? "text-primary" : "text-muted-foreground/70 group-hover:text-foreground"
            )}
          />}
          <span className="truncate">{item.id === "profile" && authUser ? "Profile" : label}</span>
          {isActive && (
            <span className="ml-auto h-1.5 w-1.5 rounded-full bg-primary shadow-glow-sm" aria-hidden />
          )}
        </button>
      </TooltipTrigger>
      <TooltipContent side="right">{tooltip}</TooltipContent>
    </Tooltip>
  );
}

export function Sidebar({ onOpenProfile }: SidebarProps) {
  const { t } = useI18n();
  const [activeView, setActiveView] = useState("recent");
  const [leftCollapsed, setLeftCollapsed] = useState(true);
  const [rightCollapsed, setRightCollapsed] = useState(true);
  const [width, setWidth] = useState(
    Math.max(MIN_WIDTH, useSettingsStore.getState().appearance.sidebarWidth)
  );
  const isResizing = useRef(false);

  const startResize = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    isResizing.current = true;
    const startX = e.clientX;
    const startWidth = width;

    const handleMouseMove = (ev: MouseEvent) => {
      if (!isResizing.current) return;
      const newWidth = Math.max(MIN_WIDTH, Math.min(MAX_WIDTH, startWidth + (ev.clientX - startX)));
      setWidth(newWidth);
      useSettingsStore.getState().setAppearance({ sidebarWidth: newWidth });
    };

    const handleMouseUp = () => {
      isResizing.current = false;
      document.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseup", handleMouseUp);
    };

    document.addEventListener("mousemove", handleMouseMove);
    document.addEventListener("mouseup", handleMouseUp);
  }, [width]);

  const handleSelect = useCallback(
    (item: SidebarNavItem) => {
      if (item.id === "profile") { onOpenProfile(); return; }
      if (item.action) {
        item.action();
        return;
      }
      if (item.view) setActiveView(item.view);
    },
    []
  );

  const navRender = (collapsed: boolean) => (
    <div className={cn("flex flex-col", collapsed ? "items-center gap-1 py-2" : "gap-0.5 p-2")}>
      {DOC_NAV.map((item) => (
        <NavItemButton
          key={item.id}
          item={item}
          collapsed={collapsed}
          isActive={item.view === activeView}
          onSelect={() => handleSelect(item)}
        />
      ))}
      <Separator className={cn("my-1.5", collapsed ? "w-6" : "w-full")} />
      {SYS_NAV.map((item) => (
        <NavItemButton
          key={item.id}
          item={item}
          collapsed={collapsed}
          isActive={false}
          onSelect={() => handleSelect(item)}
        />
      ))}
    </div>
  );

  const renderActiveView = () => {
    switch (activeView) {
      case "recent":
      case "pinned":
      case "history":
        return <RecentDocuments view={activeView as "recent" | "pinned" | "history"} />;
      case "bookmarks":
        return <BookmarksPanel />;
      case "search":
        return <SearchPanel />;
      case "trash":
        return <TrashPanel />;
      default:
        return null;
    }
  };

  const activeLabel = DOC_NAV.find((n) => n.view === activeView)?.labelKey
    ? t(DOC_NAV.find((n) => n.view === activeView)?.labelKey ?? "sidebar.documents")
    : t("sidebar.documents");

  const asideWidth = rightCollapsed
    ? (leftCollapsed ? RAIL_WIDTH : LEFT_NAV_WIDTH) + RAIL_WIDTH
    : width;

  return (
    <motion.aside
      initial={{ width: 0, opacity: 0 }}
      animate={{ width: asideWidth, opacity: 1 }}
      exit={{ width: 0, opacity: 0 }}
      transition={{ duration: 0.22, ease: "easeInOut" }}
      className="flex h-full min-h-0 shrink-0 overflow-hidden border-r border-border bg-sidebar"
    >
      {!leftCollapsed ? (
        <nav className="flex w-[208px] shrink-0 flex-col overflow-y-auto border-r border-border/80 bg-sidebar">
          <div className="flex h-[66px] shrink-0 items-center gap-3 border-b border-border/80 bg-gradient-to-r from-primary/[0.06] to-transparent px-4">
            <div className="min-w-0 flex-1">
              <p className="truncate text-[14px] font-bold tracking-tight text-foreground">TypoDocs</p>
              <p className="truncate text-[9px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">Writing workspace</p>
            </div>
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 shadow-[0_0_0_3px_rgba(16,185,129,.12)]" title="Workspace ready" />
          </div>
          <div className="flex h-11 shrink-0 items-center justify-between border-b border-border/80 bg-muted/20 px-3">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              {t("sidebar.navigation")}
            </span>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={t("sidebar.collapseLeft")}
                  className="h-8 w-8 shrink-0 rounded-lg border border-border bg-background text-muted-foreground shadow-sm transition-all hover:border-primary/40 hover:bg-primary/10 hover:text-primary focus-visible:ring-2 focus-visible:ring-primary"
                  onClick={() => setLeftCollapsed(true)}
                >
                  <ChevronLeft size={16} strokeWidth={2.5} />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom">{t("sidebar.collapseLeftTooltip")}</TooltipContent>
            </Tooltip>
          </div>
          {navRender(false)}
        </nav>
      ) : (
        <nav className="flex w-11 shrink-0 flex-col items-center gap-1 overflow-y-auto border-r border-border/80 bg-sidebar py-3">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                aria-label={t("sidebar.expandLeft")}
                className="h-9 w-9 rounded-xl border border-primary/25 bg-primary/10 text-primary shadow-sm transition-all hover:border-primary/50 hover:bg-primary/15 hover:shadow-md"
                onClick={() => setLeftCollapsed(false)}
              >
                <ChevronRight size={17} strokeWidth={2.5} />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="right">{t("sidebar.expandLeftTooltip")}</TooltipContent>
          </Tooltip>
          {navRender(true)}
        </nav>
      )}

      {rightCollapsed ? (
        <div className="flex w-11 shrink-0 flex-col items-center gap-2 border-r border-border/80 bg-sidebar py-3">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                aria-label={t("sidebar.expandPanel")}
                className="h-9 w-9 rounded-xl border border-border bg-background text-muted-foreground shadow-sm transition-all hover:border-primary/40 hover:bg-primary/10 hover:text-primary"
                onClick={() => setRightCollapsed(false)}
              >
                <ChevronRight size={14} />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom">{t("sidebar.expandPanelTooltip")}</TooltipContent>
          </Tooltip>
        </div>
      ) : (
        <div className="flex flex-1 flex-col min-w-0 min-h-0 overflow-hidden">
          <div className="flex h-11 shrink-0 items-center justify-between border-b border-border/80 bg-muted/20 px-3">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              {activeLabel}
            </span>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={t("sidebar.collapsePanel")}
                  className="h-8 w-8 rounded-lg border border-border bg-background text-muted-foreground shadow-sm transition-all hover:border-primary/40 hover:bg-primary/10 hover:text-primary"
                  onClick={() => setRightCollapsed(true)}
                >
                  <ChevronLeft size={13} />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom">{t("sidebar.collapsePanelTooltip")}</TooltipContent>
            </Tooltip>
          </div>
          <div className="flex-1 min-h-0">{renderActiveView()}</div>
        </div>
      )}

      <div
        className="w-[3px] cursor-col-resize bg-transparent hover:bg-primary/40 active:bg-primary/60 transition-colors shrink-0"
        onMouseDown={startResize}
      />
    </motion.aside>
  );
}