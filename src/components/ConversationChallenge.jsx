import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  CheckCircle2,
  HelpCircle,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  Trophy,
  Volume2,
  XCircle,
} from "lucide-react";
import { soundEngine } from "../utils/soundEngine";
import {
  evaluateSpeech,
  normalizeWords,
  startSmartRecognition,
} from "../utils/speechMatcher";

function checkReplyMatch(expected, userInput) {
  const res = evaluateSpeech(expected, userInput);
  if (res.passed) return { isCorrect: true, score: res.score };

  // Also allow natural partial match if the user typed the core key phrase
  // (e.g. "How's it going?" for "Not much! How's it going?")
  const expWords = normalizeWords(expected);
  const usrWords = normalizeWords(userInput);
  if (usrWords.length >= 2) {
    const expSet = new Set(expWords);
    const hits = usrWords.filter((w) => expSet.has(w)).length;
    if (hits >= Math.min(3, expWords.length) && hits / usrWords.length >= 0.7) {
      return { isCorrect: true, score: Math.max(res.score, 85) };
    }
  }
  return { isCorrect: false, score: res.score };
}

export function ConversationChallenge({
  conversation,
  theme,
  accentColor,
  subtitleAr,
  badgeText,
  onPass,
  onCancel,
}) {
  const [turnIdx, setTurnIdx] = useState(0);
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState("");
  const [showHint, setShowHint] = useState(false);
  const [correctCount, setCorrectCount] = useState(0);
  const [waitingNext, setWaitingNext] = useState(false);
  const [finished, setFinished] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [micError, setMicError] = useState("");

  const recRef = useRef(null);
  const inputRef = useRef(null);
  const bottomRef = useRef(null);
  const nextTimerRef = useRef(null);

  const turns = conversation.turns || [];
  const currentTurn = turns[turnIdx];

  const resetChat = () => {
    if (nextTimerRef.current) clearTimeout(nextTimerRef.current);
    if (recRef.current) {
      try {
        recRef.current();
      } catch {}
      recRef.current = null;
    }
    setTurnIdx(0);
    setDraft("");
    setShowHint(false);
    setCorrectCount(0);
    setWaitingNext(false);
    setFinished(false);
    setIsListening(false);
    setMicError("");
    if (turns[0]) {
      setMessages([
        {
          id: "p-0",
          sender: "partner",
          en: turns[0].partnerEn,
          ar: turns[0].partnerAr,
        },
      ]);
    } else {
      setMessages([]);
    }
  };

  useEffect(() => {
    resetChat();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversation.titleEn]);

  useEffect(() => {
    if (!currentTurn || finished) return;
    const t = setTimeout(() => {
      soundEngine.speakFallback(currentTurn.partnerEn, { rate: 0.98 });
      inputRef.current?.focus();
    }, 200);
    return () => {
      clearTimeout(t);
      soundEngine.stopVoice();
    };
  }, [turnIdx, currentTurn, finished]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, waitingNext]);

  useEffect(() => {
    return () => {
      if (nextTimerRef.current) clearTimeout(nextTimerRef.current);
      if (recRef.current) {
        try {
          recRef.current();
        } catch {}
      }
    };
  }, []);

  const advanceTurn = () => {
    setWaitingNext(false);
    setShowHint(false);
    setDraft("");
    setMicError("");

    if (turnIdx + 1 < turns.length) {
      const nextIdx = turnIdx + 1;
      setTurnIdx(nextIdx);
      setMessages((prev) => [
        ...prev,
        {
          id: `p-${nextIdx}`,
          sender: "partner",
          en: turns[nextIdx].partnerEn,
          ar: turns[nextIdx].partnerAr,
        },
      ]);
    } else {
      setFinished(true);
    }
  };

  const handleSend = (overrideText) => {
    const text = (typeof overrideText === "string" ? overrideText : draft).trim();
    if (!text || waitingNext || !currentTurn) return;

    if (recRef.current) {
      try {
        recRef.current();
      } catch {}
      recRef.current = null;
      setIsListening(false);
    }

    const { isCorrect } = checkReplyMatch(currentTurn.answer, text);
    if (isCorrect) {
      setCorrectCount((c) => c + 1);
      soundEngine.playSuccess();
    } else {
      soundEngine.playError();
    }

    setMessages((prev) => [
      ...prev,
      {
        id: `u-${turnIdx}-${Date.now()}`,
        sender: "user",
        text,
        isCorrect,
        expected: currentTurn.answer,
      },
    ]);

    setDraft("");
    setWaitingNext(true);

    // Smooth auto-flow like a real chat (fast when right, slightly longer to read correction when wrong)
    nextTimerRef.current = setTimeout(
      () => {
        advanceTurn();
      },
      isCorrect ? 950 : 2100
    );
  };

  const handleMicToggle = () => {
    if (waitingNext || !currentTurn) return;
    if (isListening && recRef.current) {
      try {
        recRef.current();
      } catch {}
      recRef.current = null;
      setIsListening(false);
      return;
    }

    soundEngine.unlock();
    soundEngine.stopVoice();
    setMicError("");
    setIsListening(true);

    recRef.current = startSmartRecognition({
      targetText: currentTurn.answer,
      onListeningStart: () => setIsListening(true),
      onInterim: (transcript) => {
        setDraft(transcript);
      },
      onFinalResult: (res) => {
        setDraft(res.transcript);
        handleSend(res.transcript);
      },
      onError: (msg) => {
        setMicError(msg);
      },
      onEnd: () => {
        setIsListening(false);
        recRef.current = null;
      },
    });
  };

  const scorePct =
    turns.length > 0 ? Math.round((correctCount / turns.length) * 100) : 100;
  const passed = scorePct >= 80;

  if (finished) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="mx-auto flex w-full max-w-xl flex-col items-center rounded-3xl border border-white/10 p-7 text-center"
        style={{ backgroundColor: theme.surfaceBg }}
        dir="rtl"
      >
        <div
          className="flex h-16 w-16 items-center justify-center rounded-2xl text-white"
          style={{ backgroundColor: passed ? "#16a34a" : "#dc2626" }}
        >
          {passed ? <Trophy className="h-8 w-8" /> : <RotateCcw className="h-8 w-8" />}
        </div>

        <h3 className="font-ar mt-4 text-2xl font-extrabold text-white">
          {passed ? "ممتاز! نجحت في المحادثة 🎉" : "حاول تاني عشان تفتح اللي بعده"}
        </h3>
        <p className="font-ar mt-1 text-sm text-white/75">
          {conversation.titleAr}
        </p>

        <div className="mt-5 flex items-center gap-4">
          <div className="rounded-2xl bg-black/25 px-6 py-3">
            <div
              className="text-3xl font-extrabold tabular-nums"
              style={{ color: passed ? "#4ade80" : "#f87171" }}
            >
              {scorePct}%
            </div>
            <div className="font-ar text-xs text-white/65">النتيجة (المطلوب 80%)</div>
          </div>
          <div className="rounded-2xl bg-black/25 px-6 py-3">
            <div className="text-3xl font-extrabold text-white tabular-nums">
              {correctCount}/{turns.length}
            </div>
            <div className="font-ar text-xs text-white/65">ردود صحيحة</div>
          </div>
        </div>

        <div className="mt-6 flex w-full gap-3">
          {passed ? (
            <button
              type="button"
              onClick={() => onPass(scorePct)}
              className="font-ar flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl py-3.5 text-sm font-extrabold text-white transition hover:brightness-110"
              style={{ backgroundColor: accentColor }}
            >
              <span>كمّل للمرحلة الجاية</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={resetChat}
              className="font-ar flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl py-3.5 text-sm font-extrabold text-white transition hover:brightness-110"
              style={{ backgroundColor: accentColor }}
            >
              <RotateCcw className="h-4 w-4" />
              <span>إعادة المحادثة</span>
            </button>
          )}
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="mx-auto flex h-[540px] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-white/10"
      style={{ backgroundColor: theme.surfaceBg }}
    >
      {/* Clean Messenger-Style Top Header */}
      <div className="flex items-center justify-between gap-3 border-b border-white/10 px-5 py-3.5">
        <div className="flex items-center gap-3">
          <div className="relative">
            <div
              className="flex h-10 w-10 items-center justify-center rounded-full text-sm font-extrabold text-white"
              style={{ backgroundColor: accentColor }}
            >
              {conversation.partnerName?.[0] || "A"}
            </div>
            <span className="absolute right-0 bottom-0 h-3 w-3 rounded-full border-2 border-[#17233d] bg-[#4ade80]" />
          </div>
          <div className="text-left">
            <div className="flex items-center gap-2">
              <span className="text-sm font-extrabold text-white">
                {conversation.partnerName}
              </span>
              {badgeText && (
                <span
                  className="font-ar rounded-md px-2 py-0.5 text-[10px] font-extrabold text-white"
                  style={{ backgroundColor: accentColor }}
                >
                  {badgeText}
                </span>
              )}
            </div>
            <p className="font-ar text-xs text-white/65" dir="rtl">
              {subtitleAr || conversation.titleAr}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {/* Progress Dots */}
          <div className="hidden items-center gap-1.5 sm:flex">
            {turns.map((_, i) => (
              <span
                key={i}
                className="h-2 rounded-full transition-all"
                style={{
                  width: i === turnIdx ? 18 : 8,
                  backgroundColor:
                    i < turnIdx
                      ? "#4ade80"
                      : i === turnIdx
                      ? accentColor
                      : "rgba(255,255,255,0.2)",
                }}
              />
            ))}
          </div>

          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="font-ar cursor-pointer rounded-xl px-3 py-1.5 text-xs font-bold text-white/75 transition hover:text-white"
              style={{ backgroundColor: theme.controlBg }}
            >
              رجوع
            </button>
          )}
        </div>
      </div>

      {/* Scrollable Real Chat Messages Area */}
      <div className="flex flex-1 flex-col gap-3.5 overflow-y-auto px-5 py-5">
        <AnimatePresence initial={false}>
          {messages.map((msg) =>
            msg.sender === "partner" ? (
              <motion.div
                key={msg.id}
                initial={{ opacity: 0, y: 10, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                className="flex max-w-[85%] items-end gap-2.5 self-start"
              >
                <div
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-extrabold text-white"
                  style={{ backgroundColor: accentColor }}
                >
                  {conversation.partnerName?.[0] || "A"}
                </div>
                <div className="rounded-2xl rounded-bl-sm bg-black/30 px-4 py-3 text-left">
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-[15px] font-bold leading-snug text-white">
                      {msg.en}
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        soundEngine.speakFallback(msg.en, { rate: 0.98 })
                      }
                      className="mt-0.5 inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-md bg-white/10 text-white/80 hover:bg-white/20 hover:text-white"
                      title="Listen again"
                    >
                      <Volume2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <p
                    className="font-ar mt-1 text-xs font-medium text-white/65"
                    dir="rtl"
                  >
                    {msg.ar}
                  </p>
                </div>
              </motion.div>
            ) : (
              <motion.div
                key={msg.id}
                initial={{ opacity: 0, y: 10, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                className="flex max-w-[85%] flex-col items-end gap-1 self-end"
              >
                <div
                  className="flex items-center gap-2 rounded-2xl rounded-br-sm px-4 py-2.5 text-left text-[15px] font-bold text-white"
                  style={{
                    backgroundColor: msg.isCorrect ? "#15803d" : "#b91c1c",
                  }}
                >
                  <span>{msg.text}</span>
                  {msg.isCorrect ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-200" />
                  ) : (
                    <XCircle className="h-4 w-4 shrink-0 text-red-200" />
                  )}
                </div>
                {!msg.isCorrect && (
                  <p className="text-xs font-bold text-[#4ade80]">
                    ✓ الرد المثالي: {msg.expected}
                  </p>
                )}
              </motion.div>
            )
          )}
        </AnimatePresence>
        <div ref={bottomRef} />
      </div>

      {/* Bottom Guided Prompt + Chat Composer (Type OR Speak — NO Multiple Choice) */}
      {currentTurn && (
        <div
          className="flex flex-col gap-2.5 border-t border-white/10 px-4 py-3.5"
          style={{ backgroundColor: theme.pageBg }}
        >
          {/* Concise Arabic Reply Prompt + Optional Hint Toggle */}
          <div className="flex items-center justify-between gap-2 px-1" dir="rtl">
            <p
              className="font-ar text-xs font-extrabold sm:text-sm"
              style={{ color: theme.translationBg }}
            >
              {currentTurn.promptAr}
            </p>
            <button
              type="button"
              onClick={() => setShowHint((v) => !v)}
              className="font-ar inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold text-white/75 transition hover:text-white"
              style={{ backgroundColor: theme.surfaceBg }}
            >
              <HelpCircle className="h-3.5 w-3.5" />
              <span>{showHint ? "إخفاء التلميح" : "تلميح"}</span>
            </button>
          </div>

          {showHint && (
            <div className="rounded-xl bg-white/5 px-3.5 py-2 text-left text-xs font-bold text-white/85">
              💡 {currentTurn.answer}
            </div>
          )}

          {/* Modern Chat Input + Voice Mic + Send */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className="flex items-center gap-2 rounded-2xl border border-white/10 p-1.5"
            style={{ backgroundColor: theme.surfaceBg }}
          >
            <button
              type="button"
              disabled={waitingNext}
              onClick={handleMicToggle}
              title="انطق ردك بالصوت"
              aria-label="Speak reply"
              className={`inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl text-white transition hover:brightness-110 disabled:opacity-40 ${
                isListening ? "animate-pulse ring-2 ring-red-400" : ""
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
            </button>

            <input
              ref={inputRef}
              type="text"
              value={draft}
              disabled={waitingNext}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={
                isListening
                  ? "اتكلم دلوقتي بالإنجليزي..."
                  : "اكتب ردك بالإنجليزي هنا أو اضغط على الميكروفون..."
              }
              className="min-w-0 flex-1 bg-transparent px-2 text-sm font-semibold text-white placeholder-white/45 outline-none"
              autoComplete="off"
              spellCheck={false}
            />

            <button
              type="submit"
              disabled={waitingNext || !draft.trim()}
              aria-label="Send reply"
              className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-35"
              style={{ backgroundColor: accentColor }}
            >
              <Send className="h-4 w-4" />
            </button>
          </form>

          {micError && (
            <p className="font-ar px-1 text-right text-xs font-bold text-[#f87171]" dir="rtl">
              {micError}
            </p>
          )}
        </div>
      )}
    </motion.div>
  );
}
