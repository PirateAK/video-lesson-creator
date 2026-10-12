/* Takes — recorded video blobs + their metadata.
 * Blobs live in IndexedDB under `vlc-take:${id}` (videos are far too big for
 * JSON state); metadata lives in the persisted store on each slot. */
import { get as idbGet, set as idbSet, del as idbDel } from "idb-keyval";
import type { SlotStatus, TakeMeta } from "./types";

export type { TakeMeta };

export function takeBlobKey(id: string): string {
  return `vlc-take:${id}`;
}

export async function putTakeBlob(id: string, blob: Blob): Promise<void> {
  await idbSet(takeBlobKey(id), blob);
}

export async function getTakeBlob(id: string): Promise<Blob | null> {
  return (await idbGet(takeBlobKey(id))) ?? null;
}

export async function deleteTakeBlob(id: string): Promise<void> {
  await idbDel(takeBlobKey(id));
}

/** Best MediaRecorder mimeType for this browser. Safari wants mp4; everything
 * sane does webm. Returns "" when recording is unsupported. */
export function pickMimeType(): string {
  if (typeof MediaRecorder === "undefined") return "";
  const candidates = [
    "video/mp4;codecs=avc1.42E01E,mp4a.40.2", // Safari / iOS
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm",
  ];
  return candidates.find((c) => MediaRecorder.isTypeSupported(c)) ?? "";
}

export function fileExtensionFor(mime: string): string {
  return mime.includes("mp4") ? "mp4" : "webm";
}

/** File name for an exported take: manual-exposure-in-practice_ic-1_2026-10-12.webm */
export function exportFileName(courseId: string, lessonId: string, take: TakeMeta): string {
  const slug = `${slugPart(courseId)}_${slugPart(lessonId)}`;
  const day = take.createdAt.slice(0, 10);
  return `${slug}_${day}.${fileExtensionFor(take.mime)}`;
}

export function slugPart(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40) || "take";
}

export function formatDuration(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
}

/** In/out window for trimming, clamped to the take's duration; crossing
 * inputs swap rather than collapse. */
export function clampTrim(
  inSec: number,
  outSec: number,
  durationSec: number,
): { inSec: number; outSec: number } {
  const max = Math.max(0, durationSec);
  const a = Math.min(Math.max(0, inSec), max);
  const b = Math.min(Math.max(0, outSec), max);
  return { inSec: Math.min(a, b), outSec: Math.max(a, b) };
}

/** Status a slot should move to once a take exists (never moves backwards). */
export function statusAfterRecording(current: SlotStatus): SlotStatus {
  return current === "not_started" ? "recorded" : current;
}

/** Read a video file's duration (0 when unreadable) — used when importing takes. */
export function probeDuration(file: Blob): Promise<number> {
  return new Promise((resolve) => {
    const v = document.createElement("video");
    v.preload = "metadata";
    const url = URL.createObjectURL(file);
    v.onloadedmetadata = () => {
      const d = v.duration;
      URL.revokeObjectURL(url);
      resolve(Number.isFinite(d) ? d : 0);
    };
    v.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(0);
    };
    v.src = url;
  });
}
