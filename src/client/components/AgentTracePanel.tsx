import { Download } from "lucide-react";
import type {
  AgentTraceStep,
  GeoreferencedDetection,
  PriorityDispatchPlan,
} from "../../core/types.js";

interface AgentTracePanelProps {
  agentTrace: AgentTraceStep[];
  dispatchPlans: PriorityDispatchPlan[];
  detections: GeoreferencedDetection[];
  onDownloadGeoJson: () => void;
  onDownloadCsv: () => void;
}

export function AgentTracePanel({
  agentTrace,
  dispatchPlans,
  detections,
  onDownloadGeoJson,
  onDownloadCsv,
}: AgentTracePanelProps) {
  return (
    <div className="ops-grid">
      <section className="panel" aria-labelledby="agents-trace-heading">
        <div className="panel-header">
          <h2 id="agents-trace-heading" className="panel-title">
            5-Agent Execution Chain &amp; Tool Audit
          </h2>
          <div className="header-controls">
            <button type="button" className="btn btn-primary" onClick={onDownloadGeoJson}>
              <Download size={15} aria-hidden="true" />
              Export GeoJSON ({detections.length})
            </button>
            <button type="button" className="btn" onClick={onDownloadCsv}>
              <Download size={15} aria-hidden="true" />
              Export CSV
            </button>
          </div>
        </div>

        <div>
          {agentTrace.map((step) => (
            <article key={step.agentId} className="agent-step">
              <div className="row-head">
                <strong>{step.agentName}</strong>
                <span className="status-pill status-pill--verified mono-telemetry">
                  {step.mode} · {step.durationMs} ms
                </span>
              </div>
              <p style={{ margin: "4px 0", color: "var(--ink-secondary)", fontSize: "0.86rem" }}>
                {step.role}
              </p>
              <p style={{ margin: "6px 0" }}>{step.summary}</p>
              <div className="resource-line mono-telemetry">
                <span>Tools: {step.toolCalls.join(" | ")}</span>
              </div>
              <details style={{ marginTop: 8 }}>
                <summary style={{ cursor: "pointer", fontSize: "0.82rem", fontWeight: 600 }}>
                  Inspect Structured Payload
                </summary>
                <pre className="json-pre mono-telemetry">
                  {JSON.stringify(step.structuredOutput, null, 2)}
                </pre>
              </details>
            </article>
          ))}
        </div>
      </section>

      <section className="panel" aria-labelledby="explainable-dispatch-heading">
        <div className="panel-header">
          <h2 id="explainable-dispatch-heading" className="panel-title">
            Explainable Resource Allocation Orders
          </h2>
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
                  {plan.priorityTier} · {plan.priorityScore}/100
                </span>
              </div>
              <p style={{ margin: "6px 0", fontSize: "0.88rem" }}>{plan.rationale}</p>
              <div className="resource-line mono-telemetry">
                <span>Boats: {plan.resources.rescueBoats}</span>
                <span>NDRF Teams: {plan.resources.ndrfTeams}</span>
                <span>Ambulances: {plan.resources.ambulances}</span>
                <span>Medical Kits: {plan.resources.medicalKits}</span>
                <span>Evidence: {plan.evidenceIds.join(", ")}</span>
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
