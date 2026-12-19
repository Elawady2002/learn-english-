import React, { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { CheckCircle2, Lock, Search } from "lucide-react";

export function HomeLessons({
  books,
  activeBookId,
  onSelectBook,
  onOpenLesson,
  completedIds,
  lessonCounts = {},
  masteredLessons = new Set(),
}) {
  const [query, setQuery] = useState("");
  const activeBook = books.find((b) => b.id === activeBookId) || books[0];

  // Strict sequential unlock: Lesson 0 is unlocked; Lesson i requires Lesson i-1 to be mastered.
  const { unlockedSet, prevLessonMap } = useMemo(() => {
    const set = new Set();
    const prevMap = new Map();
    activeBook.lessons.forEach((l, i) => {
      if (i > 0) prevMap.set(l.id, activeBook.lessons[i - 1]);
      if (!l.ready) return;
      if (i === 0) {
        set.add(l.id);
      } else {
        const prev = activeBook.lessons[i - 1];
        if (prev && masteredLessons.has(prev.id)) {
          set.add(l.id);
        }
      }
    });
    return { unlockedSet: set, prevLessonMap: prevMap };
  }, [activeBook.lessons, masteredLessons]);

  const filteredLessons = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return activeBook.lessons;
    return activeBook.lessons.filter(
      (l) =>
        l.titleEn.toLowerCase().includes(q) ||
        l.titleAr.toLowerCase().includes(q) ||
        l.number.includes(q)
    );
  }, [activeBook.lessons, query]);

  const totalSentences = activeBook.lessons.reduce(
    (sum, l) => sum + Math.max(l.sentences.length, lessonCounts[l.id]?.count || 0),
    0
  );
  const completedCount = activeBook.lessons.reduce((sum, l) => {
    const prefix = `l${Number(l.number)}-`;
    if (lessonCounts[l.id]?.count > l.sentences.length) {
      let c = 0;
      completedIds.forEach((id) => {
        if (id.startsWith(prefix)) c++;
      });
      return sum + c;
    }
    return sum + l.sentences.filter((s) => completedIds.has(s.id)).length;
  }, 0);

  return (
    <div className="min-h-screen bg-[#1d1e24] text-[#f6f1e9]">
      <div className="mx-auto max-w-6xl px-5 py-9 sm:px-8 sm:py-12">
        {/* Clean Editorial Top Switcher — No Logo, No Shadows */}
        <header className="flex flex-col items-center justify-between gap-4 border-b border-white/10 pb-7 sm:flex-row">
          <div
            className="inline-flex items-center rounded-2xl bg-[#272932] p-1"
            dir="rtl"
          >
            {books.map((book) => {
              const isActive = book.id === activeBookId;
              return (
                <button
                  key={book.id}
                  type="button"
                  onClick={() => onSelectBook(book.id)}
                  className={`relative z-10 cursor-pointer rounded-xl px-5 py-2.5 text-sm font-bold transition-colors ${
                    isActive
                      ? "text-[#1d1e24]"
                      : "text-[#a9a49c] hover:text-[#f6f1e9]"
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="book-tab-pill"
                      transition={{ type: "spring", stiffness: 420, damping: 34 }}
                      className="absolute inset-0 -z-10 rounded-xl bg-[#f3ece1]"
                    />
                  )}
                  <span className="font-ar">{book.titleAr}</span>
                </button>
              );
            })}
          </div>

          <div className="flex w-full items-center justify-end gap-3 sm:w-auto" dir="rtl">
            <div className="relative flex-1 sm:w-60 sm:flex-none">
              <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8d8880]" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={`ابحث في ${activeBook.lessons.length} موضوع...`}
                className="font-ar w-full rounded-xl bg-[#272932] py-2 pr-9 pl-3 text-xs font-semibold text-[#f3ece1] placeholder-[#8d8880] outline-none ring-1 ring-white/5 focus:ring-white/25"
              />
            </div>
            <span className="shrink-0 rounded-xl bg-[#272932] px-3 py-2 text-xs font-extrabold text-[#f3ece1] tabular-nums">
              {completedCount} / {totalSentences}
            </span>
          </div>
        </header>

        {/* Book-Style Lesson Grid with Strict Sequential Unlock */}
        <motion.div
          key={activeBook.id}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24 }}
          className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3"
        >
          {filteredLessons.map((lesson) => {
            const isUnlocked = unlockedSet.has(lesson.id);
            const isMastered = masteredLessons.has(lesson.id);
            const prevLesson = prevLessonMap.get(lesson.id);

            const fullCount = Math.max(
              lesson.sentences.length,
              lessonCounts[lesson.id]?.count || 0
            );
            const prefix = `l${Number(lesson.number)}-`;
            let doneCount = 0;
            if (lessonCounts[lesson.id]?.count > lesson.sentences.length) {
              completedIds.forEach((id) => {
                if (id.startsWith(prefix)) doneCount++;
              });
            } else {
              doneCount = lesson.sentences.filter((s) =>
                completedIds.has(s.id)
              ).length;
            }
            const totalCount = fullCount;
            const pct =
              totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;

            return (
              <motion.article
                key={lesson.id}
                whileHover={isUnlocked ? { y: -4 } : undefined}
                transition={{ duration: 0.18 }}
                onClick={() => isUnlocked && onOpenLesson(lesson)}
                aria-disabled={!isUnlocked}
                className={`group relative flex flex-col overflow-hidden rounded-[26px] border border-white/10 bg-[#f3ece1] text-[#1d1e24] transition-colors ${
                  isUnlocked
                    ? "cursor-pointer hover:border-white/25"
                    : "cursor-not-allowed opacity-55 grayscale-[35%]"
                }`}
              >
                {/* Signature Flat Lesson Header Banner */}
                <div
                  className="flex items-center justify-between gap-3 px-5 py-5"
                  style={{ backgroundColor: lesson.color }}
                >
                  <div className="min-w-0 text-left">
                    <div className="flex items-center gap-2">
                      <span className="inline-block rounded-md bg-black/20 px-2 py-0.5 text-[11px] font-extrabold tracking-widest text-white">
                        {lesson.number}
                      </span>
                      {isMastered && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500 px-2 py-0.5 text-[11px] font-extrabold text-white">
                          <CheckCircle2 className="h-3 w-3" />
                        </span>
                      )}
                    </div>
                    <h3 className="mt-2.5 text-lg font-extrabold leading-snug text-white">
                      {lesson.titleEn}
                    </h3>
                    <p
                      className="font-ar mt-0.5 text-sm font-bold text-white/90"
                      dir="rtl"
                    >
                      {lesson.titleAr}
                    </p>
                  </div>

                  <div className="h-20 w-20 shrink-0 transition-transform duration-200 group-hover:scale-105">
                    <img
                      src={lesson.illustration}
                      alt={lesson.titleEn}
                      className="h-full w-full object-contain"
                    />
                  </div>
                </div>

                {/* Warm Cream Paper Body */}
                <div
                  className="flex flex-1 flex-col justify-between px-5 py-4"
                  dir="rtl"
                >
                  <p className="font-ar text-[13.5px] leading-relaxed text-[#4b4640]">
                    {lesson.introAr}
                  </p>

                  <div className="mt-5">
                    {!lesson.ready ? (
                      <div className="flex items-center gap-1.5 text-xs font-bold text-[#787067]">
                        <Lock className="h-3.5 w-3.5" />
                        <span className="font-ar">قريباً</span>
                      </div>
                    ) : !isUnlocked ? (
                      <div className="flex items-center justify-between gap-2 text-xs font-bold text-[#787067]">
                        <span className="font-ar inline-flex items-center gap-1.5 leading-snug">
                          <Lock className="h-3.5 w-3.5 shrink-0" />
                          <span>
                            {prevLesson
                              ? `أكمل «${prevLesson.titleAr}» واجتز اختباره للفتح`
                              : "أكمل الدرس السابق واجتز اختباره للفتح"}
                          </span>
                        </span>
                        <span className="shrink-0 tabular-nums">{totalCount}</span>
                      </div>
                    ) : (
                      <div className="flex items-center gap-3">
                        <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#dfd5c7]">
                          <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{
                              width: `${pct}%`,
                              backgroundColor: lesson.color,
                            }}
                          />
                        </div>
                        <span className="text-xs font-extrabold text-[#5c554d] tabular-nums">
                          {doneCount}/{totalCount}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              </motion.article>
            );
          })}
        </motion.div>
      </div>
    </div>
  );
}
