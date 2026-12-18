import { useState } from 'react';
import { Download } from 'lucide-react';
import { Language } from '../types';
import { useT } from '../i18n';
import { COMPLIANCE_30D_DATA, COMPLIANCE_WEEKLY_DATA } from '../data/initialData';
import { ErrorBoundary } from './ErrorBoundary';

interface AnalyticsViewProps {
  lang: Language;
}

export function AnalyticsView({ lang }: AnalyticsViewProps) {
  const t = useT(lang);
  const [range, setRange] = useState<'7d' | '30d'>('7d');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const data = range === '7d' ? COMPLIANCE_WEEKLY_DATA : COMPLIANCE_30D_DATA;
  const maxViolations = Math.max(...data.map((d) => d.violations));
  const avgCompliance = (
    data.reduce((sum, d) => sum + d.compliance, 0) / data.length
  ).toFixed(1);
  const totalViolations = data.reduce((sum, d) => sum + d.violations, 0);

  const handleExportCsv = () => {
    const header = 'Period,PPE_Compliance_Pct,Total_Violations,No_Helmet,No_Vest,Zone_Intrusion\n';
    const rows = data
      .map((d) => `${d.day},${d.compliance},${d.violations},${d.helmets},${d.vests},${d.zones}`)
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `hazardsense_safety_report_${range}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const chartSpan = data.length > 1 ? 490 / (data.length - 1) : 0;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-headline text-[22px] font-semibold leading-7 text-light-on-surface dark:text-dark-on-surface">
            {t.navAnalytics}
          </h1>
          <p className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {t.analyticsSub}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="inline-flex items-center p-0.5 rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant">
            <button
              type="button"
              onClick={() => {
                setRange('7d');
                setHoveredIdx(null);
              }}
              className={`px-3 py-1.5 rounded-sm font-label text-[12px] font-medium whitespace-nowrap ${
                range === '7d'
                  ? 'bg-light-primary text-light-on-primary'
                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
              }`}
            >
              {t.last7Days}
            </button>
            <button
              type="button"
              onClick={() => {
                setRange('30d');
                setHoveredIdx(null);
              }}
              className={`px-3 py-1.5 rounded-sm font-label text-[12px] font-medium whitespace-nowrap ${
                range === '30d'
                  ? 'bg-light-primary text-light-on-primary'
                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
              }`}
            >
              {t.last30Days}
            </button>
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-light-primary text-light-on-primary font-label text-[12px] font-semibold hover:bg-navy/90 whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            <span>{t.exportCsv}</span>
          </button>
        </div>
      </div>

      {/* Charts Grid */}
      <ErrorBoundary fallbackTitle="Analytics chart error">
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          {/* Compliance Line/Area Chart with Hover Tooltips */}
          <section className="xl:col-span-7 rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant shadow-sm p-5 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h2 className="font-title text-[16px] font-semibold">{t.complianceTrendTitle}</h2>
              <span className="font-mono text-[13px] font-semibold text-compliant tabular-nums">
                {t.avgPrefix} {avgCompliance}%
              </span>
            </div>

            <div className="w-full h-56 relative">
              <svg viewBox="0 0 600 205" className="w-full h-full overflow-visible">
                {/* Grid Lines */}
                {[80, 85, 90, 95, 100].map((val) => {
                  const y = 170 - ((val - 80) / 20) * 150;
                  return (
                    <g key={val}>
                      <line
                        x1="45"
                        y1={y}
                        x2="580"
                        y2={y}
                        stroke="#D1D5DB"
                        strokeDasharray="4 4"
                        strokeWidth="1"
                      />
                      <text x="8" y={y + 4} fontSize="11" fill="#6B7280" className="font-mono">
                        {val}%
                      </text>
                    </g>
                  );
                })}

                {/* Polyline */}
                <polyline
                  fill="none"
                  stroke="#1F3864"
                  strokeWidth="3"
                  points={data
                    .map((d, i) => {
                      const x = 65 + i * chartSpan;
                      const y = 170 - ((d.compliance - 80) / 20) * 150;
                      return `${x},${y}`;
                    })
                    .join(' ')}
                />

                {/* Interactive Data points */}
                {data.map((d, i) => {
                  const x = 65 + i * chartSpan;
                  const y = 170 - ((d.compliance - 80) / 20) * 150;
                  const isHovered = hoveredIdx === i;
                  return (
                    <g
                      key={d.day}
                      tabIndex={0}
                      role="button"
                      aria-label={`${d.day}: ${d.compliance}% compliance, ${d.violations} violations`}
                      onMouseEnter={() => setHoveredIdx(i)}
                      onMouseLeave={() => setHoveredIdx(null)}
                      onFocus={() => setHoveredIdx(i)}
                      onBlur={() => setHoveredIdx(null)}
                      className="cursor-pointer focus:outline-none"
                    >
                      <circle cx={x} cy={y} r={14} fill="transparent" />
                      <circle
                        cx={x}
                        cy={y}
                        r={isHovered ? 7 : 5}
                        fill="#C55A11"
                        stroke="#FFFFFF"
                        strokeWidth="2"
                      />
                      <text
                        x={x}
                        y="192"
                        textAnchor="middle"
                        fontSize="11"
                        fill="#6B7280"
                        className="font-mono"
                      >
                        {d.day}
                      </text>
                      <text
                        x={x}
                        y={y - 10}
                        textAnchor="middle"
                        fontSize="11"
                        fill="#1F3864"
                        className="font-mono font-semibold"
                      >
                        {d.compliance}%
                      </text>

                      {isHovered && (
                        <g transform={`translate(${Math.min(435, Math.max(45, x - 65))}, ${Math.max(4, y - 56)})`}>
                          <rect
                            width="136"
                            height="38"
                            rx="4"
                            fill="#1F2937"
                          />
                          <text x="8" y="16" fontSize="11" fill="#F9FAFB" className="font-mono font-semibold">
                            {d.day}: {d.compliance}%
                          </text>
                          <text x="8" y="31" fontSize="10" fill="#FDBA74" className="font-mono">
                            {d.violations} violations
                          </text>
                        </g>
                      )}
                    </g>
                  );
                })}
              </svg>
            </div>
          </section>

          {/* Violation Bar Breakdown */}
          <section className="xl:col-span-5 rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant shadow-sm p-5 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h2 className="font-title text-[16px] font-semibold">{t.dailyViolationsTitle}</h2>
              <span className="font-mono text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                {t.totalPrefix}: {totalViolations}
              </span>
            </div>

            <div className="flex flex-col gap-3">
              {data.map((row) => (
                <div key={row.day} className="flex items-center gap-3">
                  <span className="font-mono text-[12px] w-8 text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {row.day}
                  </span>
                  <div className="flex-1 h-6 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container overflow-hidden flex">
                    <div
                      style={{ width: `${(row.helmets / maxViolations) * 100}%` }}
                      className="bg-severity-critical h-full"
                      title={`${t.noHelmet}: ${row.helmets}`}
                    />
                    <div
                      style={{ width: `${(row.vests / maxViolations) * 100}%` }}
                      className="bg-safety-orange h-full"
                      title={`${t.noVest}: ${row.vests}`}
                    />
                    <div
                      style={{ width: `${(row.zones / maxViolations) * 100}%` }}
                      className="bg-navy h-full"
                      title={`${t.zoneIntrusion}: ${row.zones}`}
                    />
                  </div>
                  <span className="font-mono text-[12px] font-semibold w-8 text-end tabular-nums">
                    {row.violations}
                  </span>
                </div>
              ))}
            </div>

            <div className="pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant flex flex-wrap items-center gap-4 text-[12px]">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-sm bg-severity-critical" />
                <span>{t.noHelmet}</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-sm bg-safety-orange" />
                <span>{t.noVest}</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-sm bg-navy" />
                <span>{t.zoneIntrusion}</span>
              </span>
            </div>
          </section>
        </div>
      </ErrorBoundary>

      {/* Tabular Summary */}
      <section className="rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant shadow-sm overflow-x-auto">
        <table className="w-full text-start border-collapse">
          <thead>
            <tr className="border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container text-[12px] font-label font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
              <th className="py-3 px-4 text-start">{t.dayPeriodCol}</th>
              <th className="py-3 px-4 text-end">{t.ppeCompliance}</th>
              <th className="py-3 px-4 text-end">{t.totalViolationsCol}</th>
              <th className="py-3 px-4 text-end">{t.noHelmet}</th>
              <th className="py-3 px-4 text-end">{t.noVest}</th>
              <th className="py-3 px-4 text-end">{t.zoneIntrusion}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant text-[13px] font-mono tabular-nums">
            {data.map((row) => (
              <tr key={row.day}>
                <td className="py-2.5 px-4 font-sans font-semibold">{row.day}</td>
                <td className="py-2.5 px-4 text-end text-compliant font-semibold">{row.compliance}%</td>
                <td className="py-2.5 px-4 text-end">{row.violations}</td>
                <td className="py-2.5 px-4 text-end text-severity-critical">{row.helmets}</td>
                <td className="py-2.5 px-4 text-end text-safety-orange">{row.vests}</td>
                <td className="py-2.5 px-4 text-end">{row.zones}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
