import { Bot, Send } from "lucide-react";
import {
  ASSISTANT_QUICK_PROMPTS,
  RESPONDER_PERSONAS,
  VEHICLE_CLEARANCES,
} from "../../core/contextAssistant.js";
import type {
  AssistantRecommendation,
  ResponderPersona,
  VehicleClearance,
} from "../../core/types.js";

interface ResponderAssistantPanelProps {
  persona: ResponderPersona;
  vehicleClearance: VehicleClearance;
  question: string;
  recommendation: AssistantRecommendation;
  isAsking: boolean;
  onPersonaChange: (next: ResponderPersona) => void;
  onVehicleChange: (next: VehicleClearance) => void;
  onQuestionChange: (next: string) => void;
  onSubmitQuestion: (overrideQuestion?: string) => Promise<void>;
}

/** Interactive smart assistant adapting mission routing, sensors, and dispatches to responder context. */
export function ResponderAssistantPanel({
  persona,
  vehicleClearance,
  question,
  recommendation,
  isAsking,
  onPersonaChange,
  onVehicleChange,
  onQuestionChange,
  onSubmitQuestion,
}: ResponderAssistantPanelProps) {
  const badgeClass =
    recommendation.verdictBadge === "GO"
      ? "status-pill--verified"
      : recommendation.verdictBadge === "CAUTION"
        ? "status-pill--degraded"
        : "status-pill--critical";

  return (
    <section
      className="panel assistant-panel"
      aria-labelledby="responder-assistant-heading"
    >
      <div className="panel-header">
        <h2 id="responder-assistant-heading" className="panel-title">
          <Bot size={17} aria-hidden="true" />
          DRISHTI Context-Aware Responder Assistant
        </h2>
        <div className="header-controls">
          <span className={`status-pill mono-telemetry ${badgeClass}`}>
            VERDICT: {recommendation.verdictBadge}
          </span>
          <span className="status-pill status-pill--spectral mono-telemetry">
            {recommendation.engineMode}
          </span>
        </div>
      </div>

      <div className="panel-body">
        <div className="assistant-controls-grid">
          <div className="map-command-field">
            <label htmlFor="persona-select" className="map-command-label">
              Responder Persona Context
            </label>
            <select
              id="persona-select"
              className="select-field"
              value={persona}
              onChange={(e) => onPersonaChange(e.target.value as ResponderPersona)}
            >
              {RESPONDER_PERSONAS.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </div>

          <div className="map-command-field">
            <label htmlFor="vehicle-select" className="map-command-label">
              Unit / Vehicle Clearance
            </label>
            <select
              id="vehicle-select"
              className="select-field"
              value={vehicleClearance}
              onChange={(e) => onVehicleChange(e.target.value as VehicleClearance)}
            >
              {VEHICLE_CLEARANCES.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label} (&le;{v.maxSafeDischargeM3s} m&sup3;/s)
                </option>
              ))}
            </select>
          </div>
        </div>

        <form
          className="assistant-form"
          onSubmit={(e) => {
            e.preventDefault();
            void onSubmitQuestion();
          }}
        >
          <label htmlFor="assistant-query-input" className="sr-only">
            Ask tactical question for your active responder context
          </label>
          <input
            id="assistant-query-input"
            type="text"
            className="input-field assistant-input"
            value={question}
            onChange={(e) => onQuestionChange(e.target.value)}
            placeholder="Ask DRISHTI Commander about road clearance, SAR mode, or sector ranking..."
          />
          <button
            type="submit"
            className="btn btn-primary"
            disabled={isAsking || !question.trim()}
          >
            <Send size={14} aria-hidden="true" />
            {isAsking ? "Evaluating..." : "Ask Assistant"}
          </button>
        </form>

        <div className="road-toggle-list" aria-label="Quick contextual prompts">
          {ASSISTANT_QUICK_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              className="road-chip"
              onClick={() => void onSubmitQuestion(prompt)}
            >
              {prompt}
            </button>
          ))}
        </div>

        <article className="assistant-brief" aria-live="polite">
          <div className="row-head row-head--wrap">
            <strong>{recommendation.headline}</strong>
            <span className="mono-telemetry muted-copy">
              {recommendation.sensorDirective}
            </span>
          </div>
          <p className="assistant-answer">{recommendation.answerText}</p>
          <div className="assistant-corridor mono-telemetry">
            Corridor: {recommendation.recommendedCorridor}
          </div>
          <ul className="assistant-facts">
            {recommendation.rationalePoints.map((pt) => (
              <li key={pt}>{pt}</li>
            ))}
          </ul>
        </article>
      </div>
    </section>
  );
}
