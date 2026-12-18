import { useState } from 'react';
import { Check, Eye, FilePlus, ShieldCheck, Video } from 'lucide-react';
import { AlertItem, AlertStatus, Language, Severity } from '../types';
import { useT } from '../i18n';
import { ResilientImage } from './ResilientImage';
import { Modal } from './Modal';

interface AlertsViewProps {
  lang: Language;
  alerts: AlertItem[];
  onAcknowledge: (id: string) => void;
  onResolve: (id: string) => void;
  onEscalateToIncident: (alert: AlertItem) => void;
  onStartConference: () => void;
  searchQuery: string;
}

export function AlertsView({
  lang,
  alerts,
  onAcknowledge,
  onResolve,
  onEscalateToIncident,
  onStartConference,
  searchQuery,
}: AlertsViewProps) {
  const t = useT(lang);
  const [severityFilter, setSeverityFilter] = useState<'all' | Severity>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | AlertStatus>('all');
  const [selectedSnapshot, setSelectedSnapshot] = useState<AlertItem | null>(null);

  const query = searchQuery.trim().toLowerCase();
  const filtered = alerts.filter((a) => {
    if (severityFilter !== 'all' && a.severity !== severityFilter) return false;
    if (statusFilter !== 'all' && a.status !== statusFilter) return false;
    if (query) {
      return (
        a.title.toLowerCase().includes(query) ||
        a.titleAr.includes(query) ||
        a.location.toLowerCase().includes(query) ||
        a.id.toLowerCase().includes(query)
      );
    }
    return true;
  });

  const severityBadge = (sev: Severity) => {
    switch (sev) {
      case 'critical':
        return { cls: 'bg-severity-critical-container text-on-severity-critical-container', label: t.critical };
      case 'high':
        return { cls: 'bg-severity-high-container text-on-severity-high-container', label: t.high };
      case 'medium':
        return { cls: 'bg-severity-medium-container text-on-severity-medium-container', label: t.medium };
      case 'low':
        return { cls: 'bg-severity-low-container text-on-severity-low-container', label: t.low };
    }
  };

  const statusLabel = (st: AlertStatus) => {
    if (st === 'active') return t.activeLabel;
    if (st === 'acknowledged') return t.acknowledgedLabel;
    return t.resolvedLabel;
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-headline text-[22px] font-semibold leading-7 text-light-on-surface dark:text-dark-on-surface">
            {t.navAlerts}
          </h1>
          <p className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {t.alertsSub}
          </p>
        </div>

        {/* Filter Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center p-0.5 rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant">
            {(['all', 'critical', 'high', 'medium', 'low'] as const).map((sev) => (
              <button
                key={sev}
                type="button"
                onClick={() => setSeverityFilter(sev)}
                className={`px-2.5 py-1 rounded-sm font-label text-[12px] font-medium transition-colors whitespace-nowrap ${
                  severityFilter === sev
                    ? 'bg-light-primary text-light-on-primary'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface'
                }`}
              >
                {sev === 'all' ? t.allLabel : severityBadge(sev).label}
              </button>
            ))}
          </div>

          <div className="inline-flex items-center p-0.5 rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant">
            {(['all', 'active', 'acknowledged', 'resolved'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1 rounded-sm font-label text-[12px] font-medium transition-colors whitespace-nowrap ${
                  statusFilter === st
                    ? 'bg-light-primary text-light-on-primary'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface'
                }`}
              >
                {st === 'all' ? t.allLabel : statusLabel(st)}
              </button>
            ))}
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-10 text-center flex flex-col items-center gap-2">
          <ShieldCheck className="w-8 h-8 text-compliant" aria-hidden="true" />
          <h2 className="font-title text-[16px] font-semibold">{t.noMatchingAlerts}</h2>
          <p className="font-body text-[13px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {t.noMatchingAlertsSub}
          </p>
        </div>
      ) : (
        <div className="rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant shadow-sm overflow-x-auto">
          <table className="w-full text-start border-collapse">
            <thead>
              <tr className="border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container text-[12px] font-label font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                <th className="py-3 px-4 text-start">{t.thSnapshot}</th>
                <th className="py-3 px-4 text-start">{t.thIdHazard}</th>
                <th className="py-3 px-4 text-start">{t.thSeverity}</th>
                <th className="py-3 px-4 text-start">{t.thLocation}</th>
                <th className="py-3 px-4 text-end">{t.thConfidence}</th>
                <th className="py-3 px-4 text-start">{t.thTimestamp}</th>
                <th className="py-3 px-4 text-start">{t.thStatus}</th>
                <th className="py-3 px-4 text-end">{t.thActions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant text-[13px]">
              {filtered.map((alert) => {
                const badge = severityBadge(alert.severity);
                return (
                  <tr
                    key={alert.id}
                    className="hover:bg-light-surface dark:hover:bg-dark-surface transition-colors"
                  >
                    <td className="py-2.5 px-4">
                      <button
                        type="button"
                        onClick={() => setSelectedSnapshot(alert)}
                        className="group relative block w-20 h-12 rounded-sm overflow-hidden border border-light-outline-variant dark:border-dark-outline-variant"
                        title={t.thSnapshot}
                      >
                        <ResilientImage
                          src={alert.snapshotUrl}
                          alt={alert.title}
                          className="w-full h-full object-cover"
                        />
                        <span className="absolute inset-0 bg-black/35 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                          <Eye className="w-4 h-4" />
                        </span>
                      </button>
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="font-semibold text-light-on-surface dark:text-dark-on-surface">
                        {lang === 'ar' ? alert.titleAr : alert.title}
                      </div>
                      <div className="font-mono text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        {alert.id}
                      </div>
                    </td>
                    <td className="py-2.5 px-4">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-sm font-label text-[12px] font-medium ${badge.cls}`}
                      >
                        {badge.label}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {lang === 'ar' ? alert.locationAr : alert.location}
                    </td>
                    <td className="py-2.5 px-4 text-end font-mono tabular-nums font-medium">
                      {alert.confidence}%
                    </td>
                    <td className="py-2.5 px-4 font-mono text-[12px] tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {alert.timestamp}
                    </td>
                    <td className="py-2.5 px-4">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-sm font-label text-[12px] font-medium ${
                          alert.status === 'active'
                            ? 'bg-severity-critical-container text-on-severity-critical-container'
                            : alert.status === 'acknowledged'
                              ? 'bg-severity-medium-container text-on-severity-medium-container'
                              : 'bg-compliant-container text-on-compliant-container'
                        }`}
                      >
                        {statusLabel(alert.status)}
                      </span>
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="flex items-center justify-end gap-1.5">
                        {alert.status === 'active' && (
                          <button
                            type="button"
                            onClick={() => onAcknowledge(alert.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container text-[12px] font-medium hover:bg-light-surface-container-low whitespace-nowrap"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>{t.acknowledge}</span>
                          </button>
                        )}
                        {alert.status !== 'resolved' && (
                          <button
                            type="button"
                            onClick={() => onResolve(alert.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant text-[12px] font-medium hover:bg-compliant-container hover:text-on-compliant-container whitespace-nowrap"
                          >
                            <span>{t.resolveBtn}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onEscalateToIncident(alert)}
                          title={t.logIncidentBtn}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant text-[12px] font-medium hover:bg-light-surface-container-low whitespace-nowrap"
                        >
                          <FilePlus className="w-3.5 h-3.5" />
                          <span>{t.logIncidentBtn}</span>
                        </button>
                        <button
                          type="button"
                          onClick={onStartConference}
                          title={t.startConference}
                          aria-label={t.startConference}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-light-primary text-light-on-primary text-[12px] font-medium hover:bg-navy/90 whitespace-nowrap"
                        >
                          <Video className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Accessible Snapshot Lightbox Modal */}
      <Modal
        isOpen={Boolean(selectedSnapshot)}
        onClose={() => setSelectedSnapshot(null)}
        title={
          selectedSnapshot
            ? `${selectedSnapshot.id} · ${lang === 'ar' ? selectedSnapshot.titleAr : selectedSnapshot.title}`
            : ''
        }
        titleId="alert-snapshot-title"
        maxWidthClass="max-w-2xl"
      >
        {selectedSnapshot && (
          <div>
            <div className="aspect-video bg-black">
              <ResilientImage
                src={selectedSnapshot.snapshotUrl}
                alt={selectedSnapshot.title}
                className="w-full h-full object-contain"
              />
            </div>
            <div className="px-5 py-3 flex flex-wrap items-center justify-between gap-2 text-[13px]">
              <span className="font-mono tabular-nums">
                {selectedSnapshot.timestamp} · {t.confidence}: {selectedSnapshot.confidence}%
              </span>
              <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {lang === 'ar' ? selectedSnapshot.locationAr : selectedSnapshot.location}
              </span>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
