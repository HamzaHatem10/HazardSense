import {
  AlertItem,
  ChatMessage,
  DetectionBox,
  IncidentItem,
  PortalSettings,
  SafetyRule,
  SafetyZone,
  SnapshotItem,
  UserProfile,
  VideoClip,
} from '../types';

export const ASSETS = {
  avatarSupervisor: '/src/assets/images/avatar_supervisor_1795635718454.jpg',
  liveWarehouseFeed: '/src/assets/images/live_warehouse_feed_1795635718681.jpg',
  snapshotNoHelmet: '/src/assets/images/snapshot_no_helmet_1795635719400.jpg',
  snapshotZoneIntrusion: '/src/assets/images/snapshot_zone_intrusion_1795635719220.jpg',
  snapshotNoVest: '/src/assets/images/snapshot_no_vest_1795635720841.jpg',
};

export const DEMO_USERS: Record<'manager' | 'admin' | 'supervisor', UserProfile> = {
  manager: {
    name: 'Tariq Al-Mansoor',
    nameAr: 'طارق المنصور',
    email: 'manager@hazardsense.io',
    role: 'Safety Manager',
    roleAr: 'مدير السلامة',
    avatarUrl: ASSETS.avatarSupervisor,
  },
  admin: {
    name: 'Nadia Al-Harbi',
    nameAr: 'نادية الحربي',
    email: 'admin@hazardsense.io',
    role: 'Admin',
    roleAr: 'مدير النظام',
    avatarUrl: ASSETS.avatarSupervisor,
  },
  supervisor: {
    name: 'Omar Al-Zahrani',
    nameAr: 'عمر الزهراني',
    email: 'supervisor@hazardsense.io',
    role: 'Supervisor',
    roleAr: 'مشرف الموقع',
    avatarUrl: ASSETS.avatarSupervisor,
  },
};

export const INITIAL_ALERTS: AlertItem[] = [
  {
    id: 'ALT-1042',
    title: 'No Helmet',
    titleAr: 'بدون خوذة',
    category: 'No Helmet',
    severity: 'critical',
    confidence: 94,
    location: 'Main Warehouse Bay',
    locationAr: 'ساحة المستودع الرئيسية',
    timeAgo: '1m ago',
    timeAgoAr: 'منذ دقيقة',
    timestamp: '2026-11-25 11:39:48',
    snapshotUrl: ASSETS.snapshotNoHelmet,
    status: 'active',
  },
  {
    id: 'ALT-1041',
    title: 'Zone Intrusion',
    titleAr: 'اختراق منطقة محظورة',
    category: 'Zone Intrusion',
    severity: 'critical',
    confidence: 91,
    location: 'Restricted Zone A',
    locationAr: 'المنطقة المحظورة أ',
    timeAgo: '4m ago',
    timeAgoAr: 'منذ 4 دقائق',
    timestamp: '2026-11-25 11:36:14',
    snapshotUrl: ASSETS.snapshotZoneIntrusion,
    status: 'active',
  },
  {
    id: 'ALT-1040',
    title: 'No Vest',
    titleAr: 'بدون سترة سلامة',
    category: 'No Vest',
    severity: 'high',
    confidence: 89,
    location: 'Loading Dock',
    locationAr: 'رصيف التحميل',
    timeAgo: '11m ago',
    timeAgoAr: 'منذ 11 دقيقة',
    timestamp: '2026-11-25 11:29:03',
    snapshotUrl: ASSETS.snapshotNoVest,
    status: 'active',
  },
  {
    id: 'ALT-1039',
    title: 'No Vest',
    titleAr: 'بدون سترة سلامة',
    category: 'No Vest',
    severity: 'medium',
    confidence: 84,
    location: 'Main Warehouse Bay',
    locationAr: 'ساحة المستودع الرئيسية',
    timeAgo: '28m ago',
    timeAgoAr: 'منذ 28 دقيقة',
    timestamp: '2026-11-25 11:12:41',
    snapshotUrl: ASSETS.snapshotNoVest,
    status: 'acknowledged',
  },
  {
    id: 'ALT-1038',
    title: 'Zone Boundary Warning',
    titleAr: 'تحذير حدود المنطقة',
    category: 'Zone Boundary Warning',
    severity: 'low',
    confidence: 79,
    location: 'Restricted Zone A',
    locationAr: 'المنطقة المحظورة أ',
    timeAgo: '45m ago',
    timeAgoAr: 'منذ 45 دقيقة',
    timestamp: '2026-11-25 10:55:19',
    snapshotUrl: ASSETS.snapshotZoneIntrusion,
    status: 'acknowledged',
  },
];

