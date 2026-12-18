import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import { DetectionBox, Language, SafetyZone, VideoSourceMode } from '../types';
import { ASSETS } from '../data/initialData';
import { captureCanvasDataUrl, drawFrameToCanvas } from '../utils/mediaCapture';
import {
  detectImage,
  HeldDetection,
  holdDetections,
  publishLive,
  setLiveSnapshotProvider,
  toDetectionBoxes,
} from '../ai/safetyModel';
import { findZoneIntrusions, zonesApply } from '../ai/zoneCheck';

export interface CameraFeedHandle {
  captureSnapshot: () => string | null;
  startRecording: (fps?: number) => boolean;
  stopRecording: () => Promise<string | null>;
}

interface CameraFeedPanelProps {
  lang: Language;
  sourceMode: VideoSourceMode;
  uploadedVideoUrl: string | null;
  zones: SafetyZone[];
  detections: DetectionBox[];
  showOverlays: boolean;
  confidenceThreshold: number;
  isRecording?: boolean;
  recordingSeconds?: number;
  containerRef?: React.RefObject<HTMLDivElement | null>;
  onWebcamError?: (message: string) => void;
}

export const CameraFeedPanel = forwardRef<CameraFeedHandle, CameraFeedPanelProps>(
  function CameraFeedPanel(
    {
      lang,
      sourceMode,
      uploadedVideoUrl,
      zones: allZones,
      detections,
      showOverlays,
      confidenceThreshold,
      isRecording = false,
      recordingSeconds = 0,
      containerRef,
      onWebcamError,
    },
    ref
  ) {
    // Zones are drawn on the fixed CCTV view (Zones & Rules edits them on that picture), so they
    // mean nothing on a webcam or an uploaded video: only show them over that CCTV picture.
    const zones = zonesApply(sourceMode, uploadedVideoUrl) ? allZones : [];
    const internalRef = useRef<HTMLDivElement | null>(null);
    const activeRef = containerRef || internalRef;
    const videoElRef = useRef<HTMLVideoElement | null>(null);
    const imgElRef = useRef<HTMLImageElement | null>(null);
    const mediaRecorderRef = useRef<MediaRecorder | null>(null);
    const recordRafRef = useRef<number | null>(null);
    const recordedChunksRef = useRef<Blob[]>([]);

    const [nowStr, setNowStr] = useState('2026-11-25 11:41:12');
    const [webcamErrorMsg, setWebcamErrorMsg] = useState<string | null>(null);

    // Real detections from the SafetyVision model (ml/server.py). null = no result for this feed yet.
    // The demo detections passed in via props are shown only once the AI server is known to be
    // offline; otherwise demo boxes flashed up for a moment before the real result replaced them.
    const [aiBoxes, setAiBoxes] = useState<DetectionBox[] | null>(null);
    const [aiState, setAiState] = useState<'checking' | 'online' | 'offline'>('checking');
    const aiOnline = aiState === 'online';
    const lastAiRef = useRef<{ dets: HeldDetection[]; w: number; h: number } | null>(null);

    const sourceBoxes = aiBoxes ?? (aiState === 'offline' ? detections : []);
    const shownBoxes = sourceBoxes.filter((box) => box.confidence >= confidenceThreshold);
    // Workers standing inside a restricted zone turn red and say which zone.
    const intrusions = findZoneIntrusions(shownBoxes, zones);
    const visibleDetections = shownBoxes.map((box) => {
      const hit = intrusions.find((i) => i.box.id === box.id);
      if (!hit) return box;
      return {
        ...box,
        status: 'violation' as const,
        label: `${box.label} · ${hit.zone.name}`,
        labelAr: `${box.labelAr} · ${hit.zone.nameAr}`,
      };
    });

    useEffect(() => {
      const updateClock = () => {
        const d = new Date();
        const pad = (n: number) => String(n).padStart(2, '0');
        setNowStr(
          `2026-11-25 ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
        );
      };
      updateClock();
      const id = window.setInterval(updateClock, 1000);
      return () => window.clearInterval(id);
    }, []);

    // Manage getUserMedia webcam lifecycle
    useEffect(() => {
      if (sourceMode !== 'webcam') {
        setWebcamErrorMsg(null);
        return;
      }

      let stream: MediaStream | null = null;
      let cancelled = false;

      async function startWebcam() {
        if (!navigator.mediaDevices?.getUserMedia) {
          const msg =
            lang === 'ar'
              ? 'متصفحك لا يدعم الوصول المباشر للكاميرا.'
              : 'Camera access (getUserMedia) is unavailable in this browser.';
          setWebcamErrorMsg(msg);
          onWebcamError?.(msg);
          return;
        }

        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { width: { ideal: 1280 }, height: { ideal: 720 } },
            audio: false,
          });
          if (cancelled) {
            stream.getTracks().forEach((tr) => tr.stop());
            return;
          }
          setWebcamErrorMsg(null);
          if (videoElRef.current) {
            videoElRef.current.srcObject = stream;
            videoElRef.current.play().catch(() => {});
          }
        } catch {
          const msg =
            lang === 'ar'
              ? 'تعذر الوصول إلى كاميرا الويب. تحقق من الصلاحيات.'
              : 'Unable to access webcam. Check browser permissions or device availability.';
          if (!cancelled) {
            setWebcamErrorMsg(msg);
            onWebcamError?.(msg);
          }
        }
      }

      startWebcam();

      return () => {
        cancelled = true;
        if (stream) {
          stream.getTracks().forEach((tr) => tr.stop());
        }
        if (videoElRef.current) {
          videoElRef.current.srcObject = null;
        }
      };
    }, [sourceMode, lang, onWebcamError]);

    const getActiveMediaEl = (): HTMLVideoElement | HTMLImageElement | null => {
      if (sourceMode === 'webcam' || (sourceMode === 'upload' && uploadedVideoUrl)) {
        return videoElRef.current;
      }
      return imgElRef.current;
    };

    // Continuously send frames to the AI server and show what it detects.
    useEffect(() => {
      let stopped = false;
      let timer: number | undefined;
      const isStill = !(sourceMode === 'webcam' || (sourceMode === 'upload' && uploadedVideoUrl));
      const canvas = document.createElement('canvas');
      lastAiRef.current = null;
      setAiBoxes(null);
      publishLive({ boxes: null });

      const containerSize = () => {
        const r = activeRef.current?.getBoundingClientRect();
        return { width: r?.width ?? 0, height: r?.height ?? 0 };
      };

      const tick = async () => {
        if (stopped) return;
        let delay = 120; // ~8 requests/s at most; the server sets the real pace
        const el = getActiveMediaEl();
        const vw = el instanceof HTMLVideoElement ? el.videoWidth : el?.naturalWidth ?? 0;
        const vh = el instanceof HTMLVideoElement ? el.videoHeight : el?.naturalHeight ?? 0;
        const ready =
          el && vw && vh && (!(el instanceof HTMLVideoElement) || el.readyState >= 2);

        if (!ready) {
          delay = 300;
        } else {
          try {
            const scale = Math.min(1, 960 / Math.max(vw, vh));
            canvas.width = Math.round(vw * scale);
            canvas.height = Math.round(vh * scale);
            canvas.getContext('2d')?.drawImage(el, 0, 0, canvas.width, canvas.height);
            const blob = await new Promise<Blob | null>((res) =>
              canvas.toBlob(res, 'image/jpeg', 0.8)
            );
            if (!blob) throw new Error('frame capture failed');
            const result = await detectImage(blob);
            if (stopped) return;
            const dets = isStill
              ? result.detections.map((d) => ({ ...d, seenAt: 0 }))
              : holdDetections(lastAiRef.current?.dets ?? [], result.detections, performance.now());
            lastAiRef.current = { dets, w: vw, h: vh };
            const boxes = toDetectionBoxes(dets, { width: vw, height: vh }, containerSize());
            setAiBoxes(boxes);
            setAiState('online');
            publishLive({ status: { online: true, inferenceMs: result.inferenceMs }, boxes });
            if (isStill) return; // a still image only needs one pass
          } catch {
            if (stopped) return;
            setAiState('offline');
            lastAiRef.current = null;
            setAiBoxes(null);
            publishLive({ status: { online: false }, boxes: null });
            delay = 15000; // server not running: retry quietly
          }
        }
        timer = window.setTimeout(tick, delay);
      };
      tick();

      // Keep still-image boxes aligned when the panel is resized.
      const ro = new ResizeObserver(() => {
        const last = lastAiRef.current;
        if (last) {
          setAiBoxes(toDetectionBoxes(last.dets, { width: last.w, height: last.h }, containerSize()));
        }
      });
      if (activeRef.current) ro.observe(activeRef.current);

      return () => {
        stopped = true;
        window.clearTimeout(timer);
        ro.disconnect();
        publishLive({ boxes: null });
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [sourceMode, uploadedVideoUrl]);

    useImperativeHandle(ref, () => ({
      captureSnapshot: () =>
        captureCanvasDataUrl({
          mediaEl: getActiveMediaEl(),
          zones,
          detections: visibleDetections,
          showOverlays,
          timestamp: nowStr,
        }),
      startRecording: (fps = 25) => {
        if (typeof MediaRecorder === 'undefined') return false;
        try {
          const canvas = document.createElement('canvas');
          canvas.width = 1280;
          canvas.height = 720;

          const renderLoop = () => {
            drawFrameToCanvas(canvas, {
              mediaEl: getActiveMediaEl(),
              zones,
              detections: visibleDetections,
              showOverlays,
              timestamp: nowStr,
            });
            recordRafRef.current = window.requestAnimationFrame(renderLoop);
          };
          renderLoop();

          const stream = canvas.captureStream(fps);
          const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
            ? 'video/webm;codecs=vp9'
            : MediaRecorder.isTypeSupported('video/webm')
              ? 'video/webm'
              : '';
          const recorder = mimeType
            ? new MediaRecorder(stream, { mimeType })
            : new MediaRecorder(stream);

          recordedChunksRef.current = [];
          recorder.ondataavailable = (ev) => {
            if (ev.data && ev.data.size > 0) {
              recordedChunksRef.current.push(ev.data);
            }
          };
          recorder.start(250);
          mediaRecorderRef.current = recorder;
          return true;
        } catch {
          return false;
        }
      },
      stopRecording: () =>
        new Promise((resolve) => {
          if (recordRafRef.current !== null) {
            window.cancelAnimationFrame(recordRafRef.current);
            recordRafRef.current = null;
          }
          const recorder = mediaRecorderRef.current;
          if (!recorder || recorder.state === 'inactive') {
            resolve(null);
            return;
          }
          recorder.onstop = () => {
            mediaRecorderRef.current = null;
            if (recordedChunksRef.current.length === 0) {
              resolve(null);
              return;
            }
            const blob = new Blob(recordedChunksRef.current, { type: 'video/webm' });
            resolve(URL.createObjectURL(blob));
          };
          recorder.stop();
        }),
    }));

    // Let App grab an annotated frame when the AI raises an alert.
    const snapshotRef = useRef<() => string | null>(() => null);
    snapshotRef.current = () =>
      captureCanvasDataUrl(
        {
          mediaEl: getActiveMediaEl(),
          zones,
          detections: visibleDetections,
          showOverlays,
          timestamp: nowStr,
        },
        // small enough that many alert snapshots still fit in localStorage
        { width: 640, height: 360, quality: 0.7 }
      );
    useEffect(() => {
      setLiveSnapshotProvider(() => snapshotRef.current());
      return () => setLiveSnapshotProvider(null);
    }, []);

    useEffect(() => {
      return () => {
        if (recordRafRef.current !== null) {
          window.cancelAnimationFrame(recordRafRef.current);
        }
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
          mediaRecorderRef.current.stop();
        }
      };
    }, []);

    const formatRecTime = (secs: number) => {
      const m = Math.floor(secs / 60);
      const s = secs % 60;
      return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    };

    return (
      <div
        ref={activeRef}
        className="relative aspect-video w-full bg-light-inverse-surface overflow-hidden select-none"
      >
        {sourceMode === 'webcam' ? (
          webcamErrorMsg ? (
            <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-navy text-on-navy gap-2">
              <span className="font-title text-[16px] font-semibold">Webcam Unavailable</span>
              <span className="text-[13px] text-on-navy/80 max-w-md">{webcamErrorMsg}</span>
            </div>
          ) : (
            <video
              ref={videoElRef}
              autoPlay
              playsInline
              muted
              className="w-full h-full object-cover"
            />
          )
        ) : sourceMode === 'upload' && uploadedVideoUrl ? (
          <video
            ref={videoElRef}
            src={uploadedVideoUrl}
            controls
            autoPlay
            loop
            muted
            className="w-full h-full object-cover"
          />
        ) : (
          <img
            ref={imgElRef}
            src={ASSETS.liveWarehouseFeed}
            alt="Live warehouse camera feed showing workers with AI safety detection overlays"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        )}

        {/* AI Overlays Wrapper */}
        {showOverlays && (
          <div className="absolute inset-0 pointer-events-none">
            {/* Translucent Red Restricted Zone Polygons */}
            <svg
              viewBox="0 0 1000 562"
              preserveAspectRatio="none"
              className="absolute inset-0 w-full h-full"
              aria-hidden="true"
            >
              {zones
                .filter((z) => z.active)
                .map((zone) => {
                  const pts = zone.points.map((p) => `${p.x},${p.y}`).join(' ');
                  return (
                    <polygon
                      key={zone.id}
                      points={pts}
                      fill="rgba(220, 38, 38, 0.20)"
                      stroke={zone.color}
                      strokeWidth="3"
                      strokeDasharray="10 6"
                    />
                  );
                })}
            </svg>

            {zones.some((z) => z.active) && (
              <div className="absolute bottom-[10%] end-[6%] px-2.5 py-1 rounded-sm bg-severity-critical text-on-severity-critical font-label text-[12px] font-medium shadow-sm">
                {lang === 'ar' ? zones[0].nameAr : zones[0].name}
              </div>
            )}

            {/* Detection Bounding Boxes */}
            {visibleDetections.map((box) => {
              const isCompliant = box.status === 'compliant';
              const isPerson = box.kind === 'person';
              const borderCls = isCompliant ? 'border-compliant' : 'border-severity-critical';
              const badgeCls = isCompliant
                ? 'bg-compliant text-on-compliant'
                : 'bg-severity-critical text-on-severity-critical';
              return (
                <div
                  key={box.id}
                  style={{
                    top: `${box.topPct}%`,
                    // AI boxes must match the (non-mirrored) video, even in RTL.
                    ...(box.leftPct !== undefined
                      ? { left: `${box.leftPct}%` }
                      : { insetInlineStart: `${box.startPct}%` }),
                    width: `${box.widthPct}%`,
                    height: `${box.heightPct}%`,
                  }}
                  className={`absolute ${isPerson ? 'border border-dashed opacity-80' : 'border-2'} ${borderCls} rounded-sm`}
                >
                  {/* Label under the box so it never covers the worker's head / face. */}
                  <div
                    className={`absolute top-full start-0 -ms-px inline-flex items-center gap-1 px-1.5 py-px ${badgeCls} font-mono text-[10px] sm:text-[11px] font-medium tabular-nums rounded-b-sm whitespace-nowrap`}
                  >
                    <span>
                      {lang === 'ar' ? box.labelAr : box.label} {box.confidence}%
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* AI model status */}
        <div className="absolute top-3 end-3 pointer-events-none">
          <span
            title={
              aiOnline
                ? 'Detections come from the SafetyVision YOLOv8 model'
                : 'AI server not running (start ml\\server.cmd). Showing demo detections.'
            }
            className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-sm font-mono text-[11px] font-medium ${
              aiOnline
                ? 'bg-compliant text-on-compliant'
                : 'bg-light-inverse-surface/85 text-light-inverse-on-surface'
            }`}
          >
            <span className={`w-1.5 h-1.5 rounded-full ${aiOnline ? 'bg-on-compliant animate-pulse' : 'bg-light-inverse-on-surface/60'}`} />
            {aiOnline ? (lang === 'ar' ? 'الذكاء الاصطناعي: مباشر' : 'AI LIVE') : lang === 'ar' ? 'وضع العرض' : 'DEMO'}
          </span>
        </div>

        {/* Timestamp & Recording Badge */}
        <div className="absolute bottom-3 start-3 flex items-center gap-2 pointer-events-none">
          <span className="px-2.5 py-1 rounded-sm bg-light-inverse-surface/85 text-light-inverse-on-surface font-mono text-[12px] sm:text-[13px] font-medium tabular-nums">
            {nowStr}
          </span>
          {isRecording && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm bg-severity-critical text-on-severity-critical font-label text-[12px] font-semibold tabular-nums">
              <span className="w-2 h-2 rounded-full bg-on-severity-critical animate-pulse" />
              <span>REC {formatRecTime(recordingSeconds)}</span>
            </span>
          )}
        </div>
      </div>
    );
  }
);
