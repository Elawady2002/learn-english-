import React, { useEffect, useState } from "react";
import { BOOKS } from "./data/lessons";
import { HomeLessons } from "./components/HomeLessons";
import { PracticeArena } from "./components/PracticeArena";
import { soundEngine } from "./utils/soundEngine";

const STORAGE_KEY = "lingopulse_completed_v1";

export default function App() {
  const [activeBookId, setActiveBookId] = useState("5500-sentences");
  const [activeLesson, setActiveLesson] = useState(null);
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

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(Array.from(completedIds)));
    } catch {}
  }, [completedIds]);

  // Fetch live full-book counts generated from the Drive audio pipeline
  useEffect(() => {
    fetch("/data/counts.json")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && typeof data === "object") setLessonCounts(data);
      })
      .catch(() => {});
  }, []);

  const handleOpenLesson = async (lesson) => {
    // Unlock Web Audio + HTMLAudio synchronously inside the user's click gesture
    soundEngine.unlock();
    const meta = lessonCounts[lesson.id];
    const targetAudio = meta?.audioUrl || lesson.audioUrl;
    if (targetAudio) {
      soundEngine.preloadAudio(targetAudio);
    }

    // Lessons 01-05 are already 100% curated inline; for 06-66 load full transcribed JSON if available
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

  if (loadingLesson) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#1d1e24] text-[#f3ece1]">
        <p className="font-ar text-sm font-bold">جاري تحميل جمل الدرس...</p>
      </div>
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
      />
    );
  }

  return (
    <HomeLessons
      books={BOOKS}
      activeBookId={activeBookId}
      onSelectBook={setActiveBookId}
      onOpenLesson={handleOpenLesson}
      completedIds={completedIds}
      lessonCounts={lessonCounts}
    />
  );
}
