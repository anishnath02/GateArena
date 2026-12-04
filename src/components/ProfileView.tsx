import React, { useEffect, useState } from 'react';
import { CheckCircle2, LogOut, Moon, Save, Sun } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';

export function ProfileView() {
  const { user, openAuthModal, updateProfile, logout } = useAuth();
  const { theme, setTheme } = useTheme();
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [college, setCollege] = useState('');
  const [targetYear, setTargetYear] = useState(2027);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      setFullName(user.fullName);
      setUsername(user.username);
      setCollege(user.college);
      setTargetYear(user.targetYear);
    }
  }, [user]);

  const appearanceCard = (
    <div className="rounded-xl border border-[#E5E5E5] bg-white p-6 dark:border-[#27272D] dark:bg-[#141418]">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <p className="text-xs font-semibold text-[#8A6D14] dark:text-[#E5C158]">Appearance</p>
          <h2 className="mt-0.5 font-display text-base font-bold text-[#111111] dark:text-white">
            Interface Theme
          </h2>
          <p className="mt-1 text-xs text-[#525252] dark:text-[#A3A3A8]">
            Switch between crisp Light mode and low-glare Dark mode for extended GATE practice
            sessions.
          </p>
        </div>

        <div
          className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#F5F5F5] p-1 dark:bg-[#1C1C22]"
          role="group"
          aria-label="Choose interface theme"
        >
          <button
            type="button"
            onClick={() => setTheme('light')}
            aria-pressed={theme === 'light'}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-semibold transition-colors ${
              theme === 'light'
                ? 'bg-white text-[#111111] shadow-xs dark:bg-[#27272F] dark:text-white'
                : 'text-[#525252] hover:text-[#111111] dark:text-[#A3A3A8] dark:hover:text-white'
            }`}
          >
            <Sun className="h-3.5 w-3.5 text-[#8A6D14] dark:text-[#D4AF37]" />
            Light
          </button>
          <button
            type="button"
            onClick={() => setTheme('dark')}
            aria-pressed={theme === 'dark'}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-semibold transition-colors ${
              theme === 'dark'
                ? 'bg-[#111111] text-white shadow-xs dark:bg-[#D4AF37] dark:text-[#111111]'
                : 'text-[#525252] hover:text-[#111111] dark:text-[#A3A3A8] dark:hover:text-white'
            }`}
          >
            <Moon className="h-3.5 w-3.5" />
            Dark
          </button>
        </div>
      </div>
    </div>
  );

  if (!user) {
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        {appearanceCard}
        <div className="rounded-xl border border-[#E5E5E5] bg-white p-10 text-center dark:border-[#27272D] dark:bg-[#141418]">
          <h1 className="font-display text-2xl font-bold text-[#111111] dark:text-white">
            Profile & Settings
          </h1>
          <p className="mx-auto mt-2 max-w-md text-sm text-[#525252] dark:text-[#A3A3A8]">
            Sign in or register a GateArena student account to manage your candidate profile, target
            GATE year, and leaderboard display details.
          </p>
          <div className="mt-5 flex justify-center gap-3">
            <button
              type="button"
              onClick={() => openAuthModal('login')}
              className="rounded-lg bg-[#111111] px-5 py-2.5 text-xs font-semibold text-white dark:bg-[#F5F5F5] dark:text-[#111111]"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => openAuthModal('register')}
              className="rounded-lg border border-[#111111] bg-white px-5 py-2.5 text-xs font-semibold text-[#111111] dark:border-[#3F3F46] dark:bg-[#1C1C22] dark:text-[#F5F5F5]"
            >
              Create Account
            </button>
          </div>
        </div>
      </div>
    );
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSavedMsg(null);
    try {
      await updateProfile({ fullName, username, college, targetYear });
      setSavedMsg('Candidate profile updated successfully.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="border-b border-[#E5E5E5] pb-5 dark:border-[#27272D]">
        <p className="text-xs font-semibold text-[#8A6D14] dark:text-[#E5C158]">Candidate Identity</p>
        <h1 className="mt-1 font-display text-2xl font-bold text-[#111111] dark:text-white">
          Profile & Settings
        </h1>
        <p className="mt-1 text-sm text-[#525252] dark:text-[#A3A3A8]">
          Your name and username appear on downloaded PDF report cards and the All-India
          Leaderboard.
        </p>
      </div>

      {appearanceCard}

      <form
        onSubmit={handleSave}
        className="space-y-5 rounded-xl border border-[#E5E5E5] bg-white p-6 dark:border-[#27272D] dark:bg-[#141418]"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="prof-fullname"
              className="block text-xs font-semibold text-[#525252] dark:text-[#A3A3A8]"
            >
              Full Name
            </label>
            <input
              id="prof-fullname"
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-[#E5E5E5] bg-white px-3.5 py-2 text-sm text-[#111111] dark:border-[#27272D] dark:bg-[#1C1C22] dark:text-white"
            />
          </div>

          <div>
            <label
              htmlFor="prof-username"
              className="block text-xs font-semibold text-[#525252] dark:text-[#A3A3A8]"
            >
              Leaderboard Username
            </label>
            <input
              id="prof-username"
              type="text"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-[#E5E5E5] bg-white px-3.5 py-2 font-mono text-sm text-[#111111] dark:border-[#27272D] dark:bg-[#1C1C22] dark:text-white"
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="prof-college"
              className="block text-xs font-semibold text-[#525252] dark:text-[#A3A3A8]"
            >
              College / University
            </label>
            <input
              id="prof-college"
              type="text"
              value={college}
              onChange={(e) => setCollege(e.target.value)}
              placeholder="e.g. NIT Surathkal"
              className="mt-1.5 w-full rounded-lg border border-[#E5E5E5] bg-white px-3.5 py-2 text-sm text-[#111111] dark:border-[#27272D] dark:bg-[#1C1C22] dark:text-white dark:placeholder:text-[#737373]"
            />
          </div>

          <div>
            <label
              htmlFor="prof-year"
              className="block text-xs font-semibold text-[#525252] dark:text-[#A3A3A8]"
            >
              Target GATE Examination
            </label>
            <select
              id="prof-year"
              value={targetYear}
              onChange={(e) => setTargetYear(Number(e.target.value))}
              className="mt-1.5 w-full rounded-lg border border-[#E5E5E5] bg-white px-3.5 py-2 text-sm text-[#111111] dark:border-[#27272D] dark:bg-[#1C1C22] dark:text-white"
            >
              <option value={2027}>GATE 2027</option>
              <option value={2028}>GATE 2028</option>
              <option value={2029}>GATE 2029</option>
            </select>
          </div>
        </div>

        <div className="rounded-lg border border-[#E5E5E5] bg-[#F5F5F5]/60 px-4 py-3 text-xs text-[#525252] dark:border-[#27272D] dark:bg-[#1C1C22] dark:text-[#A3A3A8]">
          <p>
            <strong className="text-[#111111] dark:text-white">Email:</strong> {user.email}
          </p>
          <p className="mt-1">
            <strong className="text-[#111111] dark:text-white">Authentication Method:</strong>{' '}
            {user.authProvider === 'google' ? 'Google Sign-In' : 'Student Email & Password'}
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300"
          >
            {error}
          </div>
        )}
        {savedMsg && (
          <div className="flex items-center gap-2 rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-xs text-green-800 dark:border-green-900/60 dark:bg-green-950/50 dark:text-green-300">
            <CheckCircle2 className="h-4 w-4" />
            {savedMsg}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E5E5E5] pt-4 dark:border-[#27272D]">
          <button
            type="button"
            onClick={() => logout()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E5E5] px-4 py-2 text-xs font-semibold text-[#DC2626] hover:bg-red-50 dark:border-[#27272D] dark:text-red-400 dark:hover:bg-red-950/40"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-lg bg-[#111111] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#262626] disabled:opacity-50 dark:bg-[#F5F5F5] dark:text-[#111111] dark:hover:bg-white"
          >
            <Save className="h-3.5 w-3.5 text-[#D4AF37] dark:text-[#8A6D14]" />
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </form>
    </div>
  );
}
