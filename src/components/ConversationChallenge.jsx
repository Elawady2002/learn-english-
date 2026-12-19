import React, { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowRight,
  CheckCircle2,
  MessageCircle,
  Mic,
  MicOff,
  RotateCcw,
  Trophy,
  Volume2,
} from "lucide-react";
import { soundEngine } from "../utils/soundEngine";

function normalize(str) {
  return (str || "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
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
  const [history, setHistory] = useState([]);
  const [correctCount, setCorrectCount] = useState(0);
  const [selected, setSelected] = useState(null); // { text, isCorrect }
  const [finished, setFinished] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [micError, setMicError] = useState("");
  const recRef = useRef(null);

  const turns = conversation.turns || [];
  const currentTurn = turns[turnIdx];

  useEffect(() => {
    setTurnIdx(0);
    setHistory([]);
    setCorrectCount(0);
    setSelected(null);
    setFinished(false);
    setMicError("");
  }, [conversation.titleEn]);

  useEffect(() => {
    if (!currentTurn || finished) return;
    const t = setTimeout(() => {
      soundEngine.speakFallback(currentTurn.partnerEn, { rate: 0.98 });
    }, 180);
    return () => {
      clearTimeout(t);
      soundEngine.stopVoice();
    };
  }, [turnIdx, currentTurn, finished]);

  useEffect(() => {
    return () => {
      if (recRef.current) {
        try {
          recRef.current.abort();
        } catch {}
      }
    };
  }, []);

  const submitAnswer = (chosenText) => {
    if (selected || !currentTurn) return;
    const isCorrect =
      normalize(chosenText) === normalize(currentTurn.answer) ||
      normalize(chosenText).includes(normalize(currentTurn.answer));

    setSelected({ text: chosenText, isCorrect });
    if (isCorrect) {
      setCorrectCount((c) => c + 1);
      soundEngine.playSuccess();
    } else {
      soundEngine.playError();
    }

    setHistory((h) => [
      ...h,
      {
        partnerEn: currentTurn.partnerEn,
        partnerAr: currentTurn.partnerAr,
        userText: chosenText,
        expected: currentTurn.answer,
        isCorrect,
      },
    ]);
  };

  const handleNextTurn = () => {
    setSelected(null);
    setMicError("");
    if (turnIdx + 1 < turns.length) {
      setTurnIdx(turnIdx + 1);
    } else {
      setFinished(true);
    }
  };

  const handleMicReply = () => {
    if (selected || !currentTurn) return;
    if (isListening && recRef.current) {
      try {
        recRef.current.abort();
      } catch {}
      setIsListening(false);
      return;
    }

    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      setMicError("المتصفح مش بيدعم الميكروفون — اختار الإجابة بالضغط.");
      return;
    }

    soundEngine.unlock();
    soundEngine.stopVoice();
    setMicError("");

    const rec = new SR();
    rec.lang = "en-US";
    rec.interimResults = false;
    rec.continuous = false;
    recRef.current = rec;
    setIsListening(true);

    let spoken = "";
    rec.onresult = (e) => {
      spoken = e.results[0]?.[0]?.transcript || "";
    };
    rec.onerror = () => {
      setIsListening(false);
      setMicError("ما سمعتش صوت واضح — جرّب تاني أو اختار الإجابة.");
    };
    rec.onend = () => {
      setIsListening(false);
      if (spoken.trim()) {
        submitAnswer(spoken.trim());
      }
    };
    rec.start();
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
              onClick={() => {
                setTurnIdx(0);
                setHistory([]);
                setCorrectCount(0);
                setSelected(null);
                setFinished(false);
              }}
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
      className="mx-auto flex w-full max-w-2xl flex-col gap-5 rounded-3xl border border-white/10 p-6"
      style={{ backgroundColor: theme.surfaceBg }}
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
        <div className="flex items-center gap-3">
          <div
            className="flex h-10 w-10 items-center justify-center rounded-xl text-white"
            style={{ backgroundColor: accentColor }}
          >
            <MessageCircle className="h-5 w-5" />
          </div>
          <div className="text-left">
            <div className="flex items-center gap-2">
              {badgeText && (
                <span
                  className="font-ar rounded-md px-2 py-0.5 text-[11px] font-extrabold text-white"
                  style={{ backgroundColor: accentColor }}
                >
                  {badgeText}
                </span>
              )}
              <span className="text-xs font-bold text-white/60 tabular-nums">
                {turnIdx + 1} / {turns.length}
              </span>
            </div>
            <h3 className="mt-0.5 text-sm font-extrabold text-white">
              {conversation.titleEn}
            </h3>
            <p className="font-ar text-xs text-white/70" dir="rtl">
              {subtitleAr || conversation.titleAr}
            </p>
          </div>
        </div>

        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="font-ar cursor-pointer rounded-xl px-3 py-1.5 text-xs font-bold text-white/70 hover:text-white"
            style={{ backgroundColor: theme.controlBg }}
          >
            رجوع للجمل
          </button>
        )}
      </div>

      {/* Previous Turns Chat Log (last 2 turns for clean context) */}
      {history.length > 0 && (
        <div className="flex flex-col gap-2.5">
          {history.slice(-2).map((item, idx) => (
            <div key={idx} className="flex flex-col gap-1.5 opacity-75">
              <div className="self-start rounded-2xl rounded-tl-sm bg-black/25 px-4 py-2 text-left text-xs text-white/90">
                <span className="font-bold text-white/60">{conversation.partnerName}: </span>
                {item.partnerEn}
              </div>
              <div
                className={`self-end rounded-2xl rounded-tr-sm px-4 py-2 text-left text-xs font-bold ${
                  item.isCorrect
                    ? "bg-emerald-500/20 text-[#4ade80]"
                    : "bg-red-500/20 text-[#f87171]"
                }`}
              >
                {item.userText} {item.isCorrect ? "✓" : `✗ (${item.expected})`}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Active Partner Bubble */}
      {currentTurn && (
        <div className="flex flex-col gap-4">
          <div className="flex items-start gap-3">
            <div
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-extrabold text-white"
              style={{ backgroundColor: accentColor }}
            >
              {conversation.partnerName?.[0] || "A"}
            </div>
            <div className="flex-1 rounded-2xl rounded-tl-sm bg-black/30 px-4 py-3.5 text-left">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-white/60">
                  {conversation.partnerName}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    soundEngine.speakFallback(currentTurn.partnerEn, { rate: 0.98 })
                  }
                  className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg bg-white/10 text-white hover:bg-white/20"
                  title="Listen again"
                >
                  <Volume2 className="h-3.5 w-3.5" />
                </button>
              </div>
              <p className="mt-1 text-base font-extrabold text-white sm:text-lg">
                {currentTurn.partnerEn}
              </p>
              <p className="font-ar mt-1 text-xs font-semibold text-white/70" dir="rtl">
                {currentTurn.partnerAr}
              </p>
            </div>
          </div>

          {/* Prompt for User Reply */}
          <div
            className="font-ar rounded-xl px-4 py-2.5 text-right text-sm font-extrabold"
            style={{
              backgroundColor: theme.translationBg,
              color: theme.translationText,
            }}
            dir="rtl"
          >
            {currentTurn.promptAr}
          </div>

          {/* Response Choices */}
          <div className="flex flex-col gap-2.5">
            {currentTurn.options.map((opt, oi) => {
              const isChosen = selected?.text === opt;
              const isRightOpt = normalize(opt) === normalize(currentTurn.answer);
              let bg = theme.controlBg;
              let border = "transparent";
              let color = "#ffffff";

              if (selected) {
                if (isRightOpt) {
                  bg = "rgba(34, 197, 94, 0.22)";
                  border = "#4ade80";
                  color = "#4ade80";
                } else if (isChosen && !isRightOpt) {
                  bg = "rgba(239, 68, 68, 0.22)";
                  border = "#f87171";
                  color = "#f87171";
                }
              }

              return (
                <button
                  key={oi}
                  type="button"
                  disabled={!!selected}
                  onClick={() => submitAnswer(opt)}
                  className="flex w-full cursor-pointer items-center justify-between rounded-xl border-2 px-4 py-3 text-left text-sm font-extrabold transition hover:brightness-110 disabled:cursor-default"
                  style={{ backgroundColor: bg, borderColor: border, color }}
                >
                  <span>{opt}</span>
                  {selected && isRightOpt && <CheckCircle2 className="h-4 w-4 shrink-0" />}
                </button>
              );
            })}
          </div>

          {/* Mic Reply + Next Turn Row */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <button
              type="button"
              disabled={!!selected}
              onClick={handleMicReply}
              className={`inline-flex h-11 cursor-pointer items-center gap-2 rounded-xl px-4 text-xs font-extrabold text-white transition hover:brightness-110 disabled:opacity-40 ${
                isListening ? "animate-pulse ring-2 ring-red-400" : ""
              }`}
              style={{
                backgroundColor: isListening ? "#dc2626" : theme.controlBg,
              }}
            >
              {isListening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              <span className="font-ar">
                {isListening ? "اتكلم دلوقتي..." : "أو رد بصوتك بالميكروفون"}
              </span>
            </button>

            {selected && (
              <button
                type="button"
                onClick={handleNextTurn}
                className="font-ar inline-flex h-11 cursor-pointer items-center gap-2 rounded-xl px-6 text-sm font-extrabold text-white transition hover:brightness-110"
                style={{ backgroundColor: accentColor }}
              >
                <span>{turnIdx + 1 < turns.length ? "الدور اللي بعده" : "شوف النتيجة"}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            )}
          </div>

          {micError && (
            <p className="font-ar text-right text-xs font-bold text-[#f87171]" dir="rtl">
              {micError}
            </p>
          )}
        </div>
      )}
    </motion.div>
  );
}
