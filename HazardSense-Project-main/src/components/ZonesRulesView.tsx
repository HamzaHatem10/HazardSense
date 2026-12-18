import { useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { Language, SafetyRule, SafetyZone, Severity } from '../types';
import { useT } from '../i18n';
import { ASSETS } from '../data/initialData';
import { ResilientImage } from './ResilientImage';
import { ErrorBoundary } from './ErrorBoundary';

interface ZonesRulesViewProps {
  lang: Language;
  zones: SafetyZone[];
  rules: SafetyRule[];
  onUpdateZonePoints: (zoneId: string, points: { x: number; y: number }[]) => void;
  onToggleZoneActive: (zoneId: string) => void;
  onResetZones: () => void;
  onToggleRule: (ruleId: string) => void;
  onUpdateRuleThreshold: (ruleId: string, threshold: number) => void;
  onUpdateRuleSeverity: (ruleId: string, severity: Severity) => void;
}

export function ZonesRulesView({
  lang,
  zones,
  rules,
  onUpdateZonePoints,
  onToggleZoneActive,
  onResetZones,
  onToggleRule,
  onUpdateRuleThreshold,
  onUpdateRuleSeverity,
}: ZonesRulesViewProps) {
  const t = useT(lang);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [draggingIdx, setDraggingIdx] = useState<number | null>(null);

  const primaryZone = zones[0];

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (draggingIdx === null || !svgRef.current || !primaryZone) return;
    const rect = svgRef.current.getBoundingClientRect();
    const x = Math.round(Math.max(20, Math.min(980, ((e.clientX - rect.left) / rect.width) * 1000)));
    const y = Math.round(Math.max(20, Math.min(542, ((e.clientY - rect.top) / rect.height) * 562)));
    const updated = primaryZone.points.map((pt, idx) => (idx === draggingIdx ? { x, y } : pt));
    onUpdateZonePoints(primaryZone.id, updated);
  };

  const handleVertexKeyDown = (e: React.KeyboardEvent<SVGCircleElement>, idx: number) => {
    if (!primaryZone) return;
    const step = e.shiftKey ? 10 : 2;
    let dx = 0;
    let dy = 0;
    if (e.key === 'ArrowLeft') dx = -step;
    else if (e.key === 'ArrowRight') dx = step;
    else if (e.key === 'ArrowUp') dy = -step;
    else if (e.key === 'ArrowDown') dy = step;
    else return;

    e.preventDefault();
    const updated = primaryZone.points.map((pt, i) =>
      i === idx
        ? {
            x: Math.max(20, Math.min(980, pt.x + dx)),
            y: Math.max(20, Math.min(542, pt.y + dy)),
          }
        : pt
    );
    onUpdateZonePoints(primaryZone.id, updated);
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-headline text-[22px] font-semibold leading-7 text-light-on-surface dark:text-dark-on-surface">
            {t.navZonesRules}
          </h1>
          <p className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {t.zonesRulesSub}
          </p>
        </div>

        <button
          type="button"
          onClick={onResetZones}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-[12px] font-semibold hover:bg-light-surface-container-low"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>{t.resetPolygon}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Interactive Polygon Editor */}
        <ErrorBoundary fallbackTitle="Polygon editor error">
          <section className="xl:col-span-7 rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant shadow-sm overflow-hidden flex flex-col">
            <div className="px-4 py-3 border-b border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between">
              <span className="font-title text-[15px] font-semibold">
                {t.camMainWarehouse} · {t.polygonCalibration}
              </span>
              {primaryZone && (
                <label className="inline-flex items-center gap-2 text-[12px] font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={primaryZone.active}
                    onChange={() => onToggleZoneActive(primaryZone.id)}
                    className="rounded-sm text-light-primary"
                  />
                  <span>{primaryZone.active ? t.zoneActive : t.zoneDisabled}</span>
                </label>
              )}
            </div>

            <div className="relative aspect-video bg-light-inverse-surface select-none">
              <ResilientImage
                src={ASSETS.liveWarehouseFeed}
                alt="Warehouse bay camera calibration frame"
                className="w-full h-full object-cover"
              />
              {primaryZone && (
                <svg
                  ref={svgRef}
                  viewBox="0 0 1000 562"
                  preserveAspectRatio="none"
                  onPointerMove={handlePointerMove}
                  onPointerUp={() => setDraggingIdx(null)}
                  onPointerLeave={() => setDraggingIdx(null)}
                  className="absolute inset-0 w-full h-full touch-none"
                >
                  {primaryZone.active && (
                    <>
                      <polygon
                        points={primaryZone.points.map((p) => `${p.x},${p.y}`).join(' ')}
                        fill="rgba(220, 38, 38, 0.24)"
                        stroke="#DC2626"
                        strokeWidth="3"
                        strokeDasharray="10 6"
                      />
                      {primaryZone.points.map((pt, idx) => (
                        <circle
                          key={idx}
                          cx={pt.x}
                          cy={pt.y}
                          r={10}
                          tabIndex={0}
                          role="slider"
                          aria-label={`Vertex ${idx + 1} (${pt.x}, ${pt.y})`}
                          aria-valuenow={pt.x}
                          fill="#FFFFFF"
                          stroke="#DC2626"
                          strokeWidth={3}
                          className="cursor-grab active:cursor-grabbing focus:outline-none focus:stroke-navy"
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            setDraggingIdx(idx);
                          }}
                          onKeyDown={(e) => handleVertexKeyDown(e, idx)}
                        />
                      ))}
                    </>
                  )}
                </svg>
              )}
            </div>

            {primaryZone && (
              <div className="px-4 py-3 bg-light-surface-container-low dark:bg-dark-surface-container border-t border-light-outline-variant dark:border-dark-outline-variant flex flex-wrap items-center justify-between gap-2 text-[12px]">
                <span className="font-mono text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                  {t.verticesLabel}: {primaryZone.points.map((p) => `(${p.x},${p.y})`).join(' ')}
                </span>
                <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {t.dragOrArrowHint}
                </span>
              </div>
            )}
          </section>
        </ErrorBoundary>

        {/* AI Rules Configuration */}
        <section className="xl:col-span-5 rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant shadow-sm p-4 flex flex-col gap-3">
          <h2 className="font-title text-[16px] font-semibold">{t.aiDetectionRules}</h2>
          <div className="flex flex-col divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
            {rules.map((rule) => (
              <div key={rule.id} className="py-3 flex flex-col gap-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={rule.enabled}
                      onChange={() => onToggleRule(rule.id)}
                      className="w-4 h-4 rounded-sm text-light-primary"
                    />
                    <span className="font-title text-[14px] font-semibold">
                      {lang === 'ar' ? rule.nameAr : rule.name}
                    </span>
                  </label>

                  <select
                    aria-label={`Severity for ${rule.name}`}
                    value={rule.severity}
                    onChange={(e) => onUpdateRuleSeverity(rule.id, e.target.value as Severity)}
                    className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface px-2 py-1 text-[12px] font-medium"
                  >
                    <option value="critical">{t.critical}</option>
                    <option value="high">{t.high}</option>
                    <option value="medium">{t.medium}</option>
                    <option value="low">{t.low}</option>
                  </select>
                </div>

                <label className="flex items-center gap-3 text-[12px]">
                  <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant whitespace-nowrap">
                    {t.minConfidence}
                  </span>
                  <input
                    type="range"
                    min={25 /* the AI server already drops anything below 25% */}
                    max={95}
                    value={rule.confidenceThreshold}
                    disabled={!rule.enabled}
                    onChange={(e) => onUpdateRuleThreshold(rule.id, Number(e.target.value))}
                    className="flex-1 accent-light-primary cursor-pointer"
                  />
                  <span className="font-mono tabular-nums w-9 text-end font-semibold">
                    {rule.confidenceThreshold}%
                  </span>
                </label>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
