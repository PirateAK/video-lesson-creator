# Video Lesson Creator

Companion tool for the [AI Photography Instructor]: records and edits the
training videos used in the app's Courses section.

## Workflow

1. **Import app data** — `training_courses.json` (+ `lesson_drafts/*.md`). The
   work list (every lesson video slot) is derived from it; re-importing
   refreshes sources without touching your progress.
2. **Pick a lesson** — its narration script (draft §3), production plan (§4)
   and timed outline (§2) are preloaded and editable.
3. **Record** the presenter take with the teleprompter *(next build step)*.
4. **Edit** on a timeline; place image/document/PiP assets *(next build step)*.
5. **Export** the accepted take, upload it to your video host, paste the URL
   into the app's Course Manager (or mark it done — the board detects "live"
   slots automatically).

## Run

```bash
npm install
./start.sh        # http://localhost:3032
```

Dev environment inside the instructor workspace: a "Developer seed" button
loads the sibling repo's data directly.

## Environment variables

- `TOOL_PORT` — dev server port (default `3032`).

## Data & privacy

- Projects, notes, takes and edits persist in the browser's IndexedDB —
  nothing leaves the machine.
- The instructor app's data is imported read-only; the tool never writes back.
- Recordings stay local until you export them.
