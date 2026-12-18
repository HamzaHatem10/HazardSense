import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  CircleDot,
  FolderOpen,
  Layers,
  Maximize,
  Radio,
  Upload,
  Video,
  Webcam,
} from 'lucide-react';
import {
  AlertItem,
  DetectionBox,
  Language,
  PortalSettings,
  SafetyRule,
  SafetyZone,
  VideoSourceMode,
} from '../types';
import { useT } from '../i18n';
import { CameraFeedHandle, CameraFeedPanel } from './CameraFeedPanel';
import { ErrorBoundary } from './ErrorBoundary';
import { DEFAULT_VIEW_THRESHOLD } from '../ai/safetyModel';
import { findZoneIntrusions, zonesApply } from '../ai/zoneCheck';

interface LiveViewProps {
  lang: Language;
  sourceMode: VideoSourceMode;
  onChangeSource: (mode: VideoSourceMode) => void;
  uploadedVideoUrl: string | null;
  onUploadVideo: (file: File) => void;
  zones: SafetyZone[];
  detections: DetectionBox[];
  rules: SafetyRule[];
  alerts: AlertItem[];
  settings: PortalSettings;
  onStartConference: () => void;
  onViewAllAlerts: () => void;
  onCaptureSnapshot: (imageDataUrl?: string | null) => void;
  onSaveRecordedClip: (durationSec: number, recordedVideoUrl?: string | null) => void;
}

