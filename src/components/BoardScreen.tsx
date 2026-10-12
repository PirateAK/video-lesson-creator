/* Status board — every video slot, grouped by course, with progress + status.
 * This is the home screen: preloaded work list, amendable with custom items. */
import { useMemo, useRef, useState } from "react";
import { effectiveScript, useStore } from "../lib/store";
import { isPlaceholderUrl } from "../lib/types";
import { importFiles } from "../lib/importer";

const STATUS_LABEL: Record<string, string> = {
  not_started: "Not started",
  recorded: "Recorded",
  drafted: "Drafted",
  accepted: "Accepted",
};
const STATUS_CLASS: Record<string, string> = {
  not_started: "dim",
  recorded: "warn",
  drafted: "info",
  accepted: "good",
};

export default function BoardScreen() {
  const slots = useStore((s) => s.slots);
  const snapshot = useStore((s) => s.snapshot);
  const select = useStore((s) => s.select);
  const addCustom = useStore((s) => s.addCustom);
  const removeSlot = useStore((s) => s.removeSlot);
  const importRaw = useStore((s) => s.importRaw);

  const fileRef = useRef<HTMLInputElement>(null);
  const [customTitle, setCustomTitle] = useState("");
  const [importNote, setImportNote] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  const grouped = useMemo(() => {
    const groups = new Map<string, { title: string; emoji: string; rows: typeof slots[keyof typeof slots][] }>();
    for (const slot of Object.values(slots)) {
      const g = groups.get(slot.courseId) ?? { title: slot.courseTitle, emoji: slot.courseEmoji, rows: [] };
      g.rows.push(slot);
      groups.set(slot.courseId, g);
    }
    for (const g of groups.values()) {
      g.rows.sort((a, b) => a.order - b.order || a.lessonTitle.localeCompare(b.lessonTitle));
    }
    return [...groups.values()];
  }, [slots]);

  const counts = useMemo(() => {
    const c = { live: 0, not_started: 0, recorded: 0, drafted: 0, accepted: 0, total: 0 };
    for (const slot of Object.values(slots)) {
      c.total++;
      if (!isPlaceholderUrl(slot.videoUrl)) c.live++;
      else c[slot.status]++;
    }
    return c;
  }, [slots]);

  const onImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (!files.length) return;
    setImportError(null);
    try {
      const res = await importFiles(files);
      setImportNote(`Imported ${res.lessons} lessons across ${res.courses} courses (${res.drafts} drafts).`);
    } catch (err) {
      setImportNote(null);
      setImportError(err instanceof Error ? err.message : "Import failed.");
    }
  };

  const devSeed = () => {
    // dev convenience — real imports use the file panel
    void (async () => {
      const [{ DEV_COURSES, DEV_DRAFTS, DEV_LABEL }] = await Promise.all([import("../lib/devData")]);
      importRaw(DEV_COURSES as never, DEV_DRAFTS, DEV_LABEL);
    })();
  };

  return (
    <div className="wrap">
      <header className="hero">
        <h1>🎬 Video Lesson Creator</h1>
        <p>
          Record and edit the training videos for the AI Photography Instructor. Pick a lesson —
          its script and production plan are already loaded.
        </p>
        {snapshot && (
          <div className="muted small">
            Data: {snapshot.sourceLabel} · {snapshot.lessonCount} lessons / {snapshot.courseCount} courses ·{" "}
            {snapshot.importedAt.slice(0, 10)}
          </div>
        )}
        <div className="board-counts">
          <span className="chip good">{counts.live} live in app</span>
          <span className="chip info">{counts.accepted} accepted</span>
          <span className="chip warn">{counts.recorded} recorded</span>
          <span className="chip drafted">{counts.drafted} drafted</span>
          <span className="chip dim">{counts.not_started} not started</span>
        </div>
      </header>

      <div className="panel-row">
        <div className="card panel">
          <strong>Import app data</strong>
          <p className="muted small">
            training_courses.json + any lesson_drafts .md files. Re-importing refreshes sources
            without touching your progress.
          </p>
          <button className="btn" onClick={() => fileRef.current?.click()}>
            📂 Choose files…
          </button>
          <input
            ref={fileRef}
            type="file"
            multiple
            accept=".json,.md"
            hidden
            onChange={(e) => void onImport(e)}
          />
          {importNote && <div className="note-good small">{importNote}</div>}
          {importError && <div className="note-bad small">{importError}</div>}
        </div>
        <div className="card panel">
          <strong>Add a custom item</strong>
          <p className="muted small">Re-shoots, B-roll, intros — anything that isn't a course slot.</p>
          <form
            className="row"
            onSubmit={(e) => {
              e.preventDefault();
              if (!customTitle.trim()) return;
              addCustom(customTitle.trim());
              setCustomTitle("");
            }}
          >
            <input
              type="text"
              placeholder="e.g. Channel intro take 2"
              value={customTitle}
              onChange={(e) => setCustomTitle(e.target.value)}
            />
            <button className="btn" type="submit" disabled={!customTitle.trim()}>
              ➕ Add
            </button>
          </form>
        </div>
        <div className="card panel">
          <strong>Developer seed</strong>
          <p className="muted small">Load the sibling instructor repo snapshot (dev environment only).</p>
          <button className="btn ghost" onClick={devSeed}>
            🌱 Seed from repo
          </button>
        </div>
      </div>

      {grouped.map((group) => (
        <section key={group.title} className="course-group">
          <h2>
            {group.emoji} {group.title} <span className="muted small">({group.rows.length})</span>
          </h2>
          <div className="slot-list">
            {group.rows.map((slot) => {
              const live = !isPlaceholderUrl(slot.videoUrl);
              return (
                <div key={slot.key} className="slot-row" onClick={() => select(slot.key)} role="button" tabIndex={0}
                  onKeyDown={(e) => e.key === "Enter" && select(slot.key)}>
                  <div className="slot-main">
                    <span className="slot-title">{slot.lessonTitle}</span>
                    {effectiveScript(slot) && <span className="chip dim small">script ✓</span>}
                    {live && <span className="chip good small">▶ live in app</span>}
                  </div>
                  <div className="slot-side">
                    <span className={`chip ${STATUS_CLASS[slot.status]}`}>
                      {STATUS_LABEL[slot.status]}
                    </span>
                    {slot.custom && (
                      <button
                        className="btn small ghost"
                        onClick={(e) => {
                          e.stopPropagation();
                          removeSlot(slot.key);
                        }}
                        title="Remove this custom item"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ))}

      {Object.keys(slots).length === 0 && (
        <div className="card empty-note">
          <div style={{ fontSize: "2rem" }}>📥</div>
          <h3>No lessons loaded yet</h3>
          <p className="muted">
            Import <strong>training_courses.json</strong> (+ lesson drafts) above, or use the
            developer seed in this workspace.
          </p>
        </div>
      )}
    </div>
  );
}
