import { useState, FormEvent } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { IncidentItem, IncidentStatus, Language, Severity } from '../types';
import { useT } from '../i18n';
import { ASSETS } from '../data/initialData';
import { ResilientImage } from './ResilientImage';
import { Modal } from './Modal';

interface IncidentsViewProps {
  lang: Language;
  incidents: IncidentItem[];
  onUpdateStatus: (id: string, status: IncidentStatus) => void;
  onUpdateNotes: (id: string, notes: string) => void;
  onCreateIncident: (incident: Omit<IncidentItem, 'id' | 'reportedAt'>) => void;
  onDeleteIncident: (id: string) => void;
  searchQuery: string;
}

export function IncidentsView({
  lang,
  incidents,
  onUpdateStatus,
  onUpdateNotes,
  onCreateIncident,
  onDeleteIncident,
  searchQuery,
}: IncidentsViewProps) {
  const t = useT(lang);
  const [pendingDelete, setPendingDelete] = useState<IncidentItem | null>(null);
  const [statusFilter, setStatusFilter] = useState<'all' | IncidentStatus>('all');
  const [selectedIncident, setSelectedIncident] = useState<IncidentItem | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [createOpen, setCreateOpen] = useState(false);

  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState('PPE Violation · No Helmet');
  const [newSeverity, setNewSeverity] = useState<Severity>('high');
  const [newLocation, setNewLocation] = useState('Main Warehouse Bay');
  const [newAssignee, setNewAssignee] = useState('Tariq Al-Mansoor');
  const [newNotes, setNewNotes] = useState('');

  const query = searchQuery.trim().toLowerCase();
  const filtered = incidents.filter((inc) => {
    if (statusFilter !== 'all' && inc.status !== statusFilter) return false;
    if (query) {
      return (
        inc.title.toLowerCase().includes(query) ||
        inc.titleAr.includes(query) ||
        inc.id.toLowerCase().includes(query) ||
        inc.assignee.toLowerCase().includes(query) ||
        inc.location.toLowerCase().includes(query)
      );
    }
    return true;
  });

  const handleCreate = (e: FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    onCreateIncident({
      title: newTitle.trim(),
      titleAr: newTitle.trim(),
      category: newCategory,
      severity: newSeverity,
      location: newLocation,
      locationAr: newLocation,
      assignee: newAssignee,
      status: 'open',
      notes: newNotes.trim() || 'Logged manually from Safety Portal.',
      snapshotUrl: ASSETS.snapshotNoHelmet,
    });
    setNewTitle('');
    setNewNotes('');
    setCreateOpen(false);
  };

  const statusLabel = (st: IncidentStatus) => {
    if (st === 'open') return t.openLabel;
    if (st === 'investigating') return t.investigatingLabel;
    return t.resolvedLabel;
  };

  const severityLabel = (sev: Severity) => {
    if (sev === 'critical') return t.critical;
    if (sev === 'high') return t.high;
    if (sev === 'medium') return t.medium;
    return t.low;
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-headline text-[22px] font-semibold leading-7 text-light-on-surface dark:text-dark-on-surface">
            {t.navIncidents}
          </h1>
          <p className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {t.incidentsSub}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center p-0.5 rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant">
            {(['all', 'open', 'investigating', 'resolved'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 rounded-sm font-label text-[12px] font-medium transition-colors whitespace-nowrap ${
                  statusFilter === st
                    ? 'bg-light-primary text-light-on-primary'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface'
                }`}
              >
                {st === 'all' ? t.allLabel : statusLabel(st)}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-light-primary text-light-on-primary font-label text-[12px] font-semibold hover:bg-navy/90 transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>{t.logNewIncident}</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {filtered.map((inc) => (
          <article
            key={inc.id}
            className="rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant shadow-sm p-4 flex flex-col gap-3"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex flex-col gap-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[12px] font-semibold text-light-primary dark:text-dark-primary">
                    {inc.id}
                  </span>
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded-sm font-label text-[11px] font-semibold ${
                      inc.severity === 'critical'
                        ? 'bg-severity-critical-container text-on-severity-critical-container'
                        : inc.severity === 'high'
                          ? 'bg-severity-high-container text-on-severity-high-container'
                          : 'bg-severity-medium-container text-on-severity-medium-container'
                    }`}
                  >
                    {severityLabel(inc.severity)}
                  </span>
                </div>
                <h2 className="font-title text-[15px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                  {lang === 'ar' ? inc.titleAr : inc.title}
                </h2>
              </div>

              <select
                aria-label={`Status for ${inc.id}`}
                value={inc.status}
                onChange={(e) => onUpdateStatus(inc.id, e.target.value as IncidentStatus)}
                className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface px-2.5 py-1 text-[12px] font-semibold"
              >
                <option value="open">{t.openLabel}</option>
                <option value="investigating">{t.investigatingLabel}</option>
                <option value="resolved">{t.resolvedLabel}</option>
              </select>
            </div>

            <div className="flex items-center gap-3">
              <ResilientImage
                src={inc.snapshotUrl}
                alt={inc.title}
                className="w-24 h-16 rounded-sm object-cover border border-light-outline-variant dark:border-dark-outline-variant shrink-0"
              />
              <div className="flex flex-col gap-1 text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant min-w-0">
                <span>
                  {inc.category} · {lang === 'ar' ? inc.locationAr : inc.location}
                </span>
                <span className="font-mono tabular-nums">
                  {inc.reportedAt} · {t.assigneeLabel}: {inc.assignee}
                </span>
                <p className="text-light-on-surface dark:text-dark-on-surface line-clamp-2">
                  {inc.notes}
                </p>
              </div>
            </div>

            <div className="pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingDelete(inc)}
                aria-label={`${lang === 'ar' ? 'حذف' : 'Delete'} ${inc.id}`}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-severity-critical/40 text-severity-critical text-[12px] font-medium hover:bg-severity-critical-container"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {lang === 'ar' ? 'حذف' : 'Delete'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedIncident(inc);
                  setNoteDraft(inc.notes);
                }}
                className="px-3 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant text-[12px] font-medium hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container"
              >
                {t.editNotes}
              </button>
            </div>
          </article>
        ))}
      </div>

      {/* Edit Notes Accessible Modal */}
      <Modal
        isOpen={Boolean(selectedIncident)}
        onClose={() => setSelectedIncident(null)}
        title={
          selectedIncident
            ? `${selectedIncident.id} · ${t.correctiveNotesTitle}`
            : t.correctiveNotesTitle
        }
        titleId="edit-notes-modal-title"
      >
        <div className="p-5 flex flex-col gap-4">
          <textarea
            rows={4}
            value={noteDraft}
            onChange={(e) => setNoteDraft(e.target.value)}
            className="w-full rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface p-3 text-[13px] focus:outline-none focus:border-light-primary"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setSelectedIncident(null)}
              className="px-3.5 py-2 rounded border border-light-outline-variant text-[13px] font-medium"
            >
              {t.cancel}
            </button>
            <button
              type="button"
              onClick={() => {
                if (selectedIncident) {
                  onUpdateNotes(selectedIncident.id, noteDraft);
                  setSelectedIncident(null);
                }
              }}
              className="px-4 py-2 rounded bg-light-primary text-light-on-primary text-[13px] font-semibold"
            >
              {t.saveNotes}
            </button>
          </div>
        </div>
      </Modal>

      {/* Delete confirmation */}
      <Modal
        isOpen={Boolean(pendingDelete)}
        onClose={() => setPendingDelete(null)}
        title={lang === 'ar' ? 'حذف الحادثة؟' : 'Delete incident?'}
        titleId="delete-incident-modal-title"
      >
        <div className="p-5 flex flex-col gap-4">
          <p className="text-[13px] text-light-on-surface dark:text-dark-on-surface">
            {pendingDelete &&
              (lang === 'ar'
                ? `سيتم حذف ${pendingDelete.id} (${pendingDelete.titleAr}) نهائياً. لا يمكن التراجع عن ذلك.`
                : `${pendingDelete.id} (${pendingDelete.title}) will be permanently deleted. This can't be undone.`)}
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setPendingDelete(null)}
              className="px-3.5 py-2 rounded border border-light-outline-variant text-[13px] font-medium"
            >
              {t.cancel}
            </button>
            <button
              type="button"
              onClick={() => {
                if (pendingDelete) onDeleteIncident(pendingDelete.id);
                setPendingDelete(null);
              }}
              className="px-4 py-2 rounded bg-severity-critical text-on-severity-critical text-[13px] font-semibold"
            >
              {lang === 'ar' ? 'حذف' : 'Delete'}
            </button>
          </div>
        </div>
      </Modal>

      {/* Create Incident Accessible Modal */}
      <Modal
        isOpen={createOpen}
        onClose={() => setCreateOpen(false)}
        title={t.logNewIncident}
        titleId="create-incident-modal-title"
      >
        <form onSubmit={handleCreate} className="p-5 flex flex-col gap-4">
          <label className="flex flex-col gap-1 text-[13px]">
            <span className="font-medium">{t.incidentSummary}</span>
            <input
              type="text"
              required
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder={t.incidentPlaceholder}
              className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface px-3 py-2"
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1 text-[13px]">
              <span className="font-medium">{t.categoryLabel}</span>
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface px-3 py-2"
              >
                <option>PPE Violation · No Helmet</option>
                <option>PPE Violation · No Vest</option>
                <option>Zone Intrusion</option>
                <option>Fall Detection</option>
                <option>Fire &amp; Smoke</option>
              </select>
            </label>
            <label className="flex flex-col gap-1 text-[13px]">
              <span className="font-medium">{t.thSeverity}</span>
              <select
                value={newSeverity}
                onChange={(e) => setNewSeverity(e.target.value as Severity)}
                className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface px-3 py-2"
              >
                <option value="critical">{t.critical}</option>
                <option value="high">{t.high}</option>
                <option value="medium">{t.medium}</option>
                <option value="low">{t.low}</option>
              </select>
            </label>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1 text-[13px]">
              <span className="font-medium">{t.thLocation}</span>
              <input
                type="text"
                value={newLocation}
                onChange={(e) => setNewLocation(e.target.value)}
                className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface px-3 py-2"
              />
            </label>
            <label className="flex flex-col gap-1 text-[13px]">
              <span className="font-medium">{t.assigneeLabel}</span>
              <input
                type="text"
                value={newAssignee}
                onChange={(e) => setNewAssignee(e.target.value)}
                className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface px-3 py-2"
              />
            </label>
          </div>
          <label className="flex flex-col gap-1 text-[13px]">
            <span className="font-medium">{t.notesLabel}</span>
            <textarea
              rows={3}
              value={newNotes}
              onChange={(e) => setNewNotes(e.target.value)}
              className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface px-3 py-2"
            />
          </label>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="px-3.5 py-2 rounded border border-light-outline-variant text-[13px] font-medium"
            >
              {t.cancel}
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded bg-light-primary text-light-on-primary text-[13px] font-semibold"
            >
              {t.createIncident}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
