import { useCallback, useEffect, useRef, useState } from 'react';
import { ALERT_CLASSES, getLiveSnapshot, useLiveAi } from './ai/safetyModel';
import { findZoneIntrusions, zonesApply } from './ai/zoneCheck';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertItem,
  ChatMessage,
  IncidentItem,
  IncidentStatus,
  Language,
  PortalSettings,
  SafetyRule,
  SafetyZone,
  Severity,
  SnapshotItem,
  ThemeMode,
  UserProfile,
  VideoClip,
  VideoSourceMode,
} from './types';
import {
  ASSETS,
  DEMO_USERS,
  INITIAL_ALERTS,
  INITIAL_CLIPS,
  INITIAL_CONFERENCE_CHAT,
  INITIAL_INCIDENTS,
  INITIAL_RULES,
  INITIAL_SETTINGS,
  INITIAL_SNAPSHOTS,
  INITIAL_ZONES,
  LIVE_DETECTIONS,
} from './data/initialData';
import { usePersistentState } from './hooks/usePersistentState';
import { useSharedState } from './hooks/useSharedState';
import { playCriticalAlertChime } from './utils/soundAlert';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoginView } from './components/LoginView';
import { AuthError, currentUser, logout } from './auth';
import { AppShell } from './components/AppShell';
import { DashboardView } from './components/DashboardView';
import { LiveView } from './components/LiveView';
import { AlertsView } from './components/AlertsView';
import { IncidentsView } from './components/IncidentsView';
import { VideoAnalysisView } from './components/VideoAnalysisView';
import { ConferenceView } from './components/ConferenceView';
import { ZonesRulesView } from './components/ZonesRulesView';
import { AnalyticsView } from './components/AnalyticsView';
import { SettingsView } from './components/SettingsView';
import { UsersView } from './components/UsersView';

const STORAGE_KEYS = {
  user: 'hazardsense_user',
  lang: 'hazardsense_lang',
  theme: 'hazardsense_theme',
  alerts: 'hazardsense_alerts',
  incidents: 'hazardsense_incidents',
  rules: 'hazardsense_rules_v4',
  zones: 'hazardsense_zones',
  clips: 'hazardsense_clips',
  snapshots: 'hazardsense_snapshots',
  chat: 'hazardsense_chat',
  settings: 'hazardsense_settings',
};

try {
  for (const old of ['hazardsense_rules', 'hazardsense_rules_v2', 'hazardsense_rules_v3']) {
    localStorage.removeItem(old);
  }
} catch {
  // storage unavailable (private mode): nothing to clean up
}

/**
 * The original demo thresholds (75-82%) were far above what the AI model actually scores, so no
 * real alert could ever fire. A rule still at its old default moves to the new default; a value
 * the user chose themselves is kept.
 */
const OLD_RULE_DEFAULTS: Partial<Record<SafetyRule['key'], number>> = {
  helmet: 75,
  vest: 75,
  zone: 80,
  fall: 82,
};
/** Next free incident number (highest existing + 1), so deleting one never causes a duplicate id. */
function nextIncidentId(incidents: IncidentItem[]): string {
  const nums = incidents.map((i) => Number(i.id.match(/(\d+)$/)?.[1] ?? 0));
  const next = Math.max(89, ...nums) + 1;
  return `INC-2026-${String(next).padStart(3, '0')}`;
}

function migrateRules(rules: SafetyRule[]): SafetyRule[] {
  let changed = false;
  const next = rules.map((r) => {
    const fresh = INITIAL_RULES.find((d) => d.key === r.key);
    if (fresh && OLD_RULE_DEFAULTS[r.key] === r.confidenceThreshold && fresh.confidenceThreshold !== r.confidenceThreshold) {
      changed = true;
      return { ...r, confidenceThreshold: fresh.confidenceThreshold };
    }
    return r;
  });
  return changed ? next : rules;
}

