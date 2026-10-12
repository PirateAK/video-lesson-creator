/* Parser for the instructor app's 8-section lesson drafts
 * (lesson_drafts/{intermediate,advanced,pro}/*.md).
 *
 * Section map:
 *   1. LEARNING OUTCOME        -> outcome
 *   2. TIMED LESSON OUTLINE    -> outline      (scene divisions)
 *   3. NARRATION SCRIPT        -> narration    (the teleprompter text)
 *   4. VISUAL AND SHOT PLAN    -> visualPlan   (the production plan)
 *   5. AI VIDEO CLIP PROMPTS   -> aiPrompts    (future AI-generation hooks)
 *   6. LEARNER PRACTICE        -> practice
 *   7. RECAP                   -> recap
 *   8. ACCURACY CHECK          -> accuracy
 */
import type { ParsedPlan, PlanSections } from "./types";

const KEYWORDS: [keyof PlanSections, string][] = [
  ["outcome", "LEARNING OUTCOME"],
  ["outline", "LESSON OUTLINE"],
  ["narration", "NARRATION SCRIPT"],
  ["visualPlan", "VISUAL AND SHOT PLAN"],
  ["aiPrompts", "AI VIDEO CLIP PROMPTS"],
  ["practice", "LEARNER PRACTICE"],
  ["recap", "RECAP"],
  ["accuracy", "ACCURACY CHECK"],
];

export function parsePlan(md: string): ParsedPlan {
  const lines = md.split(/\r?\n/);
  const titleLine = lines.find((l) => l.startsWith("# "));
  const title = titleLine ? titleLine.slice(2).trim() : "Untitled lesson";

  // split into (heading, body) chunks at any `## ` heading
  const chunks: { heading: string; body: string[] }[] = [];
  let current: { heading: string; body: string[] } | null = null;
  for (const line of lines) {
    if (line.startsWith("## ")) {
      if (current) chunks.push({ heading: current.heading, body: current.body });
      current = { heading: line.slice(3).trim(), body: [] };
    } else if (current) {
      current.body.push(line);
    }
  }
  if (current) chunks.push({ heading: current.heading, body: current.body });

  const sections: PlanSections = {};
  const others: { heading: string; body: string }[] = [];
  for (const chunk of chunks) {
    const body = chunk.body.join("\n").trim();
    const key = KEYWORDS.find(([, kw]) => chunk.heading.toUpperCase().includes(kw))?.[0];
    if (key && !sections[key]) sections[key] = body;
    else others.push({ heading: chunk.heading, body });
  }
  return { title, sections, others };
}
