import React, { useEffect, useState } from 'react';
import { Bookmark, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import type { BookmarkRecord } from '../shared/types';
import { formatCorrectAnswer } from '../shared/scoring';

export function BookmarksView() {
  const { user, openAuthModal } = useAuth();
  const [bookmarks, setBookmarks] = useState<BookmarkRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [subjectFilter, setSubjectFilter] = useState('All');

  useEffect(() => {
    if (!user) {
      setBookmarks([]);
      return;
    }
    let active = true;
    setLoading(true);
    apiRequest<{ bookmarks: BookmarkRecord[] }>('/api/bookmarks')
      .then((res) => {
        if (active) setBookmarks(res.bookmarks);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user]);

  const handleRemove = async (questionId: string) => {
    setBookmarks((prev) => prev.filter((b) => b.questionId !== questionId));
    await apiRequest(`/api/bookmarks/${encodeURIComponent(questionId)}`, {
      method: 'DELETE',
    }).catch(() => {});
  };

  if (!user) {
    return (
      <div className="rounded-xl border border-[#E5E5E5] bg-white p-10 text-center dark:border-[#27272D] dark:bg-[#141418]">
        <h1 className="font-display text-2xl font-bold text-[#111111] dark:text-white">
          Saved Bookmarks
        </h1>
        <p className="mx-auto mt-2 max-w-md text-sm text-[#525252] dark:text-[#A3A3A8]">
          Sign in to save challenging PYQs and mock test questions into your personal revision
          notebook.
        </p>
        <button
          type="button"
          onClick={() => openAuthModal('login')}
          className="mt-5 rounded-lg bg-[#111111] px-5 py-2.5 text-xs font-semibold text-white dark:bg-[#F5F5F5] dark:text-[#111111]"
        >
          Sign In to Access Bookmarks
        </button>
      </div>
    );
  }

  const uniqueSubjects = Array.from(new Set(bookmarks.map((b) => b.subject))).sort();
  const visible =
    subjectFilter === 'All'
      ? bookmarks
      : bookmarks.filter((b) => b.subject === subjectFilter);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 border-b border-[#E5E5E5] pb-5 dark:border-[#27272D] sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold text-[#8A6D14] dark:text-[#E5C158]">
            Revision Notebook
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold text-[#111111] dark:text-white sm:text-3xl">
            Saved Bookmarks
          </h1>
          <p className="mt-1 text-sm text-[#525252] dark:text-[#A3A3A8]">
            {bookmarks.length} bookmarked question{bookmarks.length === 1 ? '' : 's'} with full
            step-by-step explanations.
          </p>
        </div>

        {uniqueSubjects.length > 0 && (
          <select
            aria-label="Filter bookmarks by subject"
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
            className="rounded-lg border border-[#E5E5E5] bg-white px-3.5 py-2 text-xs text-[#111111] dark:border-[#27272D] dark:bg-[#141418] dark:text-white"
          >
            <option value="All">All Saved Subjects ({bookmarks.length})</option>
            {uniqueSubjects.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        )}
      </div>

      {loading ? (
        <div className="space-y-4">
          {[1, 2].map((i) => (
            <div key={i} className="h-36 animate-pulse rounded-xl bg-[#F5F5F5] dark:bg-[#18181D]" />
          ))}
        </div>
      ) : visible.length === 0 ? (
        <div className="rounded-xl border border-[#E5E5E5] bg-white p-12 text-center dark:border-[#27272D] dark:bg-[#141418]">
          <Bookmark className="mx-auto h-8 w-8 text-[#D4AF37]" />
          <h2 className="mt-3 font-display text-lg font-bold text-[#111111] dark:text-white">
            Your Revision Notebook is Empty
          </h2>
          <p className="mt-1 text-xs text-[#525252] dark:text-[#A3A3A8]">
            Click "Bookmark" on any question during PYQ Practice or Post-Exam Solution Review to
            save it here.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {visible.map((bm) => (
            <article
              key={bm.id}
              className="rounded-xl border border-[#E5E5E5] bg-white p-5 dark:border-[#27272D] dark:bg-[#141418] sm:p-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E5E5] pb-3 dark:border-[#27272D]">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#525252] dark:text-[#A3A3A8]">
                  <span className="font-semibold text-[#8A6D14] dark:text-[#E5C158]">
                    {bm.sourceLabel}
                  </span>
                  <span>·</span>
                  <span className="font-medium text-[#111111] dark:text-white">{bm.subject}</span>
                  <span>·</span>
                  <span>{bm.topic}</span>
                </div>
                <button
                  type="button"
                  onClick={() => handleRemove(bm.questionId)}
                  aria-label={`Remove bookmark ${bm.questionId}`}
                  className="inline-flex items-center gap-1 rounded-md border border-[#E5E5E5] px-2.5 py-1 text-xs font-medium text-[#525252] hover:border-red-300 hover:text-[#DC2626] dark:border-[#27272D] dark:text-[#A3A3A8] dark:hover:border-red-800 dark:hover:text-red-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remove
                </button>
              </div>

              {bm.question ? (
                <>
                  <p className="mt-3 text-sm leading-relaxed text-[#111111] dark:text-[#F5F5F5]">
                    {bm.question.prompt}
                  </p>
                  {bm.question.codeBlock && (
                    <pre className="mt-3 overflow-x-auto rounded-lg border border-[#E5E5E5] bg-[#F5F5F5] p-3 font-mono text-xs text-[#111111] dark:border-[#27272D] dark:bg-[#1C1C22] dark:text-[#F5F5F5]">
                      <code>{bm.question.codeBlock}</code>
                    </pre>
                  )}
                  <div className="mt-4 rounded-lg border border-[#E5E5E5] bg-[#F5F5F5]/70 p-4 text-xs leading-relaxed dark:border-[#27272D] dark:bg-[#1C1C22]">
                    <p className="font-bold text-[#16A34A] dark:text-emerald-400">
                      Correct Answer: {formatCorrectAnswer(bm.question.correctAnswer)}
                    </p>
                    <p className="mt-2 text-[#111111] dark:text-[#F5F5F5]">
                      {bm.question.solution}
                    </p>
                    <p className="mt-2 font-medium text-[#8A6D14] dark:text-[#E5C158]">
                      Concept: {bm.question.keyConcept}
                    </p>
                  </div>
                </>
              ) : (
                <p className="mt-3 text-xs text-[#737373] dark:text-[#A3A3A8]">
                  Question reference {bm.questionId} saved on{' '}
                  {new Date(bm.createdAt).toLocaleDateString('en-IN')}.
                </p>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
