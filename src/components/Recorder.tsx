/* 🎥 Recorder — camera/mic preview + teleprompter + takes.
 * Records through MediaRecorder, stores blobs in IndexedDB, keeps metadata on
 * the slot. Trim + download live here too. */
import { useCallback, useEffect, useRef, useState } from "react";
import { useStore } from "../lib/store";
import {
  deleteTakeBlob,
  exportFileName,
  formatDuration,
  getTakeBlob,
  pickMimeType,
  probeDuration,
  putTakeBlob,
  statusAfterRecording,
  type TakeMeta,
} from "../lib/takes";
import { clampTrim } from "../lib/takes";
import { trimTake } from "../lib/trim";
import { applyKey, fitSize, hexToRgb, isKeyViable, lightingFilter, rgbToHex } from "../lib/videofx";
import { getSegmenter, maskToAlphaCanvas, resetSegmenter } from "../lib/personMask";
import type { Slot } from "../lib/types";

interface DeviceOption {
  deviceId: string;
  label: string;
}

export default function Recorder({ slot }: { slot: Slot }) {
  const setStatus = useStore((s) => s.setStatus);
  const setTakes = useStore((s) => s.setTakes);
  const renameTake = useStore((s) => s.renameTake);
  const markTakeExported = useStore((s) => s.markTakeExported);

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sampleRef = useRef<HTMLCanvasElement | null>(null);
  const personCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const personMaskRef = useRef<HTMLCanvasElement | null>(null);
  const segmenterRef = useRef<import("@mediapipe/tasks-vision").ImageSegmenter | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const importRef = useRef<HTMLInputElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const prompterRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number>(0);
  const startRef = useRef<number>(0);
  const promptPosRef = useRef(0); // fractional scroll position (scrollTop truncates)

  const [mime] = useState(() => pickMimeType());
  const [cameras, setCameras] = useState<DeviceOption[]>([]);
  const [mics, setMics] = useState<DeviceOption[]>([]);
  const [cameraId, setCameraId] = useState<string>("");
  const [micId, setMicId] = useState<string>("");
  const [streamError, setStreamError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [prompting, setPrompting] = useState(false);
  const [promptSpeed, setPromptSpeed] = useState(40); // px per second
  const [promptSize, setPromptSize] = useState(24);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [trimId, setTrimId] = useState<string | null>(null);
  const [trimBusy, setTrimBusy] = useState(false);
  const [trimNote, setTrimNote] = useState<string | null>(null);

  // camera processing (lighting + digital backdrop)
  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(100);
  const [backdropMode, setBackdropMode] = useState<"off" | "chroma" | "person">("off");
  const [backdropColor, setBackdropColor] = useState("#0b6623");
  const [keyColor, setKeyColor] = useState("#00b140");
  const [tolerance, setTolerance] = useState(60);
  const [pickMode, setPickMode] = useState(false);
  const [personStatus, setPersonStatus] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [personError, setPersonError] = useState<string | null>(null);
  const personErrCount = useRef(0);
  const cpuRetryDone = useRef(false);
  const prevMaskData = useRef<Uint8Array | null>(null);
  const [backdropImageName, setBackdropImageName] = useState<string | null>(null);
  const backdropImageRef = useRef<HTMLImageElement | null>(null);
  const backdropFileRef = useRef<HTMLInputElement>(null);
  const fxRef = useRef({ brightness, contrast, backdropMode, backdropColor, keyColor, tolerance, pickMode });
  fxRef.current = { brightness, contrast, backdropMode, backdropColor, keyColor, tolerance, pickMode };

  // lazy-load the segmentation model the first time person cut-out is chosen
  useEffect(() => {
    if (backdropMode !== "person" || personStatus !== "idle") return;
    setPersonStatus("loading");
    void getSegmenter()
      .then((segmenter) => {
        segmenterRef.current = segmenter;
        setPersonStatus("ready");
      })
      .catch((err) => {
        setPersonStatus("error");
        setPersonError(err instanceof Error ? err.message : "Could not load the person model.");
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [backdropMode]);

  const takes = slot.takes ?? [];

  const script = slot.scriptOverride ?? slot.scriptSource;

  // ---- camera / mic stream -------------------------------------------------
  const stopStream = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setReady(false);
  };

  const startStream = useCallback(async (camId: string, mId: string) => {
    stopStream();
    setStreamError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setStreamError("This browser doesn't support camera recording (needs https or localhost).");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: camId ? { deviceId: { exact: camId } } : true,
        audio: mId ? { deviceId: { exact: mId } } : true,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        void videoRef.current.play().catch(() => undefined);
      }
      setReady(true);
      // fill device lists — real labels only exist once permission is granted
      const list = await navigator.mediaDevices.enumerateDevices();
      setCameras(list.filter((d) => d.kind === "videoinput").map((d) => ({ deviceId: d.deviceId, label: d.label || "Camera" })));
      setMics(list.filter((d) => d.kind === "audioinput").map((d) => ({ deviceId: d.deviceId, label: d.label || "Microphone" })));
    } catch (err) {
      setReady(false);
      setStreamError(
        err instanceof Error && err.name === "NotAllowedError"
          ? "Camera/microphone permission denied — allow access in the browser bar and retry."
          : `Could not start the camera: ${err instanceof Error ? err.message : "unknown error"}`,
      );
    }
  }, []);

  useEffect(() => {
    void startStream(cameraId, micId);
    return stopStream;
    // restart only when the creator picks a device; first run uses defaults
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cameraId, micId]);

  // ---- processing canvas: lighting filter + backdrop modes -----------------
  // The canvas is both the preview and the recording source — WYSIWYG.
  const loadBackdropImage = useCallback((src: string, name: string) => {
    const img = new Image();
    img.onload = () => {
      backdropImageRef.current = img;
      setBackdropImageName(name);
    };
    img.src = src;
  }, []);

  useEffect(() => {
    if (backdropMode === "person") loadBackdropImage("/backdrops/classroom.jpg", "Classroom");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [backdropMode]);

  useEffect(() => {
    if (!ready) return;
    let raf = 0;
    const draw = () => {
      const fx = fxRef.current;
      const video = videoRef.current;
      const canvas = canvasRef.current;
      // offscreen compositing layers — created lazily, kept between frames
      if (!personCanvasRef.current) personCanvasRef.current = document.createElement("canvas");
      if (!personMaskRef.current) personMaskRef.current = document.createElement("canvas");
      if (video && canvas && video.videoWidth) {
        const { w, h } = fitSize(video.videoWidth, video.videoHeight);
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
          if (personCanvasRef.current) {
            personCanvasRef.current.width = w;
            personCanvasRef.current.height = h;
          }
        }
        const ctx = canvas.getContext("2d");
        if (ctx) {
          const filter = lightingFilter(fx.brightness, fx.contrast);
          ctx.filter = filter || "none";
          ctx.drawImage(video, 0, 0, w, h);
          ctx.filter = "none";

          if (fx.backdropMode === "chroma" && !fx.pickMode) {
            // keying is SUSPENDED while picking — you see the raw room so you
            // can actually aim at the sheet, and the sample reads raw pixels
            const img = ctx.getImageData(0, 0, w, h);
            applyKey(img.data, {
              backdropOn: true,
              keyRgb: hexToRgb(fx.keyColor),
              tolerance: fx.tolerance,
              backdropRgb: hexToRgb(fx.backdropColor),
            });
            ctx.putImageData(img, 0, 0);
          } else if (fx.backdropMode === "person" && personStatus === "ready") {
            // person cut-out: segment the RAW frame, then composite
            // [backdrop image/color] + (video masked to the person)
            const segmenter = segmenterRef.current;
            const person = personCanvasRef.current;
            const maskC = personMaskRef.current;
            if (segmenter && person && maskC) {
              try {
                const maskData = (last: Uint8Array | null) => {
                  let out: Uint8Array = new Uint8Array(0);
                  segmenter.segmentForVideo(video, performance.now(), (result) => {
                    if (result.categoryMask) out = maskToAlphaCanvas(result.categoryMask, maskC, last);
                  });
                  return out;
                };
                // backdrop plate: image (cover-fit) or solid color
                const imgEl = backdropImageRef.current;
                if (imgEl && imgEl.complete && imgEl.naturalWidth) {
                  const aspect = Math.max(w / imgEl.naturalWidth, h / imgEl.naturalHeight);
                  const dw = imgEl.naturalWidth * aspect;
                  const dh = imgEl.naturalHeight * aspect;
                  ctx.drawImage(imgEl, (w - dw) / 2, (h - dh) / 2, dw, dh);
                } else {
                  ctx.fillStyle = fx.backdropColor;
                  ctx.fillRect(0, 0, w, h);
                }
                // person layer: video masked by the (temporal-smoothed, slightly
                // blurred) alpha mask
                const pctx = person.getContext("2d");
                if (pctx) {
                  pctx.clearRect(0, 0, w, h);
                  pctx.filter = filter || "none";
                  pctx.drawImage(video, 0, 0, w, h);
                  pctx.filter = "blur(2px)";
                  pctx.globalCompositeOperation = "destination-in";
                  pctx.drawImage(maskC, 0, 0, w, h);
                  pctx.filter = "none";
                  pctx.globalCompositeOperation = "source-over";
                  ctx.drawImage(person, 0, 0);
                }
                prevMaskData.current = maskData(prevMaskData.current);
                if (personError !== null) {
                  personErrCount.current = 0;
                  setPersonError(null);
                }
              } catch (err) {
                // surface the failure AND self-heal: three GPU failures in a row
                // rebuild the segmenter on the CPU delegate
                personErrCount.current += 1;
                setPersonError(
                  `Person model error: ${err instanceof Error ? err.message : "unknown"}`,
                );
                if (personErrCount.current >= 3 && !cpuRetryDone.current) {
                  cpuRetryDone.current = true;
                  resetSegmenter();
                  setPersonStatus("loading");
                  void getSegmenter(true)
                    .then((s) => {
                      segmenterRef.current = s;
                      personErrCount.current = 0;
                      setPersonStatus("ready");
                    })
                    .catch((e2) => {
                      setPersonStatus("error");
                      setPersonError(e2 instanceof Error ? e2.message : "Person model failed to load.");
                    });
                }
              }
            }
          }
        }
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [ready, personStatus]);

  /** What gets recorded: the processed canvas when any effect is active,
   * otherwise the raw camera stream (zero-cost path). */
  const recordStream = (): MediaStream | null => {
    const fx = fxRef.current;
    const base = streamRef.current;
    if (!base) return null;
    const processing = fx.backdropMode !== "off";
    if (!processing || !canvasRef.current) return base;
    const canvasStream = canvasRef.current.captureStream(30);
    return new MediaStream([...canvasStream.getVideoTracks(), ...base.getAudioTracks()]);
  };

  // ---- recording ------------------------------------------------------------
  const startRecording = () => {
    if (!streamRef.current || recording) return;
    if (!mime) {
      setStreamError("This browser can't record video (MediaRecorder unavailable).");
      return;
    }
    const stream = recordStream();
    if (!stream) return;
    chunksRef.current = [];
    recorderRef.current = new MediaRecorder(stream, { mimeType: mime });
    recorderRef.current.ondataavailable = (e) => {
      if (e.data.size > 0) chunksRef.current.push(e.data);
    };
    recorderRef.current.onstop = () => {
      const blob = new Blob(chunksRef.current, { type: mime });
      const durationSec = (Date.now() - startRef.current) / 1000;
      const take: TakeMeta = {
        id: crypto.randomUUID(),
        label: `Take ${takes.length + 1}`,
        createdAt: new Date().toISOString(),
        durationSec,
        sizeBytes: blob.size,
        mime,
        exportedAt: null,
        trimmedFrom: null,
      };
      void putTakeBlob(take.id, blob).then(() => {
        setTakes(slot.key, [...takes, take]);
        setStatus(slot.key, statusAfterRecording(slot.status));
      });
    };
    startRef.current = Date.now();
    setElapsed(0);
    recorderRef.current.start(500);
    setRecording(true);
    setPrompting(true); // the prompter starts scrolling with the take
  };

  const stopRecording = () => {
    recorderRef.current?.stop();
    setRecording(false);
    setPrompting(false);
  };

  useEffect(() => {
    if (!recording) return;
    const t = setInterval(() => setElapsed((Date.now() - startRef.current) / 1000), 250);
    return () => clearInterval(t);
  }, [recording]);

  // ---- teleprompter ---------------------------------------------------------
  useEffect(() => {
    if (!prompting) return;
    const el = prompterRef.current;
    if (el) promptPosRef.current = el.scrollTop;
    let last = performance.now();
    const step = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      const el2 = prompterRef.current;
      if (el2) {
        const max = el2.scrollHeight - el2.clientHeight;
        // accumulate fractionally — assigning sub-pixel steps to scrollTop
        // truncates to 0, which made slow speeds look "off"
        promptPosRef.current = Math.min(promptPosRef.current + promptSpeed * dt, max);
        el2.scrollTop = promptPosRef.current;
        if (promptPosRef.current >= max) {
          setPrompting(false);
          return;
        }
      }
      rafRef.current = requestAnimationFrame(step);
    };
    rafRef.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafRef.current);
  }, [prompting, promptSpeed]);

  const restartPrompter = () => {
    promptPosRef.current = 0;
    if (prompterRef.current) prompterRef.current.scrollTop = 0;
  };

  // ---- takes: download / delete / trim / import ------------------------------
  const download = async (take: TakeMeta) => {
    const blob = await getTakeBlob(take.id);
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = exportFileName(slot.courseId, slot.key.split("/").pop() ?? "lesson", take);
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    markTakeExported(slot.key, take.id);
  };

  /** Pull takes recorded elsewhere (an actor's machine) into this slot. */
  const importTakeFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []).filter((f) => f.type.startsWith("video/"));
    e.target.value = "";
    if (!files.length) return;
    const added: TakeMeta[] = [];
    for (const file of files) {
      const id = crypto.randomUUID();
      const durationSec = await probeDuration(file);
      added.push({
        id,
        label: file.name.replace(/\.[^.]+$/, "").slice(0, 60) || "Imported take",
        createdAt: new Date().toISOString(),
        durationSec,
        sizeBytes: file.size,
        mime: file.type || "video/webm",
        exportedAt: null,
        trimmedFrom: null,
      });
      await putTakeBlob(id, file);
    }
    setTakes(slot.key, [...(useStore.getState().slots[slot.key]?.takes ?? []), ...added]);
    setStatus(slot.key, statusAfterRecording(useStore.getState().slots[slot.key]?.status ?? "not_started"));
  };

  const remove = async (take: TakeMeta) => {
    if (!confirm(`Delete "${take.label}"? This can't be undone.`)) return;
    await deleteTakeBlob(take.id);
    setTakes(slot.key, takes.filter((t) => t.id !== take.id));
    if (trimId === take.id) setTrimId(null);
  };

  const saveTrim = async (take: TakeMeta, inSec: number, outSec: number) => {
    setTrimBusy(true);
    setTrimNote(null);
    try {
      const blob = await getTakeBlob(take.id);
      if (!blob) throw new Error("Take data missing.");
      const trimmed = await trimTake(blob, inSec, outSec, take.mime);
      const newTake: TakeMeta = {
        id: crypto.randomUUID(),
        label: `${take.label} (trimmed)`,
        createdAt: new Date().toISOString(),
        durationSec: outSec - inSec,
        sizeBytes: trimmed.size,
        mime: take.mime,
        exportedAt: null,
        trimmedFrom: take.id,
      };
      await putTakeBlob(newTake.id, trimmed);
      setTakes(slot.key, [...takes, newTake]);
      setTrimNote(`Saved "${newTake.label}" — ${formatDuration(newTake.durationSec)}.`);
      setTrimId(null);
    } catch (err) {
      setTrimNote(err instanceof Error ? err.message : "Trim failed.");
    } finally {
      setTrimBusy(false);
    }
  };

  return (
    <section className="card side-panel recorder">
      <h3>🎥 Record the take</h3>

      <div className="rec-device-row">
        <select aria-label="Camera" value={cameraId} onChange={(e) => setCameraId(e.target.value)}>
          <option value="">Default camera</option>
          {cameras.map((d) => (
            <option key={d.deviceId} value={d.deviceId}>{d.label}</option>
          ))}
        </select>
        <select aria-label="Microphone" value={micId} onChange={(e) => setMicId(e.target.value)}>
          <option value="">Default microphone</option>
          {mics.map((d) => (
            <option key={d.deviceId} value={d.deviceId}>🎙 {d.label}</option>
          ))}
        </select>
      </div>

      {streamError && <div className="note-bad small">{streamError}</div>}

      <div className={`rec-stage ${recording ? "recording" : ""}`}>
        <div className="rec-cam">
          <video ref={videoRef} muted playsInline className="rec-raw" />
          <canvas
            ref={canvasRef}
            className={`rec-video ${pickMode ? "picking" : ""}`}
            onClick={(e) => {
              if (!pickMode || !canvasRef.current) return;
              // sample from the RAW camera frame (offscreen) — never from the
              // already-keyed preview, which would self-poison the key
              const video = videoRef.current;
              if (!video || !video.videoWidth) return;
              let s = sampleRef.current;
              if (!s) {
                s = document.createElement("canvas");
                sampleRef.current = s;
              }
              const w = 320;
              const h = Math.max(1, Math.round(video.videoHeight * (w / video.videoWidth)));
              s.width = w;
              s.height = h;
              const sctx = s.getContext("2d");
              if (!sctx) return;
              sctx.drawImage(video, 0, 0, w, h);
              const rect = e.currentTarget.getBoundingClientRect();
              const x = Math.min(w - 1, Math.max(0, Math.round(((e.clientX - rect.left) / rect.width) * w)));
              const y = Math.min(h - 1, Math.max(0, Math.round(((e.clientY - rect.top) / rect.height) * h)));
              const d = sctx.getImageData(x, y, 1, 1).data;
              setKeyColor(rgbToHex([d[0], d[1], d[2]]));
              setTolerance(60); // sane default on every fresh sample
              setPickMode(false);
            }}
          />
          {!ready && !streamError && <div className="rec-placeholder">Starting camera…</div>}
          {pickMode && <div className="pick-hint">Click your backdrop in the preview…</div>}
          {recording && (
            <div className="rec-badge">
              <span className="rec-dot" /> REC {formatDuration(elapsed)}
            </div>
          )}
        </div>

        <div className="prompter-col">
          <div className="prompter-controls">
            <button className="btn small" onClick={() => setPrompting((v) => !v)} disabled={!script}>
              {prompting ? "⏸ Pause script" : "▶ Scroll script"}
            </button>
            <button className="btn small ghost" onClick={restartPrompter} disabled={recording}>
              ⤒ Top
            </button>
            <label className="small muted">
              Speed {promptSpeed}
              <input
                type="range"
                min={6}
                max={150}
                value={promptSpeed}
                onChange={(e) => setPromptSpeed(Number(e.target.value))}
              />
            </label>
            <label className="small muted">
              Size
              <input
                type="range"
                min={16}
                max={44}
                value={promptSize}
                onChange={(e) => setPromptSize(Number(e.target.value))}
              />
            </label>
          </div>
          <div
            ref={prompterRef}
            className="prompter"
            style={{ fontSize: `${promptSize}px` }}
            aria-label="Teleprompter script"
          >
            {script.split(/\n{2,}/).map((para, i) => (
              <p key={i}>{para.trim()}</p>
            ))}
          </div>
        </div>
      </div>

      <div className="fx-panel">
        <div className="fx-row">
          <label className="small">
            💡 Light {brightness}%
            <input
              type="range"
              min={50}
              max={160}
              value={brightness}
              onChange={(e) => setBrightness(Number(e.target.value))}
            />
          </label>
          <label className="small">
            ◐ Contrast {contrast}%
            <input
              type="range"
              min={80}
              max={130}
              value={contrast}
              onChange={(e) => setContrast(Number(e.target.value))}
            />
          </label>
          <label className="small">
            🖼 Backdrop
            <select value={backdropMode} onChange={(e) => setBackdropMode(e.target.value as typeof backdropMode)}>
              <option value="off">Off — raw camera</option>
              <option value="chroma">Chroma key — green/blue sheet</option>
              <option value="person">Person cut-out — no sheet needed</option>
            </select>
          </label>
        </div>

        {backdropMode === "chroma" && (
          <div className="fx-row">
            <label className="small">
              Backdrop color
              <input type="color" value={backdropColor} onChange={(e) => setBackdropColor(e.target.value)} />
            </label>
            <label className="small">
              Key color
              <input type="color" value={keyColor} onChange={(e) => setKeyColor(e.target.value)} />
            </label>
            <button
              className="btn small"
              onClick={() => setPickMode((v) => !v)}
              title="Sample the key color by clicking your backdrop in the preview"
            >
              {pickMode ? "👆 Click the preview…" : "💧 Pick key from preview"}
            </button>
            <button
              className="btn small ghost"
              onClick={() => {
                setKeyColor("#00b140");
                setTolerance(60);
                setBackdropColor("#0b6623");
              }}
              title="Restore default key, tolerance and backdrop color"
            >
              ↺ Reset key
            </button>
            <label className="small">
              Tolerance {tolerance}
              <input
                type="range"
                min={20}
                max={100}
                value={tolerance}
                onChange={(e) => setTolerance(Number(e.target.value))}
              />
            </label>
            <span className="muted small">
              Hang a solid green or blue sheet behind you, click it in the preview. Lighting
              applies first, so dim the room to help the key.
            </span>
            {!isKeyViable(hexToRgb(keyColor)) && (
              <div className="note-bad small">
                ⚠ That key color is too gray/white to key cleanly — grays share color with skin
                and everything else light. Use a saturated green or blue backdrop and sample that.
              </div>
            )}
          </div>
        )}

        {backdropMode === "person" && (
          <div className="fx-row">
            <label className="small">
              Backdrop color
              <input type="color" value={backdropColor} onChange={(e) => setBackdropColor(e.target.value)} />
            </label>
            <button className="btn small" onClick={() => loadBackdropImage("/backdrops/classroom.jpg", "Classroom")}>
              🏫 Classroom
            </button>
            <button className="btn small" onClick={() => loadBackdropImage("/backdrops/studio.jpg", "Studio")}>
              🎥 Studio
            </button>
            <button className="btn small ghost" onClick={() => backdropFileRef.current?.click()}>
              📂 Upload…
            </button>
            <input
              ref={backdropFileRef}
              type="file"
              accept="image/*"
              hidden
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) loadBackdropImage(URL.createObjectURL(file), file.name.replace(/\.[^.]+$/, ""));
              }}
            />
            <span className="muted small">
              {backdropImageName ? `Backdrop image: ${backdropImageName}` : "Solid color (pick an image or Classroom/Studio preset)"}
              {personStatus === "loading" && " · loading person model…"}
              {personStatus === "ready" && !personError && " · cut-out live"}
              {personStatus === "error" && <span className="note-bad"> · {personError}</span>}
              {personStatus === "ready" && personError && <span className="note-bad"> · {personError}</span>}
            </span>
          </div>
        )}
      </div>

      <div className="rec-actions">
        {!recording ? (
          <button className="btn primary" disabled={!ready} onClick={startRecording}>
            ⏺ Record take
          </button>
        ) : (
          <button className="btn danger" onClick={stopRecording}>
            ⏹ Stop ({formatDuration(elapsed)})
          </button>
        )}
        <span className="muted small">
          The script scrolls while you record — pace it with Speed. Takes are saved on this machine.
        </span>
      </div>

      <h3 style={{ marginTop: 18 }}>🎞 Takes ({takes.length})</h3>
      {takes.length === 0 && <p className="muted small">No takes yet — record one above, or import takes recorded on another machine.</p>}
      <div className="take-list">
        {takes.map((take) => (
          <TakeCard
            key={take.id}
            take={take}
            renaming={renamingId === take.id}
            onStartRename={() => setRenamingId(take.id)}
            onRename={(label) => {
              renameTake(slot.key, take.id, label);
              setRenamingId(null);
            }}
            onDownload={() => void download(take)}
            onDelete={() => void remove(take)}
            onTrim={() => setTrimId(trimId === take.id ? null : take.id)}
          />
        ))}
      </div>

      {trimId && (() => {
        const take = takes.find((t) => t.id === trimId);
        if (!take) return null;
        return (
          <TrimPanel
            take={take}
            busy={trimBusy}
            note={trimNote}
            onSave={(a, b) => void saveTrim(take, a, b)}
          />
        );
      })()}

      <div className="take-actions" style={{ marginTop: 10 }}>
        <button className="btn small" onClick={() => importRef.current?.click()}>
          📥 Import take files
        </button>
        <span className="muted small">
          Bring in takes recorded on another machine (e.g. by an actor) — they become normal takes
          here: play, trim, export.
        </span>
        <input
          ref={importRef}
          type="file"
          accept="video/*"
          multiple
          hidden
          onChange={(e) => void importTakeFiles(e)}
        />
      </div>

      <p className="muted small" style={{ marginTop: 14 }}>
        Workflow: export the keeper → upload it to your video host → paste the URL into the app's
        Course Manager. The slot flips to <strong>live in app</strong> on the board automatically.
      </p>
    </section>
  );
}

