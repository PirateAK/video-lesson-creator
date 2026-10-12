/* Import panel: ingest the instructor app's data from files (production path).
 * Accepts the courses JSON plus any number of lesson-draft .md files. */
import { useStore } from "./store";

export async function importFiles(files: File[]): Promise<{ courses: number; lessons: number; drafts: number }> {
  let raw: { courses: never[] } | null = null;
  const drafts: Record<string, string> = {};
  for (const file of files) {
    const text = await file.text();
    if (file.name.endsWith(".json")) {
      const parsed = JSON.parse(text);
      if (!parsed || !Array.isArray(parsed.courses)) {
        throw new Error(`${file.name} doesn't look like training_courses.json (missing "courses").`);
      }
      raw = parsed;
    } else if (file.name.endsWith(".md")) {
      drafts[file.name] = text;
    }
  }
  if (!raw) throw new Error("Include training_courses.json in the selection.");
  const store = useStore.getState();
  store.importRaw(raw, drafts, `file import — ${new Date().toLocaleString()}`);
  const snapshot = useStore.getState().snapshot;
  return {
    courses: snapshot?.courseCount ?? 0,
    lessons: snapshot?.lessonCount ?? 0,
    drafts: Object.keys(drafts).length,
  };
}
