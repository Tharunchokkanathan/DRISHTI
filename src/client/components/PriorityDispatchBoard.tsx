import { ShieldAlert } from "lucide-react";
import type {
  GeoreferencedDetection,
  PriorityDispatchPlan,
  ResourcePoolSummary,
} from "../../core/types.js";

interface PriorityDispatchBoardProps {
  dispatchPlans: PriorityDispatchPlan[];
  resourcePool: ResourcePoolSummary;
  detections: GeoreferencedDetection[];
  selectedDetectionId: string | null;
  onSelectDetection: (id: string) => void;
}

/** Right-hand constrained fleet pool, priority dispatch ranking, and selectable detections queue. */
export function PriorityDispatchBoard({
  dispatchPlans,
  resourcePool,
  detections,
  selectedDetectionId,
  onSelectDetection,
}: PriorityDispatchBoardProps) {
  return (
    <section className="panel" aria-labelledby="dispatch-board-heading">
      <div className="panel-header">
        <h2 id="dispatch-board-heading" className="panel-title">
          <ShieldAlert size={17} aria-hidden="true" />
          Priority Dispatch &amp; Detections
        </h2>
        <span className="status-pill status-pill--verified mono-telemetry">
          Pool: {resourcePool.remaining.rescueBoats}/{resourcePool.available.rescueBoats} Boats ·{" "}
          {resourcePool.remaining.ambulances}/{resourcePool.available.ambulances} Amb
        </span>
      </div>

      <div className="dispatch-list">
        {dispatchPlans.map((plan) => (
          <article key={plan.zoneId} className="dispatch-row">
            <div className="row-head">
              <strong>
                #{plan.priorityRank} {plan.zoneName}
              </strong>
              <span
                className={`status-pill mono-telemetry ${
                  plan.priorityTier === "P1-CRITICAL"
                    ? "status-pill--critical"
                    : "status-pill--degraded"
                }`}
              >
                {plan.priorityTier} ({plan.priorityScore})
              </span>
            </div>
            <p className="dispatch-rationale">{plan.rationale}</p>
            <div className="resource-line mono-telemetry">
              <span>Boats: {plan.resources.rescueBoats}</span>
              <span>NDRF: {plan.resources.ndrfTeams}</span>
              <span>Amb: {plan.resources.ambulances}</span>
              <span>Kits: {plan.resources.medicalKits}</span>
            </div>
          </article>
        ))}

        {detections.map((det) => {
          const active = det.id === selectedDetectionId;
          return (
            <button
              key={det.id}
              type="button"
              aria-pressed={active}
              aria-label={`Select target ${det.label} (${det.objectClass})`}
              onClick={() => onSelectDetection(det.id)}
              className={`dispatch-row dispatch-btn${active ? " dispatch-row--active" : ""}`}
            >
              <div className="row-head">
                <strong>{det.label}</strong>
                <span className="status-pill status-pill--spectral mono-telemetry">
                  {det.objectClass}
                </span>
              </div>
              <div className="resource-line mono-telemetry">
                <span>
                  {det.groundCoord.lat.toFixed(5)}, {det.groundCoord.lon.toFixed(5)}
                </span>
                <span>&plusmn;{det.positionalUncertaintyM}m</span>
                <span>{det.source}</span>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
