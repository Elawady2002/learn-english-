import React, { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Headphones,
  Keyboard,
  Lightbulb,
  Lock,
  MessageCircle,
  Mic,
  MicOff,
  RotateCcw,
  Trophy,
  Volume2,
  VolumeX,
} from "lucide-react";
import { soundEngine } from "../utils/soundEngine";
import { SentenceIllustration } from "./SentenceIllustration";
import { ConversationChallenge } from "./ConversationChallenge";
import {
  getFinalMasteryConversations,
  getSectionConversation,
} from "../data/conversations";

const isTypable = (ch) => /[a-zA-Z0-9 ]/.test(ch);

const CONTRACTIONS = {
  im: "i am",
  youre: "you are",
  hes: "he is",
  shes: "she is",
  its: "it is",
  were: "we are",
  theyre: "they are",
  whats: "what is",
  hows: "how is",
  wheres: "where is",
  thats: "that is",
  theres: "there is",
  dont: "do not",
  doesnt: "does not",
  didnt: "did not",
  cant: "can not",
  cannot: "can not",
  wont: "will not",
  wouldnt: "would not",
  couldnt: "could not",
  shouldnt: "should not",
  isnt: "is not",
  arent: "are not",
  havent: "have not",
  hasnt: "has not",
  ill: "i will",
  youll: "you will",
  id: "i would",
  ive: "i have",
  weve: "we have",
  youve: "you have",
  howve: "how have",
};

function normalizeWords(text) {
  return text
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .flatMap((w) => (CONTRACTIONS[w] ? CONTRACTIONS[w].split(" ") : [w]));
}

function evaluateSpeech(targetText, spokenText) {
  const targetTokens = targetText.trim().split(/\s+/).filter(Boolean);
  const spokenSet = new Set(normalizeWords(spokenText));

  let matchedCount = 0;
  const words = targetTokens.map((raw) => {
    const parts = normalizeWords(raw);
    const matched = parts.length === 0 || parts.every((p) => spokenSet.has(p));
    if (matched) matchedCount++;
    return { text: raw, matched };
  });

  const score =
    targetTokens.length > 0
      ? Math.round((matchedCount / targetTokens.length) * 100)
      : 0;
  return { score, passed: score >= 80, words };
}

const DEFAULT_THEME = {
  pageBg: "#10182b",
  surfaceBg: "#17233d",
  controlBg: "#213154",
  translationBg: "#dbeafe",
  translationText: "#0f1e45",
  skipBg: "#1e3a6d",
  skipText: "#dbeafe",
};

// Cycle training modes cleanly across sentences: Typing -> Listening -> Speaking
function getSentenceMode(indexInSection) {
  const mod = indexInSection % 3;
  if (mod === 1) return "listening";
  if (mod === 2) return "speaking";
  return "typing";
}

