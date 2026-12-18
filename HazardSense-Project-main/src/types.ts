export type Language = 'en' | 'ar';
export type ThemeMode = 'light' | 'dark';

export type NavRoute =
  | 'dashboard'
  | 'live-view'
  | 'alerts'
  | 'incidents'
  | 'video-analysis'
  | 'conference'
  | 'zones-rules'
  | 'analytics'
  | 'settings'
  | 'users';

export type Severity = 'critical' | 'high' | 'medium' | 'low';
export type AlertStatus = 'active' | 'acknowledged' | 'resolved';
export type IncidentStatus = 'open' | 'investigating' | 'resolved';
export type VideoSourceMode = 'live' | 'webcam' | 'upload';

export interface UserProfile {
  name: string;
  nameAr: string;
  email: string;
  role: 'Admin' | 'Safety Manager' | 'Supervisor';
  roleAr: string;
  avatarUrl: string;
}

export interface AlertItem {
  id: string;
  title: string;
  titleAr: string;
  category: 'No Helmet' | 'No Vest' | 'Zone Intrusion' | 'Fall' | 'Fire/Smoke' | 'Zone Boundary Warning';
  severity: Severity;
  confidence: number;
  location: string;
  locationAr: string;
  timeAgo: string;
  timeAgoAr: string;
  timestamp: string;
  snapshotUrl: string;
  status: AlertStatus;
}

export interface IncidentItem {
  id: string;
  alertId?: string;
  title: string;
  titleAr: string;
  category: string;
  severity: Severity;
  location: string;
  locationAr: string;
  reportedAt: string;
  assignee: string;
  status: IncidentStatus;
  notes: string;
  snapshotUrl: string;
}

export interface SafetyRule {
  id: string;
  name: string;
  nameAr: string;
  key: 'helmet' | 'vest' | 'zone' | 'fall' | 'fire';
  enabled: boolean;
  confidenceThreshold: number;
  severity: Severity;
  liveStatus: 'ok' | 'violation';
}

export interface ZonePoint {
  x: number;
  y: number;
}

export interface SafetyZone {
  id: string;
  name: string;
  nameAr: string;
  active: boolean;
  points: ZonePoint[];
  color: string;
}

export interface DetectionBox {
  id: string;
  label: string;
  labelAr: string;
  confidence: number;
  status: 'compliant' | 'violation';
  topPct: number;
  startPct: number;
  widthPct: number;
  heightPct: number;
  /** Physical left offset (ignores RTL). Set for real AI detections, which must line up with the video. */
  leftPct?: number;
  /** What the AI model detected: a worker, a piece of PPE, or a violation. */
  kind?: 'person' | 'ppe' | 'violation';
  /** Raw class name from the YOLO model, e.g. "NO-Hardhat". */
  modelClass?: string;
}

export interface AiStatus {
  online: boolean;
  weights?: string;
  device?: string;
  inferenceMs?: number;
}

export interface SnapshotItem {
  id: string;
  capturedAt: string;
  camera: string;
  detectionsSummary: string;
  imageUrl: string;
}

export interface VideoClip {
  id: string;
  name: string;
  duration: string;
  recordedAt: string;
  sourceType: 'recorded' | 'uploaded';
  videoUrl?: string;
  previewImage: string;
  findings: {
    id: string;
    timestampSec: number;
    timeLabel: string;
    label: string;
    severity: Severity;
    confidence: number;
  }[];
}

export interface ChatMessage {
  id: string;
  sender: string;
  role: string;
  time: string;
  text: string;
}

export interface PortalSettings {
  rtspUrl: string;
  fps: '15' | '25' | '30';
  soundAlerts: boolean;
  autoSnapshot: boolean;
}

