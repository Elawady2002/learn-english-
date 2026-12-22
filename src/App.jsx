import React, { useEffect, useState } from "react";
import { BOOKS } from "./data/lessons";
import { HomeLessons } from "./components/HomeLessons";
import { PracticeArena } from "./components/PracticeArena";
import { ReadToSpeakUnit } from "./components/ReadToSpeakUnit";
import { soundEngine } from "./utils/soundEngine";

const STORAGE_KEY = "lingopulse_completed_v1";
const FINISHED_LESSONS_KEY = "lingopulse_finished_lessons_v1";
const RTS_MARKS_KEY = "rts_word_marks_v1";

export default function App() {
  const [activeBookId, setActiveBookId] = useState("5500-sentences");
  const [activeLesson, setActiveLesson] = useState(null);
  const [activeRtsUnit, setActiveRtsUnit] = useState(null);
  const [loadingLesson, setLoadingLesson] = useState(false);
  const [lessonCounts, setLessonCounts] = useState({});

  const [completedIds, setCompletedIds] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
      return new Set(saved);
    } catch {
      return new Set();
    }
  });

  const [finishedLessons, setFinishedLessons] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(FINISHED_LESSONS_KEY) || "[]");
      return new Set(saved);
    } catch {
      return new Set();
    }
  });

  const [rtsWordMarks, setRtsWordMarks] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(RTS_MARKS_KEY) || "{}");
    } catch {
      return {};
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(Array.from(completedIds)));
    } catch {}
  }, [completedIds]);

  useEffect(() => {
    try {
      localStorage.setItem(
        FINISHED_LESSONS_KEY,
        JSON.stringify(Array.from(finishedLessons))
      );
    } catch {}
  }, [finishedLessons]);

  useEffect(() => {
    try {
      localStorage.setItem(RTS_MARKS_KEY, JSON.stringify(rtsWordMarks));
    } catch {}
  }, [rtsWordMarks]);

  useEffect(() => {
    fetch("/data/counts.json")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && typeof data === "object") setLessonCounts(data);
      })
      .catch(() => {});
  }, []);

  const handleOpenLesson = async (lesson) => {
    soundEngine.unlock();
    const meta = lessonCounts[lesson.id];
    const targetAudio = meta?.audioUrl || lesson.audioUrl;
    if (targetAudio) {
      soundEngine.preloadAudio(targetAudio);
    }

    if (meta && meta.count > lesson.sentences.length) {
      setLoadingLesson(true);
      try {
        const res = await fetch(`/data/${lesson.id}.json`);
        if (res.ok) {
          const full = await res.json();
          if (Array.isArray(full.sentences) && full.sentences.length > 0) {
            setActiveLesson({
              ...lesson,
              audioUrl: full.audioUrl || targetAudio,
              sentences: full.sentences,
            });
            setLoadingLesson(false);
            return;
          }
        }
      } catch {}
      setLoadingLesson(false);
    }

    setActiveLesson(lesson);
  };

  const handleMarkCompleted = (sentenceId) => {
    setCompletedIds((prev) => {
      if (prev.has(sentenceId)) return prev;
      const next = new Set(prev);
      next.add(sentenceId);
      return next;
    });
  };

  const handleFinishLesson = (lessonId) => {
    setFinishedLessons((prev) => {
      if (prev.has(lessonId)) return prev;
      const next = new Set(prev);
      next.add(lessonId);
      return next;
    });
  };

  const handleToggleRtsWordMark = (key, targetMark) => {
    setRtsWordMarks((prev) => {
      const cur = prev[key] || 0;
      const nextVal = cur === targetMark ? targetMark - 1 : targetMark;
      return { ...prev, [key]: Math.max(0, Math.min(5, nextVal)) };
    });
  };

  const handleIncrementRtsWordMark = (key) => {
    setRtsWordMarks((prev) => {
      const cur = prev[key] || 0;
      if (cur >= 5) return prev;
      return { ...prev, [key]: cur + 1 };
    });
  };

  if (loadingLesson) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#1d1e24] text-[#f3ece1]">
        <p className="font-ar text-sm font-bold">جاري تحميل جمل الدرس...</p>
      </div>
    );
  }

  if (activeRtsUnit) {
    return (
      <ReadToSpeakUnit
        unit={activeRtsUnit}
        wordMarks={rtsWordMarks}
        onToggleWordMark={handleToggleRtsWordMark}
        onIncrementWordMark={handleIncrementRtsWordMark}
        onBack={() => setActiveRtsUnit(null)}
      />
    );
  }

  if (activeLesson) {
    return (
      <PracticeArena
        lesson={activeLesson}
        onBack={() => {
          soundEngine.stopVoice();
          setActiveLesson(null);
        }}
        completedIds={completedIds}
        onMarkCompleted={handleMarkCompleted}
        onFinishLesson={handleFinishLesson}
      />
    );
  }

  return (
    <HomeLessons
      books={BOOKS}
      activeBookId={activeBookId}
      onSelectBook={setActiveBookId}
      onOpenLesson={handleOpenLesson}
      onOpenRtsUnit={(unit) => {
        soundEngine.unlock();
        setActiveRtsUnit(unit);
      }}
      completedIds={completedIds}
      lessonCounts={lessonCounts}
      finishedLessons={finishedLessons}
      rtsWordMarks={rtsWordMarks}
    />
  );
}
