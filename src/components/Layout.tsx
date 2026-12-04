import React, { useState } from 'react';
import {
  LayoutDashboard,
  FileCheck2,
  BookOpenCheck,
  BarChart3,
  Trophy,
  History,
  Bookmark,
  Settings,
  Menu,
  X,
  LogOut,
  LogIn,
  Moon,
  Sun,
  Home,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';

export type NavSection =
  | 'home'
  | 'dashboard'
  | 'mock-tests'
  | 'pyq'
  | 'analytics'
  | 'leaderboard'
  | 'attempts'
  | 'bookmarks'
  | 'profile';

interface LayoutProps {
  activeNav: NavSection;
  subTitle?: string;
  onNavigate: (nav: NavSection) => void;
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'mock-tests', label: 'Mock Tests', icon: FileCheck2 },
  { id: 'pyq', label: 'Previous Year Questions', icon: BookOpenCheck },
  { id: 'analytics', label: 'Performance Analytics', icon: BarChart3 },
  { id: 'leaderboard', label: 'Leaderboard', icon: Trophy },
  { id: 'attempts', label: 'My Attempts', icon: History },
  { id: 'bookmarks', label: 'Bookmarks', icon: Bookmark },
  { id: 'profile', label: 'Profile & Settings', icon: Settings },
];

const SECTION_TITLES: Record<NavSection, string> = {
  home: 'Home',
  dashboard: 'Dashboard',
  'mock-tests': 'Mock Tests',
  pyq: 'Previous Year Questions',
  analytics: 'Performance Analytics',
  leaderboard: 'All-India Leaderboard',
  attempts: 'My Attempts',
  bookmarks: 'Saved Bookmarks',
  profile: 'Profile & Settings',
};

