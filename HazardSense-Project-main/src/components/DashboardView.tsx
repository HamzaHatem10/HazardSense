import { useRef } from 'react';
import {
  AlertTriangle,
  BellPlus,
  ClipboardList,
  Clock,
  FolderOpen,
  Radio,
  ShieldCheck,
  Upload,
  Video,
  Webcam,
} from 'lucide-react';
import {
  AlertItem,
  DetectionBox,
  IncidentItem,
  Language,
  PortalSettings,
  SafetyRule,
  SafetyZone,
  VideoSourceMode,
} from '../types';
import { useT } from '../i18n';
import { CameraFeedHandle, CameraFeedPanel } from './CameraFeedPanel';
import { DEFAULT_VIEW_THRESHOLD } from '../ai/safetyModel';
import { ResilientImage } from './ResilientImage';
import { ErrorBoundary } from './ErrorBoundary';

interface DashboardViewProps {
  lang: Language;
  sourceMode: VideoSourceMode;
  onChangeSource: (mode: VideoSourceMode) => void;
  uploadedVideoUrl: string | null;
  onUploadVideo: (file: File) => void;
  zones: SafetyZone[];
  detections: DetectionBox[];
  alerts: AlertItem[];
  incidents: IncidentItem[];
  rules: SafetyRule[];
  settings: PortalSettings;
  onAcknowledgeAlert: (id: string) => void;
  onStartConference: () => void;
  onSimulateViolation: (capturedSnapshotDataUrl?: string | null) => void;
  searchQuery: string;
}