export const INITIAL_INCIDENTS: IncidentItem[] = [
  {
    id: 'INC-2026-089',
    alertId: 'ALT-1042',
    title: 'Unprotected entry without safety helmet in Bay 1',
    titleAr: 'دخول بدون خوذة سلامة في الساحة 1',
    category: 'PPE Violation · No Helmet',
    severity: 'critical',
    location: 'Main Warehouse Bay',
    locationAr: 'ساحة المستودع الرئيسية',
    reportedAt: '2026-11-25 11:39',
    assignee: 'Tariq Al-Mansoor',
    status: 'open',
    notes: 'Automated YOLOv8 detection triggered snapshot capture. Floor lead notified.',
    snapshotUrl: ASSETS.snapshotNoHelmet,
  },
  {
    id: 'INC-2026-088',
    alertId: 'ALT-1041',
    title: 'Forklift lane pedestrian breach in Restricted Zone A',
    titleAr: 'دخول مشاة إلى مسار الرافعة في المنطقة المحظورة أ',
    category: 'Zone Intrusion',
    severity: 'critical',
    location: 'Restricted Zone A',
    locationAr: 'المنطقة المحظورة أ',
    reportedAt: '2026-11-25 11:36',
    assignee: 'Omar Al-Zahrani',
    status: 'investigating',
    notes: 'Supervisor dispatched to verify perimeter barrier tape and operator briefing.',
    snapshotUrl: ASSETS.snapshotZoneIntrusion,
  },
  {
    id: 'INC-2026-087',
    alertId: 'ALT-1039',
    title: 'Loading dock contractor missing reflective vest',
    titleAr: 'عامل رصيف التحميل بدون سترة عاكسة',
    category: 'PPE Violation · No Vest',
    severity: 'high',
    location: 'Loading Dock',
    locationAr: 'رصيف التحميل',
    reportedAt: '2026-11-25 11:12',
    assignee: 'Omar Al-Zahrani',
    status: 'resolved',
    notes: 'High-visibility vest issued at dock gatehouse and compliance verified.',
    snapshotUrl: ASSETS.snapshotNoVest,
  },
];

export const INITIAL_RULES: SafetyRule[] = [
  {
    id: 'RULE-01',
    name: 'Safety Helmet',
    nameAr: 'خوذة السلامة',
    key: 'helmet',
    enabled: true,
    // Model-backed rules use realistic YOLO scores (see DEFAULT_VIEW_THRESHOLD in ai/safetyModel.ts).
    confidenceThreshold: 30,
    severity: 'critical',
    liveStatus: 'violation',
  },
  {
    id: 'RULE-02',
    name: 'Safety Vest',
    nameAr: 'سترة السلامة',
    key: 'vest',
    enabled: true,
    confidenceThreshold: 30,
    severity: 'high',
    liveStatus: 'ok',
  },
  {
    id: 'RULE-03',
    name: 'Restricted Zone A',
    nameAr: 'المنطقة المحظورة أ',
    key: 'zone',
    enabled: true,
    // Confidence of the worker detection standing in the zone (see ai/zoneCheck.ts).
    confidenceThreshold: 25,
    severity: 'critical',
    liveStatus: 'ok',
  },
  {
    id: 'RULE-04',
    name: 'Fall Detection',
    nameAr: 'كشف السقوط',
    key: 'fall',
    enabled: true,
    confidenceThreshold: 50,
    severity: 'critical',
    liveStatus: 'ok',
  },
  {
    id: 'RULE-05',
    name: 'Fire & Smoke',
    nameAr: 'الحريق والدخان',
    key: 'fire',
    enabled: true,
    confidenceThreshold: 85,
    severity: 'critical',
    liveStatus: 'ok',
  },
];

export const INITIAL_ZONES: SafetyZone[] = [
  {
    id: 'ZONE-A',
    name: 'Restricted Zone A',
    nameAr: 'المنطقة المحظورة أ',
    active: true,
    color: '#DC2626',
    points: [
      { x: 472, y: 386 },
      { x: 728, y: 290 },
      { x: 924, y: 320 },
      { x: 754, y: 486 },
    ],
  },
];