export function Layout({ activeNav, subTitle, onNavigate, children }: LayoutProps) {
  const { user, openAuthModal, logout } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleSelectNav = (id: NavSection) => {
    onNavigate(id);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen bg-white text-[#111111] dark:bg-[#0C0C0E] dark:text-[#F5F5F5]">
      {/* Desktop Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-[#E5E5E5] bg-white dark:border-[#27272D] dark:bg-[#111114] lg:flex">
        <div className="flex h-16 items-center border-b border-[#E5E5E5] px-6 dark:border-[#27272D]">
          <button
            type="button"
            onClick={() => handleSelectNav('home')}
            className="flex items-center gap-2.5 text-left"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#111111] font-display text-sm font-extrabold text-[#D4AF37] dark:border dark:border-[#D4AF37]/40 dark:bg-[#1C1C22]">
              GA
            </span>
            <span className="font-display text-lg font-extrabold tracking-tight text-[#111111] dark:text-white">
              GateArena
            </span>
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-5" aria-label="Primary navigation">
          <ul className="space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeNav === item.id;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => handleSelectNav(item.id)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`group flex w-full items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium transition-all duration-150 ${
                      isActive
                        ? 'bg-[#111111] text-white dark:bg-[#F5F5F5] dark:text-[#111111]'
                        : 'text-[#525252] hover:bg-[#F5F5F5] hover:text-[#111111] dark:text-[#A3A3A8] dark:hover:bg-[#1C1C22] dark:hover:text-white'
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 shrink-0 transition-transform duration-150 ${
                        isActive
                          ? 'text-[#D4AF37] dark:text-[#8A6D14]'
                          : 'text-[#737373] group-hover:translate-x-0.5 group-hover:text-[#8A6D14] dark:text-[#7A7A82] dark:group-hover:text-[#D4AF37]'
                      }`}
                    />
                    <span
                      className={`truncate transition-transform duration-150 ${
                        isActive ? '' : 'group-hover:translate-x-1'
                      }`}
                    >
                      {item.label}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="border-t border-[#E5E5E5] p-4 dark:border-[#27272D]">
          {user ? (
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => handleSelectNav('profile')}
                className="min-w-0 flex-1 text-left"
              >
                <p className="truncate text-sm font-semibold text-[#111111] dark:text-white">
                  {user.fullName}
                </p>
                <p className="truncate text-xs text-[#737373] dark:text-[#A3A3A8]">
                  @{user.username} · GATE {user.targetYear}
                </p>
              </button>
              <button
                type="button"
                onClick={() => logout()}
                aria-label="Sign out"
                title="Sign out"
                className="rounded-lg p-2 text-[#525252] transition-colors hover:bg-[#F5F5F5] hover:text-[#111111] dark:text-[#A3A3A8] dark:hover:bg-[#1C1C22] dark:hover:text-white"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => openAuthModal('login')}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#111111] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#262626] dark:bg-[#F5F5F5] dark:text-[#111111] dark:hover:bg-white"
            >
              <LogIn className="h-3.5 w-3.5 text-[#D4AF37] dark:text-[#8A6D14]" />
              Sign In / Register
            </button>
          )}
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="fixed inset-0 bg-black/60"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="fixed inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col bg-white shadow-2xl dark:border-r dark:border-[#27272D] dark:bg-[#111114]">
            <div className="flex h-14 items-center justify-between border-b border-[#E5E5E5] px-5 dark:border-[#27272D]">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-md bg-[#111111] font-display text-xs font-extrabold text-[#D4AF37] dark:border dark:border-[#D4AF37]/40 dark:bg-[#1C1C22]">
                  GA
                </span>
                <span className="font-display text-base font-extrabold text-[#111111] dark:text-white">
                  GateArena
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="rounded-lg p-1.5 text-[#525252] hover:bg-[#F5F5F5] dark:text-[#A3A3A8] dark:hover:bg-[#1C1C22]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto px-3 py-4" aria-label="Mobile navigation">
              <ul className="space-y-1">
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeNav === item.id;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => handleSelectNav(item.id)}
                        className={`group flex w-full items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium transition-all duration-150 ${
                          isActive
                            ? 'bg-[#111111] text-white dark:bg-[#F5F5F5] dark:text-[#111111]'
                            : 'text-[#525252] hover:bg-[#F5F5F5] hover:text-[#111111] dark:text-[#A3A3A8] dark:hover:bg-[#1C1C22] dark:hover:text-white'
                        }`}
                      >
                        <Icon
                          className={`h-4 w-4 shrink-0 transition-transform duration-150 ${
                            isActive
                              ? 'text-[#D4AF37] dark:text-[#8A6D14]'
                              : 'text-[#737373] group-hover:translate-x-0.5 group-hover:text-[#8A6D14] dark:text-[#7A7A82] dark:group-hover:text-[#D4AF37]'
                          }`}
                        />
                        <span
                          className={`transition-transform duration-150 ${
                            isActive ? '' : 'group-hover:translate-x-1'
                          }`}
                        >
                          {item.label}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </nav>
            <div className="border-t border-[#E5E5E5] p-4 dark:border-[#27272D]">
              {user ? (
                <button
                  type="button"
                  onClick={() => {
                    logout();
                    setMobileMenuOpen(false);
                  }}
                  className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#E5E5E5] px-4 py-2 text-xs font-semibold text-[#111111] dark:border-[#27272D] dark:text-white"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Sign Out ({user.username})
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    openAuthModal('login');
                  }}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#111111] px-4 py-2.5 text-xs font-semibold text-white dark:bg-[#F5F5F5] dark:text-[#111111]"
                >
                  <LogIn className="h-3.5 w-3.5 text-[#D4AF37] dark:text-[#8A6D14]" />
                  Sign In / Register
                </button>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-4 border-b border-[#E5E5E5] bg-white/95 px-4 backdrop-blur-sm dark:border-[#27272D] dark:bg-[#0C0C0E]/95 sm:px-6 lg:h-16 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-lg p-2 text-[#111111] hover:bg-[#F5F5F5] dark:text-white dark:hover:bg-[#1C1C22] lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex min-w-0 items-center gap-2 text-sm">
              <span className="hidden font-medium text-[#737373] dark:text-[#A3A3A8] sm:inline">
                GateArena
              </span>
              <span className="hidden text-[#D4D4D4] dark:text-[#3F3F46] sm:inline">/</span>
              <button
                type="button"
                onClick={() => onNavigate(activeNav)}
                className={`truncate font-display font-semibold ${
                  subTitle
                    ? 'text-[#737373] hover:text-[#111111] dark:text-[#A3A3A8] dark:hover:text-white'
                    : 'text-[#111111] dark:text-white'
                }`}
              >
                {SECTION_TITLES[activeNav]}
              </button>
              {subTitle && (
                <>
                  <span className="text-[#D4D4D4] dark:text-[#3F3F46]">/</span>
                  <span className="truncate font-display font-semibold text-[#111111] dark:text-white">
                    {subTitle}
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2.5">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E5E5] bg-white px-2.5 py-1.5 text-xs font-medium text-[#111111] transition-colors hover:bg-[#F5F5F5] dark:border-[#27272D] dark:bg-[#141418] dark:text-[#F5F5F5] dark:hover:bg-[#1C1C22]"
            >
              {isDark ? (
                <>
                  <Sun className="h-3.5 w-3.5 text-[#D4AF37]" />
                  <span className="hidden sm:inline">Light</span>
                </>
              ) : (
                <>
                  <Moon className="h-3.5 w-3.5 text-[#525252]" />
                  <span className="hidden sm:inline">Dark</span>
                </>
              )}
            </button>

            {user ? (
              <button
                type="button"
                onClick={() => handleSelectNav('profile')}
                className="flex items-center gap-2.5 rounded-lg border border-[#E5E5E5] bg-white px-3 py-1.5 text-xs font-medium text-[#111111] transition-colors hover:bg-[#F5F5F5] whitespace-nowrap dark:border-[#27272D] dark:bg-[#141418] dark:text-[#F5F5F5] dark:hover:bg-[#1C1C22]"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#111111] text-[11px] font-bold text-[#D4AF37] dark:bg-[#D4AF37] dark:text-[#111111]">
                  {user.fullName.charAt(0).toUpperCase()}
                </span>
                <span className="hidden sm:inline">{user.fullName}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => openAuthModal('login')}
                className="rounded-lg bg-[#111111] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#262626] whitespace-nowrap dark:bg-[#F5F5F5] dark:text-[#111111] dark:hover:bg-white"
              >
                Sign In
              </button>
            )}
          </div>
        </header>

        <main className="mx-auto max-w-[1200px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
