import React, { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  Eye,
  EyeOff,
  Headphones,
  Languages,
  Lightbulb,
  Mic,
  MicOff,
  Pause,
  Play,
  RotateCcw,
  Volume2,
} from "lucide-react";
import { soundEngine } from "../utils/soundEngine";
import { SpeedDialPopover } from "./SpeedDialPopover";
import { buildPromptHint } from "../utils/speakingHints";

const STEPS = [
  { num: "01", key: "listen", label: "Listen", ar: "اسمع (3×)", required: 3 },
  { num: "02", key: "shadow", label: "Shadow", ar: "قلّد (3×)", required: 3 },
  { num: "03", key: "read", label: "Read", ar: "اقرأ (5×)", required: 5 },
  { num: "04", key: "vocab", label: "Word Grid", ar: "الكلمات (5×)", required: 0 },
  { num: "05", key: "speak", label: "Speak", ar: "جاوب بصوتك", required: 0 },
];

const STEP_STORAGE_KEY = "rts_step_reps_v1";

function readAllStepReps() {
  try {
    return JSON.parse(localStorage.getItem(STEP_STORAGE_KEY) || "{}");
  } catch {
    return {};
  }
}

function splitSentences(paragraphs) {
  const flat = [];
  paragraphs.forEach((pText, pIdx) => {
    const parts = pText.match(/[^.!?]+[.!?]+(?:\s|$)|[^.!?]+$/g) || [pText];
    parts.forEach((raw) => {
      const clean = raw.trim();
      if (clean) {
        flat.push({ id: flat.length, pIdx, text: clean });
      }
    });
  });
  return flat;
}

