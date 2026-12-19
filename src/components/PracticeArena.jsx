import React, { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  Lightbulb,
  Mic,
  MicOff,
  RotateCcw,
  Volume2,
  VolumeX,
} from "lucide-react";
import { soundEngine } from "../utils/soundEngine";

const isTypable = (ch) => /[a-zA-Z0-9 ]/.test(ch);

const CONTRACTIONS = {
  "im": "i am",
  "youre": "you are",
  "hes": "he is",
  "shes": "she is",
  "its": "it is",
  "were": "we are",
  "theyre": "they are",
  "whats": "what is",
  "hows": "how is",
  "wheres": "where is",
  "thats": "that is",
  "theres": "there is",
  "dont": "do not",
  "doesnt": "does not",
  "didnt": "did not",
  "cant": "can not",
  "cannot": "can not",
  "wont": "will not",
  "wouldnt": "would not",
  "couldnt": "could not",
  "shouldnt": "should not",
  "isnt": "is not",
  "arent": "are not",
  "havent": "have not",
  "hasnt": "has not",
  "ill": "i will",
  "youll": "you will",
  "id": "i would",
  "ive": "i have",
  "weve": "we have",
  "youve": "you have",
  "howve": "how have",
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
  const targetTokens = targetText
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const spokenNorm = normalizeWords(spokenText);
  const spokenSet = new Set(spokenNorm);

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

export function PracticeArena({ lesson, onBack, onMarkCompleted }) {
  const theme = lesson.theme || DEFAULT_THEME;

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
  const [lessonFinished, setLessonFinished] = useState(false);
  const [stats, setStats] = useState({ correct: 0, wrong: 0 });

  // Speech recognition state
  const [isListening, setIsListening] = useState(false);
  const [speechStatus, setSpeechStatus] = useState(null); // { type: 'listening'|'result'|'error', transcript, score, passed, words, message }

  const mobileInputRef = useRef(null);
  const wrongTimerRef = useRef(null);
  const recognitionRef = useRef(null);
  const sentence = lesson.sentences[idx];

  const sections = useMemo(() => {
    const map = new Map();
    lesson.sentences.forEach((s, i) => {
      if (!map.has(s.section)) {
        map.set(s.section, {
          code: s.section,
          titleAr: s.sectionAr,
          titleEn: s.sectionEn,
          firstIndex: i,
        });
      }
    });
    return Array.from(map.values());
  }, [lesson.sentences]);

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
    if (!sentence) return;
    stopListening();
    setSpeechStatus(null);
    setWrongFlash(false);
    let first = 0;
    while (first < chars.length && !chars[first].typable) first++;
    setCursor(first);
    setDone(false);

    const timer = setTimeout(() => {
      playCurrentAudio();
    }, 120);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idx, lesson.id]);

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
        const combined = (finalTranscript + interim).trim();
        setSpeechStatus({ type: "listening", transcript: combined });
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
        setSpeechStatus({
          type: "result",
          transcript: spoken,
          ...res,
        });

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
    if (lessonFinished || done || !sentence) return;
    const expected = chars[cursor];
    if (!expected) return;

    if (key.toLowerCase() === expected.char.toLowerCase()) {
      setWrongFlash(false);
      setStats((s) => ({ ...s, correct: s.correct + 1 }));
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
      setStats((s) => ({ ...s, wrong: s.wrong + 1 }));
      soundEngine.playError();
      setShakeTick((t) => t + 1);
      setWrongFlash(true);
      if (wrongTimerRef.current) clearTimeout(wrongTimerRef.current);
      wrongTimerRef.current = setTimeout(() => setWrongFlash(false), 380);
    }
  };

  const goNext = () => {
    if (idx + 1 < lesson.sentences.length) {
      setIdx(idx + 1);
    } else {
      setLessonFinished(true);
    }
  };

  const goPrev = () => {
    if (idx > 0) setIdx(idx - 1);
  };

  const restartSentence = () => {
    let first = 0;
    while (first < chars.length && !chars[first].typable) first++;
    setCursor(first);
    setDone(false);
    playCurrentAudio();
  };

  useEffect(() => {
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
        if (lessonFinished) {
          setLessonFinished(false);
          setIdx(0);
        } else if (done) {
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

  const accuracy =
    stats.correct + stats.wrong === 0
      ? 100
      : Math.round((stats.correct / (stats.correct + stats.wrong)) * 100);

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

      {/* Top Editorial Bar — Dynamic Per-Lesson Theme */}
      <header className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-5 pt-6 sm:px-8">
        <div className="flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => {
              soundEngine.stopVoice();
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

        {/* Dynamic Book-Banner Header + Section Switcher */}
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
                {sentence?.sectionAr}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {sections.map((sec) => {
              const isCurrent = sentence?.section === sec.code;
              return (
                <button
                  key={sec.code}
                  type="button"
                  onClick={() => setIdx(sec.firstIndex)}
                  className="cursor-pointer rounded-xl px-3 py-1.5 text-xs font-bold transition hover:brightness-110"
                  style={
                    isCurrent
                      ? { backgroundColor: lesson.color, color: "#ffffff" }
                      : { backgroundColor: theme.pageBg, color: "rgba(255,255,255,0.72)" }
                  }
                >
                  {sec.code} · {sec.titleEn}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      {/* Main Typing Stage */}
      <main
        onClick={() => mobileInputRef.current?.focus()}
        className="mx-auto flex w-full max-w-4xl flex-1 flex-col items-center justify-center px-5 py-8 text-center"
      >
        <AnimatePresence mode="wait">
          <motion.div
            key={sentence?.id}
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.2 }}
            className="flex w-full flex-col items-center gap-7"
          >
            {sentence?.tag && (
              <span
                className="font-ar rounded-full border border-white/10 px-4 py-1 text-xs font-bold"
                style={{
                  backgroundColor: theme.surfaceBg,
                  color: theme.translationBg,
                }}
              >
                {sentence.tag}
              </span>
            )}

            {/* Large Editorial Sentence */}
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
                        style={{ backgroundColor: lesson.color }}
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
                              className="absolute inset-x-1 bottom-1 h-1 rounded-full opacity-50"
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

            {/* High-Contrast Lesson-Tinted Arabic Translation Card */}
            <AnimatePresence>
              {showArabic && (
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  dir="rtl"
                  className="flex flex-col items-center gap-2.5 rounded-2xl border-2 px-8 py-4"
                  style={{
                    backgroundColor: theme.translationBg,
                    color: theme.translationText,
                    borderColor: lesson.color,
                  }}
                >
                  <p className="font-ar text-xl font-extrabold leading-relaxed sm:text-2xl">
                    {sentence?.ar}
                  </p>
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
      </main>

      {/* Dynamic Theme-Matched Bottom Control Dock */}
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
                  : { backgroundColor: theme.translationBg, color: theme.translationText }
              }
            >
              {showLetters ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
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
                  ? { backgroundColor: theme.translationBg, color: theme.translationText }
                  : { backgroundColor: theme.controlBg, color: "rgba(255,255,255,0.8)" }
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
                  ? { backgroundColor: theme.translationBg, color: theme.translationText }
                  : { backgroundColor: theme.controlBg, color: "rgba(255,255,255,0.75)" }
              }
            >
              ع
            </button>

            <button
              type="button"
              onClick={toggleMicrophone}
              title="Speak & check pronunciation"
              aria-label="Speak and check pronunciation"
              className={`inline-flex h-11 cursor-pointer items-center gap-2 rounded-xl px-3.5 text-xs font-extrabold transition hover:brightness-110 ${
                isListening ? "animate-pulse text-white ring-2 ring-red-400" : "text-white"
              }`}
              style={{
                backgroundColor: isListening ? "#dc2626" : theme.controlBg,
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
              {sfxOn ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4 opacity-50" />}
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={goPrev}
              disabled={idx === 0}
              aria-label="Previous"
              className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-30"
              style={{ backgroundColor: theme.controlBg }}
            >
              <ArrowLeft className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={goNext}
              className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-xl px-6 text-sm font-extrabold transition hover:brightness-110"
              style={
                done
                  ? { backgroundColor: lesson.color, color: "#ffffff" }
                  : { backgroundColor: theme.skipBg, color: theme.skipText }
              }
            >
              <span className="font-ar">{done ? "التالي" : "تخطّي"}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </footer>

      {/* Flat Book-Styled Completion Dialog */}
      <AnimatePresence>
        {lessonFinished && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-5"
          >
            <motion.div
              initial={{ scale: 0.94, y: 12 }}
              animate={{ scale: 1, y: 0 }}
              className="w-full max-w-md overflow-hidden rounded-3xl text-center"
              style={{
                backgroundColor: theme.translationBg,
                color: theme.translationText,
              }}
              dir="rtl"
            >
              <div
                className="flex flex-col items-center px-6 py-6 text-white"
                style={{ backgroundColor: lesson.color }}
              >
                <img
                  src={lesson.illustration}
                  alt={lesson.titleEn}
                  className="h-20 w-20 object-contain"
                />
                <h3 className="font-ar mt-3 text-xl font-extrabold">
                  خلّصت الدرس!
                </h3>
                <p className="mt-0.5 text-sm font-semibold text-white/90">
                  {lesson.titleEn}
                </p>
              </div>

              <div className="p-6">
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-2xl bg-black/5 p-4">
                    <div
                      className="text-2xl font-extrabold"
                      style={{ color: lesson.color }}
                    >
                      {accuracy}%
                    </div>
                    <div className="font-ar mt-1 text-xs font-bold opacity-75">
                      دقة الكتابة
                    </div>
                  </div>
                  <div className="rounded-2xl bg-black/5 p-4">
                    <div className="text-2xl font-extrabold">
                      {lesson.sentences.length}
                    </div>
                    <div className="font-ar mt-1 text-xs font-bold opacity-75">
                      جملة
                    </div>
                  </div>
                </div>

                <div className="mt-5 flex gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setLessonFinished(false);
                      setIdx(0);
                    }}
                    className="font-ar flex-1 cursor-pointer rounded-xl py-3 text-sm font-extrabold text-white"
                    style={{ backgroundColor: lesson.color }}
                  >
                    إعادة
                  </button>
                  <button
                    type="button"
                    onClick={onBack}
                    className="font-ar flex-1 cursor-pointer rounded-xl bg-black/10 py-3 text-sm font-extrabold"
                  >
                    الدروس
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