export const LIVE_DETECTIONS: DetectionBox[] = [
  {
    id: 'DET-1',
    label: 'Compliant',
    labelAr: 'ملتزم',
    confidence: 97,
    status: 'compliant',
    topPct: 40,
    startPct: 22.5,
    widthPct: 12,
    heightPct: 47,
  },
  {
    id: 'DET-2',
    label: 'No Helmet',
    labelAr: 'بدون خوذة',
    confidence: 94,
    status: 'violation',
    topPct: 45,
    startPct: 64.5,
    widthPct: 10.5,
    heightPct: 34,
  },
];

export const INITIAL_CLIPS: VideoClip[] = [
  {
    id: 'CLIP-01',
    name: 'CAM01_MainBay_ShiftA_1130.mp4',
    duration: '02:15',
    recordedAt: '2026-11-25 11:30',
    sourceType: 'recorded',
    previewImage: ASSETS.liveWarehouseFeed,
    findings: [
      {
        id: 'F-1',
        timestampSec: 18,
        timeLabel: '00:18',
        label: 'No Helmet · Worker #2',
        severity: 'critical',
        confidence: 94,
      },
      {
        id: 'F-2',
        timestampSec: 54,
        timeLabel: '00:54',
        label: 'Zone Intrusion · Restricted Zone A',
        severity: 'critical',
        confidence: 91,
      },
      {
        id: 'F-3',
        timestampSec: 102,
        timeLabel: '01:42',
        label: 'No Vest · Loading Dock Entry',
        severity: 'high',
        confidence: 89,
      },
    ],
  },
  {
    id: 'CLIP-02',
    name: 'CAM01_Morning_Inspection.mp4',
    duration: '01:40',
    recordedAt: '2026-11-25 08:45',
    sourceType: 'recorded',
    previewImage: ASSETS.snapshotZoneIntrusion,
    findings: [
      {
        id: 'F-4',
        timestampSec: 32,
        timeLabel: '00:32',
        label: 'Zone Boundary Warning',
        severity: 'low',
        confidence: 79,
      },
    ],
  },
];

export const INITIAL_SNAPSHOTS: SnapshotItem[] = [
  {
    id: 'SNP-01',
    capturedAt: '2026-11-25 11:39:48',
    camera: 'CAM-01 · Main Warehouse Bay',
    detectionsSummary: '2 Workers · 1 Compliant (97%) · 1 No Helmet (94%)',
    imageUrl: ASSETS.liveWarehouseFeed,
  },
];

export const INITIAL_CONFERENCE_CHAT: ChatMessage[] = [
  {
    id: 'MSG-1',
    sender: 'Tariq Al-Mansoor',
    role: 'Safety Manager',
    time: '11:40',
    text: 'Sharing CAM-01 Main Warehouse Bay feed. Worker in aisle B4 is missing a hard hat.',
  },
  {
    id: 'MSG-2',
    sender: 'Omar Al-Zahrani',
    role: 'Supervisor',
    time: '11:41',
    text: 'Copy that, walking over to Zone A perimeter now with spare PPE.',
  },
];

export const COMPLIANCE_WEEKLY_DATA = [
  { day: 'Mon', compliance: 87.2, violations: 19, helmets: 9, vests: 6, zones: 4 },
  { day: 'Tue', compliance: 89.4, violations: 16, helmets: 7, vests: 5, zones: 4 },
  { day: 'Wed', compliance: 88.9, violations: 18, helmets: 8, vests: 6, zones: 4 },
  { day: 'Thu', compliance: 90.5, violations: 15, helmets: 6, vests: 5, zones: 4 },
  { day: 'Fri', compliance: 91.8, violations: 12, helmets: 5, vests: 4, zones: 3 },
  { day: 'Sat', compliance: 92.1, violations: 11, helmets: 5, vests: 4, zones: 2 },
  { day: 'Sun', compliance: 91.4, violations: 14, helmets: 7, vests: 4, zones: 3 },
];

export const COMPLIANCE_30D_DATA = [
  { day: 'W1', compliance: 84.5, violations: 92, helmets: 44, vests: 28, zones: 20 },
  { day: 'W2', compliance: 86.8, violations: 81, helmets: 38, vests: 25, zones: 18 },
  { day: 'W3', compliance: 89.1, violations: 69, helmets: 31, vests: 23, zones: 15 },
  { day: 'W4', compliance: 91.4, violations: 58, helmets: 27, vests: 19, zones: 12 },
];

export const INITIAL_SETTINGS: PortalSettings = {
  rtspUrl: 'rtsp://10.14.2.101:554/cam01/main_bay',
  fps: '25',
  soundAlerts: true,
  autoSnapshot: true,
};