export function DashboardView({
  lang,
  sourceMode,
  onChangeSource,
  uploadedVideoUrl,
  onUploadVideo,
  zones,
  detections,
  alerts,
  incidents,
  rules,
  settings,
  onAcknowledgeAlert,
  onStartConference,
  onSimulateViolation,
  searchQuery,
}: DashboardViewProps) {
  const t = useT(lang);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const feedRef = useRef<CameraFeedHandle | null>(null);

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredAlerts = alerts.filter((a) => {
    if (!normalizedQuery) return true;
    return (
      a.title.toLowerCase().includes(normalizedQuery) ||
      a.titleAr.includes(normalizedQuery) ||
      a.location.toLowerCase().includes(normalizedQuery) ||
      a.severity.toLowerCase().includes(normalizedQuery)
    );
  });

  const activeAlerts = filteredAlerts.filter((a) => a.status === 'active');
  const acknowledgedAlerts = filteredAlerts.filter((a) => a.status !== 'active');
  const totalActiveCount = alerts.filter((a) => a.status === 'active').length;
  const criticalCount = alerts.filter(
    (a) => a.status === 'active' && a.severity === 'critical'
  ).length;
  const highCount = alerts.filter(
    (a) => a.status === 'active' && a.severity === 'high'
  ).length;

  // Reactive violation strip counts derived from alerts state
  const noHelmetCount = 5 + alerts.filter((a) => a.category === 'No Helmet').length;
  const noVestCount = 2 + alerts.filter((a) => a.category === 'No Vest').length;
  const zoneIntrusionCount = 1 + alerts.filter((a) => a.category === 'Zone Intrusion').length;
  const fallCount = alerts.filter((a) => a.category === 'Fall').length;
  const fireCount = alerts.filter((a) => a.category === 'Fire/Smoke').length;

  // Dynamic KPIs
  const incidentsTodayCount = 11 + incidents.length;
  const enabledRulesCount = rules.filter((r) => r.enabled).length;
  const compliancePct = Math.max(
    72,
    Math.min(99.5, 94.4 - totalActiveCount * 1.0 - (5 - enabledRulesCount) * 0.4)
  ).toFixed(1);

  const statusText =
    sourceMode === 'live'
      ? t.online
      : sourceMode === 'webcam'
        ? t.webcamLive
        : t.recordedClip;

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Left/Center Main Area (8 cols) */}
      <div className="xl:col-span-8 flex flex-col gap-5">
        {/* Page Title & Source Switch */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-col gap-0.5">
            <h1 className="font-headline text-[22px] font-semibold leading-7 tracking-[-0.15px] text-light-on-surface dark:text-dark-on-surface">
              {t.safetyOverview}
            </h1>
            <p className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {t.safetyOverviewSub}
            </p>
          </div>

          {/* Switch Source Toggle: Live camera / Webcam / Uploaded video */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-label text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {t.switchSource}
            </span>
            <div
              role="group"
              aria-label="Video source switch"
              className="inline-flex items-center p-0.5 rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant"
            >
              <button
                type="button"
                onClick={() => onChangeSource('live')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm font-label text-[12px] font-medium transition-colors duration-100 whitespace-nowrap ${
                  sourceMode === 'live'
                    ? 'bg-light-primary text-light-on-primary'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                }`}
              >
                <Radio className="w-4 h-4" aria-hidden="true" />
                <span>{t.liveCamera}</span>
              </button>
              <button
                type="button"
                onClick={() => onChangeSource('webcam')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm font-label text-[12px] font-medium transition-colors duration-100 whitespace-nowrap ${
                  sourceMode === 'webcam'
                    ? 'bg-light-primary text-light-on-primary'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                }`}
              >
                <Webcam className="w-4 h-4" aria-hidden="true" />
                <span>{t.webcamSource}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onChangeSource('upload');
                  if (!uploadedVideoUrl) {
                    fileInputRef.current?.click();
                  }
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm font-label text-[12px] font-medium transition-colors duration-100 whitespace-nowrap ${
                  sourceMode === 'upload'
                    ? 'bg-light-primary text-light-on-primary'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                }`}
              >
                <Upload className="w-4 h-4" aria-hidden="true" />
                <span>{t.uploadedVideo}</span>
              </button>
            </div>

            {sourceMode === 'upload' && (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-[12px] font-medium hover:bg-light-surface-container-low whitespace-nowrap"
              >
                <FolderOpen className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{t.changeVideo}</span>
              </button>
            )}

            <input
              ref={fileInputRef}
              type="file"
              accept="video/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  onUploadVideo(file);
                }
                e.target.value = '';
              }}
            />
          </div>
        </div>

        {/* Large Single Live Video Panel */}
        <ErrorBoundary fallbackTitle="Camera feed unavailable">
          <section
            aria-label="Live camera feed"
            className="rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant shadow-sm overflow-hidden flex flex-col"
          >
            {/* Video Header Strip */}
            <div className="px-4 py-3 border-b border-light-outline-variant dark:border-dark-outline-variant flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Video className="w-5 h-5 text-light-primary dark:text-dark-primary" aria-hidden="true" />
                <span className="font-title text-[16px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                  {t.camMainWarehouse}
                </span>
              </div>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => onSimulateViolation(feedRef.current?.captureSnapshot())}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-[12px] font-medium hover:bg-light-surface-container-low transition-colors whitespace-nowrap"
                >
                  <BellPlus className="w-3.5 h-3.5 text-safety-orange" aria-hidden="true" />
                  <span>{t.simulateViolation}</span>
                </button>

                {/* Camera Status Chip */}
                <div className="inline-flex items-center gap-3 px-3 py-1 rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant">
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className={`w-2 h-2 rounded-full ${
                        sourceMode === 'upload' ? 'bg-safety-orange' : 'bg-compliant'
                      }`}
                    />
                    <span className="font-label text-[12px] font-medium text-light-on-surface dark:text-dark-on-surface">
                      {statusText}
                    </span>
                  </span>
                  <span className="text-light-outline-variant dark:text-dark-outline-variant">|</span>
                  <span className="font-mono text-[13px] font-medium text-light-on-surface dark:text-dark-on-surface tabular-nums">
                    {settings.fps} {t.fpsUnit}
                  </span>
                  <span className="text-light-outline-variant dark:text-dark-outline-variant hidden sm:inline">
                    |
                  </span>
                  <span className="font-mono text-[13px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant hidden sm:inline">
                    YOLOv8-Safety v2.4
                  </span>
                </div>
              </div>
            </div>

            {/* Live Video Frame with AI Overlays */}
            <CameraFeedPanel
              ref={feedRef}
              lang={lang}
              sourceMode={sourceMode}
              uploadedVideoUrl={uploadedVideoUrl}
              zones={zones}
              detections={detections}
              showOverlays={true}
              confidenceThreshold={DEFAULT_VIEW_THRESHOLD}
            />

            {/* Violation Counter Strip under Video */}
            <div className="p-3 bg-light-surface-container-low dark:bg-dark-surface-container border-t border-light-outline-variant dark:border-dark-outline-variant grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              <div className="rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 flex flex-col gap-0.5">
                <span className="font-label text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {t.noHelmet}
                </span>
                <span className="font-mono text-[13px] font-medium text-severity-critical tabular-nums">
                  {noHelmetCount} {t.todaySuffix}
                </span>
              </div>
              <div className="rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 flex flex-col gap-0.5">
                <span className="font-label text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {t.noVest}
                </span>
                <span className="font-mono text-[13px] font-medium text-on-severity-high-container dark:text-dark-secondary tabular-nums">
                  {noVestCount} {t.todaySuffix}
                </span>
              </div>
              <div className="rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 flex flex-col gap-0.5">
                <span className="font-label text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {t.zoneIntrusion}
                </span>
                <span className="font-mono text-[13px] font-medium text-severity-critical tabular-nums">
                  {zoneIntrusionCount} {t.todaySuffix}
                </span>
              </div>
              <div className="rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 flex flex-col gap-0.5">
                <span className="font-label text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {t.fall}
                </span>
                <span className="font-mono text-[13px] font-medium text-light-on-surface dark:text-dark-on-surface tabular-nums">
                  {fallCount} {t.todaySuffix}
                </span>
              </div>
              <div className="rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 flex flex-col gap-0.5 col-span-2 sm:col-span-1">
                <span className="font-label text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {t.fireSmoke}
                </span>
                <span className="font-mono text-[13px] font-medium text-light-on-surface dark:text-dark-on-surface tabular-nums">
                  {fireCount} {t.todaySuffix}
                </span>
              </div>
            </div>
          </section>
        </ErrorBoundary>

        {/* Row of KPI Cards */}
        <section
          aria-label="Key performance indicators"
          className="grid grid-cols-2 lg:grid-cols-4 gap-3 items-stretch"
        >
          <article className="h-full rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant shadow-sm p-3.5 flex flex-col justify-between gap-2">
            <div className="flex items-center justify-between gap-1.5">
              <span className="font-label text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant whitespace-nowrap">
                {t.activeAlerts}
              </span>
              <AlertTriangle className="w-[18px] h-[18px] text-severity-critical shrink-0" aria-hidden="true" />
            </div>
            <div className="flex flex-col gap-0.5">
              <span className="font-headline text-[22px] font-semibold leading-7 text-light-on-surface dark:text-dark-on-surface tabular-nums">
                {totalActiveCount}
              </span>
              <span className="font-body text-[12px] text-severity-critical">
                {criticalCount} {t.critical} · {highCount} {t.high}
              </span>
            </div>
          </article>

          <article className="h-full rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant shadow-sm p-3.5 flex flex-col justify-between gap-2">
            <div className="flex items-center justify-between gap-1.5">
              <span className="font-label text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant whitespace-nowrap">
                {t.incidentsToday}
              </span>
              <ClipboardList className="w-[18px] h-[18px] text-light-primary dark:text-dark-primary shrink-0" aria-hidden="true" />
            </div>
            <div className="flex flex-col gap-0.5">
              <span className="font-headline text-[22px] font-semibold leading-7 text-light-on-surface dark:text-dark-on-surface tabular-nums">
                {incidentsTodayCount}
              </span>
              <span className="font-body text-[12px] text-compliant">
                {lang === 'ar' ? '-18% عن المعدل اليومي' : '-18% vs daily avg'}
              </span>
            </div>
          </article>

          <article className="h-full rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant shadow-sm p-3.5 flex flex-col justify-between gap-2">
            <div className="flex items-center justify-between gap-1.5">
              <span className="font-label text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant whitespace-nowrap">
                {t.ppeCompliance}
              </span>
              <ShieldCheck className="w-[18px] h-[18px] text-compliant shrink-0" aria-hidden="true" />
            </div>
            <div className="flex flex-col gap-0.5">
              <span className="font-headline text-[22px] font-semibold leading-7 text-light-on-surface dark:text-dark-on-surface tabular-nums">
                {compliancePct}%
              </span>
              <span className="font-body text-[12px] text-compliant">
                {lang === 'ar' ? '+2.1% هذا الأسبوع' : '+2.1% this week'}
              </span>
            </div>
          </article>

          <article className="h-full rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant shadow-sm p-3.5 flex flex-col justify-between gap-2">
            <div className="flex items-center justify-between gap-1.5">
              <span className="font-label text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant whitespace-nowrap">
                {t.avgResponse}
              </span>
              <Clock className="w-[18px] h-[18px] text-on-severity-high-container dark:text-dark-secondary shrink-0" aria-hidden="true" />
            </div>
            <div className="flex flex-col gap-0.5">
              <span className="font-headline text-[22px] font-semibold leading-7 text-light-on-surface dark:text-dark-on-surface tabular-nums">
                1m 42s
              </span>
              <span className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {lang === 'ar' ? 'الهدف < 3د 00ث' : 'Target < 3m 00s'}
              </span>
            </div>
          </article>
        </section>
      </div>

      {/* Right Panel: Real-Time Alert Feed (4 cols) */}
      <aside className="xl:col-span-4 rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant shadow-sm flex flex-col">
        <header className="px-5 py-4 border-b border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between gap-2">
          <h2 className="font-headline text-[18px] font-semibold leading-6 text-light-on-surface dark:text-dark-on-surface">
            {t.alertFeed}
          </h2>
          <span
            role="status"
            className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-sm bg-severity-critical-container text-on-severity-critical-container font-label text-[12px] font-medium tabular-nums whitespace-nowrap"
          >
            {totalActiveCount} {t.activeSuffix}
          </span>
        </header>

        <div className="p-4 flex flex-col gap-4">
          {activeAlerts.length === 0 ? (
            <div className="rounded bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant p-6 text-center flex flex-col items-center gap-2">
              <ShieldCheck className="w-7 h-7 text-compliant" aria-hidden="true" />
              <span className="font-title text-[14px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                {lang === 'ar' ? 'لا توجد تنبيهات نشطة حالياً' : 'No active alerts'}
              </span>
              <span className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {lang === 'ar'
                  ? 'تم تأكيد جميع التنبيهات الحالية.'
                  : 'All active detections have been acknowledged.'}
              </span>
            </div>
          ) : (
            activeAlerts.map((alert) => {
              const isCritical = alert.severity === 'critical';
              const badgeStyle = isCritical
                ? 'bg-severity-critical-container text-on-severity-critical-container'
                : 'bg-severity-high-container text-on-severity-high-container';
              const sevText = isCritical ? t.critical : t.high;

              return (
                <article
                  key={alert.id}
                  className="rounded bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant p-3.5 flex flex-col gap-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        role="status"
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-sm font-label text-[12px] font-medium shrink-0 ${badgeStyle}`}
                      >
                        {sevText}
                      </span>
                      <span className="font-title text-[16px] font-semibold text-light-on-surface dark:text-dark-on-surface truncate">
                        {lang === 'ar' ? alert.titleAr : alert.title}
                      </span>
                    </div>
                    <span className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums shrink-0">
                      {lang === 'ar' ? alert.timeAgoAr : alert.timeAgo}
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    <ResilientImage
                      src={alert.snapshotUrl}
                      alt={alert.title}
                      className="w-24 h-16 rounded-sm object-cover border border-light-outline-variant dark:border-dark-outline-variant shrink-0"
                      fallbackLabel={alert.title}
                    />
                    <div className="flex flex-col gap-0.5 min-w-0">
                      <span className="font-mono text-[13px] font-medium text-light-on-surface dark:text-dark-on-surface tabular-nums">
                        {t.confidence}: {alert.confidence}%
                      </span>
                      <span className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                        {lang === 'ar' ? alert.locationAr : alert.location}
                      </span>
                    </div>
                  </div>

                  <footer className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => onAcknowledgeAlert(alert.id)}
                      className="px-3 py-1.5 rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-label text-[12px] font-medium hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container transition-colors duration-100 whitespace-nowrap"
                    >
                      {t.acknowledge}
                    </button>
                    <button
                      type="button"
                      onClick={onStartConference}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded bg-light-primary text-light-on-primary font-label text-[12px] font-medium hover:bg-navy/90 transition-colors duration-100 whitespace-nowrap"
                    >
                      <Video className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>{t.startConference}</span>
                    </button>
                  </footer>
                </article>
              );
            })
          )}

          {/* Compact Acknowledged History Row */}
          {acknowledgedAlerts.length > 0 && (
            <div className="pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-2">
              {acknowledgedAlerts.slice(0, 3).map((item) => {
                const badgeCls =
                  item.severity === 'medium'
                    ? 'bg-severity-medium-container text-on-severity-medium-container'
                    : item.severity === 'low'
                      ? 'bg-severity-low-container text-on-severity-low-container'
                      : item.severity === 'critical'
                        ? 'bg-severity-critical-container text-on-severity-critical-container'
                        : 'bg-severity-high-container text-on-severity-high-container';
                const sevLabel =
                  item.severity === 'medium'
                    ? t.medium
                    : item.severity === 'low'
                      ? t.low
                      : item.severity === 'critical'
                        ? t.critical
                        : t.high;
                return (
                  <div key={item.id} className="flex items-center justify-between gap-2 px-1">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        role="status"
                        className={`inline-flex items-center px-2 py-0.5 rounded-sm font-label text-[12px] font-medium shrink-0 ${badgeCls}`}
                      >
                        {sevLabel}
                      </span>
                      <span className="font-body text-[12px] text-light-on-surface dark:text-dark-on-surface truncate">
                        {lang === 'ar' ? item.titleAr : item.title} · {t.acknowledged}
                      </span>
                    </div>
                    <span className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums shrink-0">
                      {lang === 'ar' ? item.timeAgoAr : item.timeAgo}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
