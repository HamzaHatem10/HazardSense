import { useState, FormEvent } from 'react';
import {
  Mic,
  MicOff,
  PhoneOff,
  ScreenShare,
  Send,
  Users,
  Video,
  VideoOff,
} from 'lucide-react';
import {
  ChatMessage,
  DetectionBox,
  Language,
  SafetyZone,
  UserProfile,
  VideoSourceMode,
} from '../types';
import { useT } from '../i18n';
import { CameraFeedPanel } from './CameraFeedPanel';
import { DEFAULT_VIEW_THRESHOLD } from '../ai/safetyModel';
import { ResilientImage } from './ResilientImage';
import { ASSETS } from '../data/initialData';
import { ErrorBoundary } from './ErrorBoundary';

interface ConferenceViewProps {
  lang: Language;
  user: UserProfile;
  sourceMode: VideoSourceMode;
  uploadedVideoUrl: string | null;
  zones: SafetyZone[];
  detections: DetectionBox[];
  messages: ChatMessage[];
  onSendMessage: (text: string) => void;
  onLeaveConference: () => void;
}

export function ConferenceView({
  lang,
  user,
  sourceMode,
  uploadedVideoUrl,
  zones,
  detections,
  messages,
  onSendMessage,
  onLeaveConference,
}: ConferenceViewProps) {
  const t = useT(lang);
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [sharingFeed, setSharingFeed] = useState(true);
  const [draft, setDraft] = useState('');

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    onSendMessage(draft.trim());
    setDraft('');
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h1 className="font-headline text-[22px] font-semibold leading-7 text-light-on-surface dark:text-dark-on-surface">
            {t.navConference}
          </h1>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-sm bg-compliant-container text-on-compliant-container font-label text-[12px] font-medium">
            <span className="w-2 h-2 rounded-full bg-compliant" />
            <span>{sharingFeed ? t.sharingLiveFeed : t.audioOnly}</span>
          </span>
        </div>

        <button
          type="button"
          onClick={onLeaveConference}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-severity-critical text-on-severity-critical font-label text-[12px] font-semibold hover:bg-severity-critical/90 transition-colors whitespace-nowrap"
        >
          <PhoneOff className="w-4 h-4" />
          <span>{t.endCall}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Shared Live Stream Stage */}
        <ErrorBoundary fallbackTitle="Conference stream error">
          <section className="xl:col-span-8 rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant shadow-sm overflow-hidden flex flex-col">
            {sharingFeed ? (
              <CameraFeedPanel
                lang={lang}
                sourceMode={sourceMode}
                uploadedVideoUrl={uploadedVideoUrl}
                zones={zones}
                detections={detections}
                showOverlays={true}
                confidenceThreshold={DEFAULT_VIEW_THRESHOLD}
              />
            ) : (
              <div className="aspect-video bg-navy flex flex-col items-center justify-center text-on-navy gap-2 p-6 text-center">
                <VideoOff className="w-10 h-10 text-safety-orange" />
                <span className="font-title text-[16px] font-semibold">{t.feedSharingPaused}</span>
                <span className="text-[13px] text-on-navy/75">{t.resumeSharingHint}</span>
              </div>
            )}

            {/* Call Controls Bar */}
            <div className="px-4 py-3 bg-light-surface-container-low dark:bg-dark-surface-container border-t border-light-outline-variant dark:border-dark-outline-variant flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setMicOn((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded border text-[12px] font-semibold transition-colors ${
                    micOn
                      ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-low border-light-outline-variant text-light-on-surface dark:text-dark-on-surface'
                      : 'bg-severity-critical-container border-severity-critical text-on-severity-critical-container'
                  }`}
                >
                  {micOn ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
                  <span>{micOn ? t.micOn : t.muted}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setCamOn((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded border text-[12px] font-semibold transition-colors ${
                    camOn
                      ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-low border-light-outline-variant text-light-on-surface dark:text-dark-on-surface'
                      : 'bg-severity-critical-container border-severity-critical text-on-severity-critical-container'
                  }`}
                >
                  {camOn ? <Video className="w-4 h-4" /> : <VideoOff className="w-4 h-4" />}
                  <span>{camOn ? t.cameraOn : t.cameraOff}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSharingFeed((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded text-[12px] font-semibold transition-colors ${
                    sharingFeed
                      ? 'bg-light-primary text-light-on-primary'
                      : 'bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface'
                  }`}
                >
                  <ScreenShare className="w-4 h-4" />
                  <span>{sharingFeed ? t.sharingLiveFeed : t.shareFeed}</span>
                </button>
              </div>

              <div className="flex items-center gap-2 text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                <Users className="w-4 h-4" />
                <span>{t.respondersConnected}</span>
              </div>
            </div>
          </section>
        </ErrorBoundary>

        {/* Participants & Dispatch Chat */}
        <aside className="xl:col-span-4 flex flex-col gap-4">
          <section className="rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant shadow-sm p-4 flex flex-col gap-3">
            <h2 className="font-title text-[16px] font-semibold">{t.activeResponders}</h2>
            <ul className="flex flex-col gap-2.5">
              {[
                { name: lang === 'ar' ? user.nameAr : user.name, role: lang === 'ar' ? user.roleAr : user.role, status: 'Host' },
                { name: lang === 'ar' ? 'عمر الزهراني' : 'Omar Al-Zahrani', role: lang === 'ar' ? 'مشرف الموقع' : 'Supervisor', status: 'Main Bay' },
                { name: lang === 'ar' ? 'نادية الحربي' : 'Nadia Al-Harbi', role: lang === 'ar' ? 'مدير النظام' : 'Admin', status: 'Control Room' },
              ].map((person) => (
                <li
                  key={person.name}
                  className="flex items-center justify-between gap-2 p-2 rounded bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <ResilientImage
                      src={ASSETS.avatarSupervisor}
                      alt={person.name}
                      className="w-8 h-8 rounded-full object-cover shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="text-[13px] font-semibold truncate">{person.name}</div>
                      <div className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        {person.role} · {person.status}
                      </div>
                    </div>
                  </div>
                  <span className="w-2 h-2 rounded-full bg-compliant shrink-0" />
                </li>
              ))}
            </ul>
          </section>

          <section className="rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant shadow-sm p-4 flex flex-col gap-3">
            <h2 className="font-title text-[16px] font-semibold">{t.dispatchChat}</h2>
            <div className="flex flex-col gap-2.5 max-h-64 overflow-y-auto pe-1">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className="rounded bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant p-2.5 flex flex-col gap-1"
                >
                  <div className="flex items-center justify-between text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    <span className="font-semibold text-light-on-surface dark:text-dark-on-surface">
                      {msg.sender}
                    </span>
                    <span className="font-mono tabular-nums">{msg.time}</span>
                  </div>
                  <p className="text-[13px] text-light-on-surface dark:text-dark-on-surface">
                    {msg.text}
                  </p>
                </div>
              ))}
            </div>

            <form onSubmit={handleSubmit} className="flex items-center gap-2 pt-1">
              <input
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={t.sendInstructionPlaceholder}
                className="flex-1 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface px-3 py-2 text-[13px] focus:outline-none focus:border-light-primary"
              />
              <button
                type="submit"
                aria-label="Send message"
                className="inline-flex items-center justify-center w-9 h-9 rounded bg-light-primary text-light-on-primary hover:bg-navy/90 shrink-0"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </section>
        </aside>
      </div>
    </div>
  );
}
