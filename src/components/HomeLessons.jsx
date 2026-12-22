import React, { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import { CheckCircle2, Lock, Search } from "lucide-react";
import { RTS_LEVELS, hydrateRtsUnit } from "../data/readToSpeakData";

export function HomeLessons({
  books,
  activeBookId,
  onSelectBook,
  onOpenLesson,
  onOpenRtsUnit,
  completedIds,
  lessonCounts = {},
  finishedLessons = new Set(),
  rtsWordMarks = {},
}) {
  const [query, setQuery] = useState("");
  const [rtsLevel, setRtsLevel] = useState("A2");
  const [rtsIndex, setRtsIndex] = useState(null);
  const [rtsUnitsByLevel, setRtsUnitsByLevel] = useState({});
  const [rtsLoading, setRtsLoading] = useState(false);
  const [rtsVisibleCount, setRtsVisibleCount] = useState(24);
  const fetchedLevelsRef = useRef(new Set());
  const isRts = activeBookId === "read-to-speak";
  const activeBook = books.find((b) => b.id === activeBookId) || books[0];

  // Fetch lightweight RTS index once when Read to Speak tab is active
  useEffect(() => {
    if (!isRts || rtsIndex) return;
    fetch("/data/rts/index.json")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && typeof data === "object") setRtsIndex(data);
      })
      .catch(() => {});
  }, [isRts, rtsIndex]);

  // Lazy-load the selected CEFR level JSON (cached per level)
  useEffect(() => {
    if (!isRts) return;
    setRtsVisibleCount(24);
    if (fetchedLevelsRef.current.has(rtsLevel)) return;
    let alive = true;
    setRtsLoading(true);
    fetch(`/data/rts/${encodeURIComponent(rtsLevel)}.json`)
      .then((r) => (r.ok ? r.json() : []))
      .then((list) => {
        if (!alive) return;
        const hydrated = Array.isArray(list)
          ? list.map((u, idx) => hydrateRtsUnit(u, idx))
          : [];
        fetchedLevelsRef.current.add(rtsLevel);
        setRtsUnitsByLevel((prev) => ({ ...prev, [rtsLevel]: hydrated }));
        setRtsLoading(false);
      })
      .catch(() => {
        if (alive) setRtsLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [isRts, rtsLevel]);

  // Strict sequential unlock for 5500 Sentences tab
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
        if (prev && finishedLessons.has(prev.id)) {
          set.add(l.id);
        }
      }
    });
    return { unlockedSet: set, prevLessonMap: prevMap };
  }, [activeBook.lessons, finishedLessons]);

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

  const activeLevelUnits = rtsUnitsByLevel[rtsLevel] || [];

  const filteredRtsUnits = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return activeLevelUnits;
    return activeLevelUnits.filter(
      (u) =>
        u.titleEn.toLowerCase().includes(q) ||
        u.titleAr.toLowerCase().includes(q) ||
        u.topicEn.toLowerCase().includes(q) ||
        u.number.includes(q)
    );
  }, [activeLevelUnits, query]);

  const displayedRtsUnits = query.trim()
    ? filteredRtsUnits
    : filteredRtsUnits.slice(0, rtsVisibleCount);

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

  const rtsTotalUses = useMemo(() => {
    if (rtsIndex?.totalUses) return rtsIndex.totalUses;
    return activeLevelUnits.reduce((sum, u) => sum + u.vocabulary.length * 5, 0);
  }, [rtsIndex, activeLevelUnits]);

  const rtsDoneUses = useMemo(
    () =>
      Object.values(rtsWordMarks).reduce(
        (sum, v) => sum + (typeof v === "number" ? v : 0),
        0
      ),
    [rtsWordMarks]
  );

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
                  onClick={() => {
                    setQuery("");
                    onSelectBook(book.id);
                  }}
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
                placeholder={
                  isRts
                    ? "ابحث في وحدات Read to Speak..."
                    : `ابحث في ${activeBook.lessons.length} موضوع...`
                }
                className="font-ar w-full rounded-xl bg-[#272932] py-2 pr-9 pl-3 text-xs font-semibold text-[#f3ece1] placeholder-[#8d8880] outline-none ring-1 ring-white/5 focus:ring-white/25"
              />
            </div>
            <span className="shrink-0 rounded-xl bg-[#272932] px-3 py-2 text-xs font-extrabold text-[#f3ece1] tabular-nums">
              {isRts
                ? `${rtsDoneUses} / ${rtsTotalUses}`
                : `${completedCount} / ${totalSentences}`}
            </span>
          </div>
        </header>

        {/* TAB 2: READ TO SPEAK (A2 -> B2 INTERACTIVE UNITS) */}
        {isRts ? (
          <div className="mt-7">
            {/* Level Switcher + Method Summary */}
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-2">
                {RTS_LEVELS.map((lvl) => {
                  const active = rtsLevel === lvl.id;
                  const count =
                    rtsIndex?.levels?.[lvl.id]?.count ??
                    rtsUnitsByLevel[lvl.id]?.length ??
                    100;
                  return (
                    <button
                      key={lvl.id}
                      type="button"
                      onClick={() => setRtsLevel(lvl.id)}
                      className={`cursor-pointer rounded-xl px-4 py-2 text-xs font-extrabold transition ${
                        active
                          ? "bg-[#f3ece1] text-[#1d1e24]"
                          : "bg-[#272932] text-[#a9a49c] hover:text-white"
                      }`}
                    >
                      {lvl.label} ({count})
                    </button>
                  );
                })}
              </div>

              <p className="font-ar text-xs font-semibold text-[#a9a49c]" dir="rtl">
                Listen ← Shadow ← Read ← فعّل الكلمات (5×) ← Speak
              </p>
            </div>

            {/* Read to Speak Unit Cards */}
            {rtsLoading && activeLevelUnits.length === 0 ? (
              <div className="mt-10 flex items-center justify-center rounded-3xl bg-[#272932] py-16">
                <p className="font-ar text-sm font-bold text-[#a9a49c]">
                  جاري تحميل وحدات مستوى {rtsLevel}...
                </p>
              </div>
            ) : (
              <>
                <motion.div
                  key={rtsLevel}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.22 }}
                  className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3"
                >
                  {displayedRtsUnits.map((unit) => {
                const maxUses = unit.vocabulary.length * 5;
                const doneUses = unit.vocabulary.reduce(
                  (sum, v) => sum + (rtsWordMarks[`${unit.id}::${v.word}`] || 0),
                  0
                );
                const pct =
                  maxUses > 0 ? Math.round((doneUses / maxUses) * 100) : 0;

                return (
                  <motion.article
                    key={unit.id}
                    whileHover={{ y: -4 }}
                    transition={{ duration: 0.18 }}
                    onClick={() => onOpenRtsUnit(unit)}
                    className="group flex cursor-pointer flex-col overflow-hidden rounded-[26px] border border-white/10 bg-[#f3ece1] text-[#1d1e24] transition-colors hover:border-white/25"
                  >
                    <div
                      className="flex items-center justify-between gap-3 px-5 py-5"
                      style={{ backgroundColor: unit.color }}
                    >
                      <div className="min-w-0 text-left">
                        <span className="inline-block rounded-md bg-black/20 px-2 py-0.5 text-[11px] font-extrabold tracking-widest text-white">
                          {unit.level} · {unit.number}
                        </span>
                        <h3 className="mt-2.5 text-lg font-extrabold leading-snug text-white">
                          {unit.titleEn}
                        </h3>
                        <p
                          className="font-ar mt-0.5 text-sm font-bold text-white/90"
                          dir="rtl"
                        >
                          {unit.titleAr}
                        </p>
                      </div>

                      <div className="h-20 w-20 shrink-0 transition-transform duration-200 group-hover:scale-105">
                        <img
                          src={unit.illustration}
                          alt={unit.titleEn}
                          className="h-full w-full object-contain"
                        />
                      </div>
                    </div>

                    <div className="flex flex-1 flex-col justify-between px-5 py-4 text-left">
                      <div>
                        <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#6b645c]">
                          {unit.topicEn} · {unit.vocabulary.length} target words
                        </p>
                        <p className="mt-1 text-xs font-bold text-[#3c3833]">
                          {unit.grammarFocus.title}
                        </p>
                      </div>

                      <div className="mt-5 flex items-center gap-3">
                        <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#dfd5c7]">
                          <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{
                              width: `${pct}%`,
                              backgroundColor: unit.color,
                            }}
                          />
                        </div>
                        <span className="text-xs font-extrabold text-[#5c554d] tabular-nums">
                          {doneUses}/{maxUses}
                        </span>
                      </div>
                    </div>
                  </motion.article>
                  );
                })}
              </motion.div>

              {!query.trim() && filteredRtsUnits.length > rtsVisibleCount && (
                <div className="mt-8 flex flex-wrap items-center justify-center gap-3" dir="rtl">
                  <button
                    type="button"
                    onClick={() => setRtsVisibleCount((c) => c + 24)}
                    className="font-ar cursor-pointer rounded-xl bg-[#f3ece1] px-6 py-2.5 text-xs font-extrabold text-[#1d1e24] transition hover:opacity-90"
                  >
                    عرض 24 وحدة إضافية ({rtsVisibleCount} / {filteredRtsUnits.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setRtsVisibleCount(filteredRtsUnits.length)}
                    className="font-ar cursor-pointer rounded-xl bg-[#272932] px-5 py-2.5 text-xs font-extrabold text-[#f3ece1] transition hover:bg-[#323542]"
                  >
                    عرض كل الـ {filteredRtsUnits.length} وحدة
                  </button>
                </div>
              )}
            </>
            )}
          </div>
        ) : (
          /* TAB 1: 5500 ESSENTIAL SENTENCES */
          <motion.div
            key={activeBook.id}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.24 }}
            className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3"
          >
            {filteredLessons.map((lesson) => {
              const isUnlocked = unlockedSet.has(lesson.id);
              const isMastered = finishedLessons.has(lesson.id);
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
                                ? `أكمل «${prevLesson.titleAr}» لفتح هذا الدرس`
                                : "أكمل الدرس السابق لفتح هذا الدرس"}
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
        )}
      </div>
    </div>
  );
}
