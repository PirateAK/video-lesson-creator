/* Lossless-ish trimming: re-records the in→out window of a take through
 * captureStream + MediaRecorder. No server, no re-encode tooling — the browser
 * does the work. Audio is captured from the element while its local output is
 * muted (mute affects playback, not the captured stream). */

export async function trimTake(
  blob: Blob,
  inSec: number,
  outSec: number,
  mime: string,
): Promise<Blob> {
  const video = document.createElement("video");
  video.src = URL.createObjectURL(blob);
  video.muted = true;
  video.playsInline = true;

  try {
    await new Promise<void>((resolve, reject) => {
      video.onloadedmetadata = () => resolve();
      video.onerror = () => reject(new Error("Could not read the take for trimming."));
    });

    const withCapture = video as HTMLVideoElement & {
      captureStream?: () => MediaStream;
      mozCaptureStream?: () => MediaStream;
    };
    const capture = withCapture.captureStream?.bind(video) ?? withCapture.mozCaptureStream?.bind(video);
    if (!capture || typeof MediaRecorder === "undefined") {
      throw new Error("This browser can't trim takes — export the full take instead.");
    }

    const stream = capture();
    const recorder = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
    const chunks: BlobPart[] = [];
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };

    const done = new Promise<Blob>((resolve, reject) => {
      recorder.onstop = () => resolve(new Blob(chunks, { type: mime || "video/webm" }));
      recorder.onerror = () => reject(new Error("Trimming failed mid-recording."));
    });

    video.currentTime = inSec;
    await new Promise<void>((resolve) => {
      video.onseeked = () => resolve();
    });

    recorder.start(250);
    await video.play();

    await new Promise<void>((resolve) => {
      const check = () => {
        if (video.currentTime >= outSec || video.ended) resolve();
        else requestAnimationFrame(check);
      };
      requestAnimationFrame(check);
    });

    recorder.stop();
    const result = await done;
    video.pause();
    return result;
  } finally {
    URL.revokeObjectURL(video.src);
    video.src = "";
  }
}
