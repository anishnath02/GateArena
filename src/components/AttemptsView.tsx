import React, { useEffect, useState } from 'react';
import { ArrowRight, Download, FileCheck2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import type { AttemptDetail, AttemptSummary } from '../shared/types';
import { formatDuration } from '../shared/scoring';
import { downloadReportCardPdf } from '../utils/reportPdf';

interface AttemptsViewProps {
  onOpenAttempt: (attemptId: number) => void;
  onStartTest: (testId: string) => void;
}

export function AttemptsView({ onOpenAttempt, onStartTest }: AttemptsViewProps) {
  const { user, openAuthModal } = useAuth();
  const [attempts, setAttempts] = useState<AttemptSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [downloadingId, setDownloadingId] = useState<number | null>(null);
  const [filterCat, setFilterCat] = useState<'all' | 'mock_full' | 'mock_subject' | 'pyq_full'>(
    'all'
  );

  useEffect(() => {
    if (!user) {
      setAttempts([]);
      return;
    }
    let active = true;
    setLoading(true);
    apiRequest<{ attempts: AttemptSummary[] }>('/api/attempts')
      .then((res) => {
        if (active) setAttempts(res.attempts);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user]);

  const handleQuickDownload = async (id: number) => {
    setDownloadingId(id);
    try {
      const res = await apiRequest<{ attempt: AttemptDetail }>(`/api/attempts/${id}`);
      downloadReportCardPdf(res.attempt);
    } catch {
      // Ignore transient error
    } finally {
      setDownloadingId(null);
    }
  };

  if (!user) {
    return (
      <div className="rounded-xl border border-[#E5E5E5] bg-white p-10 text-center dark:border-[#27272D] dark:bg-[#141418]">
        <h1 className="font-display text-2xl font-bold text-[#111111] dark:text-white">
          My Attempts
        </h1>
        <p className="mx-auto mt-2 max-w-md text-sm text-[#525252] dark:text-[#A3A3A8]">
          Sign in to access your permanent examination log, review detailed question solutions, and
          re-download PDF report cards anytime.
        </p>
        <button
          type="button"
          onClick={() => openAuthModal('login')}
          className="mt-5 rounded-lg bg-[#111111] px-5 py-2.5 text-xs font-semibold text-white dark:bg-[#F5F5F5] dark:text-[#111111]"
        >
          Sign In to View Attempts
        </button>
      </div>
    );
  }

  const filtered =
    filterCat === 'all' ? attempts : attempts.filter((a) => a.testCategory === filterCat);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 border-b border-[#E5E5E5] pb-5 dark:border-[#27272D] md:flex-row md:items-end">
        <div>
          <p className="text-xs font-semibold text-[#8A6D14] dark:text-[#E5C158]">
            Personal Examination Archive
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold text-[#111111] dark:text-white sm:text-3xl">
            My Attempts
          </h1>
          <p className="mt-1 text-sm text-[#525252] dark:text-[#A3A3A8]">
            Inspect analytics, step-by-step solutions, and downloadable report cards for every
            completed test.
          </p>
        </div>

        <div className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#F5F5F5] p-1 dark:bg-[#18181D]">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'mock_full', label: 'Full Mocks' },
              { id: 'mock_subject', label: 'Subject Mocks' },
              { id: 'pyq_full', label: 'PYQ Papers' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterCat(tab.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                filterCat === tab.id
                  ? 'bg-white text-[#111111] shadow-xs dark:bg-[#27272F] dark:text-white'
                  : 'text-[#525252] hover:text-[#111111] dark:text-[#A3A3A8] dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-[#E5E5E5] bg-white dark:border-[#27272D] dark:bg-[#141418]">
        {loading ? (
          <div className="space-y-3 p-6">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-12 animate-pulse rounded bg-[#F5F5F5] dark:bg-[#1C1C22]" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center">
            <FileCheck2 className="mx-auto h-8 w-8 text-[#737373] dark:text-[#A3A3A8]" />
            <h2 className="mt-3 font-display text-lg font-bold text-[#111111] dark:text-white">
              No Attempts Recorded Yet
            </h2>
            <p className="mt-1 text-xs text-[#525252] dark:text-[#A3A3A8]">
              Start a GATE-level mock test or previous year paper to log your first verified score.
            </p>
            <button
              type="button"
              onClick={() => onStartTest('mock-gate-full-1')}
              className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#111111] px-5 py-2.5 text-xs font-semibold text-white dark:bg-[#F5F5F5] dark:text-[#111111]"
            >
              Start Full-Length Mock Test 1
              <ArrowRight className="h-3.5 w-3.5 text-[#D4AF37] dark:text-[#8A6D14]" />
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#E5E5E5] bg-[#F5F5F5]/70 text-xs font-semibold text-[#525252] dark:border-[#27272D] dark:bg-[#1C1C22] dark:text-[#A3A3A8]">
                  <th className="py-3 pl-5 pr-3">Examination</th>
                  <th className="py-3 px-3 text-right">Marks</th>
                  <th className="py-3 px-3 text-right">C / W / U</th>
                  <th className="py-3 px-3 text-right">Accuracy</th>
                  <th className="py-3 px-3 text-right">Time</th>
                  <th className="py-3 pl-3 pr-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E5E5] dark:divide-[#27272D]">
                {filtered.map((att) => (
                  <tr
                    key={att.id}
                    className="hover:bg-[#F5F5F5]/50 dark:hover:bg-[#1C1C22]"
                  >
                    <td className="py-3.5 pl-5 pr-3">
                      <p className="font-semibold text-[#111111] dark:text-white">
                        {att.testTitle}
                      </p>
                      <p className="text-xs text-[#737373] dark:text-[#A3A3A8]">
                        {att.difficulty} · {att.subject} ·{' '}
                        {new Date(att.submittedAt).toLocaleString('en-IN', {
                          dateStyle: 'medium',
                          timeStyle: 'short',
                        })}
                      </p>
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono font-bold text-[#111111] tabular-nums dark:text-white">
                      {att.marksObtained}
                      <span className="text-xs font-normal text-[#737373] dark:text-[#A3A3A8]">
                        /{att.maxMarks}
                      </span>
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono text-xs tabular-nums">
                      <span className="text-[#16A34A] dark:text-emerald-400">
                        {att.correctCount}
                      </span>{' '}
                      /{' '}
                      <span className="text-[#DC2626] dark:text-red-400">
                        {att.incorrectCount}
                      </span>{' '}
                      /{' '}
                      <span className="text-[#737373] dark:text-[#A3A3A8]">
                        {att.unattemptedCount}
                      </span>
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono text-[#111111] tabular-nums dark:text-white">
                      {att.accuracy}%
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono text-[#525252] tabular-nums dark:text-[#A3A3A8]">
                      {formatDuration(att.timeTakenSec)}
                    </td>
                    <td className="py-3.5 pl-3 pr-5 text-right">
                      <div className="inline-flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => onOpenAttempt(att.id)}
                          className="text-xs font-semibold text-[#111111] underline decoration-[#D4AF37] underline-offset-4 hover:text-[#8A6D14] whitespace-nowrap dark:text-[#F5F5F5] dark:hover:text-[#D4AF37]"
                        >
                          Analytics & Solutions
                        </button>
                        <button
                          type="button"
                          disabled={downloadingId === att.id}
                          onClick={() => handleQuickDownload(att.id)}
                          aria-label={`Download PDF report for ${att.testTitle}`}
                          className="inline-flex items-center gap-1 rounded-md border border-[#E5E5E5] px-2.5 py-1 text-xs font-semibold text-[#111111] hover:bg-[#F5F5F5] disabled:opacity-50 dark:border-[#27272D] dark:text-[#F5F5F5] dark:hover:bg-[#1C1C22]"
                        >
                          <Download className="h-3.5 w-3.5 text-[#8A6D14] dark:text-[#D4AF37]" />
                          PDF
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
