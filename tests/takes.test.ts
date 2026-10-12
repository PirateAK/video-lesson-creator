import { describe, expect, it } from "vitest";
import {
  clampTrim,
  exportFileName,
  formatDuration,
  pickMimeType,
  slugPart,
  statusAfterRecording,
  takeBlobKey,
  type TakeMeta,
} from "../src/lib/takes";

function take(mime = "video/webm"): TakeMeta {
  return {
    id: "t1",
    label: "Take 1",
    createdAt: "2026-10-12T10:00:00",
    durationSec: 60,
    sizeBytes: 1_000_000,
    mime,
    exportedAt: null,
    trimmedFrom: null,
  };
}

describe("mime + files", () => {
  it("picks the first supported type, empty string when recording is unsupported", () => {
    const fake = (supported: string[]) => ((t: string) => supported.includes(t)) as typeof MediaRecorder.isTypeSupported;
    (globalThis as { MediaRecorder?: unknown }).MediaRecorder = { isTypeSupported: fake(["video/webm"]) };
    expect(pickMimeType()).toBe("video/webm");

    (globalThis as { MediaRecorder?: unknown }).MediaRecorder = { isTypeSupported: fake([]) };
    expect(pickMimeType()).toBe("");

    delete (globalThis as { MediaRecorder?: unknown }).MediaRecorder;
    expect(pickMimeType()).toBe("");
  });

  it("names export files from course + lesson + date", () => {
    expect(exportFileName("intermediate-class", "ic-3", take())).toBe(
      "intermediate-class_ic-3_2026-10-12.webm",
    );
    expect(exportFileName("pro-class", "pr-1", take("video/mp4")).endsWith(".mp4")).toBe(true);
  });

  it("slugs harsh titles", () => {
    expect(slugPart("Manual Exposure — In Practice!")).toBe("manual-exposure-in-practice");
    expect(slugPart("///")).toBe("take");
  });
});

describe("helpers", () => {
  it("formats mm:ss", () => {
    expect(formatDuration(0)).toBe("00:00");
    expect(formatDuration(65)).toBe("01:05");
    expect(formatDuration(600)).toBe("10:00");
  });

  it("clamps the trim window inside the take", () => {
    expect(clampTrim(-5, 999, 60)).toEqual({ inSec: 0, outSec: 60 });
    expect(clampTrim(30, 20, 60)).toEqual({ inSec: 20, outSec: 30 }); // swaps
    expect(clampTrim(10, 25, 0)).toEqual({ inSec: 0, outSec: 0 }); // empty take
  });

  it("keys blobs predictably and advances status one step only", () => {
    expect(takeBlobKey("abc")).toBe("vlc-take:abc");
    expect(statusAfterRecording("not_started")).toBe("recorded");
    expect(statusAfterRecording("drafted")).toBe("drafted");
    expect(statusAfterRecording("accepted")).toBe("accepted");
  });
});
