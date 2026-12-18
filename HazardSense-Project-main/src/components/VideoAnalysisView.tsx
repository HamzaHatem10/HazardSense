import { useRef, useState } from 'react';
import { Download, Film, Play, Sparkles, Upload } from 'lucide-react';
import { Language, SnapshotItem, VideoClip } from '../types';
import { useT } from '../i18n';
import { ResilientImage } from './ResilientImage';
import { ErrorBoundary } from './ErrorBoundary';

interface VideoAnalysisViewProps {
  lang: Language;
  clips: VideoClip[];
  snapshots: SnapshotItem[];
  onUploadClip: (file: File) => void;
}

export function VideoAnalysisView({
  lang,
  clips,
  snapshots,
  onUploadClip,
}: VideoAnalysisViewProps) {
  const t = useT(lang);
  const [selectedClipId, setSelectedClipId] = useState<string>(clips[0]?.id || '');
  const [activeTimestamp, setActiveTimestamp] = useState<number>(18);
  const [analyzing, setAnalyzing] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const uploadRef = useRef<HTMLInputElement | null>(null);

  const selectedClip = clips.find((c) => c.id === selectedClipId) || clips[0];

  const handleSeek = (sec: number) => {
    setActiveTimestamp(sec);
    if (videoRef.current) {
      videoRef.current.currentTime = sec;
      videoRef.current.play().catch(() => {});
    }
  };

  const handleRunScan = () => {
    setAnalyzing(true);
    window.setTimeout(() => {
      setAnalyzing(false);
    }, 900);
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-headline text-[22px] font-semibold leading-7 text-light-on-surface dark:text-dark-on-surface">
            {t.navVideoAnalysis}
          </h1>
          <p className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {t.videoAnalysisSub}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => uploadRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-light-primary text-light-on-primary font-label text-[12px] font-semibold hover:bg-navy/90 transition-colors whitespace-nowrap"
          >
            <Upload className="w-4 h-4" />
            <span>{t.uploadVideoBtn}</span>
          </button>
          <input
            ref={uploadRef}
            type="file"
            accept="video/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onUploadClip(file);
              e.target.value = '';
            }}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Video Player & Timeline */}
        <ErrorBoundary fallbackTitle="Video player error">
          <section className="xl:col-span-8 rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant shadow-sm overflow-hidden flex flex-col">
            <div className="px-4 py-3 border-b border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <Film className="w-4 h-4 text-light-primary dark:text-dark-primary shrink-0" />
                <span className="font-mono text-[13px] font-semibold truncate">
                  {selectedClip?.name}
                </span>
              </div>
              <div className="flex items-center gap-2">
                {selectedClip?.videoUrl && (
                  <a
                    href={selectedClip.videoUrl}
                    download={selectedClip.name}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant text-[12px] font-semibold hover:bg-light-surface-container-low whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{t.downloadLabel}</span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={handleRunScan}
                  disabled={analyzing}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant text-[12px] font-semibold hover:bg-light-surface-container-low disabled:opacity-60 whitespace-nowrap"
                >
                  <Sparkles className="w-3.5 h-3.5 text-safety-orange" />
                  <span>{analyzing ? t.scanningFrames : t.rerunScan}</span>
                </button>
              </div>
            </div>

            <div className="relative aspect-video bg-light-inverse-surface">
              {selectedClip?.videoUrl ? (
                <video
                  ref={videoRef}
                  src={selectedClip.videoUrl}
                  controls
                  className="w-full h-full object-cover"
                />
              ) : (
                <ResilientImage
                  src={selectedClip?.previewImage || ''}
                  alt={selectedClip?.name || 'Video preview'}
                  className="w-full h-full object-cover"
                />
              )}
              <div className="absolute bottom-3 start-3 px-2.5 py-1 rounded-sm bg-black/75 text-white font-mono text-[12px] tabular-nums pointer-events-none">
                00:{String(activeTimestamp).padStart(2, '0')} / {selectedClip?.duration}
              </div>
            </div>

            {/* Interactive Timeline Detections */}
            <div className="p-4 bg-light-surface-container-low dark:bg-dark-surface-container border-t border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="font-label text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                  {t.detectedHazardMarkers} ({selectedClip?.findings.length || 0})
                </span>
                <span className="font-mono text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {t.clickMarkerToSeek}
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {selectedClip?.findings.map((finding) => (
                  <button
                    key={finding.id}
                    type="button"
                    onClick={() => handleSeek(finding.timestampSec)}
                    className={`inline-flex items-center gap-2 px-3 py-1.5 rounded border text-[12px] font-medium transition-colors ${
                      activeTimestamp === finding.timestampSec
                        ? 'bg-light-primary text-light-on-primary border-light-primary'
                        : 'bg-light-surface-container-lowest dark:bg-dark-surface-container-low border-light-outline-variant dark:border-dark-outline-variant hover:bg-light-surface-container'
                    }`}
                  >
                    <Play className="w-3 h-3 shrink-0" />
                    <span className="font-mono tabular-nums">{finding.timeLabel}</span>
                    <span>·</span>
                    <span>{finding.label}</span>
                    <span className="font-mono opacity-80 tabular-nums">{finding.confidence}%</span>
                  </button>
                ))}
              </div>
            </div>
          </section>
        </ErrorBoundary>

        {/* Clips & Snapshots Sidebar */}
        <aside className="xl:col-span-4 flex flex-col gap-4">
          <section className="rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant shadow-sm p-4 flex flex-col gap-3">
            <h2 className="font-title text-[16px] font-semibold">{t.clipLibrary}</h2>
            <div className="flex flex-col gap-2">
              {clips.map((clip) => (
                <button
                  key={clip.id}
                  type="button"
                  onClick={() => {
                    setSelectedClipId(clip.id);
                    setActiveTimestamp(clip.findings[0]?.timestampSec || 0);
                  }}
                  className={`w-full text-start p-2.5 rounded border flex items-center gap-3 transition-colors ${
                    selectedClip?.id === clip.id
                      ? 'border-light-primary bg-light-primary-container/35 dark:bg-dark-primary-container/40'
                      : 'border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface hover:bg-light-surface-container-low'
                  }`}
                >
                  <ResilientImage
                    src={clip.previewImage}
                    alt={clip.name}
                    className="w-16 h-11 rounded-sm object-cover shrink-0 border border-light-outline-variant"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="font-mono text-[12px] font-semibold truncate">{clip.name}</div>
                    <div className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                      {clip.duration} · {clip.findings.length} {t.detectionsUnit}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </section>

          <section className="rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant shadow-sm p-4 flex flex-col gap-3">
            <h2 className="font-title text-[16px] font-semibold">
              {t.capturedSnapshots} ({snapshots.length})
            </h2>
            <div className="flex flex-col gap-2.5">
              {snapshots.map((snap) => (
                <div
                  key={snap.id}
                  className="rounded border border-light-outline-variant dark:border-dark-outline-variant p-2.5 bg-light-surface dark:bg-dark-surface flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <ResilientImage
                      src={snap.imageUrl}
                      alt={snap.camera}
                      className="w-16 h-11 rounded-sm object-cover shrink-0 border border-light-outline-variant"
                    />
                    <div className="min-w-0">
                      <div className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                        {snap.capturedAt}
                      </div>
                      <div className="text-[12px] font-medium truncate">{snap.detectionsSummary}</div>
                    </div>
                  </div>
                  <a
                    href={snap.imageUrl}
                    download={`${snap.id}.jpg`}
                    aria-label={`${t.downloadLabel} ${snap.id}`}
                    className="p-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant hover:bg-light-surface-container-low shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </a>
                </div>
              ))}
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
