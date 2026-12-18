import { ReactNode, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  FileWarning,
  Film,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Search,
  Settings,
  Shapes,
  Sun,
  Users as UsersIcon,
  Video,
  VideoIcon,
  X,
} from 'lucide-react';
import { AlertItem, Language, NavRoute, ThemeMode, UserProfile, VideoSourceMode } from '../types';
import { useT } from '../i18n';
import { BrandLogo } from './BrandLogo';
import { ResilientImage } from './ResilientImage';

interface AppShellProps {
  lang: Language;
  onChangeLang: (lang: Language) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  user: UserProfile;
  onSignOut: () => void;
  activeAlertCount: number;
  alerts: AlertItem[];
  onAcknowledgeAlert: (id: string) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  sourceMode: VideoSourceMode;
  children: ReactNode;
}

export function AppShell({
  lang,
  onChangeLang,
  theme,
  onToggleTheme,
  user,
  onSignOut,
  activeAlertCount,
  alerts,
  onAcknowledgeAlert,
  searchQuery,
  onSearchChange,
  sourceMode,
  children,
}: AppShellProps) {
  const t = useT(lang);
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const navItems: { id: NavRoute; path: string; label: string; icon: typeof LayoutDashboard; badge?: number }[] = [
    { id: 'dashboard', path: '/dashboard', label: t.navDashboard, icon: LayoutDashboard },
    { id: 'live-view', path: '/live-view', label: t.navLiveView, icon: VideoIcon },
    { id: 'alerts', path: '/alerts', label: t.navAlerts, icon: Bell, badge: activeAlertCount },
    { id: 'incidents', path: '/incidents', label: t.navIncidents, icon: FileWarning },
    { id: 'video-analysis', path: '/video-analysis', label: t.navVideoAnalysis, icon: Film },
    { id: 'conference', path: '/conference', label: t.navConference, icon: Video },
    { id: 'zones-rules', path: '/zones-rules', label: t.navZonesRules, icon: Shapes },
    { id: 'analytics', path: '/analytics', label: t.navAnalytics, icon: BarChart3 },
    { id: 'settings', path: '/settings', label: t.navSettings, icon: Settings },
    // Admins only: manage the accounts in the users database.
    ...(user.role === 'Admin'
      ? [{ id: 'users' as NavRoute, path: '/users', label: lang === 'ar' ? 'المستخدمون' : 'Users', icon: UsersIcon }]
      : []),
  ];

  const activeAlerts = alerts.filter((a) => a.status === 'active');

  const sidebarContent = (
    <div className="flex flex-col justify-between h-full">
      <div className="flex flex-col">
        {/* Brand Header */}
        <div className="px-4 py-3.5 flex items-center justify-between gap-2 border-b border-on-navy/15">
          <Link
            to="/dashboard"
            onClick={() => setMobileMenuOpen(false)}
            aria-label={t.brandName}
            className="flex-1 flex items-center justify-center py-1 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-safety-orange"
          >
            <BrandLogo onDark className="h-14 w-auto" />
          </Link>

          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close navigation"
            className="lg:hidden w-8 h-8 rounded inline-flex items-center justify-center text-on-navy/80 hover:bg-on-navy/10 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Primary Navigation */}
        <nav aria-label="Main navigation" className="p-3 flex flex-col gap-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.id}
                to={item.path}
                onClick={() => setMobileMenuOpen(false)}
                className={({ isActive }) =>
                  `w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded font-label text-[14px] font-semibold transition-colors duration-100 whitespace-nowrap ${
                    isActive
                      ? 'bg-on-navy/15 text-on-navy'
                      : 'text-on-navy/80 hover:bg-on-navy/10 hover:text-on-navy'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <span className="flex items-center gap-3 min-w-0">
                      <Icon
                        className={`w-[19px] h-[19px] shrink-0 ${
                          isActive ? 'text-safety-orange' : ''
                        }`}
                        aria-hidden="true"
                      />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {typeof item.badge === 'number' && item.badge > 0 && (
                      <span
                        role="status"
                        className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-severity-critical text-on-severity-critical font-mono text-[12px] font-medium tabular-nums shrink-0"
                      >
                        {item.badge}
                      </span>
                    )}
                  </>
                )}
              </NavLink>
            );
          })}
        </nav>
      </div>

      {/* Single Camera Indicator Footer */}
      <div className="p-4 m-3 rounded bg-on-navy/10 border border-on-navy/15 flex flex-col gap-1.5">
        <div className="flex items-center justify-between">
          <span className="font-label text-[12px] font-medium text-on-navy/70">{t.activeFeed}</span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className={`w-2 h-2 rounded-full ${
                sourceMode === 'upload' ? 'bg-safety-orange' : 'bg-compliant'
              }`}
            />
            <span className="font-label text-[12px] font-medium text-on-navy">
              {sourceMode === 'live'
                ? t.online
                : sourceMode === 'webcam'
                  ? t.webcamLive
                  : t.recordedClip}
            </span>
          </span>
        </div>
        <span className="font-label text-[12px] font-semibold text-on-navy">{t.camMainBay}</span>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface">
      {/* Desktop Persistent Left Sidebar (240px) */}
      <aside className="hidden lg:flex w-60 shrink-0 bg-navy text-on-navy min-h-screen flex-col border-e border-navy sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-64 max-w-[80vw] bg-navy text-on-navy h-full shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Sticky Top Bar */}
        <header className="sticky top-0 z-20 h-16 bg-light-surface-container-lowest dark:bg-dark-surface-container-low border-b border-light-outline-variant dark:border-dark-outline-variant px-4 lg:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>

            {/* Search */}
            <div className="relative flex items-center w-full max-w-sm">
              <Search
                className="w-[18px] h-[18px] text-light-outline dark:text-dark-outline absolute start-3 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder={t.searchPlaceholder}
                aria-label={t.searchPlaceholder}
                className="w-full rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface ps-10 pe-3.5 py-2 font-body text-[14px] text-light-on-surface dark:text-dark-on-surface placeholder:text-light-outline focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none transition-colors duration-100"
              />
            </div>
          </div>

          {/* Right Controls: Language Toggle, Conference, Bell, Avatar */}
          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            {/* Language Toggle */}
            <div
              role="group"
              aria-label="Language switcher"
              className="inline-flex items-center p-0.5 rounded bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant"
            >
              <button
                type="button"
                onClick={() => onChangeLang('en')}
                className={`px-2.5 py-1 rounded-sm font-label text-[12px] font-medium transition-colors whitespace-nowrap ${
                  lang === 'en'
                    ? 'bg-light-primary text-light-on-primary'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => onChangeLang('ar')}
                className={`px-2.5 py-1 rounded-sm font-label text-[12px] font-medium transition-colors whitespace-nowrap ${
                  lang === 'ar'
                    ? 'bg-light-primary text-light-on-primary'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                }`}
              >
                AR
              </button>
            </div>

            {/* Conference Button */}
            <button
              type="button"
              onClick={() => navigate('/conference')}
              className="inline-flex items-center justify-center gap-2 px-3 sm:px-4 py-2 rounded bg-light-primary text-light-on-primary font-label text-[12px] font-semibold hover:bg-navy/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-colors duration-100 whitespace-nowrap"
            >
              <Video className="w-[17px] h-[17px] shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">{t.startConference}</span>
            </button>

            {/* Notification Bell */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((prev) => !prev);
                  setProfileOpen(false);
                }}
                aria-label={`Notifications (${activeAlertCount} unread)`}
                className="relative inline-flex items-center justify-center w-9 h-9 rounded border border-light-outline-variant dark:border-dark-outline-variant text-light-outline dark:text-dark-outline hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors duration-100"
              >
                <Bell className="w-[18px] h-[18px]" />
                {activeAlertCount > 0 && (
                  <span className="w-2 h-2 rounded-full bg-severity-critical absolute top-1.5 end-1.5" />
                )}
              </button>

              {notifOpen && (
                <div className="absolute end-0 mt-2 w-80 rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant shadow-lg z-30 p-3 flex flex-col gap-2">
                  <div className="flex items-center justify-between pb-2 border-b border-light-outline-variant dark:border-dark-outline-variant">
                    <span className="font-title text-[14px] font-semibold">
                      {t.alertFeed} ({activeAlertCount})
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setNotifOpen(false);
                        navigate('/alerts');
                      }}
                      className="text-[12px] font-semibold text-light-primary dark:text-dark-primary hover:underline"
                    >
                      {t.viewAll}
                    </button>
                  </div>
                  {activeAlerts.length === 0 ? (
                    <p className="py-4 text-center text-[13px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {lang === 'ar' ? 'لا توجد تنبيهات نشطة' : 'All active alerts acknowledged'}
                    </p>
                  ) : (
                    activeAlerts.slice(0, 3).map((alert) => (
                      <div
                        key={alert.id}
                        className="p-2 rounded bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="text-[13px] font-semibold truncate">
                            {lang === 'ar' ? alert.titleAr : alert.title}
                          </div>
                          <div className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                            {alert.confidence}% · {lang === 'ar' ? alert.timeAgoAr : alert.timeAgo}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onAcknowledgeAlert(alert.id)}
                          className="px-2 py-1 rounded bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-[11px] font-semibold hover:bg-light-surface-container whitespace-nowrap"
                        >
                          {t.acknowledge}
                        </button>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>

            {/* User Avatar */}
            <div className="relative flex items-center gap-2.5 ps-2 border-s border-light-outline-variant dark:border-dark-outline-variant">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen((prev) => !prev);
                  setNotifOpen(false);
                }}
                className="flex items-center gap-2.5 text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary rounded"
              >
                <ResilientImage
                  src={user.avatarUrl}
                  alt={user.name}
                  className="w-9 h-9 rounded-full object-cover border border-light-outline-variant dark:border-dark-outline-variant shrink-0"
                />
                <div className="hidden xl:flex flex-col">
                  <span className="font-label text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface leading-tight whitespace-nowrap">
                    {lang === 'ar' ? user.nameAr : user.name}
                  </span>
                  <span className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant leading-tight whitespace-nowrap">
                    {lang === 'ar' ? user.roleAr : user.role}
                  </span>
                </div>
              </button>

              {profileOpen && (
                <div className="absolute end-0 top-12 w-56 rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant shadow-lg z-30 p-2 flex flex-col gap-1">
                  <div className="px-2.5 py-2 border-b border-light-outline-variant dark:border-dark-outline-variant">
                    <div className="text-[13px] font-semibold truncate">
                      {lang === 'ar' ? user.nameAr : user.name}
                    </div>
                    <div className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                      {user.email}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onToggleTheme();
                      setProfileOpen(false);
                    }}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded text-[13px] font-medium hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container transition-colors"
                  >
                    {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
                    <span>
                      {theme === 'light'
                        ? lang === 'ar'
                          ? 'الوضع الداكن'
                          : 'Dark theme'
                        : lang === 'ar'
                          ? 'الوضع الفاتح'
                          : 'Light theme'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      navigate('/settings');
                    }}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded text-[13px] font-medium hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container transition-colors"
                  >
                    <Settings className="w-4 h-4" />
                    <span>{t.navSettings}</span>
                  </button>
                  <button
                    type="button"
                    onClick={onSignOut}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded text-[13px] font-medium text-severity-critical hover:bg-severity-critical-container/40 transition-colors"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>{t.signOut}</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Workspace Main Content */}
        <main className="flex-1 p-4 lg:p-6">{children}</main>
      </div>
    </div>
  );
}
