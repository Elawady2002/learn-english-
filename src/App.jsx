import React, { useEffect, useState } from "react";
import { BOOKS } from "./data/lessons";
import { HomeLessons } from "./components/HomeLessons";
import { PracticeArena } from "./components/PracticeArena";
import { soundEngine } from "./utils/soundEngine";

const STORAGE_KEY = "lingopulse_completed_v1";
const PROGRESS_KEY = "lingopulse_progression_v2";

function loadProgression() {
  try {
    const raw = JSON.parse(localStorage.getItem(PROGRESS_KEY) || "{}");
    return {
      passedSections: new Set(raw.passedSections || []),
      passedMasteryConvs: new Set(raw.passedMasteryConvs || []),
      masteredLessons: new Set(raw.masteredLessons || []),
    };
  } catch {
    return {
      passedSections: new Set(),
      passedMasteryConvs: new Set(),
      masteredLessons: new Set(),
    };
  }
}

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
  const [progression, setProgression] = useState(loadProgression);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(Array.from(completedIds)));
    } catch {}
  }, [completedIds]);

  useEffect(() => {
    try {
      localStorage.setItem(
        PROGRESS_KEY,
        JSON.stringify({
          passedSections: Array.from(progression.passedSections),
          passedMasteryConvs: Array.from(progression.passedMasteryConvs),
          masteredLessons: Array.from(progression.masteredLessons),
        })
      );
    } catch {}
  }, [progression]);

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

  const handlePassSection = (lessonId, sectionCode) => {
    const key = `${lessonId}::${sectionCode}`;
    setProgression((prev) => {
      if (prev.passedSections.has(key)) return prev;
      const next = new Set(prev.passedSections);
      next.add(key);
      return { ...prev, passedSections: next };
    });
  };

  const handlePassMasteryConv = (lessonId, convIdx, totalConvs = 10) => {
    const key = `${lessonId}::${convIdx}`;
    setProgression((prev) => {
      const nextConvs = new Set(prev.passedMasteryConvs);
      nextConvs.add(key);

      let allDone = true;
      for (let i = 0; i < totalConvs; i++) {
        if (!nextConvs.has(`${lessonId}::${i}`)) {
          allDone = false;
          break;
        }
      }

      const nextMastered = new Set(prev.masteredLessons);
      if (allDone) nextMastered.add(lessonId);

      return {
        ...prev,
        passedMasteryConvs: nextConvs,
        masteredLessons: nextMastered,
      };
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
        passedSections={progression.passedSections}
        onPassSection={handlePassSection}
        passedMasteryConvs={progression.passedMasteryConvs}
        onPassMasteryConv={handlePassMasteryConv}
        isLessonMastered={progression.masteredLessons.has(activeLesson.id)}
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
      masteredLessons={progression.masteredLessons}
    />
  );
}
