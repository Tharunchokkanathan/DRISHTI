import { Radar } from "lucide-react";

interface MissionHeaderProps {
  region: string;
  personaLabel: string;
}

/** Persistent semantic top command header with active basin and responder persona tags. */
export function MissionHeader({ region, personaLabel }: MissionHeaderProps) {
  return (
    <header className="mission-header">
      <div className="mission-header-inner">
        <div className="brand-group">
          <div className="brand-mark" aria-hidden="true">
            <Radar size={20} strokeWidth={2} />
          </div>
          <div>
            <h1 className="brand-title">DRISHTI-EO</h1>
            <p className="brand-subtitle">
              Agentic Disaster Assessment · ISRO DMSP Geo-Bridge
            </p>
          </div>
        </div>
        <div className="header-controls">
          <span className="status-pill status-pill--spectral">{personaLabel}</span>
          <span className="status-pill status-pill--verified mono-telemetry">
            {region}
          </span>
        </div>
      </div>
    </header>
  );
}