function TakeCard({
  take,
  renaming,
  onStartRename,
  onRename,
  onDownload,
  onDelete,
  onTrim,
}: {
  take: TakeMeta;
  renaming: boolean;
  onStartRename: () => void;
  onRename: (label: string) => void;
  onDownload: () => void;
  onDelete: () => void;
  onTrim: () => void;
}) {
  const urlRef = useRef<string | null>(null);
  useEffect(() => {
    let revoke: string | null = null;
    void getTakeBlob(take.id).then((blob) => {
      if (blob) {
        revoke = URL.createObjectURL(blob);
        urlRef.current = revoke;
        const v = document.getElementById(`take-video-${take.id}`) as HTMLVideoElement | null;
        if (v) v.src = revoke;
      }
    });
    return () => {
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [take.id]);

  return (
    <div className="take-card">
      <video id={`take-video-${take.id}`} controls playsInline className="take-video" />
      <div className="take-info">
        {renaming ? (
          <form
            className="row"
            onSubmit={(e) => {
              e.preventDefault();
              const input = (e.currentTarget.elements.namedItem("label") as HTMLInputElement);
              onRename(input.value.trim() || take.label);
            }}
          >
            <input name="label" type="text" defaultValue={take.label} autoFocus />
            <button className="btn small" type="submit">Save</button>
          </form>
        ) : (
          <strong className="take-label" onClick={onStartRename} title="Click to rename">
            {take.label}
          </strong>
        )}
        <div className="muted small">
          {formatDuration(take.durationSec)} · {(take.sizeBytes / 1024 / 1024).toFixed(1)} MB ·{" "}
          {take.createdAt.slice(0, 16).replace("T", " ")}
          {take.trimmedFrom ? " · trimmed" : ""}
        </div>
        <div className="take-actions">
          <button className="btn small" onClick={onTrim}>✂ Trim</button>
          <button className="btn small primary" onClick={onDownload}>
            ⬇ Export {take.exportedAt ? "again" : ""}
          </button>
          <button className="btn small ghost" onClick={onDelete}>🗑</button>
        </div>
        {take.exportedAt && (
          <div className="small" style={{ color: "var(--good)" }}>
            Exported {take.exportedAt.slice(0, 16).replace("T", " ")} — upload to your host, then
            paste the URL in Course Manager.
          </div>
        )}
      </div>
    </div>
  );
}

function TrimPanel({
  take,
  busy,
  note,
  onSave,
}: {
  take: TakeMeta;
  busy: boolean;
  note: string | null;
  onSave: (inSec: number, outSec: number) => void;
}) {
  const [inSec, setIn] = useState(0);
  const [outSec, setOut] = useState(Math.min(5, take.durationSec));

  const setClamped = (a: number, b: number) => {
    const c = clampTrim(a, b, take.durationSec);
    setIn(c.inSec);
    setOut(c.outSec);
  };

  const seek = (sec: number) => {
    const v = document.getElementById(`take-video-${take.id}`) as HTMLVideoElement | null;
    if (v) v.currentTime = sec;
  };

  return (
    <div className="trim-panel">
      <strong>✂ Trim "{take.label}"</strong>
      <div className="trim-row">
        <label className="small">
          Start
          <input
            type="range"
            min={0}
            max={Math.max(0, take.durationSec)}
            step={0.1}
            value={inSec}
            onChange={(e) => setClamped(Number(e.target.value), outSec)}
          />
          <span className="trim-val">{formatDuration(inSec)}</span>
        </label>
        <button className="btn small ghost" onClick={() => seek(inSec)}>⏪ Preview start</button>
      </div>
      <div className="trim-row">
        <label className="small">
          End
          <input
            type="range"
            min={0}
            max={Math.max(0, take.durationSec)}
            step={0.1}
            value={outSec}
            onChange={(e) => setClamped(inSec, Number(e.target.value))}
          />
          <span className="trim-val">{formatDuration(outSec)}</span>
        </label>
        <button className="btn small ghost" onClick={() => seek(outSec)}>⏩ Preview end</button>
      </div>
      <div className="row" style={{ alignItems: "center" }}>
        <button
          className="btn small primary"
          disabled={busy || outSec - inSec < 0.5}
          onClick={() => onSave(inSec, outSec)}
        >
          {busy ? "Trimming…" : `Save trimmed take (${formatDuration(outSec - inSec)})`}
        </button>
        <span className="muted small">Saved as a new take — the original stays untouched.</span>
      </div>
      {note && <div className="small" style={{ color: "var(--info)" }}>{note}</div>}
    </div>
  );
}
