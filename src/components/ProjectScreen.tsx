/* Project view — one lesson: script (editable), production plan, timed outline,
 * WIP notes and status. Recorder + timeline land in the next build step; this
 * screen already carries everything the creator needs to prepare a session. */
import { useState } from "react";
import { effectivePlan, effectiveScript, useStore } from "../lib/store";
import { isPlaceholderUrl } from "../lib/types";

const STATUSES = ["not_started", "recorded", "drafted", "accepted"] as const;
const STATUS_LABEL: Record<string, string> = {
  not_started: "Not started",
  recorded: "Recorded",
  drafted: "Drafted",
  accepted: "Accepted",
};

export default function ProjectScreen({ slotKey }: { slotKey: string }) {
  const slot = useStore((s) => s.slots[slotKey]);
  const select = useStore((s) => s.select);
  const setStatus = useStore((s) => s.setStatus);
  const setNotes = useStore((s) => s.setNotes);
  const setScript = useStore((s) => s.setScript);
  const setPlan = useStore((s) => s.setPlan);
  const [tab, setTab] = useState<"script" | "plan">("script");

  if (!slot) {
    return (
      <div className="wrap">
        <button className="btn" onClick={() => select(null)}>← Back to board</button>
        <p className="muted">That item no longer exists.</p>
      </div>
    );
  }

  const live = !isPlaceholderUrl(slot.videoUrl);
  const script = effectiveScript(slot);
  const plan = effectivePlan(slot);

  return (
    <div className="wrap">
      <header className="hero project-hero">
        <button className="btn small" onClick={() => select(null)}>
          ← Board
        </button>
        <div>
          <h1>
            {slot.courseEmoji} {slot.lessonTitle}
          </h1>
          <div className="muted small">
            {slot.courseTitle}
            {slot.draftName ? ` · plan from ${slot.draftName}` : " · no draft yet (summary as script)"}
            {live ? " · ▶ live in app" : ""}
          </div>
        </div>
      </header>

      <div className="status-row" role="group" aria-label="Recording status">
        {STATUSES.map((s) => (
          <button
            key={s}
            className={`btn small ${slot.status === s ? "primary" : ""}`}
            onClick={() => setStatus(slot.key, s)}
          >
            {STATUS_LABEL[s]}
          </button>
        ))}
      </div>

      <div className="tab-row" role="tablist" aria-label="Documents">
        <button className={tab === "script" ? "active" : ""} onClick={() => setTab("script")} role="tab" aria-selected={tab === "script"}>
          🎙 Script {slot.scriptFromDraft ? "(draft §3)" : "(summary)"}
        </button>
        <button className={tab === "plan" ? "active" : ""} onClick={() => setTab("plan")} role="tab" aria-selected={tab === "plan"}>
          📋 Production plan {slot.draftName ? "(draft §4)" : ""}
        </button>
      </div>

      {tab === "script" ? (
        <section className="doc-panel">
          <div className="doc-head">
            <span className="muted small">
              Narration for the teleprompter — edits are saved to this project automatically.
            </span>
            {slot.scriptOverride && (
              <button className="btn small ghost" onClick={() => setScript(slot.key, "")}>
                ↺ Reset to source
              </button>
            )}
          </div>
          <textarea
            className="doc-editor script-editor"
            value={script}
            onChange={(e) => setScript(slot.key, e.target.value)}
            placeholder="Narration script…"
            aria-label="Narration script"
          />
        </section>
      ) : (
        <section className="doc-panel">
          <div className="doc-head">
            <span className="muted small">
              Visual &amp; shot plan — guides where supporting materials appear. The creator
              decides final placement.
            </span>
            {slot.planOverride && (
              <button className="btn small ghost" onClick={() => setPlan(slot.key, "")}>
                ↺ Reset to source
              </button>
            )}
          </div>
          <textarea
            className="doc-editor"
            value={plan}
            onChange={(e) => setPlan(slot.key, e.target.value)}
            placeholder="Production plan…"
            aria-label="Production plan"
          />
        </section>
      )}

      <div className="two-col">
        <section className="card side-panel">
          <h3>⏱ Timed outline {slot.outlineSource ? "(draft §2)" : ""}</h3>
          <pre className="pre-wrap">{slot.outlineSource || "No outline in the source draft."}</pre>
        </section>
        <section className="card side-panel">
          <h3>📝 Session notes (saved with the project)</h3>
          <textarea
            className="notes-editor"
            value={slot.notes}
            onChange={(e) => setNotes(slot.key, e.target.value)}
            placeholder="Takes to re-record, image ideas, where you left off…"
            aria-label="Session notes"
          />
        </section>
      </div>

      {slot.aiPrompts && (
        <details className="card side-panel">
          <summary>🤖 AI video clip prompts (draft §5 — for the future AI upgrade)</summary>
          <pre className="pre-wrap">{slot.aiPrompts}</pre>
        </details>
      )}

      <section className="card side-panel next-up">
        <h3>🎥 Recorder &amp; timeline</h3>
        <p className="muted small">
          Camera recording with teleprompter, takes, and the timeline editor arrive in the next
          build step — this screen already carries the full prep kit.
        </p>
      </section>
    </div>
  );
}