export default function App() {
  const navigate = useNavigate();
  const location = useLocation();

  const [user, setUser] = useState<UserProfile | null>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.user) || sessionStorage.getItem(STORAGE_KEYS.user);
      return saved ? (JSON.parse(saved) as UserProfile) : null;
    } catch {
      return null;
    }
  });

  const [lang, setLang] = usePersistentState<Language>(STORAGE_KEYS.lang, 'en');
  const [theme, setTheme] = usePersistentState<ThemeMode>(STORAGE_KEYS.theme, 'light');
  // Keep localStorage small: only the 15 newest alerts keep their captured (data URL) snapshot.
  const serializeAlerts = useCallback(
    (items: AlertItem[]) =>
      items.map((a, i) =>
        i >= 15 && a.snapshotUrl.startsWith('data:')
          ? { ...a, snapshotUrl: ASSETS.liveWarehouseFeed }
          : a
      ),
    []
  );
  // Shared data: saved in the SQLite database on the AI server (ml/store.py) so every browser sees
  // the same incidents, alerts, rules, ... and kept in localStorage as an offline copy.
  // Language, theme and the signed-in user stay per browser.
  const [alerts, setAlerts] = useSharedState<AlertItem[]>(
    STORAGE_KEYS.alerts,
    'alerts',
    INITIAL_ALERTS,
    serializeAlerts
  );
  const [incidents, setIncidents] = useSharedState<IncidentItem[]>(
    STORAGE_KEYS.incidents,
    'incidents',
    INITIAL_INCIDENTS
  );
  const [rules, setRules] = useSharedState<SafetyRule[]>(STORAGE_KEYS.rules, 'rules', INITIAL_RULES);
  const [zones, setZones] = useSharedState<SafetyZone[]>(STORAGE_KEYS.zones, 'zones', INITIAL_ZONES);
  useEffect(() => setRules(migrateRules), [setRules]);

  const serializeClips = useCallback(
    (items: VideoClip[]) =>
      items.map((c) =>
        c.videoUrl?.startsWith('blob:') ? { ...c, videoUrl: undefined } : c
      ),
    []
  );
  const [clips, setClips] = useSharedState<VideoClip[]>(
    STORAGE_KEYS.clips,
    'clips',
    INITIAL_CLIPS,
    serializeClips
  );

  const serializeSnapshots = useCallback(
    (items: SnapshotItem[]) => items.slice(0, 12),
    []
  );
  const [snapshots, setSnapshots] = useSharedState<SnapshotItem[]>(
    STORAGE_KEYS.snapshots,
    'snapshots',
    INITIAL_SNAPSHOTS,
    serializeSnapshots
  );
  const [chatMessages, setChatMessages] = useSharedState<ChatMessage[]>(
    STORAGE_KEYS.chat,
    'chat',
    INITIAL_CONFERENCE_CHAT
  );
  const [settings, setSettings] = useSharedState<PortalSettings>(
    STORAGE_KEYS.settings,
    'settings',
    INITIAL_SETTINGS
  );

  const [sourceMode, setSourceMode] = useState<VideoSourceMode>('live');
  const [uploadedVideoUrl, setUploadedVideoUrl] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    document.documentElement.setAttribute('lang', lang);
    document.documentElement.setAttribute('dir', lang === 'ar' ? 'rtl' : 'ltr');
  }, [lang]);

  useEffect(() => {
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [theme]);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 2800);
  };

  const handleLogin = (loggedInUser: UserProfile, remember: boolean) => {
    setUser(loggedInUser);
    // Not remembered: kept for this browser tab only (sessionStorage), like the session token.
    try {
      localStorage.removeItem(STORAGE_KEYS.user);
      sessionStorage.removeItem(STORAGE_KEYS.user);
      (remember ? localStorage : sessionStorage).setItem(STORAGE_KEYS.user, JSON.stringify(loggedInUser));
    } catch {
      // ignore storage quota errors
    }
    const fromState = (location.state as { from?: string } | null)?.from;
    const target = fromState && fromState !== '/login' ? fromState : '/dashboard';
    navigate(target, { replace: true });
  };

  const handleSignOut = useCallback(() => {
    void logout(); // ends the session in the database too
    setUser(null);
    try {
      localStorage.removeItem(STORAGE_KEYS.user);
      sessionStorage.removeItem(STORAGE_KEYS.user);
    } catch {
      // ignore
    }
    navigate('/login', { replace: true });
  }, [navigate]);

  /** Use a changed profile (new name or role) and keep the saved copy in step. */
  const applyProfile = useCallback((fresh: UserProfile) => {
    setUser(fresh);
    try {
      const store = localStorage.getItem(STORAGE_KEYS.user) ? localStorage : sessionStorage;
      store.setItem(STORAGE_KEYS.user, JSON.stringify(fresh));
    } catch {
      // ignore
    }
  }, []);

  const refreshProfile = useCallback(() => {
    currentUser().then(applyProfile).catch(() => undefined);
  }, [applyProfile]);

  // On load, check the saved session with the server: an expired or signed-out session (or a
  // profile saved before accounts existed) goes back to the login page. If the server can't be
  // reached, the saved profile is kept so the app still opens offline.
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    currentUser()
      .then((fresh) => {
        // e.g. an admin changed this user's role or name since they signed in
        if (!cancelled && JSON.stringify(user) !== JSON.stringify(fresh)) applyProfile(fresh);
      })
      .catch((err) => {
        if (!cancelled && err instanceof AuthError && err.status === 401) handleSignOut();
      });
    return () => {
      cancelled = true;
    };
    // only once per signed-in session
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.email]);

  const handleAcknowledgeAlert = (id: string) => {
    setAlerts((prev) =>
      prev.map((a) => (a.id === id ? { ...a, status: 'acknowledged' } : a))
    );
    showToast(lang === 'ar' ? `تم تأكيد التنبيه ${id}` : `Alert ${id} acknowledged`);
  };

  const handleResolveAlert = (id: string) => {
    setAlerts((prev) =>
      prev.map((a) => (a.id === id ? { ...a, status: 'resolved' } : a))
    );
    showToast(lang === 'ar' ? `تم إغلاق التنبيه ${id}` : `Alert ${id} resolved`);
  };

  const handleEscalateToIncident = (alert: AlertItem) => {
    const newIncident: IncidentItem = {
      id: nextIncidentId(incidents),
      alertId: alert.id,
      title: `${alert.title} detected in ${alert.location}`,
      titleAr: `${alert.titleAr} في ${alert.locationAr}`,
      category: alert.category,
      severity: alert.severity,
      location: alert.location,
      locationAr: alert.locationAr,
      reportedAt: alert.timestamp.slice(0, 16),
      assignee: (user || DEMO_USERS.manager).name,
      status: 'open',
      notes: `Escalated from alert ${alert.id} (${alert.confidence}% confidence).`,
      snapshotUrl: alert.snapshotUrl,
    };
    setIncidents((prev) => [newIncident, ...prev]);
    handleAcknowledgeAlert(alert.id);
    navigate('/incidents');
    showToast(`Created ${newIncident.id} from ${alert.id}`);
  };

  const handleUploadVideo = (file: File) => {
    const objectUrl = URL.createObjectURL(file);
    setUploadedVideoUrl(objectUrl);
    setSourceMode('upload');
    const newClip: VideoClip = {
      id: `CLIP-${Date.now().toString().slice(-4)}`,
      name: file.name,
      duration: '01:00',
      recordedAt: '2026-11-25 11:42',
      sourceType: 'uploaded',
      videoUrl: objectUrl,
      previewImage: ASSETS.liveWarehouseFeed,
      findings: [
        {
          id: `F-${Date.now()}`,
          timestampSec: 4,
          timeLabel: '00:04',
          label: 'No Helmet · Uploaded Footage',
          severity: 'critical',
          confidence: 92,
        },
      ],
    };
    setClips((prev) => [newClip, ...prev]);
    showToast(`Loaded video: ${file.name}`);
  };

  const handleCaptureSnapshot = (imageDataUrl?: string | null) => {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const ts = `2026-11-25 ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
    const snap: SnapshotItem = {
      id: `SNP-${Date.now().toString().slice(-4)}`,
      capturedAt: ts,
      camera: 'CAM-01 · Main Warehouse Bay',
      detectionsSummary: '2 Workers · 1 Compliant (97%) · 1 No Helmet (94%)',
      imageUrl: imageDataUrl || ASSETS.liveWarehouseFeed,
    };
    setSnapshots((prev) => [snap, ...prev]);
    showToast(lang === 'ar' ? 'تم حفظ اللقطة في تحليل الفيديو' : 'Snapshot saved to Video Analysis');
  };

  const handleSaveRecordedClip = (durationSec: number, recordedVideoUrl?: string | null) => {
    const mins = Math.floor(durationSec / 60);
    const secs = durationSec % 60;
    const durationLabel = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    const clip: VideoClip = {
      id: `CLIP-${Date.now().toString().slice(-4)}`,
      name: `CAM01_Recording_${Date.now().toString().slice(-4)}.webm`,
      duration: durationLabel,
      recordedAt: '2026-11-25 11:43',
      sourceType: 'recorded',
      videoUrl: recordedVideoUrl || undefined,
      previewImage: ASSETS.liveWarehouseFeed,
      findings: [
        {
          id: `F-${Date.now()}`,
          timestampSec: 1,
          timeLabel: '00:01',
          label: 'No Helmet · 94%',
          severity: 'critical',
          confidence: 94,
        },
      ],
    };
    setClips((prev) => [clip, ...prev]);
    showToast(`Recorded clip (${durationLabel}) saved to Video Analysis`);
  };

  const handleSimulateViolation = (capturedSnapshotDataUrl?: string | null) => {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const ts = `2026-11-25 ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
    const newAlert: AlertItem = {
      id: `ALT-${1043 + alerts.length}`,
      title: 'Zone Intrusion',
      titleAr: 'اختراق منطقة محظورة',
      category: 'Zone Intrusion',
      severity: 'critical',
      confidence: 95,
      location: 'Restricted Zone A',
      locationAr: 'المنطقة المحظورة أ',
      timeAgo: 'Just now',
      timeAgoAr: 'الآن',
      timestamp: ts,
      snapshotUrl: capturedSnapshotDataUrl || ASSETS.snapshotZoneIntrusion,
      status: 'active',
    };
    setAlerts((prev) => [newAlert, ...prev]);

    if (settings.soundAlerts) {
      playCriticalAlertChime();
    }
    if (settings.autoSnapshot) {
      setSnapshots((prev) => [
        {
          id: `SNP-${Date.now().toString().slice(-4)}`,
          capturedAt: ts,
          camera: 'CAM-01 · Restricted Zone A (Auto)',
          detectionsSummary: 'Critical · Zone Intrusion (95%)',
          imageUrl: capturedSnapshotDataUrl || ASSETS.snapshotZoneIntrusion,
        },
        ...prev,
      ]);
    }
    showToast(
      lang === 'ar'
        ? `تنبيه حرج جديد: ${newAlert.id}`
        : `Critical violation detected (${newAlert.id})`
    );
  };

  // ---- Real AI detections -> alerts -------------------------------------------------
  const liveAi = useLiveAi();
  const liveDetections = liveAi.boxes ?? LIVE_DETECTIONS;
  const lastAiAlertRef = useRef<Record<string, number>>({});
  const AI_ALERT_COOLDOWN_MS = 60_000;

  useEffect(() => {
    if (!user || !liveAi.boxes) return;
    const now = Date.now();
    const where =
      sourceMode === 'webcam'
        ? { en: 'Webcam Feed', ar: 'كاميرا الويب' }
        : sourceMode === 'upload' && uploadedVideoUrl
          ? { en: 'Uploaded Footage', ar: 'فيديو مرفوع' }
          : { en: 'Main Warehouse Bay', ar: 'منطقة المستودع الرئيسية' };

    const raise = (a: {
      title: string;
      titleAr: string;
      category: AlertItem['category'];
      severity: AlertItem['severity'];
      confidence: number;
      location: { en: string; ar: string };
    }) => {
      if (now - (lastAiAlertRef.current[a.category] ?? 0) < AI_ALERT_COOLDOWN_MS) return;
      lastAiAlertRef.current[a.category] = now;
      const d = new Date();
      const pad = (n: number) => String(n).padStart(2, '0');
      const ts = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
      const snapshot = getLiveSnapshot() || ASSETS.liveWarehouseFeed;
      const newAlert: AlertItem = {
        id: `ALT-${Date.now().toString().slice(-5)}${a.category === 'Zone Intrusion' ? 'Z' : ''}`,
        title: a.title,
        titleAr: a.titleAr,
        category: a.category,
        severity: a.severity,
        confidence: a.confidence,
        location: a.location.en,
        locationAr: a.location.ar,
        timeAgo: 'Just now',
        timeAgoAr: 'الآن',
        timestamp: ts,
        snapshotUrl: snapshot,
        status: 'active',
      };
      setAlerts((prev) => [newAlert, ...prev]);
      if (settings.autoSnapshot) {
        setSnapshots((prev) => [
          {
            id: `SNP-${Date.now().toString().slice(-5)}${a.category === 'Zone Intrusion' ? 'Z' : ''}`,
            capturedAt: ts,
            camera: `AI · ${a.location.en}`,
            detectionsSummary: `${a.title} (${a.confidence}%)`,
            imageUrl: snapshot,
          },
          ...prev,
        ]);
      }
      if (settings.soundAlerts && a.severity === 'critical') playCriticalAlertChime();
      showToast(
        lang === 'ar'
          ? `الذكاء الاصطناعي رصد: ${a.titleAr} (${a.confidence}%)`
          : `AI detected: ${a.title} (${a.confidence}%)`
      );
    };

    for (const box of liveAi.boxes) {
      const mapping = box.modelClass ? ALERT_CLASSES[box.modelClass] : undefined;
      if (!mapping) continue;
      const rule = rules.find((r) => r.key === mapping.ruleKey);
      if (!rule || !rule.enabled || box.confidence < rule.confidenceThreshold) continue;
      raise({
        title: box.label,
        titleAr: box.labelAr,
        category: mapping.category,
        severity: rule.severity,
        confidence: box.confidence,
        location: where,
      });
    }

    // A detected worker standing inside an active restricted zone (CCTV feed only).
    const zoneRule = rules.find((r) => r.key === 'zone');
    if (zoneRule?.enabled && zonesApply(sourceMode, uploadedVideoUrl)) {
      const hit = findZoneIntrusions(liveAi.boxes, zones, zoneRule.confidenceThreshold)[0];
      if (hit) {
        raise({
          title: 'Zone Intrusion',
          titleAr: 'اختراق منطقة محظورة',
          category: 'Zone Intrusion',
          severity: zoneRule.severity,
          confidence: hit.box.confidence,
          location: { en: hit.zone.name, ar: hit.zone.nameAr },
        });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveAi.boxes]);

  const handleResetWorkspace = () => {
    setAlerts(INITIAL_ALERTS);
    setIncidents(INITIAL_INCIDENTS);
    setRules(INITIAL_RULES);
    setZones(INITIAL_ZONES);
    setClips(INITIAL_CLIPS);
    setSnapshots(INITIAL_SNAPSHOTS);
    setChatMessages(INITIAL_CONFERENCE_CHAT);
    setSettings(INITIAL_SETTINGS);
    showToast(lang === 'ar' ? 'تمت استعادة البيانات الافتراضية' : 'Workspace data reset to defaults');
  };

  if (!user) {
    return (
      <Routes>
        <Route
          path="/login"
          element={
            <LoginView
              lang={lang}
              onChangeLang={setLang}
              onLogin={handleLogin}
            />
          }
        />
        <Route
          path="*"
          element={
            <Navigate
              to="/login"
              replace
              state={{ from: location.pathname }}
            />
          }
        />
      </Routes>
    );
  }

  const activeAlertCount = alerts.filter((a) => a.status === 'active').length;

  return (
    <>
      <AppShell
        lang={lang}
        onChangeLang={setLang}
        theme={theme}
        onToggleTheme={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
        user={user}
        onSignOut={handleSignOut}
        activeAlertCount={activeAlertCount}
        alerts={alerts}
        onAcknowledgeAlert={handleAcknowledgeAlert}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        sourceMode={sourceMode}
      >
        <ErrorBoundary fallbackTitle="Workspace view encountered an error">
          <Routes>
            <Route path="/" element={<Navigate to="/dashboard" replace />} />
            <Route path="/login" element={<Navigate to="/dashboard" replace />} />
            <Route
              path="/dashboard"
              element={
                <DashboardView
                  lang={lang}
                  sourceMode={sourceMode}
                  onChangeSource={setSourceMode}
                  uploadedVideoUrl={uploadedVideoUrl}
                  onUploadVideo={handleUploadVideo}
                  zones={zones}
                  detections={liveDetections}
                  alerts={alerts}
                  incidents={incidents}
                  rules={rules}
                  settings={settings}
                  onAcknowledgeAlert={handleAcknowledgeAlert}
                  onStartConference={() => navigate('/conference')}
                  onSimulateViolation={handleSimulateViolation}
                  searchQuery={searchQuery}
                />
              }
            />
            <Route
              path="/live-view"
              element={
                <LiveView
                  lang={lang}
                  sourceMode={sourceMode}
                  onChangeSource={setSourceMode}
                  uploadedVideoUrl={uploadedVideoUrl}
                  onUploadVideo={handleUploadVideo}
                  zones={zones}
                  detections={liveDetections}
                  rules={rules}
                  alerts={alerts}
                  settings={settings}
                  onStartConference={() => navigate('/conference')}
                  onViewAllAlerts={() => navigate('/alerts')}
                  onCaptureSnapshot={handleCaptureSnapshot}
                  onSaveRecordedClip={handleSaveRecordedClip}
                />
              }
            />
            <Route
              path="/alerts"
              element={
                <AlertsView
                  lang={lang}
                  alerts={alerts}
                  onAcknowledge={handleAcknowledgeAlert}
                  onResolve={handleResolveAlert}
                  onEscalateToIncident={handleEscalateToIncident}
                  onStartConference={() => navigate('/conference')}
                  searchQuery={searchQuery}
                />
              }
            />
            <Route
              path="/incidents"
              element={
                <IncidentsView
                  lang={lang}
                  incidents={incidents}
                  onUpdateStatus={(id: string, status: IncidentStatus) =>
                    setIncidents((prev) =>
                      prev.map((inc) => (inc.id === id ? { ...inc, status } : inc))
                    )
                  }
                  onUpdateNotes={(id: string, notes: string) =>
                    setIncidents((prev) =>
                      prev.map((inc) => (inc.id === id ? { ...inc, notes } : inc))
                    )
                  }
                  onDeleteIncident={(id: string) => {
                    setIncidents((prev) => prev.filter((inc) => inc.id !== id));
                    showToast(lang === 'ar' ? `تم حذف ${id}` : `Deleted ${id}`);
                  }}
                  onCreateIncident={(payload) => {
                    setIncidents((prev) => [
                      {
                        ...payload,
                        id: nextIncidentId(prev),
                        reportedAt: '2026-11-25 11:44',
                      },
                      ...prev,
                    ]);
                    showToast('New incident logged');
                  }}
                  searchQuery={searchQuery}
                />
              }
            />
            <Route
              path="/video-analysis"
              element={
                <VideoAnalysisView
                  lang={lang}
                  clips={clips}
                  snapshots={snapshots}
                  onUploadClip={handleUploadVideo}
                />
              }
            />
            <Route
              path="/conference"
              element={
                <ConferenceView
                  lang={lang}
                  user={user}
                  sourceMode={sourceMode}
                  uploadedVideoUrl={uploadedVideoUrl}
                  zones={zones}
                  detections={liveDetections}
                  messages={chatMessages}
                  onSendMessage={(text) => {
                    const now = new Date();
                    const pad = (n: number) => String(n).padStart(2, '0');
                    setChatMessages((prev) => [
                      ...prev,
                      {
                        id: `MSG-${Date.now()}`,
                        sender: user.name,
                        role: user.role,
                        time: `${pad(now.getHours())}:${pad(now.getMinutes())}`,
                        text,
                      },
                    ]);
                  }}
                  onLeaveConference={() => navigate('/dashboard')}
                />
              }
            />
            <Route
              path="/zones-rules"
              element={
                <ZonesRulesView
                  lang={lang}
                  zones={zones}
                  rules={rules}
                  onUpdateZonePoints={(zoneId, points) =>
                    setZones((prev) =>
                      prev.map((z) => (z.id === zoneId ? { ...z, points } : z))
                    )
                  }
                  onToggleZoneActive={(zoneId) =>
                    setZones((prev) =>
                      prev.map((z) => (z.id === zoneId ? { ...z, active: !z.active } : z))
                    )
                  }
                  onResetZones={() => setZones(INITIAL_ZONES)}
                  onToggleRule={(ruleId) =>
                    setRules((prev) =>
                      prev.map((r) => (r.id === ruleId ? { ...r, enabled: !r.enabled } : r))
                    )
                  }
                  onUpdateRuleThreshold={(ruleId, confidenceThreshold) =>
                    setRules((prev) =>
                      prev.map((r) => (r.id === ruleId ? { ...r, confidenceThreshold } : r))
                    )
                  }
                  onUpdateRuleSeverity={(ruleId, severity: Severity) =>
                    setRules((prev) =>
                      prev.map((r) => (r.id === ruleId ? { ...r, severity } : r))
                    )
                  }
                />
              }
            />
            <Route path="/analytics" element={<AnalyticsView lang={lang} />} />
            <Route
              path="/settings"
              element={
                <SettingsView
                  lang={lang}
                  onChangeLang={setLang}
                  theme={theme}
                  onToggleTheme={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
                  user={user}
                  onSignOut={handleSignOut}
                  onProfileChanged={(fresh) => {
                    applyProfile(fresh);
                    showToast(lang === 'ar' ? 'تم حفظ الحساب' : 'Account saved');
                  }}
                  settings={settings}
                  onSaveSettings={(next) => {
                    setSettings(next);
                    showToast(lang === 'ar' ? 'تم حفظ الإعدادات' : 'Settings saved');
                  }}
                  onResetWorkspace={handleResetWorkspace}
                />
              }
            />
            <Route
              path="/users"
              element={
                user.role === 'Admin' ? (
                  <UsersView
                    lang={lang}
                    currentEmail={user.email}
                    onToast={showToast}
                    onSelfChanged={refreshProfile}
                  />
                ) : (
                  <Navigate to="/dashboard" replace />
                )
              }
            />
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        </ErrorBoundary>
      </AppShell>

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 end-5 z-50 px-4 py-2.5 rounded bg-navy text-on-navy text-[13px] font-medium shadow-lg border border-on-navy/20"
        >
          {toast}
        </div>
      )}
    </>
  );
}