function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const WORD_TOKEN_RX = /([A-Za-z0-9]+(?:[-'’][A-Za-z0-9]+)*)/g;

function normalizeWordKey(w) {
  return (w || "").toLowerCase().replace(/[^a-z0-9]/g, "");
}

function alignWordTimings(flatWords, edgeWords) {
  if (!flatWords.length || !Array.isArray(edgeWords) || !edgeWords.length) {
    return [];
  }
  const aligned = new Array(flatWords.length).fill(null);
  let cursor = 0;

  for (let i = 0; i < flatWords.length; i++) {
    const key = normalizeWordKey(flatWords[i].text);
    if (!key) continue;

    let matchedIdx = -1;
    const limit = Math.min(edgeWords.length, cursor + 8);
    for (let j = cursor; j < limit; j++) {
      const ek = normalizeWordKey(edgeWords[j][2]);
      if (ek === key) {
        matchedIdx = j;
        break;
      }
    }
    if (matchedIdx === -1) {
      for (let j = cursor; j < Math.min(edgeWords.length, cursor + 5); j++) {
        const ek = normalizeWordKey(edgeWords[j][2]);
        if (ek && (ek.startsWith(key) || key.startsWith(ek))) {
          matchedIdx = j;
          break;
        }
      }
    }

    if (matchedIdx !== -1) {
      aligned[i] = { start: edgeWords[matchedIdx][0], end: edgeWords[matchedIdx][1] };
      cursor = matchedIdx + 1;
    }
  }

  for (let i = 0; i < aligned.length; i++) {
    if (aligned[i]) continue;
    let prev = i - 1;
    while (prev >= 0 && !aligned[prev]) prev--;
    let next = i + 1;
    while (next < aligned.length && !aligned[next]) next++;
    if (prev >= 0 && next < aligned.length) {
      const spanStart = aligned[prev].end;
      const spanEnd = aligned[next].start;
      const count = next - prev;
      const step = (spanEnd - spanStart) / count;
      aligned[i] = {
        start: Number((spanStart + step * (i - prev - 1)).toFixed(3)),
        end: Number((spanStart + step * (i - prev)).toFixed(3)),
      };
    } else if (prev >= 0) {
      aligned[i] = { start: aligned[prev].end, end: aligned[prev].end + 0.25 };
    } else if (next < aligned.length) {
      aligned[i] = {
        start: Math.max(0, aligned[next].start - 0.25),
        end: aligned[next].start,
      };
    }
  }

  return aligned;
}

function buildWeightedWordTimings(flatWords, totalDuration) {
  if (!flatWords.length || !totalDuration || !isFinite(totalDuration)) return [];
  const weights = flatWords.map((w) => Math.max(2, w.text.length + 1.5));
  const sum = weights.reduce((a, b) => a + b, 0);
  let cursor = 0;
  return flatWords.map((_, i) => {
    const dur = (weights[i] / sum) * totalDuration;
    const start = Number(cursor.toFixed(3));
    cursor += dur;
    return { start, end: Number(cursor.toFixed(3)) };
  });
}

function buildWeightedTimings(sentences, totalDuration) {
  if (!sentences.length || !totalDuration || !isFinite(totalDuration)) return [];
  const weights = sentences.map((s) => {
    const commas = (s.text.match(/[,;:—-]/g) || []).length;
    return Math.max(8, s.text.length + commas * 7 + 14);
  });
  const sum = weights.reduce((a, b) => a + b, 0);
  let cursor = 0;
  return sentences.map((s, idx) => {
    const dur = (weights[idx] / sum) * totalDuration;
    const start = Number(cursor.toFixed(3));
    cursor += dur;
    return { id: idx, start, end: Number(cursor.toFixed(3)) };
  });
}

function findActiveWordIndex(alignedWords, t) {
  if (!alignedWords.length) return -1;
  let lo = 0;
  let hi = alignedWords.length - 1;
  let best = -1;

  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const w = alignedWords[mid];
    if (!w) {
      lo = mid + 1;
      continue;
    }
    if (t >= w.start) {
      best = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }

  if (best === -1) return -1;
  const bw = alignedWords[best];
  const nextStart =
    best < alignedWords.length - 1 && alignedWords[best + 1]
      ? alignedWords[best + 1].start
      : bw.end + 0.45;
  if (t <= Math.min(bw.end + 0.45, nextStart)) return best;
  return -1;
}

let timingsCachePromise = null;
function getRtsTimings() {
  if (!timingsCachePromise) {
    timingsCachePromise = fetch("/audio/rts/timings.json?v=3")
      .then((r) => (r.ok ? r.json() : {}))
      .catch(() => ({}));
  }
  return timingsCachePromise;
}

function matchesTargetWord(transcript, targetWord) {
  const hay = (transcript || "").toLowerCase();
  const needle = targetWord.toLowerCase().trim();
  if (!needle) return false;
  const root = needle.endsWith("e") && needle.length > 3 ? needle.slice(0, -1) : needle;
  const rx = new RegExp(
    `\\b(${escapeRegExp(needle)}|${escapeRegExp(root)}(?:s|es|ed|ing|d)?)\\b`,
    "i"
  );
  return rx.test(hay);
}

async function fetchArabicQuick(text, cacheMap) {
  const clean = (text || "").trim();
  if (!clean) return "";
  if (cacheMap.has(clean)) return cacheMap.get(clean);
  try {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=ar&dt=t&q=${encodeURIComponent(
      clean
    )}`;
    const res = await fetch(url);
    if (res.ok) {
      const data = await res.json();
      const ar = (data?.[0] || [])
        .map((seg) => seg?.[0] || "")
        .join("")
        .trim();
      if (ar) {
        cacheMap.set(clean, ar);
        return ar;
      }
    }
  } catch {}
  return "";
}

export function ReadToSpeakUnit({
  unit,
  wordMarks = {},
  onToggleWordMark,
  onIncrementWordMark,
  onBack,
}) {
  const theme = unit.theme;
  const [activeStep, setActiveStep] = useState("01");
  const [hidePassage, setHidePassage] = useState(true);

  // Per-unit stage repetition tracking (Listen 3x, Shadow 3x, Read 5x)
  const [stepReps, setStepReps] = useState(() => {
    const all = readAllStepReps();
    return all[unit.id] || { listen: 0, shadow: 0, read: 0 };
  });

  useEffect(() => {
    const all = readAllStepReps();
    setStepReps(all[unit.id] || { listen: 0, shadow: 0, read: 0 });
    setActiveStep("01");
    setHidePassage(true);
  }, [unit.id]);

  const bumpStepRep = (stepKey, maxReq) => {
    setStepReps((prev) => {
      const nextVal = Math.min(maxReq, (prev[stepKey] || 0) + 1);
      const updated = { ...prev, [stepKey]: nextVal };
      try {
        const all = readAllStepReps();
        all[unit.id] = updated;
        localStorage.setItem(STEP_STORAGE_KEY, JSON.stringify(all));
      } catch {}
      if (nextVal >= maxReq) soundEngine.playSuccess();
      else soundEngine.playCheck(nextVal);
      return updated;
    });
  };

  // Real studio neural MP3 player state
  const sentences = useMemo(() => splitSentences(unit.paragraphs), [unit.paragraphs]);
  const [isPlaying, setIsPlaying] = useState(false);
  const [activeSentIdx, setActiveSentIdx] = useState(-1);
  const [activeWordIdx, setActiveWordIdx] = useState(-1);
  const [speed, setSpeed] = useState(1);
  const [sentTimings, setSentTimings] = useState([]);
  const [rawWordTimings, setRawWordTimings] = useState([]);
  const [audioTime, setAudioTime] = useState(0);
  const [audioDuration, setAudioDuration] = useState(0);
  const [audioLoading, setAudioLoading] = useState(false);
  const [speakingKey, setSpeakingKey] = useState(null);

  // Facebook-style threaded inline translations (zero mouse-drag popover!)
  const [expandedSentIds, setExpandedSentIds] = useState(() => new Set());
  const [showAllAr, setShowAllAr] = useState(false);
  const [expandedWord, setExpandedWord] = useState(null); // { sentId, wordId, word, ar, enDef, example, pos, loading }
  const translateCacheRef = useRef(new Map());

  // Step 04 Word Grid filters
  const [posFilter, setPosFilter] = useState("all");

  // Step 05 Speaking Prompts state
  const [openHints, setOpenHints] = useState(() => new Set());
  const [promptArMap, setPromptArMap] = useState({});
  const [answerArMap, setAnswerArMap] = useState({});
  const [activePromptIdx, setActivePromptIdx] = useState(null);
  const [promptTranscripts, setPromptTranscripts] = useState({});
  const [promptMatchedWords, setPromptMatchedWords] = useState({});
  const [promptEndedFlags, setPromptEndedFlags] = useState({});
  const [micError, setMicError] = useState("");

  const audioRef = useRef(null);
  const sentAudioRef = useRef(null);
  const singleStopAtRef = useRef(null);
  const sentTimingsRef = useRef([]);
  const alignedWordsRef = useRef([]);
  const activeWordIdxRef = useRef(-1);
  const activeStepRef = useRef(activeStep);
  const recRef = useRef(null);

  useEffect(() => {
    sentTimingsRef.current = sentTimings;
  }, [sentTimings]);

  useEffect(() => {
    activeStepRef.current = activeStep;
  }, [activeStep]);

  const speakWithIndicator = (key, text, rate = speed) => {
    if (!text) return;
    stopAudio();
    setSpeakingKey(key);
    soundEngine.speakText(text, {
      rate,
      onEnd: () => setSpeakingKey((cur) => (cur === key ? null : cur)),
    });
  };

  // Load studio neural MP3 + exact WordBoundary & SentenceBoundary timings
  useEffect(() => {
    let alive = true;
    let el = null;

    const setupAudio = async () => {
      const timingsData = await getRtsTimings();
      if (!alive) return;

      const hasStatic = Boolean(timingsData && timingsData[unit.id]);
      if (hasStatic) {
        setSentTimings(timingsData[unit.id].sentences || []);
        setRawWordTimings(timingsData[unit.id].words || []);
      } else {
        setSentTimings([]);
        setRawWordTimings([]);
        fetch(
          `/api/tts?level=${encodeURIComponent(unit.level)}&id=${encodeURIComponent(
            unit.id
          )}&meta=1`
        )
          .then((r) => (r.ok ? r.json() : null))
          .then((meta) => {
            if (!alive || !meta) return;
            if (
              Array.isArray(meta.sentences) &&
              meta.sentences.length === sentences.length
            ) {
              setSentTimings(meta.sentences);
            }
            if (Array.isArray(meta.words) && meta.words.length > 0) {
              setRawWordTimings(meta.words);
            }
          })
          .catch(() => {});
      }

      const src = hasStatic
        ? `/audio/rts/${unit.id}.mp3?v=2`
        : `/api/tts?level=${encodeURIComponent(unit.level)}&id=${encodeURIComponent(
            unit.id
          )}`;

      el = new Audio(src);
      el.preload = hasStatic ? "auto" : "none";
      audioRef.current = el;

      const onLoaded = () => {
        if (!alive) return;
        const dur = el.duration || 0;
        setAudioDuration(dur);
        setAudioLoading(false);
        if (dur > 0 && sentTimingsRef.current.length === 0) {
          setSentTimings(buildWeightedTimings(sentences, dur));
        }
      };

      const onWaiting = () => {
        if (alive) setAudioLoading(true);
      };

      const onCanPlay = () => {
        if (alive) setAudioLoading(false);
      };

      const onTimeUpdate = () => {
        if (!alive) return;
        const t = el.currentTime;
        setAudioTime(t);

        if (singleStopAtRef.current !== null && t >= singleStopAtRef.current) {
          singleStopAtRef.current = null;
          el.pause();
          setIsPlaying(false);
          setActiveSentIdx(-1);
          setActiveWordIdx(-1);
          activeWordIdxRef.current = -1;
          return;
        }

        const timings = sentTimingsRef.current;
        if (timings.length > 0) {
          let found = -1;
          for (let i = 0; i < timings.length; i++) {
            const st = timings[i];
            const nextStart =
              i < timings.length - 1 ? timings[i + 1].start : st.end + 1.0;
            if (t >= st.start && t < nextStart) {
              found = i;
              break;
            }
          }
          if (found !== -1) setActiveSentIdx(found);
        }
      };

      const onEnded = () => {
        if (!alive) return;
        const wasSingle = singleStopAtRef.current !== null;
        singleStopAtRef.current = null;
        setIsPlaying(false);
        setActiveSentIdx(-1);
        setActiveWordIdx(-1);
        activeWordIdxRef.current = -1;

        // Auto-count full playthrough toward the active step's goal!
        if (!wasSingle) {
          const step = activeStepRef.current;
          if (step === "01") bumpStepRep("listen", 3);
          else if (step === "02") bumpStepRep("shadow", 3);
          else if (step === "03") bumpStepRep("read", 5);
        }
      };

      el.addEventListener("loadedmetadata", onLoaded);
      el.addEventListener("waiting", onWaiting);
      el.addEventListener("canplay", onCanPlay);
      el.addEventListener("timeupdate", onTimeUpdate);
      el.addEventListener("ended", onEnded);
    };

    setupAudio();

    return () => {
      alive = false;
      if (el) {
        el.pause();
        el.src = "";
      }
      if (sentAudioRef.current) {
        sentAudioRef.current.pause();
        sentAudioRef.current = null;
      }
      audioRef.current = null;
      setIsPlaying(false);
      setAudioLoading(false);
      setAudioTime(0);
      setAudioDuration(0);
      setActiveSentIdx(-1);
      setActiveWordIdx(-1);
      activeWordIdxRef.current = -1;
      stopMic();
      soundEngine.stopVoice();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unit.id]);

  // Smooth 60fps word-by-word karaoke tracking
  useEffect(() => {
    if (!isPlaying) return;
    let rafId = 0;

    const tick = () => {
      const el = audioRef.current;
      if (el && !el.paused) {
        const wIdx = findActiveWordIndex(alignedWordsRef.current, el.currentTime);
        if (wIdx !== activeWordIdxRef.current) {
          activeWordIdxRef.current = wIdx;
          setActiveWordIdx(wIdx);
        }
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying]);

  const stopAudio = () => {
    singleStopAtRef.current = null;
    if (audioRef.current) audioRef.current.pause();
    if (sentAudioRef.current) {
      sentAudioRef.current.pause();
      sentAudioRef.current = null;
    }
    setIsPlaying(false);
    setAudioLoading(false);
    setActiveSentIdx(-1);
    setActiveWordIdx(-1);
    activeWordIdxRef.current = -1;
  };

  const stopMic = () => {
    if (recRef.current) {
      try {
        recRef.current.stop();
      } catch {}
      recRef.current = null;
    }
    setActivePromptIdx(null);
  };

  const playFullAudio = (restart = false, overrideSpeed = speed) => {
    const el = audioRef.current;
    if (!el) return;
    soundEngine.stopVoice();
    setSpeakingKey(null);
    if (sentAudioRef.current) {
      sentAudioRef.current.pause();
      sentAudioRef.current = null;
    }
    singleStopAtRef.current = null;
    el.playbackRate = overrideSpeed;
    if (restart || el.ended || (el.duration && el.currentTime >= el.duration - 0.1)) {
      el.currentTime = 0;
    }
    if (el.readyState < 3) setAudioLoading(true);
    el.play()
      .then(() => {
        setAudioLoading(false);
        setIsPlaying(true);
      })
      .catch(() => setAudioLoading(false));
  };

  const playSingleSentence = (sentIdx) => {
    const el = audioRef.current;
    const timing = sentTimings[sentIdx];
    soundEngine.stopVoice();
    setSpeakingKey(`sent-${sentIdx}`);
    if (el && timing) {
      if (sentAudioRef.current) {
        sentAudioRef.current.pause();
        sentAudioRef.current = null;
      }
      singleStopAtRef.current = timing.end;
      el.playbackRate = speed;
      el.currentTime = Math.max(0, timing.start);
      setActiveSentIdx(sentIdx);
      el.play()
        .then(() => {
          setIsPlaying(true);
          setTimeout(() => setSpeakingKey((c) => (c === `sent-${sentIdx}` ? null : c)), 1200);
        })
        .catch(() => setSpeakingKey(null));
      return;
    }

    const text = sentences[sentIdx]?.text || "";
    if (!text) return;
    stopAudio();
    speakWithIndicator(`sent-${sentIdx}`, text, speed);
  };

  const formatTime = (secs) => {
    if (!secs || !isFinite(secs)) return "0:00";
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m}:${String(s).padStart(2, "0")}`;
  };

  const handleSelectStep = (stepNum) => {
    if (stepNum === activeStep) return;
    soundEngine.playDialToggle(true);
    setActiveStep(stepNum);
    setExpandedWord(null);
    if (stepNum === "01") setHidePassage(true);
    else setHidePassage(false);
    if (stepNum === "04" || stepNum === "05") stopAudio();
    if (stepNum !== "05") stopMic();
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // Tokenize words for 60fps karaoke + tap-to-reply Facebook-style translation
  const vocabRegex = useMemo(() => {
    const words = [...unit.vocabulary]
      .sort((a, b) => b.word.length - a.word.length)
      .map((v) => escapeRegExp(v.word));
    if (!words.length) return null;
    return new RegExp(`\\b(${words.join("|")})(s|es|ed|ing|d)?\\b`, "gi");
  }, [unit.vocabulary]);

  const vocabByLower = useMemo(() => {
    const m = new Map();
    unit.vocabulary.forEach((v) => m.set(v.word.toLowerCase(), v));
    return m;
  }, [unit.vocabulary]);

  const { sentenceTokens, flatWords } = useMemo(() => {
    const bySent = {};
    const allWords = [];

    sentences.forEach((s) => {
      const vocabRanges = [];
      if (vocabRegex) {
        const rx = new RegExp(vocabRegex.source, "gi");
        let vm;
        while ((vm = rx.exec(s.text)) !== null) {
          vocabRanges.push({
            start: vm.index,
            end: vm.index + vm[0].length,
            vObj: vocabByLower.get(vm[1].toLowerCase()) || null,
          });
        }
      }

      const tokens = [];
      const wrx = new RegExp(WORD_TOKEN_RX.source, "g");
      let last = 0;
      let wm;
      while ((wm = wrx.exec(s.text)) !== null) {
        if (wm.index > last) {
          tokens.push({ type: "sep", text: s.text.slice(last, wm.index) });
        }
        const wordText = wm[0];
        const wStart = wm.index;
        const wEnd = wStart + wordText.length;
        const rangeMatch = vocabRanges.find(
          (r) => wStart >= r.start && wEnd <= r.end
        );
        const wordId = allWords.length;
        allWords.push({ wordId, sentId: s.id, text: wordText });
        tokens.push({
          type: "word",
          wordId,
          text: wordText,
          vocabObj: rangeMatch?.vObj || null,
        });
        last = wEnd;
      }
      if (last < s.text.length) {
        tokens.push({ type: "sep", text: s.text.slice(last) });
      }
      bySent[s.id] = tokens;
    });

    return { sentenceTokens: bySent, flatWords: allWords };
  }, [sentences, vocabRegex, vocabByLower]);

  const alignedWords = useMemo(() => {
    if (rawWordTimings.length > 0) {
      return alignWordTimings(flatWords, rawWordTimings);
    }
    if (audioDuration > 0) {
      return buildWeightedWordTimings(flatWords, audioDuration);
    }
    return [];
  }, [flatWords, rawWordTimings, audioDuration]);

  useEffect(() => {
    alignedWordsRef.current = alignedWords;
  }, [alignedWords]);

  const toggleSentenceThread = (sentId) => {
    soundEngine.playCheck(1);
    setExpandedSentIds((prev) => {
      const next = new Set(prev);
      if (next.has(sentId)) next.delete(sentId);
      else next.add(sentId);
      return next;
    });
  };

  const handleToggleAllThreads = () => {
    soundEngine.playDialToggle(!showAllAr);
    if (showAllAr) {
      setShowAllAr(false);
      setExpandedSentIds(new Set());
    } else {
      setShowAllAr(true);
      setExpandedSentIds(new Set(sentences.map((s) => s.id)));
    }
  };

  const handleWordTap = async (sentId, tok) => {
    // Toggle off if tapping the same word again
    if (expandedWord && expandedWord.wordId === tok.wordId) {
      setExpandedWord(null);
      return;
    }
    soundEngine.playCheck(2);

    if (tok.vocabObj) {
      setExpandedWord({
        sentId,
        wordId: tok.wordId,
        word: tok.vocabObj.word,
        surface: tok.text,
        pos: tok.vocabObj.pos,
        ar: tok.vocabObj.meaningAr,
        enDef: tok.vocabObj.meaningEn,
        example: tok.vocabObj.example,
        loading: false,
      });
      return;
    }

    const clean = tok.text.trim();
    const cached = translateCacheRef.current.get(clean.toLowerCase());
    if (cached) {
      setExpandedWord({
        sentId,
        wordId: tok.wordId,
        word: clean,
        surface: clean,
        ar: cached,
        loading: false,
      });
      return;
    }

    setExpandedWord({
      sentId,
      wordId: tok.wordId,
      word: clean,
      surface: clean,
      ar: "",
      loading: true,
    });
    const ar = await fetchArabicQuick(clean, translateCacheRef.current);
    translateCacheRef.current.set(clean.toLowerCase(), ar);
    setExpandedWord((cur) =>
      cur && cur.wordId === tok.wordId
        ? { ...cur, ar: ar || "اضغط على «ترجمة» لمشاهدة الجملة كاملة", loading: false }
        : cur
    );
  };

  const renderSentenceWords = (sentId) => {
    const tokens = sentenceTokens[sentId] || [];
    return tokens.map((tok, i) => {
      if (tok.type === "sep") {
        return <React.Fragment key={`sep-${sentId}-${i}`}>{tok.text}</React.Fragment>;
      }

      const isActiveWord = tok.wordId === activeWordIdx;
      const isSelected = expandedWord?.wordId === tok.wordId;
      const vObj = tok.vocabObj;

      if (vObj) {
        return (
          <span
            key={`w-${tok.wordId}`}
            onClick={(e) => {
              e.stopPropagation();
              handleWordTap(sentId, tok);
            }}
            className={`cursor-pointer rounded-[4px] font-semibold ${
              isActiveWord
                ? "bg-[#f6d97e] text-[#18191f] px-[3px] -mx-[2px]"
                : isSelected
                ? "px-[3px] -mx-[2px]"
                : "rts-word rts-word-target px-[2px] -mx-[1px]"
            }`}
            style={
              isActiveWord
                ? { borderBottom: "1.5px solid rgba(24,25,31,0.55)" }
                : isSelected
                ? {
                    backgroundColor: `${unit.color}26`,
                    color: unit.color,
                    borderBottom: `1.5px solid ${unit.color}`,
                  }
                : {
                    color: "#1f3f7a",
                    borderBottom: `1.5px dotted rgba(31,63,122,0.42)`,
                  }
            }
            title="اضغط لعرض الترجمة والنطق"
          >
            {tok.text}
          </span>
        );
      }

      return (
        <span
          key={`w-${tok.wordId}`}
          onClick={(e) => {
            e.stopPropagation();
            handleWordTap(sentId, tok);
          }}
          className={`cursor-pointer rounded-[4px] px-[2px] -mx-[2px] ${
            isActiveWord
              ? "bg-[#f6d97e] font-medium text-[#18191f]"
              : isSelected
              ? "font-medium"
              : "rts-word"
          }`}
          style={
            !isActiveWord && isSelected
              ? { backgroundColor: `${unit.color}22`, color: unit.color }
              : undefined
          }
        >
          {tok.text}
        </span>
      );
    });
  };

  // Word Tracking Grid stats
  const totalUsesPossible = unit.vocabulary.length * 5;
  const totalUsesDone = unit.vocabulary.reduce(
    (sum, v) => sum + (wordMarks[`${unit.id}::${v.word}`] || 0),
    0
  );
  const activatedCount = unit.vocabulary.filter(
    (v) => (wordMarks[`${unit.id}::${v.word}`] || 0) >= 5
  ).length;

  const posOptions = useMemo(() => {
    const set = new Set(unit.vocabulary.map((v) => v.pos));
    return ["all", ...Array.from(set)];
  }, [unit.vocabulary]);

  const filteredVocab =
    posFilter === "all"
      ? unit.vocabulary
      : unit.vocabulary.filter((v) => v.pos === posFilter);

  // Speaking Prompts Hint & Mic handlers
  const toggleHint = async (pIdx, prompt) => {
    soundEngine.playCheck(1);
    const willOpen = !openHints.has(pIdx);
    setOpenHints((prev) => {
      const next = new Set(prev);
      if (willOpen) next.add(pIdx);
      else next.delete(pIdx);
      return next;
    });
    if (willOpen && !promptArMap[pIdx]) {
      const ar = await fetchArabicQuick(prompt, translateCacheRef.current);
      if (ar) setPromptArMap((prev) => ({ ...prev, [pIdx]: ar }));
    }
  };

  const togglePromptMic = (pIdx) => {
    if (activePromptIdx === pIdx) {
      stopMic();
      setPromptEndedFlags((prev) => ({ ...prev, [pIdx]: true }));
      return;
    }
    stopAudio();
    stopMic();
    soundEngine.stopVoice();
    setMicError("");
    setPromptEndedFlags((prev) => ({ ...prev, [pIdx]: false }));

    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      setMicError("المتصفح مش بيدعم الميكروفون — جرّب Chrome أو Edge.");
      return;
    }

    try {
      const rec = new SR();
      rec.lang = "en-US";
      rec.interimResults = true;
      rec.continuous = true;
      recRef.current = rec;
      setActivePromptIdx(pIdx);

      let finalAcc = "";
      const creditedInSession = new Set();

      rec.onresult = (event) => {
        let interim = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const t = event.results[i][0].transcript;
          if (event.results[i].isFinal) finalAcc += t + " ";
          else interim += t;
        }
        const combined = (finalAcc + interim).trim();
        setPromptTranscripts((prev) => ({ ...prev, [pIdx]: combined }));

        const found = [];
        unit.vocabulary.forEach((v) => {
          if (matchesTargetWord(combined, v.word)) {
            found.push(v.word);
            if (!creditedInSession.has(v.word)) {
              creditedInSession.add(v.word);
              onIncrementWordMark(`${unit.id}::${v.word}`);
              soundEngine.playCheck(3);
            }
          }
        });
        setPromptMatchedWords((prev) => ({ ...prev, [pIdx]: found }));
      };

      rec.onerror = (e) => {
        if (e.error !== "aborted") {
          setMicError(
            e.error === "not-allowed"
              ? "اسمح للمتصفح باستخدام الميكروفون من شريط العنوان."
              : "توقف الميكروفون — اضغط تاني لو حابب تكمل."
          );
        }
        setActivePromptIdx(null);
        setPromptEndedFlags((prev) => ({ ...prev, [pIdx]: true }));
      };

      rec.onend = () => {
        setActivePromptIdx(null);
        setPromptEndedFlags((prev) => ({ ...prev, [pIdx]: true }));
        recRef.current = null;
      };

      rec.start();
    } catch {
      setMicError("تعذّر تشغيل الميكروفون.");
      setActivePromptIdx(null);
    }
  };

  const renderHighlightedTranscript = (text, matchedList) => {
    if (!text) return null;
    if (!matchedList?.length) return text;
    const rx = new RegExp(
      `\\b(${matchedList.map(escapeRegExp).join("|")})(?:s|es|ed|ing|d)?\\b`,
      "gi"
    );
    const parts = [];
    let last = 0;
    let m;
    while ((m = rx.exec(text)) !== null) {
      if (m.index > last) parts.push(text.slice(last, m.index));
      parts.push(
        <span
          key={`${m.index}-${m[0]}`}
          className="rounded bg-emerald-500/25 px-1 font-extrabold text-[#4ade80]"
        >
          {m[0]}
        </span>
      );
      last = m.index + m[0].length;
    }
    if (last < text.length) parts.push(text.slice(last));
    return parts;
  };

  const stepIndex = STEPS.findIndex((s) => s.num === activeStep);
  const currentStepMeta = STEPS[stepIndex] || STEPS[0];
  const prevStep = stepIndex > 0 ? STEPS[stepIndex - 1] : null;
  const nextStep = stepIndex < STEPS.length - 1 ? STEPS[stepIndex + 1] : null;

  const isPassageStep =
    activeStep === "01" || activeStep === "02" || activeStep === "03";
  const currentStepDone =
    currentStepMeta.required > 0
      ? stepReps[currentStepMeta.key] || 0
      : 0;
  const currentStepComplete =
    currentStepMeta.required > 0 && currentStepDone >= currentStepMeta.required;

  const answeredCount = unit.speakingPrompts.filter(
    (_, idx) => (promptTranscripts[idx] || "").trim().length > 0
  ).length;

  return (
    <div
      className="min-h-screen text-[#f6f1e9] transition-colors duration-300"
      style={{ backgroundColor: theme.pageBg }}
    >
      <div className="mx-auto max-w-4xl px-4 py-6 sm:px-8 sm:py-9">
        {/* Top Bar */}
        <header className="flex flex-col gap-4">
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => {
                stopAudio();
                stopMic();
                soundEngine.stopVoice();
                onBack();
              }}
              className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-full border border-white/10 px-4 text-xs font-extrabold text-white transition hover:border-white/25 hover:brightness-110"
              style={{ backgroundColor: theme.surfaceBg }}
            >
              <ArrowLeft className="h-4 w-4" />
              <span className="font-ar">كل الوحدات</span>
            </button>

            <div className="flex items-center gap-2 text-xs font-extrabold">
              <span
                className="rounded-full px-3 py-1 text-white"
                style={{ backgroundColor: unit.color }}
              >
                {unit.level} · Unit {unit.number}
              </span>
              <span
                className="hidden rounded-full border border-white/10 px-3 py-1 text-white/80 tabular-nums sm:inline-block"
                style={{ backgroundColor: theme.surfaceBg }}
              >
                {totalUsesDone}/{totalUsesPossible} uses
              </span>
            </div>
          </div>

          {/* Sleek Compact Unit Banner */}
          <div
            className="flex items-center justify-between gap-4 rounded-[26px] px-6 py-4 text-white sm:py-5"
            style={{ backgroundColor: unit.color }}
          >
            <div className="min-w-0 text-left">
              <p className="text-[11px] font-extrabold uppercase tracking-widest text-white/80">
                {unit.topicEn}
              </p>
              <h1 className="mt-0.5 text-xl font-extrabold leading-tight sm:text-2xl">
                {unit.titleEn}
              </h1>
              <p className="font-ar mt-0.5 text-sm font-bold text-white/90" dir="rtl">
                {unit.titleAr}
              </p>
            </div>
            <img
              src={unit.illustration}
              alt={unit.titleEn}
              className="h-16 w-16 shrink-0 object-contain sm:h-20 sm:w-20"
            />
          </div>

          {/* Sleek Connected Horizontal Progress Stepper */}
          <nav
            className="rounded-2xl border border-white/[0.08] px-4 py-3.5 sm:px-6"
            style={{ backgroundColor: theme.surfaceBg }}
            aria-label="Lesson steps"
          >
            <div className="relative flex items-start justify-between gap-1">
              {/* Background hairline connecting all step circles */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-[15px] right-[10%] left-[10%] h-[2px] rounded-full bg-white/[0.09]"
              />
              {/* Filled progress hairline up to the active step */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-[15px] left-[10%] h-[2px] rounded-full transition-all duration-300"
                style={{
                  width: `${(stepIndex / (STEPS.length - 1)) * 80}%`,
                  backgroundColor: unit.color,
                }}
              />

              {STEPS.map((st, idx) => {
                const isAct = activeStep === st.num;
                const reps = st.required > 0 ? stepReps[st.key] || 0 : 0;
                const isDone =
                  st.required > 0
                    ? reps >= st.required
                    : st.key === "vocab"
                    ? activatedCount >= unit.vocabulary.length
                    : answeredCount >= unit.speakingPrompts.length;
                const badgeText =
                  st.required > 0
                    ? `${reps}/${st.required}`
                    : st.key === "vocab"
                    ? `${activatedCount}/${unit.vocabulary.length}`
                    : `${answeredCount}/${unit.speakingPrompts.length}`;

                return (
                  <button
                    key={st.num}
                    type="button"
                    onClick={() => handleSelectStep(st.num)}
                    className="group relative z-10 flex flex-1 cursor-pointer flex-col items-center gap-1.5 text-center transition"
                  >
                    <span
                      className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-extrabold transition-all duration-200 ${
                        isAct ? "scale-110 ring-4" : "group-hover:scale-105"
                      }`}
                      style={
                        isDone && !isAct
                          ? {
                              backgroundColor: "#16a34a",
                              color: "#ffffff",
                            }
                          : isAct
                          ? {
                              backgroundColor: unit.color,
                              color: "#ffffff",
                              boxShadow: `0 0 0 4px ${unit.color}30`,
                            }
                          : {
                              backgroundColor: theme.pageBg,
                              color: idx < stepIndex ? "rgba(255,255,255,0.85)" : "rgba(255,255,255,0.48)",
                              border: `1.5px solid ${
                                idx < stepIndex ? `${unit.color}88` : "rgba(255,255,255,0.14)"
                              }`,
                            }
                      }
                    >
                      {isDone && !isAct ? (
                        <Check className="h-3.5 w-3.5 stroke-[3]" />
                      ) : (
                        idx + 1
                      )}
                    </span>

                    <div className="flex flex-col items-center leading-tight">
                      <span
                        className={`text-[11px] font-bold transition-colors sm:text-xs ${
                          isAct ? "text-white" : "text-white/55 group-hover:text-white/85"
                        }`}
                      >
                        {st.label}
                      </span>
                      <span
                        className="mt-0.5 text-[10px] font-bold tabular-nums"
                        style={{
                          color: isDone
                            ? "#4ade80"
                            : isAct
                            ? "rgba(255,255,255,0.75)"
                            : "rgba(255,255,255,0.35)",
                        }}
                      >
                        {badgeText}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </nav>
        </header>

        {/* DEDICATED STEP CONTENT (Switches smoothly per step!) */}
        <main className="mt-5">
          <AnimatePresence mode="wait">
            {/* ==================== STEPS 01, 02, 03: LISTEN / SHADOW / READ ==================== */}
            {isPassageStep && (
              <motion.div
                key={`step-${activeStep}`}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.22 }}
                className="space-y-5"
              >
                {/* Stage Goal & Rep Counter Card */}
                <section
                  className="rounded-3xl border border-white/10 p-4 sm:p-5"
                  style={{ backgroundColor: theme.surfaceBg }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <div
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-white"
                        style={{
                          backgroundColor: currentStepComplete ? "#16a34a" : unit.color,
                        }}
                      >
                        {activeStep === "01" ? (
                          <Headphones className="h-5 w-5" />
                        ) : activeStep === "02" ? (
                          <Mic className="h-5 w-5" />
                        ) : (
                          <BookOpen className="h-5 w-5" />
                        )}
                      </div>
                      <div className="text-right sm:text-left" dir="auto">
                        <p className="font-ar text-sm font-extrabold text-white">
                          {activeStep === "01"
                            ? "اسمع المقطع 3 مرات والنص مخفي"
                            : activeStep === "02"
                            ? "قلّد المتحدث بصوتك 3 مرات (Shadowing)"
                            : "اقرأ المقال بصوت عالي 5 مرات"}
                        </p>
                        <p className="font-ar mt-0.5 text-xs font-semibold text-white/65" dir="rtl">
                          {activeStep === "01"
                            ? "ركّز على إيقاع الكلام والوصل بين الكلمات قبل ما تشوف النص."
                            : activeStep === "02"
                            ? "تابع الكلمة الصفراء واقرأ ورا الصوت في نفس اللحظة."
                            : "اقرأ بصوت واضح واضغط على أي جملة أو كلمة لترجمتها السياقية."}
                        </p>
                      </div>
                    </div>

                    {/* Visual Repetition Dots + Quick +1 Counter */}
                    <div className="flex items-center gap-2.5">
                      <div className="flex items-center gap-1.5">
                        {Array.from({ length: currentStepMeta.required }).map((_, i) => {
                          const filled = i < currentStepDone;
                          return (
                            <span
                              key={i}
                              className="flex h-7 w-7 items-center justify-center rounded-full border-2 text-[11px] font-extrabold transition"
                              style={
                                filled
                                  ? {
                                      backgroundColor: currentStepComplete
                                        ? "#16a34a"
                                        : unit.color,
                                      borderColor: currentStepComplete
                                        ? "#4ade80"
                                        : unit.color,
                                      color: "#fff",
                                    }
                                  : {
                                      borderColor: "rgba(255,255,255,0.22)",
                                      color: "rgba(255,255,255,0.45)",
                                    }
                              }
                            >
                              {filled ? <Check className="h-3.5 w-3.5 stroke-[3]" /> : i + 1}
                            </span>
                          );
                        })}
                      </div>

                      {!currentStepComplete && (
                        <button
                          type="button"
                          onClick={() =>
                            bumpStepRep(currentStepMeta.key, currentStepMeta.required)
                          }
                          className="font-ar cursor-pointer rounded-full border border-white/15 bg-white/[0.08] px-3 py-1.5 text-[11px] font-extrabold text-white transition hover:bg-white/[0.16]"
                          title="سجّل مرة مكتملة"
                        >
                          +1 تم
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Clean Audio Player Bar (NO Repeat buttons + ChatGPT-style Speed Dial!) */}
                  <div className="mt-4 flex flex-col gap-3 rounded-2xl border border-white/10 p-3.5 sm:flex-row sm:items-center" style={{ backgroundColor: theme.pageBg }}>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() =>
                          isPlaying ? stopAudio() : playFullAudio(false, speed)
                        }
                        className="flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-full text-white transition hover:scale-105 hover:brightness-110"
                        style={{ backgroundColor: unit.color }}
                        aria-label={isPlaying ? "Pause audio" : "Play audio"}
                      >
                        {isPlaying ? (
                          <Pause className="h-5 w-5" />
                        ) : (
                          <Play className="ml-0.5 h-5 w-5" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => playFullAudio(true, speed)}
                        title="إعادة من الأول"
                        className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-white/[0.07] text-white/75 transition hover:bg-white/[0.14] hover:text-white"
                      >
                        <RotateCcw className="h-4 w-4" />
                      </button>
                    </div>

                    {/* Interactive Progress Scrubber */}
                    <div className="flex flex-1 items-center gap-3">
                      <span className="w-10 text-right text-[11px] font-bold text-white/60 tabular-nums">
                        {formatTime(audioTime)}
                      </span>
                      <div
                        onClick={(e) => {
                          const el = audioRef.current;
                          if (!el || !audioDuration) return;
                          const rect = e.currentTarget.getBoundingClientRect();
                          const ratio = Math.max(
                            0,
                            Math.min(1, (e.clientX - rect.left) / rect.width)
                          );
                          el.currentTime = ratio * audioDuration;
                          setAudioTime(el.currentTime);
                        }}
                        className="relative h-2.5 flex-1 cursor-pointer rounded-full bg-white/10"
                      >
                        <div
                          className="h-full rounded-full transition-all duration-75"
                          style={{
                            width: `${
                              audioDuration
                                ? Math.min(100, (audioTime / audioDuration) * 100)
                                : 0
                            }%`,
                            backgroundColor: unit.color,
                          }}
                        />
                      </div>
                      <span className="w-10 text-[11px] font-bold text-white/50 tabular-nums">
                        {audioLoading ? "..." : formatTime(audioDuration)}
                      </span>
                    </div>

                    {/* Hidden-by-default ChatGPT-Style Interactive Speed Slider */}
                    <div className="flex justify-end">
                      <SpeedDialPopover
                        speed={speed}
                        onChangeSpeed={(nextSpeed) => {
                          setSpeed(nextSpeed);
                          if (audioRef.current) {
                            audioRef.current.playbackRate = nextSpeed;
                          }
                        }}
                        accentColor={unit.color}
                      />
                    </div>
                  </div>
                </section>

                {/* READING PASSAGE (Warm Cream Editorial Paper + Facebook-Style Threaded Translations) */}
                <section className="overflow-hidden rounded-3xl bg-[#f3ece1] text-[#1d1e24]">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-black/10 px-5 py-4 sm:px-7">
                    <div className="flex items-center gap-2">
                      <BookOpen className="h-4 w-4" style={{ color: unit.color }} />
                      <h2 className="text-xs font-extrabold uppercase tracking-wider sm:text-sm">
                        Reading Passage
                      </h2>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {!hidePassage && (
                        <button
                          type="button"
                          onClick={handleToggleAllThreads}
                          title={showAllAr ? "إخفاء ترجمة الكل" : "ترجمة كل الجمل"}
                          aria-label={showAllAr ? "إخفاء ترجمة الكل" : "ترجمة كل الجمل"}
                          className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-black/10 transition hover:brightness-95"
                          style={
                            showAllAr
                              ? { backgroundColor: "#1d1e24", color: "#f3ece1" }
                              : { backgroundColor: "#e6dccb", color: "#1d1e24" }
                          }
                        >
                          <Languages className="h-4 w-4" />
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => setHidePassage((v) => !v)}
                        title={hidePassage ? "إظهار النص" : "إخفاء النص"}
                        aria-label={hidePassage ? "إظهار النص" : "إخفاء النص"}
                        className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-white transition hover:brightness-110"
                        style={{ backgroundColor: unit.color }}
                      >
                        {hidePassage ? (
                          <Eye className="h-4 w-4" />
                        ) : (
                          <EyeOff className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  {hidePassage ? (
                    <div className="flex flex-col items-center justify-center gap-3 px-6 py-16 text-center">
                      <div
                        className="flex h-16 w-16 items-center justify-center rounded-full"
                        style={{ backgroundColor: `${unit.color}18`, color: unit.color }}
                      >
                        <Headphones className="h-8 w-8" />
                      </div>
                      <p className="font-ar text-base font-extrabold text-[#1d1e24]" dir="rtl">
                        النص مخفي لتدريب الأذن أولاً
                      </p>
                      <p className="font-ar max-w-sm text-xs font-semibold leading-relaxed text-[#6b645c]" dir="rtl">
                        شغّل الصوت من فوق واسمع 3 مرات عشان ودنك تلقط النطق والإيقاع الطبيعي قبل ما تشوف الكلمات.
                      </p>
                      <button
                        type="button"
                        onClick={() => setHidePassage(false)}
                        className="font-ar mt-2 cursor-pointer rounded-full border border-black/15 px-4 py-1.5 text-xs font-bold text-[#3c3833] transition hover:bg-black/5"
                      >
                        عايز أشوف النص دلوقتي
                      </button>
                    </div>
                  ) : (
                    <div
                      className="rts-passage space-y-5 px-5 py-6 text-left sm:px-8"
                      style={{ "--rts-accent": unit.color }}
                    >
                      {unit.paragraphs.map((_, pIdx) => (
                        <div key={pIdx} className="space-y-1.5">
                          {sentences
                            .filter((s) => s.pIdx === pIdx)
                            .map((s) => {
                              const isActiveSent =
                                s.id === activeSentIdx && activeWordIdx === -1;
                              const isSentOpen = expandedSentIds.has(s.id);
                              const sentAr = unit.sentencesAr?.[s.id] || "";
                              const hasWordReply =
                                expandedWord && expandedWord.sentId === s.id;
                              const isSentSpeaking = speakingKey === `sent-${s.id}`;
                              const hasAnyReply = hasWordReply || (isSentOpen && Boolean(sentAr));

                              return (
                                <div key={s.id} className="relative">
                                  {/* Clean Editorial Parent Sentence Row */}
                                  <div
                                    className={`group flex items-start justify-between gap-3 rounded-xl px-2.5 py-1.5 transition-colors ${
                                      isActiveSent
                                        ? "bg-[#f6d97e]/22"
                                        : hasAnyReply
                                        ? "bg-black/[0.025]"
                                        : "hover:bg-black/[0.02]"
                                    }`}
                                  >
                                    <p className="flex-1 text-[17px] leading-[1.9] tracking-[-0.005em] text-[#242320] sm:text-[18px]">
                                      {renderSentenceWords(s.id)}
                                    </p>

                                    {/* Ultra-quiet Row Actions */}
                                    <div className="mt-1.5 flex shrink-0 items-center gap-0.5">
                                      <button
                                        type="button"
                                        onClick={() => playSingleSentence(s.id)}
                                        title="اسمع الجملة"
                                        className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full transition hover:bg-black/[0.06]"
                                        style={
                                          isSentSpeaking
                                            ? { backgroundColor: unit.color, color: "#fff" }
                                            : { color: "rgba(29,30,36,0.3)" }
                                        }
                                      >
                                        <Volume2 className="h-3.5 w-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => toggleSentenceThread(s.id)}
                                        title={isSentOpen ? "إخفاء ترجمة الجملة" : "ترجمة الجملة"}
                                        aria-label={isSentOpen ? "إخفاء ترجمة الجملة" : "ترجمة الجملة"}
                                        className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full transition hover:bg-black/[0.06]"
                                        style={
                                          isSentOpen
                                            ? { backgroundColor: unit.color, color: "#fff" }
                                            : { color: "rgba(29,30,36,0.35)" }
                                        }
                                      >
                                        <Languages className="h-3.5 w-3.5" />
                                      </button>
                                    </div>
                                  </div>

                                  {/* SEAMLESS FACEBOOK-STYLE THREADED REPLIES (Calm neutral ink lines!) */}
                                  <AnimatePresence initial={false}>
                                    {hasAnyReply && (
                                      <motion.div
                                        initial={{ opacity: 0, height: 0 }}
                                        animate={{ opacity: 1, height: "auto" }}
                                        exit={{ opacity: 0, height: 0 }}
                                        transition={{ duration: 0.16 }}
                                        className="overflow-hidden"
                                      >
                                        <div className="relative ml-5 space-y-1.5 pt-1 pb-2 pl-6">
                                          {/* Word-level Reply */}
                                          {hasWordReply && (
                                            <div className="relative">
                                              <span
                                                aria-hidden="true"
                                                className="absolute -left-6 -top-2 h-[calc(50%+8px)] w-5 rounded-bl-xl border-b-[1.5px] border-l-[1.5px] border-[#1d1e24]/15"
                                              />
                                              <div className="flex items-center justify-between gap-3 rounded-xl border border-black/[0.06] bg-white/75 px-3.5 py-2">
                                                <div className="flex shrink-0 items-center gap-1">
                                                  <button
                                                    type="button"
                                                    onClick={() =>
                                                      speakWithIndicator(
                                                        `word-${expandedWord.wordId}`,
                                                        expandedWord.word,
                                                        0.9
                                                      )
                                                    }
                                                    className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-full text-white transition hover:brightness-110"
                                                    style={{ backgroundColor: unit.color }}
                                                    title="اسمع نطق الكلمة"
                                                  >
                                                    <Volume2 className="h-3 w-3" />
                                                  </button>
                                                  <button
                                                    type="button"
                                                    onClick={() => setExpandedWord(null)}
                                                    className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-full text-[11px] font-bold text-[#6b645c] hover:bg-black/10"
                                                  >
                                                    ✕
                                                  </button>
                                                </div>

                                                <div className="min-w-0 flex-1 text-right" dir="rtl">
                                                  <div className="flex flex-wrap items-baseline justify-end gap-2">
                                                    <span className="font-ar text-[13.5px] font-bold text-[#242320]">
                                                      {expandedWord.loading ? "..." : expandedWord.ar}
                                                    </span>
                                                    <span
                                                      className="text-xs font-bold"
                                                      style={{ color: "#1f3f7a" }}
                                                      dir="ltr"
                                                    >
                                                      {expandedWord.surface || expandedWord.word}
                                                    </span>
                                                    {expandedWord.pos && (
                                                      <span className="text-[10px] font-semibold text-[#787067]" dir="ltr">
                                                        {expandedWord.pos}
                                                      </span>
                                                    )}
                                                  </div>
                                                  {expandedWord.enDef && (
                                                    <p className="mt-0.5 text-left text-[11px] font-medium text-[#6b645c]" dir="ltr">
                                                      {expandedWord.enDef}
                                                    </p>
                                                  )}
                                                </div>
                                              </div>
                                            </div>
                                          )}

                                          {/* Clean Sentence-level Contextual Arabic Reply */}
                                          {isSentOpen && sentAr && (
                                            <div className="relative">
                                              <span
                                                aria-hidden="true"
                                                className={`absolute -left-6 w-5 rounded-bl-xl border-b-[1.5px] border-l-[1.5px] border-[#1d1e24]/15 ${
                                                  hasWordReply
                                                    ? "-top-5 h-[calc(50%+20px)]"
                                                    : "-top-2 h-[calc(50%+8px)]"
                                                }`}
                                              />
                                              <p
                                                className="font-ar rounded-xl border border-black/[0.05] bg-[#eae1d3]/80 px-4 py-2 text-right text-[14px] font-semibold leading-relaxed text-[#2d2926]"
                                                dir="rtl"
                                              >
                                                {sentAr}
                                              </p>
                                            </div>
                                          )}
                                        </div>
                                      </motion.div>
                                    )}
                                  </AnimatePresence>
                                </div>
                              );
                            })}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Clean Grammar Focus Footer (shown on Step 03 Read) */}
                  {activeStep === "03" && (
                    <div className="grid grid-cols-1 gap-4 border-t border-black/10 bg-[#ebe2d3] px-5 py-5 sm:grid-cols-2 sm:px-8">
                      <div className="text-left">
                        <span
                          className="inline-block rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase text-white"
                          style={{ backgroundColor: unit.color }}
                        >
                          Grammar Focus
                        </span>
                        <h3 className="mt-2 text-sm font-extrabold">
                          {unit.grammarFocus.title}
                        </h3>
                        <p className="mt-1 text-xs leading-relaxed text-[#4b4640]">
                          {unit.grammarFocus.explanation}
                        </p>
                        <ul className="mt-2 space-y-1 text-xs font-bold text-[#1d1e24]">
                          {unit.grammarFocus.examples.map((ex, i) => (
                            <li key={i}>• {ex}</li>
                          ))}
                        </ul>
                      </div>

                      <div className="flex flex-col justify-center rounded-2xl bg-[#f3ece1] p-4 text-left">
                        <div
                          className="flex items-center gap-1.5 text-xs font-extrabold"
                          style={{ color: unit.color }}
                        >
                          <Lightbulb className="h-4 w-4" />
                          <span>Quick Tip</span>
                        </div>
                        <p className="mt-1.5 text-xs font-semibold leading-relaxed text-[#4b4640]">
                          {unit.quickTip}
                        </p>
                      </div>
                    </div>
                  )}
                </section>
              </motion.div>
            )}

            {/* ==================== STEP 04: DEDICATED ACTIVE VOCABULARY & WORD GRID ==================== */}
            {activeStep === "04" && (
              <motion.section
                key="step-04"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.22 }}
                className="rounded-3xl border border-white/10 p-5 sm:p-7"
                style={{ backgroundColor: theme.surfaceBg }}
              >
                <div className="flex items-center justify-between gap-4 border-b border-white/[0.08] pb-4">
                  <div className="text-left">
                    <h2 className="text-lg font-extrabold tracking-tight text-white">
                      Active Vocabulary
                    </h2>
                    <p className="mt-0.5 text-xs font-medium text-white/50">
                      Listen, read the meaning, and track 5 real uses
                    </p>
                  </div>

                  <span className="shrink-0 rounded-full border border-emerald-400/25 bg-emerald-500/10 px-3 py-1 text-xs font-extrabold text-[#4ade80] tabular-nums">
                    {activatedCount} / {unit.vocabulary.length}
                  </span>
                </div>

                {/* Refined Sliding POS Filter Track (NO clunky blue blocks!) */}
                <div className="mt-5 inline-flex max-w-full flex-wrap items-center gap-1 rounded-2xl border border-white/10 bg-black/20 p-1">
                  {posOptions.map((pos) => {
                    const active = posFilter === pos;
                    return (
                      <button
                        key={pos}
                        type="button"
                        onClick={() => {
                          soundEngine.playCheck(1);
                          setPosFilter(pos);
                        }}
                        className={`relative z-10 cursor-pointer rounded-xl px-3.5 py-1.5 text-xs font-extrabold capitalize transition-colors ${
                          active ? "text-[#1d1e24]" : "text-white/65 hover:text-white"
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="rts-pos-pill"
                            transition={{ type: "spring", stiffness: 460, damping: 34 }}
                            className="absolute inset-0 -z-10 rounded-xl bg-[#f3ece1]"
                          />
                        )}
                        {pos}
                      </button>
                    );
                  })}
                </div>

                {/* Word Cards — Arabic ALWAYS visible + Working Neural Audio */}
                <div className="mt-5 flex flex-col gap-3">
                  {filteredVocab.map((v) => {
                    const key = `${unit.id}::${v.word}`;
                    const marks = wordMarks[key] || 0;
                    const isActivated = marks >= 5;
                    const isWordPlaying = speakingKey === `vocab-${v.word}`;
                    const isExPlaying = speakingKey === `ex-${v.word}`;

                    return (
                      <div
                        key={v.word}
                        className="flex flex-col justify-between gap-4 rounded-2xl border p-4 transition-colors sm:flex-row sm:items-center sm:p-5"
                        style={{
                          backgroundColor: theme.pageBg,
                          borderColor: isActivated
                            ? "rgba(74, 222, 128, 0.45)"
                            : "rgba(255,255,255,0.08)",
                        }}
                      >
                        <div className="min-w-0 flex-1 text-left">
                          <div className="flex flex-wrap items-center gap-2.5">
                            <button
                              type="button"
                              onClick={() =>
                                speakWithIndicator(`vocab-${v.word}`, v.word, 0.92)
                              }
                              className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-white/[0.06] py-1 pr-3 pl-1.5 transition hover:bg-white/[0.12]"
                              title="اسمع نطق الكلمة"
                            >
                              <span
                                className={`flex h-7 w-7 items-center justify-center rounded-full text-white transition ${
                                  isWordPlaying ? "scale-110 ring-2 ring-white/60" : ""
                                }`}
                                style={{ backgroundColor: unit.color }}
                              >
                                <Volume2 className="h-3.5 w-3.5" />
                              </span>
                              <span className="text-base font-extrabold text-white">
                                {v.word}
                              </span>
                            </button>

                            <span className="rounded-full bg-white/[0.08] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white/70">
                              {v.pos}
                            </span>

                            {/* ALWAYS-VISIBLE Arabic translation (no eye/ع button!) */}
                            <span
                              className="font-ar rounded-full px-2.5 py-0.5 text-xs font-extrabold"
                              style={{
                                backgroundColor: `${unit.color}28`,
                                color: "#f6f1e9",
                              }}
                              dir="rtl"
                            >
                              {v.meaningAr}
                            </span>

                            {isActivated && (
                              <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[10px] font-extrabold text-[#4ade80]">
                                Activated ✓
                              </span>
                            )}
                          </div>

                          <p className="mt-2.5 text-xs font-semibold text-white/80">
                            {v.meaningEn}
                          </p>

                          <button
                            type="button"
                            onClick={() =>
                              speakWithIndicator(`ex-${v.word}`, v.example, 0.95)
                            }
                            className={`mt-1.5 inline-flex cursor-pointer items-center gap-1.5 text-left text-xs italic transition ${
                              isExPlaying
                                ? "text-[#fde047]"
                                : "text-white/55 hover:text-white/90"
                            }`}
                            title="اسمع المثال كامل"
                          >
                            <Volume2 className="h-3 w-3 shrink-0 opacity-75" />
                            <span>&ldquo;{v.example}&rdquo;</span>
                          </button>
                        </div>

                        {/* 5-Box Word Tracking Grid */}
                        <div className="flex shrink-0 items-center justify-between gap-2.5 sm:justify-end">
                          <div className="flex items-center gap-1.5">
                            {[1, 2, 3, 4, 5].map((n) => {
                              const checked = marks >= n;
                              return (
                                <button
                                  key={n}
                                  type="button"
                                  onClick={() => {
                                    onToggleWordMark(key, n);
                                    if (marks < n && n === 5) soundEngine.playSuccess();
                                    else soundEngine.playCheck(n);
                                  }}
                                  aria-label={`Mark use ${n} of 5 for ${v.word}`}
                                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl border-2 transition hover:scale-105"
                                  style={
                                    checked
                                      ? {
                                          backgroundColor: isActivated
                                            ? "#16a34a"
                                            : unit.color,
                                          borderColor: isActivated
                                            ? "#4ade80"
                                            : unit.color,
                                          color: "#ffffff",
                                        }
                                      : {
                                          backgroundColor: "transparent",
                                          borderColor: "rgba(255,255,255,0.2)",
                                        }
                                  }
                                >
                                  {checked && <Check className="h-4 w-4 stroke-[3]" />}
                                </button>
                              );
                            })}
                          </div>
                          <span className="w-8 text-right text-xs font-extrabold text-white/70 tabular-nums">
                            {marks}/5
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </motion.section>
            )}

            {/* ==================== STEP 05: DEDICATED SPEAKING PROMPTS WITH HINTS & COACHING ==================== */}
            {activeStep === "05" && (
              <motion.section
                key="step-05"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.22 }}
                className="rounded-3xl border border-white/10 p-5 sm:p-7"
                style={{ backgroundColor: theme.surfaceBg }}
              >
                <div className="flex items-center justify-between gap-4 border-b border-white/[0.08] pb-4">
                  <div className="text-left">
                    <h2 className="text-lg font-extrabold tracking-tight text-white">
                      Speaking Practice
                    </h2>
                    <p className="mt-0.5 text-xs font-medium text-white/50">
                      Listen, open a hint if needed, and answer out loud
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full border border-white/10 bg-white/[0.05] px-3 py-1 text-xs font-extrabold text-white/75 tabular-nums">
                    {answeredCount} / {unit.speakingPrompts.length}
                  </span>
                </div>

                {micError && (
                  <p
                    className="font-ar mt-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2 text-right text-xs font-bold text-[#fca5a5]"
                    dir="rtl"
                  >
                    {micError}
                  </p>
                )}

                <div className="mt-4 flex flex-col gap-3">
                  {unit.speakingPrompts.map((prompt, pIdx) => {
                    const isRec = activePromptIdx === pIdx;
                    const transcript = promptTranscripts[pIdx] || "";
                    const matched = promptMatchedWords[pIdx] || [];
                    const ended = Boolean(promptEndedFlags[pIdx]);
                    const hintOpen = openHints.has(pIdx);
                    const hint = buildPromptHint(prompt, unit.vocabulary, pIdx);
                    const wordCount = transcript
                      ? transcript.trim().split(/\s+/).filter(Boolean).length
                      : 0;
                    const isPromptPlaying = speakingKey === `prompt-${pIdx}`;

                    return (
                      <div
                        key={pIdx}
                        className="rounded-2xl border p-5 text-left transition-colors"
                        style={{
                          backgroundColor: theme.pageBg,
                          borderColor: isRec
                            ? "rgba(239,68,68,0.65)"
                            : "rgba(255,255,255,0.07)",
                        }}
                      >
                        {/* Top Row: Subtle Index + Question + Quiet Speaker Icon */}
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-start gap-3">
                            <span className="mt-1 text-xs font-extrabold tracking-wider text-white/35 tabular-nums">
                              0{pIdx + 1}
                            </span>
                            <p className="text-[15.5px] font-bold leading-relaxed text-white/95 sm:text-[16.5px]">
                              {prompt}
                            </p>
                          </div>

                          <button
                            type="button"
                            onClick={() =>
                              speakWithIndicator(`prompt-${pIdx}`, prompt, 0.94)
                            }
                            title="اسمع السؤال"
                            className={`flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full transition ${
                              isPromptPlaying
                                ? "text-white ring-2 ring-white/35"
                                : "text-white/50 hover:bg-white/[0.08] hover:text-white"
                            }`}
                            style={isPromptPlaying ? { backgroundColor: unit.color } : undefined}
                          >
                            <Volume2 className="h-4 w-4" />
                          </button>
                        </div>

                        {/* Calm Hairline Action Bar: 1 Primary CTA + 1 Quiet Hint Toggle */}
                        <div className="mt-4 flex items-center justify-between gap-3 border-t border-white/[0.06] pt-3.5" dir="rtl">
                          <button
                            type="button"
                            onClick={() => togglePromptMic(pIdx)}
                            className={`inline-flex h-9 cursor-pointer items-center gap-2 rounded-full px-4 text-xs font-bold text-white transition hover:brightness-110 ${
                              isRec ? "animate-pulse ring-2 ring-red-400/70" : ""
                            }`}
                            style={{
                              backgroundColor: isRec ? "#dc2626" : unit.color,
                            }}
                          >
                            {isRec ? (
                              <>
                                <MicOff className="h-3.5 w-3.5" />
                                <span className="font-ar">إيقاف التسجيل</span>
                              </>
                            ) : (
                              <>
                                <Mic className="h-3.5 w-3.5" />
                                <span className="font-ar">جاوب بصوتك</span>
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => toggleHint(pIdx, prompt)}
                            className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full px-3 text-xs font-semibold transition ${
                              hintOpen
                                ? "bg-[#f6d97e]/15 text-[#f6d97e]"
                                : "text-white/55 hover:bg-white/[0.06] hover:text-white/90"
                            }`}
                          >
                            <Lightbulb className="h-3.5 w-3.5" />
                            <span className="font-ar">
                              {hintOpen ? "إخفاء التلميح" : "تلميح"}
                            </span>
                          </button>
                        </div>

                        {/* Expandable Hint Panel (Optional free-form examples WITH Arabic translations!) */}
                        <AnimatePresence initial={false}>
                          {hintOpen && (
                            <motion.div
                              initial={{ opacity: 0, height: 0 }}
                              animate={{ opacity: 1, height: "auto" }}
                              exit={{ opacity: 0, height: 0 }}
                              transition={{ duration: 0.2 }}
                              className="overflow-hidden"
                            >
                              <div className="mt-4 space-y-3.5 rounded-2xl border border-white/[0.09] bg-white/[0.03] p-4">
                                {/* Question Arabic Meaning */}
                                {promptArMap[pIdx] && (
                                  <div className="border-b border-white/[0.07] pb-3 text-right" dir="rtl">
                                    <span className="font-ar text-[10.5px] font-bold text-white/45">
                                      معنى السؤال
                                    </span>
                                    <p className="font-ar mt-0.5 text-sm font-bold text-white/95">
                                      {promptArMap[pIdx]}
                                    </p>
                                  </div>
                                )}

                                {/* Free-form reassurance */}
                                <p className="font-ar text-right text-xs font-medium leading-relaxed text-[#f6d97e]/90" dir="rtl">
                                  💡 {hint.tipAr}
                                </p>

                                {/* 2 Natural Example Ideas — Each WITH Arabic translation + Play Audio */}
                                <div className="space-y-2">
                                  <p className="font-ar text-right text-[10.5px] font-bold text-white/45" dir="rtl">
                                    أفكار اختيارية للمساعدة (مش لازم تقلّدها)
                                  </p>
                                  {hint.examples.map((ex, eIdx) => {
                                    const exKey = `hint-ex-${pIdx}-${eIdx}`;
                                    const isExPlaying = speakingKey === exKey;
                                    return (
                                      <div
                                        key={eIdx}
                                        className="flex items-start gap-3 rounded-xl border border-white/[0.06] bg-black/25 px-3.5 py-2.5"
                                      >
                                        <button
                                          type="button"
                                          onClick={() => speakWithIndicator(exKey, ex.en, 0.92)}
                                          className="mt-0.5 flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-white/80 transition hover:bg-white/15 hover:text-white"
                                          style={isExPlaying ? { backgroundColor: unit.color, color: "#fff" } : { backgroundColor: "rgba(255,255,255,0.08)" }}
                                          title="اسمع المثال"
                                        >
                                          <Volume2 className="h-3.5 w-3.5" />
                                        </button>
                                        <div className="min-w-0 flex-1">
                                          <p className="text-left text-[13.5px] font-semibold leading-snug text-white/95" dir="ltr">
                                            &ldquo;{ex.en}&rdquo;
                                          </p>
                                          <p className="font-ar mt-1 text-right text-[12.5px] font-medium leading-relaxed text-white/60" dir="rtl">
                                            {ex.ar}
                                          </p>
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>

                                {/* Optional Vocabulary Chips */}
                                {hint.suggestedWords.length > 0 && (
                                  <div className="flex flex-wrap items-center gap-1.5 border-t border-white/[0.07] pt-3" dir="rtl">
                                    <span className="font-ar ml-1 text-[10.5px] font-bold text-white/45">
                                      كلمات اختيارية:
                                    </span>
                                    {hint.suggestedWords.map((sw) => (
                                      <button
                                        key={sw.word}
                                        type="button"
                                        onClick={() =>
                                          speakWithIndicator(`sw-${pIdx}-${sw.word}`, sw.word, 0.92)
                                        }
                                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/10 bg-black/20 px-2.5 py-1 text-[11px] font-semibold text-white/85 transition hover:border-white/25 hover:bg-white/10"
                                      >
                                        <Volume2 className="h-2.5 w-2.5 opacity-60" />
                                        <span dir="ltr">{sw.word}</span>
                                        <span className="font-ar text-[10px] text-white/55">
                                          {sw.meaningAr}
                                        </span>
                                      </button>
                                    ))}
                                  </div>
                                )}
                              </div>
                            </motion.div>
                          )}
                        </AnimatePresence>

                        {/* Live Answer Transcript + Supportive Free-Form Feedback */}
                        {transcript && (
                          <div className="mt-4 space-y-3 rounded-2xl border border-white/[0.08] bg-black/25 p-4">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-bold text-white/50 tabular-nums">
                                Your answer · {wordCount} {wordCount === 1 ? "word" : "words"}
                              </span>
                              <div className="flex items-center gap-3">
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const ar = await fetchArabicQuick(transcript, translateCacheRef.current);
                                    if (ar) setAnswerArMap((prev) => ({ ...prev, [pIdx]: ar }));
                                  }}
                                  className="font-ar cursor-pointer text-[11px] font-semibold text-white/55 transition hover:text-white"
                                >
                                  ترجم كلامي
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setPromptTranscripts((prev) => ({ ...prev, [pIdx]: "" }));
                                    setPromptMatchedWords((prev) => ({ ...prev, [pIdx]: [] }));
                                    setPromptEndedFlags((prev) => ({ ...prev, [pIdx]: false }));
                                    setAnswerArMap((prev) => ({ ...prev, [pIdx]: "" }));
                                  }}
                                  className="font-ar cursor-pointer text-[11px] font-semibold text-white/45 transition hover:text-white"
                                >
                                  مسح
                                </button>
                              </div>
                            </div>

                            <p className="text-sm font-medium leading-relaxed text-white/95">
                              &ldquo;{renderHighlightedTranscript(transcript, matched)}&rdquo;
                            </p>

                            {answerArMap[pIdx] && (
                              <p className="font-ar rounded-lg bg-white/[0.05] px-3 py-2 text-right text-xs font-medium text-white/75" dir="rtl">
                                {answerArMap[pIdx]}
                              </p>
                            )}

                            {/* Warm, Non-Rigid Coaching Note */}
                            <div className="border-t border-white/[0.07] pt-2.5 text-right" dir="rtl">
                              {matched.length > 0 ? (
                                <p className="font-ar text-xs font-semibold text-[#4ade80]">
                                  ممتاز! عبرت بحريتك وكمان استخدمت {matched.length === 1 ? "كلمة" : `${matched.length} كلمات`} من الوحدة ({matched.join("، ")}).
                                </p>
                              ) : ended && wordCount >= 5 ? (
                                <p className="font-ar text-xs font-semibold text-white/80">
                                  عاش إنك جاوبت بطريقتك! أي إجابة مفهومة وطبيعية بتطوّر كلامك.
                                </p>
                              ) : (
                                <p className="font-ar text-xs font-medium text-white/60">
                                  تمام — كمّل بأي جملة مريحة لك، مش لازم تلتزم بكلمات معينة.
                                </p>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </motion.section>
            )}
          </AnimatePresence>

          {/* Bottom Step Navigation Footer */}
          <footer className="mt-6 flex items-center justify-between gap-3" dir="rtl">
            {nextStep ? (
              <button
                type="button"
                onClick={() => handleSelectStep(nextStep.num)}
                className="font-ar inline-flex cursor-pointer items-center gap-2 rounded-full px-6 py-3 text-xs font-extrabold text-white transition hover:brightness-110"
                style={{ backgroundColor: unit.color }}
              >
                <span>
                  الخطوة التالية: {nextStep.num} · {nextStep.label}
                </span>
                <ArrowLeft className="h-4 w-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playSuccess();
                  onBack();
                }}
                className="font-ar inline-flex cursor-pointer items-center gap-2 rounded-full bg-emerald-600 px-6 py-3 text-xs font-extrabold text-white transition hover:brightness-110"
              >
                <Check className="h-4 w-4 stroke-[3]" />
                <span>إنهاء الوحدة والرجوع للقائمة</span>
              </button>
            )}

            {prevStep ? (
              <button
                type="button"
                onClick={() => handleSelectStep(prevStep.num)}
                className="font-ar inline-flex cursor-pointer items-center gap-2 rounded-full border border-white/15 px-5 py-3 text-xs font-extrabold text-white/80 transition hover:bg-white/[0.08] hover:text-white"
              >
                <ArrowRight className="h-4 w-4" />
                <span>السابق: {prevStep.label}</span>
              </button>
            ) : (
              <span />
            )}
          </footer>
        </main>
      </div>
    </div>
  );
}