export function PracticeArena({
  lesson,
  onBack,
  completedIds = new Set(),
  onMarkCompleted,
  passedSections = new Set(),
  onPassSection,
  passedMasteryConvs = new Set(),
  onPassMasteryConv,
  isLessonMastered = false,
}) {
  const theme = lesson.theme || DEFAULT_THEME;

  // Stage mode: 'practice' | 'section-conv' | 'mastery-hub' | 'mastery-conv'
  const [stage, setStage] = useState("practice");
  const [activeConvSection, setActiveConvSection] = useState(null);
  const [activeMasteryIdx, setActiveMasteryIdx] = useState(0);

  const [idx, setIdx] = useState(0);
  const [cursor, setCursor] = useState(0);
  const [done, setDone] = useState(false);
  const [shakeTick, setShakeTick] = useState(0);
  const [wrongFlash, setWrongFlash] = useState(false);

  const [showLetters, setShowLetters] = useState(true);
  const [showArabic, setShowArabic] = useState(true);
  const [slowMode, setSlowMode] = useState(false);
  const [sfxOn, setSfxOn] = useState(true);
  const [isSpeaking, setIsSpeaking] = useState(false);

  const [isListening, setIsListening] = useState(false);
  const [speechStatus, setSpeechStatus] = useState(null);

  const mobileInputRef = useRef(null);
  const wrongTimerRef = useRef(null);
  const recognitionRef = useRef(null);

  const sections = useMemo(() => {
    const map = new Map();
    lesson.sentences.forEach((s, i) => {
      if (!map.has(s.section)) {
        map.set(s.section, {
          code: s.section,
          titleAr: s.sectionAr,
          titleEn: s.sectionEn,
          firstIndex: i,
          lastIndex: i,
          items: [s],
        });
      } else {
        const entry = map.get(s.section);
        entry.lastIndex = i;
        entry.items.push(s);
      }
    });
    return Array.from(map.values());
  }, [lesson.sentences]);

  const unlockedSectionCodes = useMemo(() => {
    const set = new Set();
    sections.forEach((sec, i) => {
      if (i === 0) {
        set.add(sec.code);
      } else {
        const prev = sections[i - 1];
        if (passedSections.has(`${lesson.id}::${prev.code}`)) {
          set.add(sec.code);
        }
      }
    });
    return set;
  }, [sections, passedSections, lesson.id]);

  const allSectionsPassed = useMemo(
    () =>
      sections.length > 0 &&
      sections.every((sec) => passedSections.has(`${lesson.id}::${sec.code}`)),
    [sections, passedSections, lesson.id]
  );

  const masteryConversations = useMemo(
    () => getFinalMasteryConversations(lesson),
    [lesson]
  );

  const passedMasteryCount = useMemo(() => {
    let c = 0;
    for (let i = 0; i < masteryConversations.length; i++) {
      if (passedMasteryConvs.has(`${lesson.id}::${i}`)) c++;
    }
    return c;
  }, [masteryConversations.length, passedMasteryConvs, lesson.id]);

  const sentence = lesson.sentences[idx];
  const currentSectionObj = sections.find((s) => s.code === sentence?.section);
  const indexInSection = currentSectionObj
    ? idx - currentSectionObj.firstIndex
    : 0;
  const currentMode = getSentenceMode(indexInSection);
  const isLastInSection = currentSectionObj && idx === currentSectionObj.lastIndex;

  const { chars, wordGroups } = useMemo(() => {
    if (!sentence) return { chars: [], wordGroups: [] };
    const flat = [];
    const groups = [];
    const tokens = sentence.en.split(/(\s+)/);

    for (const token of tokens) {
      if (!token) continue;
      if (/^\s+$/.test(token)) {
        const item = { char: " ", typable: true, index: flat.length, isSpace: true };
        flat.push(item);
        groups.push({ isSpace: true, items: [item] });
      } else {
        const items = [];
        for (const c of token) {
          const item = { char: c, typable: isTypable(c), index: flat.length, isSpace: false };
          flat.push(item);
          items.push(item);
        }
        groups.push({ isSpace: false, items });
      }
    }
    return { chars: flat, wordGroups: groups };
  }, [sentence]);

  const stopListening = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {}
      recognitionRef.current = null;
    }
    setIsListening(false);
  };

  useEffect(() => {
    soundEngine.unlock();
    if (lesson.audioUrl) {
      soundEngine.preloadAudio(lesson.audioUrl);
    }
    return () => {
      soundEngine.stopVoice();
      stopListening();
      if (wrongTimerRef.current) clearTimeout(wrongTimerRef.current);
    };
  }, [lesson.audioUrl]);

  useEffect(() => {
    soundEngine.sfxEnabled = sfxOn;
  }, [sfxOn]);

  const playCurrentAudio = (overrideSlow) => {
    if (!sentence) return;
    const useSlow = typeof overrideSlow === "boolean" ? overrideSlow : slowMode;
    soundEngine.playSegment(lesson.audioUrl, sentence.start, sentence.end, {
      rate: useSlow ? 0.75 : 1,
      fallbackText: sentence.en,
      onStart: () => setIsSpeaking(true),
      onEnd: () => setIsSpeaking(false),
    });
  };

  useEffect(() => {
    if (!sentence || stage !== "practice") return;
    stopListening();
    setSpeechStatus(null);
    setWrongFlash(false);
    // In listening mode, hide letters by default so user trains their ear!
    setShowLetters(currentMode !== "listening");

    let first = 0;
    while (first < chars.length && !chars[first].typable) first++;
    setCursor(first);
    setDone(false);

    const timer = setTimeout(() => {
      playCurrentAudio();
    }, 120);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idx, lesson.id, stage]);

  const toggleMicrophone = () => {
    if (isListening) {
      stopListening();
      setSpeechStatus(null);
      return;
    }

    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      setSpeechStatus({
        type: "error",
        message: "المتصفح مش بيدعم الميكروفون الصوتي — جرّب Chrome أو Edge.",
      });
      return;
    }

    soundEngine.unlock();
    soundEngine.stopVoice();

    try {
      const rec = new SR();
      rec.lang = "en-US";
      rec.interimResults = true;
      rec.maxAlternatives = 1;
      rec.continuous = false;
      recognitionRef.current = rec;

      setIsListening(true);
      setSpeechStatus({ type: "listening", transcript: "" });

      let finalTranscript = "";

      rec.onresult = (event) => {
        let interim = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const t = event.results[i][0].transcript;
          if (event.results[i].isFinal) {
            finalTranscript += t + " ";
          } else {
            interim += t;
          }
        }
        setSpeechStatus({
          type: "listening",
          transcript: (finalTranscript + interim).trim(),
        });
      };

      rec.onerror = (event) => {
        setIsListening(false);
        recognitionRef.current = null;
        if (event.error === "aborted") return;
        const msg =
          event.error === "not-allowed"
            ? "اسمح للمتصفح باستخدام الميكروفون من الأيقونة اللي فوق في شريط العنوان."
            : event.error === "no-speech"
            ? "ما سمعتش صوت — اضغط على الميكروفون واتكلم بوضوح."
            : "حصلت مشكلة في الميكروفون — جرّب تاني.";
        setSpeechStatus({ type: "error", message: msg });
      };

      rec.onend = () => {
        setIsListening(false);
        recognitionRef.current = null;
        const spoken = finalTranscript.trim();
        if (!spoken || !sentence) return;

        const res = evaluateSpeech(sentence.en, spoken);
        setSpeechStatus({ type: "result", transcript: spoken, ...res });

        if (res.passed) {
          setCursor(chars.length);
          setDone(true);
          onMarkCompleted(sentence.id);
          soundEngine.playSuccess();
        } else {
          soundEngine.playError();
          setShakeTick((t) => t + 1);
          setWrongFlash(true);
          if (wrongTimerRef.current) clearTimeout(wrongTimerRef.current);
          wrongTimerRef.current = setTimeout(() => setWrongFlash(false), 450);
        }
      };

      rec.start();
    } catch {
      setIsListening(false);
      setSpeechStatus({
        type: "error",
        message: "تعذّر تشغيل الميكروفون — جرّب تاني.",
      });
    }
  };

  const handleChar = (key) => {
    if (stage !== "practice" || done || !sentence) return;
    const expected = chars[cursor];
    if (!expected) return;

    if (key.toLowerCase() === expected.char.toLowerCase()) {
      setWrongFlash(false);
      soundEngine.playKey(expected.isSpace);

      let next = cursor + 1;
      while (next < chars.length && !chars[next].typable) next++;
      setCursor(next);

      if (next >= chars.length) {
        setDone(true);
        onMarkCompleted(sentence.id);
        soundEngine.playSuccess();
      }
    } else {
      soundEngine.playError();
      setShakeTick((t) => t + 1);
      setWrongFlash(true);
      if (wrongTimerRef.current) clearTimeout(wrongTimerRef.current);
      wrongTimerRef.current = setTimeout(() => setWrongFlash(false), 380);
    }
  };

  const canAdvanceCurrent =
    done || (sentence && completedIds.has(sentence.id));

  const goNext = () => {
    if (!canAdvanceCurrent) return;
    if (isLastInSection && currentSectionObj) {
      // Trigger Section Mini-Conversation to unlock the next section!
      setActiveConvSection(currentSectionObj);
      setStage("section-conv");
      return;
    }
    if (idx + 1 < lesson.sentences.length) {
      setIdx(idx + 1);
    }
  };

  const goPrev = () => {
    if (currentSectionObj && idx > currentSectionObj.firstIndex) {
      setIdx(idx - 1);
    }
  };

  const restartSentence = () => {
    let first = 0;
    while (first < chars.length && !chars[first].typable) first++;
    setCursor(first);
    setDone(false);
    setSpeechStatus(null);
    playCurrentAudio();
  };

  useEffect(() => {
    if (stage !== "practice") return;
    const onKeyDown = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        setShowLetters((v) => !v);
        return;
      }
      if (e.key === "ArrowRight") {
        e.preventDefault();
        playCurrentAudio();
        return;
      }
      if (e.key === "Tab") {
        e.preventDefault();
        setShowArabic((v) => !v);
        return;
      }
      if (e.key === "Enter") {
        e.preventDefault();
        if (canAdvanceCurrent) {
          goNext();
        } else {
          playCurrentAudio();
        }
        return;
      }
      if (e.key === " ") {
        e.preventDefault();
        handleChar(" ");
        return;
      }
      if (e.key.length === 1) {
        handleChar(e.key);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  const progressPct = Math.round(
    ((idx + (done ? 1 : cursor / Math.max(1, chars.length))) /
      Math.max(1, lesson.sentences.length)) *
      100
  );

  const sectionConversation = useMemo(() => {
    if (!activeConvSection) return null;
    return getSectionConversation(
      lesson,
      activeConvSection.code,
      activeConvSection.items
    );
  }, [activeConvSection, lesson]);

  return (
    <div
      className="flex min-h-screen flex-col justify-between text-[#f6f1e9] transition-colors duration-300"
      style={{ backgroundColor: theme.pageBg }}
    >
      <input
        ref={mobileInputRef}
        type="text"
        className="pointer-events-none fixed left-0 top-0 h-px w-px opacity-0"
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        spellCheck={false}
        onChange={(e) => {
          const val = e.target.value;
          if (val) {
            for (const c of val) handleChar(c);
            e.target.value = "";
          }
        }}
      />

      {/* Top Editorial Bar — Strict Sequential Section Pills */}
      <header className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-5 pt-6 sm:px-8">
        <div className="flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => {
              soundEngine.stopVoice();
              stopListening();
              onBack();
            }}
            aria-label="Back to lessons"
            className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl text-[#f6f1e9] transition hover:brightness-110"
            style={{ backgroundColor: theme.surfaceBg }}
          >
            <ArrowLeft className="h-4 w-4" />
          </button>

          <div className="flex max-w-xl flex-1 items-center gap-3">
            <div
              className="h-2.5 flex-1 overflow-hidden rounded-full"
              style={{ backgroundColor: theme.surfaceBg }}
            >
              <motion.div
                className="h-full rounded-full"
                style={{ backgroundColor: lesson.color }}
                animate={{ width: `${progressPct}%` }}
                transition={{ type: "spring", stiffness: 200, damping: 26 }}
              />
            </div>
            <span className="shrink-0 text-xs font-extrabold text-white/70 tabular-nums">
              {idx + 1} / {lesson.sentences.length}
            </span>
          </div>

          <button
            type="button"
            onClick={restartSentence}
            aria-label="Restart sentence"
            className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl text-[#f6f1e9] transition hover:brightness-110"
            style={{ backgroundColor: theme.surfaceBg }}
          >
            <RotateCcw className="h-4 w-4" />
          </button>
        </div>

        {/* Dynamic Book-Banner Header + Locked/Unlocked Section Switcher */}
        <div
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 px-4 py-3"
          style={{ backgroundColor: theme.surfaceBg }}
        >
          <div className="flex items-center gap-3">
            <img
              src={lesson.illustration}
              alt={lesson.titleEn}
              className="h-11 w-11 shrink-0 object-contain"
            />
            <div>
              <h2 className="text-sm font-extrabold text-white">
                {lesson.titleEn}
              </h2>
              <p className="font-ar text-xs font-semibold text-white/70" dir="rtl">
                {stage === "mastery-hub" || stage === "mastery-conv"
                  ? "اختبار إتقان الدرس: 10 محادثات شاملة"
                  : sentence?.sectionAr}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {sections.map((sec) => {
              const isUnlocked = unlockedSectionCodes.has(sec.code);
              const isPassed = passedSections.has(`${lesson.id}::${sec.code}`);
              const isCurrent =
                stage === "practice" && sentence?.section === sec.code;

              return (
                <button
                  key={sec.code}
                  type="button"
                  disabled={!isUnlocked}
                  onClick={() => {
                    if (!isUnlocked) return;
                    setStage("practice");
                    setIdx(sec.firstIndex);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                    isUnlocked
                      ? "cursor-pointer hover:brightness-110"
                      : "cursor-not-allowed opacity-40"
                  }`}
                  style={
                    isCurrent
                      ? { backgroundColor: lesson.color, color: "#ffffff" }
                      : {
                          backgroundColor: theme.pageBg,
                          color: "rgba(255,255,255,0.78)",
                        }
                  }
                >
                  {!isUnlocked ? (
                    <Lock className="h-3 w-3" />
                  ) : isPassed ? (
                    <CheckCircle2 className="h-3 w-3 text-[#4ade80]" />
                  ) : null}
                  <span>
                    {sec.code} · {sec.titleEn}
                  </span>
                </button>
              );
            })}

            {/* Final 10-Conversations Mastery Pill */}
            <button
              type="button"
              disabled={!allSectionsPassed}
              onClick={() => allSectionsPassed && setStage("mastery-hub")}
              className={`font-ar inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-extrabold transition ${
                allSectionsPassed
                  ? "cursor-pointer hover:brightness-110"
                  : "cursor-not-allowed opacity-40"
              }`}
              style={
                stage === "mastery-hub" || stage === "mastery-conv"
                  ? { backgroundColor: lesson.color, color: "#ffffff" }
                  : {
                      backgroundColor: theme.pageBg,
                      color: isLessonMastered ? "#4ade80" : "#fde047",
                    }
              }
            >
              {allSectionsPassed ? (
                <Trophy className="h-3.5 w-3.5" />
              ) : (
                <Lock className="h-3 w-3" />
              )}
              <span>10 محادثات ({passedMasteryCount}/10)</span>
            </button>
          </div>
        </div>
      </header>

      {/* MAIN AREA */}
      <main
        onClick={() => stage === "practice" && mobileInputRef.current?.focus()}
        className="mx-auto flex w-full max-w-4xl flex-1 flex-col items-center justify-center px-5 py-6 text-center"
      >
        {/* STAGE 1: SECTION MINI-CONVERSATION */}
        {stage === "section-conv" && sectionConversation && activeConvSection && (
          <ConversationChallenge
            conversation={sectionConversation}
            theme={theme}
            accentColor={lesson.color}
            badgeText={`اختبار الجزء ${activeConvSection.code}`}
            onCancel={() => setStage("practice")}
            onPass={() => {
              onPassSection(lesson.id, activeConvSection.code);
              const secPos = sections.findIndex(
                (s) => s.code === activeConvSection.code
              );
              if (secPos >= 0 && secPos + 1 < sections.length) {
                setStage("practice");
                setIdx(sections[secPos + 1].firstIndex);
              } else {
                // Finished last section -> unlock 10 Final Mastery Conversations!
                setStage("mastery-hub");
              }
            }}
          />
        )}

        {/* STAGE 2: 10 FINAL MASTERY CONVERSATIONS HUB */}
        {stage === "mastery-hub" && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className="w-full max-w-3xl rounded-3xl border border-white/10 p-6 text-right"
            style={{ backgroundColor: theme.surfaceBg }}
            dir="rtl"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
              <div>
                <h3 className="font-ar text-xl font-extrabold text-white">
                  اختبار إتقان الدرس — 10 محادثات عملية
                </h3>
                <p className="font-ar mt-1 text-xs font-semibold text-white/70">
                  أنهِ الـ 10 محادثات بنسبة 80% على الأقل عشان تفتح الدرس اللي بعده!
                </p>
              </div>
              <span
                className="font-ar rounded-xl px-4 py-2 text-sm font-extrabold text-white tabular-nums"
                style={{ backgroundColor: lesson.color }}
              >
                {passedMasteryCount} / 10 مكتمل
              </span>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {masteryConversations.map((conv, cIdx) => {
                const isDone = passedMasteryConvs.has(`${lesson.id}::${cIdx}`);
                const isUnlocked =
                  cIdx === 0 ||
                  passedMasteryConvs.has(`${lesson.id}::${cIdx - 1}`);
                return (
                  <button
                    key={conv.id}
                    type="button"
                    disabled={!isUnlocked}
                    onClick={() => {
                      setActiveMasteryIdx(cIdx);
                      setStage("mastery-conv");
                    }}
                    className={`flex items-center justify-between gap-3 rounded-2xl border p-4 text-right transition ${
                      isUnlocked
                        ? "cursor-pointer hover:brightness-110"
                        : "cursor-not-allowed opacity-40"
                    }`}
                    style={{
                      backgroundColor: theme.pageBg,
                      borderColor: isDone ? "#4ade80" : "rgba(255,255,255,0.08)",
                    }}
                  >
                    <div className="min-w-0">
                      <p className="font-ar text-sm font-extrabold text-white">
                        {conv.titleAr}
                      </p>
                      <p className="mt-0.5 text-xs font-semibold text-white/60" dir="ltr">
                        {conv.titleEn}
                      </p>
                    </div>
                    <div className="shrink-0">
                      {isDone ? (
                        <CheckCircle2 className="h-5 w-5 text-[#4ade80]" />
                      ) : isUnlocked ? (
                        <MessageCircle
                          className="h-5 w-5"
                          style={{ color: lesson.color }}
                        />
                      ) : (
                        <Lock className="h-4 w-4 text-white/50" />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            {isLessonMastered && (
              <div className="mt-5 flex items-center justify-between rounded-2xl bg-emerald-500/20 px-5 py-4">
                <p className="font-ar text-sm font-extrabold text-[#4ade80]">
                  مبروك! أتقنت الدرس بالكامل واتفتحلك الدرس اللي بعده 🎉
                </p>
                <button
                  type="button"
                  onClick={onBack}
                  className="font-ar cursor-pointer rounded-xl bg-emerald-500 px-5 py-2 text-xs font-extrabold text-white"
                >
                  ارجع للدروس
                </button>
              </div>
            )}
          </motion.div>
        )}

        {/* STAGE 3: ACTIVE MASTERY CONVERSATION (1..10) */}
        {stage === "mastery-conv" && masteryConversations[activeMasteryIdx] && (
          <ConversationChallenge
            conversation={masteryConversations[activeMasteryIdx]}
            theme={theme}
            accentColor={lesson.color}
            badgeText={`محادثة ${activeMasteryIdx + 1} من 10`}
            onCancel={() => setStage("mastery-hub")}
            onPass={() => {
              onPassMasteryConv(
                lesson.id,
                activeMasteryIdx,
                masteryConversations.length
              );
              if (activeMasteryIdx + 1 < masteryConversations.length) {
                setActiveMasteryIdx(activeMasteryIdx + 1);
              } else {
                setStage("mastery-hub");
              }
            }}
          />
        )}

        {/* STAGE 4: MAIN SENTENCE TRAINING (Typing + Listening + Speaking) */}
        {stage === "practice" && (
          <AnimatePresence mode="wait">
            <motion.div
              key={sentence?.id}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.2 }}
              className="flex w-full flex-col items-center gap-6"
            >
              {/* Mode Pill + Tag */}
              <div className="flex flex-wrap items-center justify-center gap-2" dir="rtl">
                <span
                  className="font-ar inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-extrabold text-white"
                  style={{ backgroundColor: lesson.color }}
                >
                  {currentMode === "listening" ? (
                    <>
                      <Headphones className="h-3.5 w-3.5" />
                      <span>استماع وكتابة</span>
                    </>
                  ) : currentMode === "speaking" ? (
                    <>
                      <Mic className="h-3.5 w-3.5" />
                      <span>نطق بالميكروفون (أو كتابة)</span>
                    </>
                  ) : (
                    <>
                      <Keyboard className="h-3.5 w-3.5" />
                      <span>كتابة وتدريب</span>
                    </>
                  )}
                </span>

                {sentence?.tag && (
                  <span
                    className="font-ar rounded-full border border-white/10 px-3.5 py-1 text-xs font-bold"
                    style={{
                      backgroundColor: theme.surfaceBg,
                      color: theme.translationBg,
                    }}
                  >
                    {sentence.tag}
                  </span>
                )}
              </div>

              {/* TOP MEANING BLOCK: Transparent Semantic Illustration + Clear Arabic Translation ABOVE English */}
              <AnimatePresence>
                {showArabic && (
                  <motion.div
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    dir="rtl"
                    className="flex flex-col items-center gap-2"
                  >
                    <div className="flex items-center justify-center gap-3.5">
                      <SentenceIllustration
                        en={sentence?.en}
                        sectionEn={sentence?.sectionEn}
                        className="h-14 w-14 shrink-0"
                      />
                      <p
                        className="font-ar text-xl font-extrabold leading-relaxed sm:text-2xl"
                        style={{ color: theme.translationBg }}
                      >
                        {sentence?.ar}
                      </p>
                    </div>
                    {sentence?.tip && (
                      <div
                        className="font-ar inline-flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-bold text-white"
                        style={{ backgroundColor: lesson.color }}
                      >
                        <Lightbulb className="h-3.5 w-3.5" />
                        <span>خلي بالك: {sentence.tip}</span>
                      </div>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Large Editorial English Typing Sentence */}
              <motion.div
                key={`shake-${shakeTick}`}
                animate={shakeTick > 0 ? { x: [0, -7, 7, -4, 4, 0] } : {}}
                transition={{ duration: 0.24 }}
                className="flex max-w-4xl flex-wrap items-baseline justify-center gap-y-3 text-4xl font-extrabold leading-[1.35] tracking-tight sm:text-5xl md:text-6xl"
              >
                {wordGroups.map((group, gIdx) =>
                  group.isSpace ? (
                    <span
                      key={`sp-${gIdx}`}
                      className="relative inline-block w-[0.36em]"
                    >
                      &nbsp;
                      {!done && group.items[0].index === cursor && (
                        <motion.span
                          layoutId="typing-cursor"
                          className="absolute inset-x-0.5 -bottom-1.5 h-1.5 rounded-full"
                          style={{
                            backgroundColor: wrongFlash ? "#ef4444" : lesson.color,
                          }}
                        />
                      )}
                    </span>
                  ) : (
                    <span
                      key={`wg-${gIdx}`}
                      className="inline-flex items-baseline whitespace-nowrap"
                    >
                      {group.items.map((item) => {
                        const isTyped = item.index < cursor || done;
                        const isCurrent = !done && item.index === cursor;
                        const isHidden = !showLetters && item.typable && !isTyped;
                        const isWrongCurrent = isCurrent && wrongFlash;

                        return (
                          <motion.span
                            key={item.index}
                            animate={
                              isTyped && item.typable
                                ? { scale: [1, 1.14, 1] }
                                : { scale: 1 }
                            }
                            transition={{ duration: 0.14 }}
                            className={`relative inline-block transition-colors duration-100 ${
                              isWrongCurrent
                                ? "text-[#f87171]"
                                : !item.typable
                                ? done
                                  ? "text-[#4ade80]"
                                  : "text-[#faf6f0]"
                                : isTyped
                                ? "text-[#4ade80]"
                                : isHidden
                                ? "text-transparent"
                                : "text-white/30"
                            }`}
                          >
                            {item.char}
                            {isHidden && (
                              <span
                                className="absolute inset-x-1 bottom-1 h-1 rounded-full opacity-55"
                                style={{
                                  backgroundColor: isWrongCurrent
                                    ? "#ef4444"
                                    : lesson.color,
                                }}
                              />
                            )}
                            {isCurrent && (
                              <motion.span
                                layoutId="typing-cursor"
                                transition={{
                                  type: "spring",
                                  stiffness: 520,
                                  damping: 32,
                                }}
                                className="absolute inset-x-0 -bottom-1.5 h-1.5 rounded-full"
                                style={{
                                  backgroundColor: isWrongCurrent
                                    ? "#ef4444"
                                    : lesson.color,
                                }}
                              />
                            )}
                          </motion.span>
                        );
                      })}
                    </span>
                  )
                )}
              </motion.div>

              {/* Live Speech Recognition Pronunciation Feedback */}
              <AnimatePresence>
                {speechStatus && (
                  <motion.div
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    className="flex max-w-xl flex-col items-center gap-2 rounded-2xl border px-5 py-3 text-sm"
                    style={{
                      backgroundColor: theme.surfaceBg,
                      borderColor:
                        speechStatus.type === "result"
                          ? speechStatus.passed
                            ? "#22c55e"
                            : "#ef4444"
                          : speechStatus.type === "error"
                          ? "#ef4444"
                          : lesson.color,
                    }}
                  >
                    {speechStatus.type === "listening" && (
                      <div className="flex items-center gap-2.5" dir="rtl">
                        <span className="h-2.5 w-2.5 animate-ping rounded-full bg-red-500" />
                        <span className="font-ar font-bold text-white">
                          {speechStatus.transcript
                            ? `سمعتك بتقول: "${speechStatus.transcript}"`
                            : "اتكلم دلوقتي وانطق الجملة بالإنجليزي..."}
                        </span>
                      </div>
                    )}

                    {speechStatus.type === "error" && (
                      <p className="font-ar font-bold text-red-400" dir="rtl">
                        {speechStatus.message}
                      </p>
                    )}

                    {speechStatus.type === "result" && (
                      <>
                        <div className="flex items-center gap-2" dir="rtl">
                          <span
                            className={`font-ar font-extrabold ${
                              speechStatus.passed
                                ? "text-[#4ade80]"
                                : "text-[#f87171]"
                            }`}
                          >
                            {speechStatus.passed
                              ? `نطق ممتاز! ✓ (${speechStatus.score}%)`
                              : `حاول تاني (${speechStatus.score}%)`}
                          </span>
                        </div>
                        <div className="flex flex-wrap justify-center gap-1.5 text-base font-extrabold">
                          {speechStatus.words.map((w, wi) => (
                            <span
                              key={wi}
                              className={
                                w.matched ? "text-[#4ade80]" : "text-[#f87171]"
                              }
                            >
                              {w.text}
                            </span>
                          ))}
                        </div>
                        <p className="text-xs text-white/60">
                          You said: &ldquo;{speechStatus.transcript}&rdquo;
                        </p>
                      </>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          </AnimatePresence>
        )}
      </main>

      {/* Bottom Control Dock (shown during sentence practice) */}
      {stage === "practice" && (
        <footer className="mx-auto w-full max-w-5xl px-5 pb-7 sm:px-8">
          <div
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 px-4 py-3"
            style={{ backgroundColor: theme.surfaceBg }}
          >
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => playCurrentAudio()}
                title="Listen (→)"
                className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-xl px-4 text-xs font-extrabold text-white transition hover:brightness-110"
                style={{
                  backgroundColor: isSpeaking ? lesson.color : theme.controlBg,
                }}
              >
                <Volume2 className={`h-4 w-4 ${isSpeaking ? "animate-pulse" : ""}`} />
                <span>→</span>
              </button>

              <button
                type="button"
                onClick={() => setShowLetters((v) => !v)}
                title="Show / Hide letters (←)"
                className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-xl px-3.5 text-xs font-bold transition hover:brightness-110"
                style={
                  showLetters
                    ? { backgroundColor: theme.controlBg, color: "#ffffff" }
                    : {
                        backgroundColor: theme.translationBg,
                        color: theme.translationText,
                      }
                }
              >
                {showLetters ? (
                  <Eye className="h-4 w-4" />
                ) : (
                  <EyeOff className="h-4 w-4" />
                )}
                <span>←</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const next = !slowMode;
                  setSlowMode(next);
                  playCurrentAudio(next);
                }}
                title="Audio speed"
                className="inline-flex h-11 cursor-pointer items-center rounded-xl px-3.5 text-xs font-extrabold transition hover:brightness-110"
                style={
                  slowMode
                    ? {
                        backgroundColor: theme.translationBg,
                        color: theme.translationText,
                      }
                    : {
                        backgroundColor: theme.controlBg,
                        color: "rgba(255,255,255,0.8)",
                      }
                }
              >
                {slowMode ? "0.75x" : "1x"}
              </button>

              <button
                type="button"
                onClick={() => setShowArabic((v) => !v)}
                title="Arabic translation (Tab)"
                className="font-ar inline-flex h-11 cursor-pointer items-center rounded-xl px-3.5 text-sm font-extrabold transition hover:brightness-110"
                style={
                  showArabic
                    ? {
                        backgroundColor: theme.translationBg,
                        color: theme.translationText,
                      }
                    : {
                        backgroundColor: theme.controlBg,
                        color: "rgba(255,255,255,0.75)",
                      }
                }
              >
                ع
              </button>

              <button
                type="button"
                onClick={toggleMicrophone}
                title="Speak & check pronunciation"
                aria-label="Speak and check pronunciation"
                className={`inline-flex h-11 cursor-pointer items-center gap-2 rounded-xl px-3.5 text-xs font-extrabold text-white transition hover:brightness-110 ${
                  isListening
                    ? "animate-pulse ring-2 ring-red-400"
                    : currentMode === "speaking"
                    ? "ring-2 ring-white/40"
                    : ""
                }`}
                style={{
                  backgroundColor: isListening
                    ? "#dc2626"
                    : currentMode === "speaking"
                    ? lesson.color
                    : theme.controlBg,
                }}
              >
                {isListening ? (
                  <MicOff className="h-4 w-4" />
                ) : (
                  <Mic className="h-4 w-4" />
                )}
                <span className="font-ar hidden sm:inline">
                  {isListening ? "بيسمع..." : "انطق"}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setSfxOn((v) => !v)}
                title="Keyboard sounds"
                className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl text-white/80 transition hover:text-white"
                style={{ backgroundColor: theme.controlBg }}
              >
                {sfxOn ? (
                  <Volume2 className="h-4 w-4" />
                ) : (
                  <VolumeX className="h-4 w-4 opacity-50" />
                )}
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={goPrev}
                disabled={!currentSectionObj || idx <= currentSectionObj.firstIndex}
                aria-label="Previous"
                className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-30"
                style={{ backgroundColor: theme.controlBg }}
              >
                <ArrowLeft className="h-4 w-4" />
              </button>

              <button
                type="button"
                disabled={!canAdvanceCurrent}
                onClick={goNext}
                className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-xl px-6 text-sm font-extrabold transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
                style={
                  canAdvanceCurrent
                    ? { backgroundColor: lesson.color, color: "#ffffff" }
                    : { backgroundColor: theme.controlBg, color: "rgba(255,255,255,0.6)" }
                }
              >
                {!canAdvanceCurrent && <Lock className="h-3.5 w-3.5" />}
                <span className="font-ar">
                  {isLastInSection ? "محادثة الجزء" : "التالي"}
                </span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </footer>
      )}
    </div>
  );
}
