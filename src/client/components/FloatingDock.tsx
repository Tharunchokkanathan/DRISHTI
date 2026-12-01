import type { KeyboardEvent } from "react";
import {
  Cpu,
  Crosshair,
  Layers,
  Map as MapIcon,
  Moon,
  Sun,
  Video,
} from "lucide-react";

export type DockTab = "mission" | "eo-sar" | "edge-uav" | "georef" | "agents";

interface FloatingDockProps {
  activeTab: DockTab;
  onSelectTab: (tab: DockTab) => void;
  theme: "light" | "dark";
  onToggleTheme: () => void;
  agentCount: number;
}

const DOCK_ITEMS: Array<{
  id: DockTab;
  label: string;
  Icon: typeof MapIcon;
}> = [
  { id: "mission", label: "Mission", Icon: MapIcon },
  { id: "eo-sar", label: "EO / SAR", Icon: Layers },
  { id: "edge-uav", label: "Edge UAV", Icon: Video },
  { id: "georef", label: "Georef 10m", Icon: Crosshair },
  { id: "agents", label: "Agents", Icon: Cpu },
];

export function FloatingDock({
  activeTab,
  onSelectTab,
  theme,
  onToggleTheme,
  agentCount,
}: FloatingDockProps) {
  function handleKeyDown(e: KeyboardEvent<HTMLButtonElement>, idx: number) {
    if (e.key === "ArrowRight") {
      e.preventDefault();
      const next = DOCK_ITEMS[(idx + 1) % DOCK_ITEMS.length];
      onSelectTab(next.id);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      const prev =
        DOCK_ITEMS[(idx - 1 + DOCK_ITEMS.length) % DOCK_ITEMS.length];
      onSelectTab(prev.id);
    }
  }

  return (
    <nav className="bottom-nav" aria-label="Mission workstation views">
      <div className="bottom-dock-wrapper">
        <div className="bottom-nav-container" role="tablist">
          {DOCK_ITEMS.map(({ id, label, Icon }, idx) => {
            const isActive = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-current={isActive ? "page" : undefined}
                className={`nav-item${isActive ? " active" : ""}`}
                onClick={() => onSelectTab(id)}
                onKeyDown={(e) => handleKeyDown(e, idx)}
              >
                <Icon aria-hidden="true" strokeWidth={1.9} />
                <span>{label}</span>
                {id === "agents" && (
                  <span className="dock-badge" aria-label={`${agentCount} agents`}>
                    {agentCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          className="dock-theme-btn"
          onClick={onToggleTheme}
          aria-label={`Switch to ${theme === "light" ? "night EO dark" : "daylight survey"} theme`}
          title={`Switch to ${theme === "light" ? "Dark" : "Light"} Theme`}
        >
          {theme === "light" ? (
            <Moon size={20} aria-hidden="true" strokeWidth={2} />
          ) : (
            <Sun size={20} aria-hidden="true" strokeWidth={2} />
          )}
        </button>
      </div>
    </nav>
  );
}
