import React, { useState } from 'react';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { Layout, type NavSection } from './components/Layout';
import { HomeView } from './components/HomeView';
import { DashboardView } from './components/DashboardView';
import { MockTestsView } from './components/MockTestsView';
import { PyqView } from './components/PyqView';
import { ExamInstructionsView } from './components/ExamInstructionsView';
import { CbtExamView } from './components/CbtExamView';
import { ResultAnalyticsView } from './components/ResultAnalyticsView';
import { AnalyticsView } from './components/AnalyticsView';
import { LeaderboardView } from './components/LeaderboardView';
import { AttemptsView } from './components/AttemptsView';
import { BookmarksView } from './components/BookmarksView';
import { ProfileView } from './components/ProfileView';
import { AuthModal } from './components/AuthModal';
import { apiRequest } from './lib/api';
import type { AttemptDetail, MockDifficulty } from './shared/types';

function GateArenaApp() {
  const [activeNav, setActiveNav] = useState<NavSection>(() => {
    if (typeof window !== 'undefined' && window.location.search.includes('autostart=1')) {
      return 'dashboard';
    }
    return 'home';
  });
  const [selectedMockDifficulty, setSelectedMockDifficulty] = useState<MockDifficulty | null>(null);
  const [mockMode, setMockMode] = useState<'all' | 'full' | 'subject'>('all');
  const [pyqMode, setPyqMode] = useState<'subject' | 'full'>('subject');

  // Pre-exam mandatory instructions screen before launching CBT
  const [pendingExamTestId, setPendingExamTestId] = useState<string | null>(null);
  // Active CBT examination test ID (full-screen distraction-free CBT mode)
  const [activeExamTestId, setActiveExamTestId] = useState<string | null>(null);

  // Active Result & Solutions report viewer
  const [activeResult, setActiveResult] = useState<{
    attempt: AttemptDetail;
    persisted: boolean;
  } | null>(null);
  const [loadingAttempt, setLoadingAttempt] = useState(false);

  const handleNavigate = (nav: NavSection) => {
    setActiveResult(null);
    if (nav === 'mock-tests') {
      setSelectedMockDifficulty(null);
      setMockMode('all');
    }
    setActiveNav(nav);
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  const handleOpenMockWithDifficulty = (
    diff: MockDifficulty,
    mode: 'full' | 'subject' | 'all' = 'all'
  ) => {
    setActiveResult(null);
    setSelectedMockDifficulty(diff);
    setMockMode(mode);
    setActiveNav('mock-tests');
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  const handleOpenPyqWithMode = (mode: 'subject' | 'full') => {
    setPyqMode(mode);
    handleNavigate('pyq');
  };

  const handleStartTest = (testId: string) => {
    setActiveResult(null);
    setPendingExamTestId(testId);
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  const handleConfirmInstructions = () => {
    if (!pendingExamTestId) return;
    setActiveExamTestId(pendingExamTestId);
    setPendingExamTestId(null);
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  const handleExamSubmitted = (attempt: AttemptDetail, persisted: boolean) => {
    setActiveExamTestId(null);
    setActiveResult({ attempt, persisted });
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  const handleOpenAttemptById = async (attemptId: number) => {
    setLoadingAttempt(true);
    try {
      const res = await apiRequest<{ attempt: AttemptDetail }>(`/api/attempts/${attemptId}`);
      setActiveResult({ attempt: res.attempt, persisted: true });
      window.scrollTo({ top: 0, behavior: 'instant' });
    } catch {
      // Keep current screen if failed
    } finally {
      setLoadingAttempt(false);
    }
  };

  // Mandatory Examination Instructions Screen (before entering CBT)
  if (pendingExamTestId) {
    return (
      <>
        <ExamInstructionsView
          testId={pendingExamTestId}
          onCancel={() => setPendingExamTestId(null)}
          onProceed={handleConfirmInstructions}
        />
        <AuthModal />
      </>
    );
  }

  // Full-screen GATE CBT Examination Mode
  if (activeExamTestId) {
    return (
      <>
        <CbtExamView
          testId={activeExamTestId}
          onExit={() => setActiveExamTestId(null)}
          onSubmitted={handleExamSubmitted}
        />
        <AuthModal />
      </>
    );
  }

  // Full-bleed animated Home Page
  if (activeNav === 'home' && !activeResult) {
    return (
      <>
        <HomeView
          onNavigate={handleNavigate}
          onOpenMockWithDifficulty={handleOpenMockWithDifficulty}
          onOpenPyqWithMode={handleOpenPyqWithMode}
          onStartTest={handleStartTest}
        />
        <AuthModal />
      </>
    );
  }

  const headerSubLabel =
    !activeResult && activeNav === 'mock-tests' && selectedMockDifficulty
      ? selectedMockDifficulty
      : undefined;

  return (
    <>
      <Layout
        activeNav={activeNav}
        subTitle={headerSubLabel}
        onNavigate={handleNavigate}
      >
        {loadingAttempt ? (
          <div className="space-y-4 py-12 text-center">
            <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-[#E5E5E5] border-t-[#111111] dark:border-[#27272D] dark:border-t-[#D4AF37]" />
            <p className="text-xs text-[#525252] dark:text-[#A3A3A8]">
              Loading examination report card...
            </p>
          </div>
        ) : activeResult ? (
          <ResultAnalyticsView
            attempt={activeResult.attempt}
            persisted={activeResult.persisted}
            onBack={() => setActiveResult(null)}
            onRetake={handleStartTest}
          />
        ) : activeNav === 'dashboard' ? (
          <DashboardView
            onNavigate={handleNavigate}
            onOpenMockWithDifficulty={handleOpenMockWithDifficulty}
            onOpenPyqWithMode={handleOpenPyqWithMode}
            onStartTest={handleStartTest}
            onOpenAttempt={handleOpenAttemptById}
          />
        ) : activeNav === 'mock-tests' ? (
          <MockTestsView
            selectedDifficulty={selectedMockDifficulty}
            onSelectDifficulty={(diff) => {
              setSelectedMockDifficulty(diff);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            modeFilter={mockMode}
            onChangeModeFilter={setMockMode}
            onStartTest={handleStartTest}
          />
        ) : activeNav === 'pyq' ? (
          <PyqView initialMode={pyqMode} onStartTest={handleStartTest} />
        ) : activeNav === 'analytics' ? (
          <AnalyticsView onStartTest={handleStartTest} />
        ) : activeNav === 'leaderboard' ? (
          <LeaderboardView onStartTest={handleStartTest} />
        ) : activeNav === 'attempts' ? (
          <AttemptsView
            onOpenAttempt={handleOpenAttemptById}
            onStartTest={handleStartTest}
          />
        ) : activeNav === 'bookmarks' ? (
          <BookmarksView />
        ) : (
          <ProfileView />
        )}
      </Layout>
      <AuthModal />
    </>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <GateArenaApp />
      </AuthProvider>
    </ThemeProvider>
  );
}