export function LiveView({
  lang,
  sourceMode,
  onChangeSource,
  uploadedVideoUrl,
  onUploadVideo,
  zones,
  detections,
  rules,
  alerts,
  settings,
  onStartConference,
  onViewAllAlerts,
  onCaptureSnapshot,
  onSaveRecordedClip,
}: LiveViewProps) {
  const t = useT(lang);
  const [overlayOn, setOverlayOn] = useState(true);
  const [recording, setRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [confidenceThreshold, setConfidenceThreshold] = useState(DEFAULT_VIEW_THRESHOLD);
  const videoWrapperRef = useRef<HTMLDivElement | null>(null);
  const feedRef = useRef<CameraFeedHandle | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!recording) return;
    const id = window.setInterval(() => {
      setRecordingSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [recording]);

  const handleSnapshot = () => {
    const dataUrl = feedRef.current?.captureSnapshot() || null;
    onCaptureSnapshot(dataUrl);
  };

  const handleToggleRecord = async () => {
    if (recording) {
      const recordedUrl = (await feedRef.current?.stopRecording()) || null;
      onSaveRecordedClip(Math.max(recordingSeconds, 2), recordedUrl);
      setRecording(false);
      setRecordingSeconds(0);
    } else {
      feedRef.current?.startRecording(Number(settings.fps));
      setRecordingSeconds(0);
      setRecording(true);
    }
  };

  const handleFullscreen = () => {
    const el = videoWrapperRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else if (el.requestFullscreen) {
      el.requestFullscreen().catch(() => {});
    }
  };

  const visibleDetections = detections.filter((d) => d.confidence >= confidenceThreshold);
  // Real AI output has person / PPE / violation boxes; the demo data has one box per worker.
  const isAi = visibleDetections.some((d) => d.kind !== undefined);
  const aiViolations = visibleDetections.filter((d) => d.kind === 'violation');
  const workerCount = isAi
    ? visibleDetections.filter((d) => d.kind === 'person').length
    : visibleDetections.length;
  const compliantCount = isAi
    ? Math.max(0, workerCount - aiViolations.length)
    : visibleDetections.filter((d) => d.status === 'compliant').length;

  const hasAiViolation = (modelClass: string, threshold: number) =>
    aiViolations.some((d) => d.modelClass === modelClass && d.confidence >= threshold);

  // Dynamic Live Rule Status derived from rules, threshold, and active alerts
  const getRuleStatus = (rule: SafetyRule): 'ok' | 'violation' | 'disabled' => {
    if (!rule.enabled) return 'disabled';
    if (rule.key === 'helmet') {
      const hasHelmetViolation = isAi
        ? hasAiViolation('NO-Hardhat', rule.confidenceThreshold)
        : visibleDetections.some(
            (d) => d.status === 'violation' && d.confidence >= rule.confidenceThreshold
          );
      const hasActiveHelmetAlert = alerts.some(
        (a) => a.status === 'active' && a.category === 'No Helmet' && a.confidence >= rule.confidenceThreshold
      );
      return hasHelmetViolation || hasActiveHelmetAlert ? 'violation' : 'ok';
    }
    if (rule.key === 'vest') {
      const hasActiveVest = alerts.some(
        (a) => a.status === 'active' && a.category === 'No Vest' && a.confidence >= rule.confidenceThreshold
      );
      return hasActiveVest || hasAiViolation('NO-Safety Vest', rule.confidenceThreshold)
        ? 'violation'
        : 'ok';
    }
    if (rule.key === 'zone') {
      const zoneActive = zones.some((z) => z.active);
      if (!zoneActive) return 'disabled';
      if (
        zonesApply(sourceMode, uploadedVideoUrl) &&
        findZoneIntrusions(visibleDetections, zones, rule.confidenceThreshold).length
      ) {
        return 'violation';
      }
      const hasActiveZone = alerts.some(
        (a) =>
          a.status === 'active' &&
          a.category === 'Zone Intrusion' &&
          a.confidence >= rule.confidenceThreshold
      );
      return hasActiveZone ? 'violation' : 'ok';
    }
    if (rule.key === 'fall' && isAi) {
      return hasAiViolation('Fall-Detected', rule.confidenceThreshold) ? 'violation' : 'ok';
    }
    return rule.liveStatus;
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Left/Center: Large Single Camera Feed + Controls Toolbar (8 cols) */}
      <div className="xl:col-span-8 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h1 className="font-headline text-[22px] font-semibold leading-7 tracking-[-0.15px] text-light-on-surface dark:text-dark-on-surface">
              {t.liveCameraView}
            </h1>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-sm bg-compliant-container text-on-compliant-container font-label text-[12px] font-medium tabular-nums">
              <span className="w-2 h-2 rounded-full bg-compliant" />
              <span>
                {t.liveStreamPrefix} · {settings.fps} {t.fpsUnit}
              </span>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Live view source switcher"
              className="inline-flex items-center p-0.5 rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant"
            >
              <button
                type="button"
                onClick={() => onChangeSource('live')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-sm text-[12px] font-medium ${
                  sourceMode === 'live'
                    ? 'bg-light-primary text-light-on-primary'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                }`}
              >
                <Radio className="w-3.5 h-3.5" />
                <span>{t.liveCamera}</span>
              </button>
              <button
                type="button"
                onClick={() => onChangeSource('webcam')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-sm text-[12px] font-medium ${
                  sourceMode === 'webcam'
                    ? 'bg-light-primary text-light-on-primary'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                }`}
              >
                <Webcam className="w-3.5 h-3.5" />
                <span>{t.webcamSource}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onChangeSource('upload');
                  if (!uploadedVideoUrl) fileInputRef.current?.click();
                }}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-sm text-[12px] font-medium ${
                  sourceMode === 'upload'
                    ? 'bg-light-primary text-light-on-primary'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                }`}
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{t.uploadedVideo}</span>
              </button>
            </div>

            {sourceMode === 'upload' && (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-[12px] font-medium"
              >
                <FolderOpen className="w-3.5 h-3.5" />
                <span>{t.changeVideo}</span>
              </button>
            )}
            <input
              ref={fileInputRef}
              type="file"
              accept="video/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onUploadVideo(f);
                e.target.value = '';
              }}
            />
          </div>
        </div>

        {/* Large Video Container */}
        <ErrorBoundary fallbackTitle="Live camera stream unavailable">
          <section
            aria-label="Full-page live camera stream"
            className="rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant shadow-sm overflow-hidden flex flex-col"
          >
            <CameraFeedPanel
              ref={feedRef}
              lang={lang}
              sourceMode={sourceMode}
              uploadedVideoUrl={uploadedVideoUrl}
              zones={zones}
              detections={detections}
              showOverlays={overlayOn}
              confidenceThreshold={confidenceThreshold}
              isRecording={recording}
              recordingSeconds={recordingSeconds}
              containerRef={videoWrapperRef}
            />

            {/* Live View Controls Toolbar */}
            <div className="px-4 py-3 bg-light-surface-container-low dark:bg-dark-surface-container border-t border-light-outline-variant dark:border-dark-outline-variant flex flex-wrap items-center justify-between gap-4">
              {/* Action Buttons */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setOverlayOn((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded font-label text-[12px] font-medium transition-colors duration-100 whitespace-nowrap ${
                    overlayOn
                      ? 'bg-light-primary text-light-on-primary'
                      : 'bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container'
                  }`}
                >
                  <Layers className="w-4 h-4" aria-hidden="true" />
                  <span>{overlayOn ? t.overlayOn : t.overlayOff}</span>
                </button>

                <button
                  type="button"
                  onClick={handleSnapshot}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-label text-[12px] font-medium hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high transition-colors duration-100 whitespace-nowrap"
                >
                  <Camera className="w-4 h-4" aria-hidden="true" />
                  <span>{t.snapshot}</span>
                </button>

                <button
                  type="button"
                  onClick={handleToggleRecord}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded border font-label text-[12px] font-medium transition-colors duration-100 whitespace-nowrap ${
                    recording
                      ? 'bg-severity-critical-container border-severity-critical text-on-severity-critical-container'
                      : 'bg-light-surface-container-lowest dark:bg-dark-surface-container-low border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high'
                  }`}
                >
                  <CircleDot className="w-4 h-4 text-severity-critical" aria-hidden="true" />
                  <span>{recording ? t.stopRecording : t.recordClip}</span>
                </button>

                <button
                  type="button"
                  onClick={handleFullscreen}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-label text-[12px] font-medium hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high transition-colors duration-100 whitespace-nowrap"
                >
                  <Maximize className="w-4 h-4" aria-hidden="true" />
                  <span>{t.fullscreen}</span>
                </button>
              </div>

              {/* Confidence Threshold Slider */}
              <label className="flex items-center gap-3">
                <span className="font-label text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant whitespace-nowrap">
                  {t.confidenceThreshold}
                </span>
                <input
                  type="range"
                  min={25 /* the AI server already drops anything below 25% */}
                  max={95}
                  value={confidenceThreshold}
                  onChange={(e) => setConfidenceThreshold(Number(e.target.value))}
                  className="w-28 accent-light-primary cursor-pointer"
                />
                <span className="font-mono text-[13px] font-medium text-light-on-surface dark:text-dark-on-surface tabular-nums w-9 text-end">
                  {confidenceThreshold}%
                </span>
              </label>
            </div>
          </section>
        </ErrorBoundary>
      </div>

      {/* Right Panel: Current Detections, Rule Status, Recent Alerts & Conference CTA (4 cols) */}
      <aside className="xl:col-span-4 flex flex-col gap-4">
        {/* Primary CTA: Start Live Conference */}
        <button
          type="button"
          onClick={onStartConference}
          className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded bg-light-primary text-light-on-primary font-label text-[14px] font-semibold hover:bg-navy/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-colors duration-100 shadow-sm whitespace-nowrap"
        >
          <Video className="w-5 h-5" aria-hidden="true" />
          <span>{t.startLiveConference}</span>
        </button>

        {/* Current Detections Card */}
        <section className="rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant shadow-sm p-4 flex flex-col gap-3">
          <h2 className="font-title text-[16px] font-semibold text-light-on-surface dark:text-dark-on-surface">
            {t.currentDetections}
          </h2>
          <div className="grid grid-cols-3 gap-2.5">
            <div className="rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-3 flex flex-col gap-0.5">
              <span className="font-label text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {t.workers}
              </span>
              <span className="font-headline text-[22px] font-semibold leading-7 text-light-on-surface dark:text-dark-on-surface tabular-nums">
                {workerCount}
              </span>
            </div>
            <div className="rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-3 flex flex-col gap-0.5">
              <span className="font-label text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {t.helmets}
              </span>
              <span
                className={`font-headline text-[22px] font-semibold leading-7 tabular-nums ${
                  compliantCount < workerCount
                    ? 'text-on-severity-critical-container dark:text-dark-error'
                    : 'text-compliant'
                }`}
              >
                {compliantCount} / {workerCount}
              </span>
            </div>
            <div className="rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-3 flex flex-col gap-0.5">
              <span className="font-label text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {t.vests}
              </span>
              <span className="font-headline text-[22px] font-semibold leading-7 text-compliant tabular-nums">
                {workerCount} / {workerCount}
              </span>
            </div>
          </div>
        </section>

        {/* Live Rule Status Card */}
        <section className="rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant shadow-sm p-4 flex flex-col gap-3">
          <h2 className="font-title text-[16px] font-semibold text-light-on-surface dark:text-dark-on-surface">
            {t.liveRuleStatus}
          </h2>
          <ul className="flex flex-col divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
            {rules.map((rule, idx) => {
              const status = getRuleStatus(rule);
              const badgeCls =
                status === 'violation'
                  ? 'bg-severity-critical-container text-on-severity-critical-container'
                  : status === 'disabled'
                    ? 'bg-light-surface-container text-light-on-surface-variant dark:bg-dark-surface-container dark:text-dark-on-surface-variant'
                    : 'bg-compliant-container text-on-compliant-container';
              const label =
                status === 'violation'
                  ? t.violation
                  : status === 'disabled'
                    ? t.disabled
                    : t.ok;
              return (
                <li
                  key={rule.id}
                  className={`${idx === rules.length - 1 ? 'pt-2' : 'py-2'} flex items-center justify-between gap-2`}
                >
                  <span className="font-body text-[14px] text-light-on-surface dark:text-dark-on-surface">
                    {lang === 'ar' ? rule.nameAr : rule.name}
                  </span>
                  <span
                    className={`inline-flex items-center px-2.5 py-0.5 rounded-sm font-label text-[12px] font-medium ${badgeCls}`}
                  >
                    {label}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>

        {/* Recent Alerts Card */}
        <section className="rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant shadow-sm p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-title text-[16px] font-semibold text-light-on-surface dark:text-dark-on-surface">
              {t.recentAlerts}
            </h2>
            <button
              type="button"
              onClick={onViewAllAlerts}
              className="font-label text-[12px] font-medium text-light-primary dark:text-dark-primary hover:underline"
            >
              {t.viewAll}
            </button>
          </div>
          <ul className="flex flex-col gap-2.5">
            {alerts.slice(0, 3).map((alert) => {
              const badgeCls =
                alert.severity === 'critical'
                  ? 'bg-severity-critical-container text-on-severity-critical-container'
                  : 'bg-severity-high-container text-on-severity-high-container';
              return (
                <li
                  key={alert.id}
                  className="rounded bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant p-2.5 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-sm font-label text-[12px] font-medium shrink-0 ${badgeCls}`}
                    >
                      {alert.severity === 'critical' ? t.critical : t.high}
                    </span>
                    <span className="font-label text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface truncate tabular-nums">
                      {lang === 'ar' ? alert.titleAr : alert.title} · {alert.confidence}%
                    </span>
                  </div>
                  <span className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums shrink-0">
                    {lang === 'ar' ? alert.timeAgoAr : alert.timeAgo}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      </aside>
    </div>
  );
}
