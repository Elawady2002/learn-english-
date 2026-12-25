import React, { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  BookOpen,
  Check,
  Eye,
  EyeOff,
  Headphones,
  Lightbulb,
  Mic,
  MicOff,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  Sparkles,
  Volume2,
} from "lucide-react";
import { soundEngine } from "../utils/soundEngine";

const STEPS = [
  { num: "01", label: "Listen", ar: "اسمع (النص مخفي)", phase: "INPUT" },
  { num: "02", label: "Shadow", ar: "قلّد مع الصوت", phase: "INPUT" },
  { num: "03", label: "Read", ar: "اقرأ بصوت عالي", phase: "INPUT" },
  { num: "04", label: "Word Grid", ar: "فعّل الكلمات (5×)", phase: "OUTPUT" },
  { num: "05", label: "Speak", ar: "جاوب بصوتك", phase: "OUTPUT" },
];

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

function normalizeMatchText(s) {
  return (s || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, "")
    .replace(/\s+/g, " ")
    .trim();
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
    const end = Number(cursor.toFixed(3));
    return { id: idx, start, end };
  });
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

    // Search forward in a small window for exact or prefix match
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

  // Fill any unaligned gaps smoothly by interpolating between neighboring matched words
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
  // Keep word lit through tiny micro-pauses (<0.45s) between consecutive words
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
  // Match exact word or common plural / -ed / -ing inflections
  const root = needle.endsWith("e") && needle.length > 3 ? needle.slice(0, -1) : needle;
  const rx = new RegExp(`\\b(${escapeRegExp(needle)}|${escapeRegExp(root)}(?:s|es|ed|ing|d)?)\\b`, "i");
  return rx.test(hay);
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
  const [hidePassage, setHidePassage] = useState(false);

  // Real studio neural MP3 player state (with synced sentence timings & repeat loops)
  const sentences = useMemo(() => splitSentences(unit.paragraphs), [unit.paragraphs]);
  const [isPlaying, setIsPlaying] = useState(false);
  const [activeSentIdx, setActiveSentIdx] = useState(-1);
  const [activeWordIdx, setActiveWordIdx] = useState(-1);
  const [speed, setSpeed] = useState(1);
  const [repeatTarget, setRepeatTarget] = useState(3);
  const [currentRep, setCurrentRep] = useState(1);
  const [sentTimings, setSentTimings] = useState([]);
  const [rawWordTimings, setRawWordTimings] = useState([]);
  const [audioTime, setAudioTime] = useState(0);
  const [audioDuration, setAudioDuration] = useState(0);
  const [audioLoading, setAudioLoading] = useState(false);

  // Vocabulary filters & inline tooltip + highlight-to-translate popover
  const [posFilter, setPosFilter] = useState("all");
  const [revealedAr, setRevealedAr] = useState(() => new Set());
  const [selectedWordInfo, setSelectedWordInfo] = useState(null);
  const [selPopup, setSelPopup] = useState(null); // { text, ar, loading, x, y }
  const passageBoxRef = useRef(null);
  const translateCacheRef = useRef(new Map());

  // Speaking Prompts live mic state
  const [activePromptIdx, setActivePromptIdx] = useState(null);
  const [promptTranscripts, setPromptTranscripts] = useState({});
  const [promptMatchedWords, setPromptMatchedWords] = useState({});
  const [micError, setMicError] = useState("");

  const audioRef = useRef(null);
  const sentAudioRef = useRef(null);
  const singleStopAtRef = useRef(null);
  const repeatTargetRef = useRef(repeatTarget);
  const currentRepRef = useRef(currentRep);
  const sentTimingsRef = useRef([]);
  const alignedWordsRef = useRef([]);
  const activeWordIdxRef = useRef(-1);
  const recRef = useRef(null);
  const vocabSectionRef = useRef(null);
  const speakSectionRef = useRef(null);

  useEffect(() => {
    repeatTargetRef.current = repeatTarget;
  }, [repeatTarget]);

  useEffect(() => {
    currentRepRef.current = currentRep;
  }, [currentRep]);

  useEffect(() => {
    sentTimingsRef.current = sentTimings;
  }, [sentTimings]);

  // Load studio neural MP3 (static for first 30 units, cached /api/tts for all 700 units)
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
        // Fetch exact millisecond SentenceBoundary + WordBoundary timings for /api/tts units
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
        // Fallback weighted timings only if exact timings haven't arrived yet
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

        // If playing a single clicked sentence, stop cleanly at its end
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
        singleStopAtRef.current = null;
        if (currentRepRef.current < repeatTargetRef.current) {
          const nextRep = currentRepRef.current + 1;
          setCurrentRep(nextRep);
          currentRepRef.current = nextRep;
          setTimeout(() => {
            if (!alive || !audioRef.current) return;
            audioRef.current.currentTime = 0;
            audioRef.current.play().catch(() => {});
          }, 450);
        } else {
          setIsPlaying(false);
          setActiveSentIdx(-1);
          setActiveWordIdx(-1);
          activeWordIdxRef.current = -1;
          soundEngine.playSuccess();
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
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unit.id]);

  // Smooth 60fps word-by-word karaoke tracking using requestAnimationFrame
  useEffect(() => {
    if (!isPlaying) return;
    let rafId = 0;

    const tick = () => {
      const el = audioRef.current;
      if (el && !el.paused) {
        const t = el.currentTime;
        const wIdx = findActiveWordIndex(alignedWordsRef.current, t);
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
    if (audioRef.current) {
      audioRef.current.pause();
    }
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
    if (sentAudioRef.current) {
      sentAudioRef.current.pause();
      sentAudioRef.current = null;
    }
    singleStopAtRef.current = null;
    el.playbackRate = overrideSpeed;
    if (restart || el.ended || (el.duration && el.currentTime >= el.duration - 0.1)) {
      el.currentTime = 0;
      setCurrentRep(1);
      currentRepRef.current = 1;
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
        .then(() => setIsPlaying(true))
        .catch(() => {});
      return;
    }

    // Play individual sentence via studio neural /api/tts
    const text = sentences[sentIdx]?.text || "";
    if (!text) return;
    stopAudio();
    const sEl = new Audio(`/api/tts?text=${encodeURIComponent(text)}`);
    sEl.playbackRate = speed;
    sentAudioRef.current = sEl;
    setActiveSentIdx(sentIdx);
    sEl.onended = () => {
      setIsPlaying(false);
      setActiveSentIdx(-1);
    };
    sEl.onerror = () => {
      setIsPlaying(false);
      setActiveSentIdx(-1);
      soundEngine.speakFallback(text, { rate: speed });
    };
    sEl
      .play()
      .then(() => setIsPlaying(true))
      .catch(() => soundEngine.speakFallback(text, { rate: speed }));
  };

  const formatTime = (secs) => {
    if (!secs || !isFinite(secs)) return "0:00";
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m}:${String(s).padStart(2, "0")}`;
  };

  const handleStepClick = (stepNum) => {
    setActiveStep(stepNum);
    if (stepNum === "01") {
      setHidePassage(true);
      setRepeatTarget(3);
    } else if (stepNum === "02") {
      setHidePassage(false);
      setRepeatTarget(3);
    } else if (stepNum === "03") {
      setHidePassage(false);
      setRepeatTarget(1);
    } else if (stepNum === "04") {
      vocabSectionRef.current?.scrollIntoView({ behavior: "smooth" });
    } else if (stepNum === "05") {
      speakSectionRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  };

  // Highlight target vocabulary inside a sentence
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

  // Pre-tokenize every sentence into word-level tokens + vocab metadata for 60fps karaoke tracking
  const { sentenceTokens, flatWords } = useMemo(() => {
    const bySent = {};
    const allWords = [];

    sentences.forEach((s) => {
      // Find target vocabulary character ranges inside this sentence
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

  // Align exact Edge TTS word timings (or weighted fallback while loading)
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

  const handlePassageSelection = async () => {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed) return;
    const text = sel.toString().replace(/\s+/g, " ").trim();
    if (text.length < 2 || text.length > 420) return;

    const box = passageBoxRef.current;
    if (!box) return;
    const range = sel.getRangeAt(0);
    if (!box.contains(range.commonAncestorContainer)) return;

    const rect = range.getBoundingClientRect();
    const boxRect = box.getBoundingClientRect();
    const x = Math.max(
      140,
      Math.min(boxRect.width - 140, rect.left - boxRect.left + rect.width / 2)
    );
    const y = Math.max(8, rect.top - boxRect.top - 10);

    // 1. Check local vocabulary dictionary first for 0ms instant match
    const lower = text.toLowerCase().replace(/^[^a-z]+|[^a-z]+$/gi, "");
    const localVocab = vocabByLower.get(lower);
    if (localVocab) {
      setSelPopup({
        text,
        ar: localVocab.meaningAr,
        enDef: localVocab.meaningEn,
        contextual: true,
        loading: false,
        x,
        y,
      });
      return;
    }

    // 2. Check authored natural contextual Arabic sentence translations (0ms, non-literal!)
    if (Array.isArray(unit.sentencesAr) && unit.sentencesAr.length > 0) {
      const normSel = normalizeMatchText(text);
      if (normSel.length >= 12) {
        const matchedAr = [];
        for (const s of sentences) {
          const arLine = unit.sentencesAr[s.id];
          if (!arLine) continue;
          const normSent = normalizeMatchText(s.text);
          if (!normSent) continue;
          // Exact match, selection spans multiple sentences, or selection covers >= 60% of a sentence
          if (
            normSel === normSent ||
            normSel.includes(normSent) ||
            (normSent.includes(normSel) && normSel.length / normSent.length >= 0.6)
          ) {
            matchedAr.push(arLine);
          }
        }
        if (matchedAr.length > 0) {
          setSelPopup({
            text,
            ar: matchedAr.join(" "),
            contextual: true,
            loading: false,
            x,
            y,
          });
          return;
        }
      }
    }

    // 3. Check in-memory cache
    const cached = translateCacheRef.current.get(text);
    if (cached) {
      setSelPopup({ text, ar: cached, loading: false, x, y });
      return;
    }

    setSelPopup({ text, ar: "", loading: true, x, y });
    try {
      const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=ar&dt=t&q=${encodeURIComponent(
        text
      )}`;
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        const ar = (data?.[0] || [])
          .map((seg) => seg?.[0] || "")
          .join("")
          .trim();
        if (ar) {
          translateCacheRef.current.set(text, ar);
          setSelPopup((prev) =>
            prev && prev.text === text ? { ...prev, ar, loading: false } : prev
          );
          return;
        }
      }
      setSelPopup((prev) =>
        prev && prev.text === text
          ? { ...prev, ar: "تعذّرت الترجمة اللحظية — جرّب تاني.", loading: false }
          : prev
      );
    } catch {
      setSelPopup((prev) =>
        prev && prev.text === text
          ? { ...prev, ar: "تأكد من الاتصال بالإنترنت للترجمة.", loading: false }
          : prev
      );
    }
  };

  const renderSentenceWords = (sentId) => {
    const tokens = sentenceTokens[sentId] || [];
    return tokens.map((tok, i) => {
      if (tok.type === "sep") {
        return <React.Fragment key={`sep-${sentId}-${i}`}>{tok.text}</React.Fragment>;
      }

      const isActiveWord = tok.wordId === activeWordIdx;
      const vObj = tok.vocabObj;

      if (vObj) {
        return (
          <span
            key={`w-${tok.wordId}`}
            onClick={(e) => {
              e.stopPropagation();
              setSelectedWordInfo(vObj);
            }}
            className={`cursor-pointer rounded-md px-1 font-extrabold underline decoration-2 underline-offset-4 transition-colors duration-75 ${
              isActiveWord
                ? "bg-[#fde047] text-[#1d1e24] ring-2 ring-[#f59e0b]/45"
                : "hover:opacity-80"
            }`}
            style={
              isActiveWord
                ? { textDecorationColor: "#1d1e24" }
                : {
                    backgroundColor: `${unit.color}22`,
                    color: unit.color,
                    textDecorationColor: unit.color,
                  }
            }
            title={vObj.meaningEn}
          >
            {tok.text}
          </span>
        );
      }

      return (
        <span
          key={`w-${tok.wordId}`}
          className={
            isActiveWord
              ? "rounded-md bg-[#fde047] px-[3px] -mx-[3px] font-semibold text-[#1d1e24] transition-colors duration-75"
              : "transition-colors duration-75"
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

  // Live continuous mic for Speaking Prompts with AUTOMATIC target word detection!
  const togglePromptMic = (pIdx) => {
    if (activePromptIdx === pIdx) {
      stopMic();
      return;
    }
    stopAudio();
    stopMic();
    setMicError("");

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
          if (event.results[i].isFinal) {
            finalAcc += t + " ";
          } else {
            interim += t;
          }
        }
        const combined = (finalAcc + interim).trim();
        setPromptTranscripts((prev) => ({ ...prev, [pIdx]: combined }));

        // Detect any target vocabulary words spoken naturally!
        const found = [];
        unit.vocabulary.forEach((v) => {
          if (matchesTargetWord(combined, v.word)) {
            found.push(v.word);
            if (!creditedInSession.has(v.word)) {
              creditedInSession.add(v.word);
              onIncrementWordMark(`${unit.id}::${v.word}`);
              soundEngine.playKey(false);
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
      };

      rec.onend = () => {
        setActivePromptIdx(null);
        recRef.current = null;
      };

      rec.start();
    } catch {
      setMicError("تعذّر تشغيل الميكروفون.");
      setActivePromptIdx(null);
    }
  };

  return (
    <div
      className="min-h-screen text-[#f6f1e9] transition-colors duration-300"
      style={{ backgroundColor: theme.pageBg }}
    >
      <div className="mx-auto max-w-4xl px-5 py-7 sm:px-8 sm:py-10">
        {/* Top Navigation + Unit Header */}
        <header className="flex flex-col gap-5">
          <div className="flex items-center justify-between gap-4">
            <button
              type="button"
              onClick={() => {
                stopAudio();
                stopMic();
                onBack();
              }}
              className="inline-flex h-10 items-center gap-2 rounded-xl px-3.5 text-xs font-extrabold text-white transition hover:brightness-110 cursor-pointer"
              style={{ backgroundColor: theme.surfaceBg }}
            >
              <ArrowLeft className="h-4 w-4" />
              <span className="font-ar">كل الوحدات</span>
            </button>

            <div className="flex items-center gap-2 text-xs font-extrabold">
              <span
                className="rounded-lg px-2.5 py-1 text-white"
                style={{ backgroundColor: unit.color }}
              >
                {unit.level} · Unit {unit.number}
              </span>
              <span
                className="rounded-lg px-3 py-1 text-white/85 tabular-nums"
                style={{ backgroundColor: theme.surfaceBg }}
              >
                {totalUsesDone} / {totalUsesPossible} uses
              </span>
            </div>
          </div>

          {/* Unit Banner */}
          <div
            className="flex flex-wrap items-center justify-between gap-4 rounded-3xl px-6 py-5 text-white"
            style={{ backgroundColor: unit.color }}
          >
            <div className="text-left">
              <p className="text-xs font-extrabold uppercase tracking-widest text-white/80">
                {unit.topicEn}
              </p>
              <h1 className="mt-1 text-2xl font-extrabold sm:text-3xl">
                {unit.titleEn}
              </h1>
              <p className="font-ar mt-0.5 text-sm font-bold text-white/90" dir="rtl">
                {unit.titleAr}
              </p>
            </div>
            <img
              src={unit.illustration}
              alt={unit.titleEn}
              className="h-20 w-20 shrink-0 object-contain"
            />
          </div>

          {/* 5-Step Read to Speak Method Guide Bar */}
          <div
            className="grid grid-cols-2 gap-2 rounded-2xl border border-white/10 p-2 sm:grid-cols-5"
            style={{ backgroundColor: theme.surfaceBg }}
          >
            {STEPS.map((st) => {
              const isAct = activeStep === st.num;
              return (
                <button
                  key={st.num}
                  type="button"
                  onClick={() => handleStepClick(st.num)}
                  className="flex cursor-pointer flex-col items-center rounded-xl px-2.5 py-2 text-center transition hover:brightness-110"
                  style={
                    isAct
                      ? { backgroundColor: unit.color, color: "#ffffff" }
                      : { backgroundColor: theme.pageBg, color: "rgba(255,255,255,0.75)" }
                  }
                >
                  <span className="text-[10px] font-extrabold tracking-wider opacity-75">
                    {st.num} · {st.phase}
                  </span>
                  <span className="mt-0.5 text-xs font-extrabold">{st.label}</span>
                  <span className="font-ar mt-0.5 text-[10px] opacity-85" dir="rtl">
                    {st.ar}
                  </span>
                </button>
              );
            })}
          </div>
        </header>

        {/* STEP 01-03: AUDIO NOTE PLAYER */}
        <section
          className="mt-6 rounded-3xl border border-white/10 p-5"
          style={{ backgroundColor: theme.surfaceBg }}
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() =>
                  isPlaying ? stopAudio() : playFullAudio(false, speed)
                }
                className="flex h-12 w-12 cursor-pointer items-center justify-center rounded-2xl text-white transition hover:brightness-110"
                style={{ backgroundColor: unit.color }}
                aria-label={isPlaying ? "Pause audio" : "Play audio"}
              >
                {isPlaying ? (
                  <Pause className="h-5 w-5" />
                ) : (
                  <Play className="ml-0.5 h-5 w-5" />
                )}
              </button>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-white/60">
                    Audio Note
                  </span>
                  <span className="text-[11px] font-bold text-white/55 tabular-nums">
                    {audioLoading
                      ? "جاري تحضير الصوت..."
                      : `${formatTime(audioTime)} / ${formatTime(audioDuration)}`}
                  </span>
                  {isPlaying && (
                    <span
                      className="rounded-md px-2 py-0.5 text-[11px] font-extrabold text-white"
                      style={{ backgroundColor: unit.color }}
                    >
                      Rep {currentRep} / {repeatTarget}
                    </span>
                  )}
                </div>
                <p className="font-ar text-xs font-semibold text-white/80" dir="rtl">
                  {activeStep === "01"
                    ? "اسمع 3–5 مرات والنص مخفي عشان تلقط الإيقاع."
                    : activeStep === "02"
                    ? "قلّد المتحدث في نفس اللحظة (Shadowing)."
                    : "اضغط على أي جملة في المقال عشان تسمعها لوحدها."}
                </p>
              </div>
            </div>

            {/* Speed & Repeat Loop Controls */}
            <div className="flex flex-wrap items-center gap-2">
              <div
                className="flex items-center gap-1 rounded-xl p-1"
                style={{ backgroundColor: theme.pageBg }}
              >
                {[0.75, 1, 1.25].map((sp) => (
                  <button
                    key={sp}
                    type="button"
                    onClick={() => {
                      setSpeed(sp);
                      if (audioRef.current) audioRef.current.playbackRate = sp;
                    }}
                    className="cursor-pointer rounded-lg px-2.5 py-1 text-xs font-extrabold transition"
                    style={
                      speed === sp
                        ? { backgroundColor: unit.color, color: "#ffffff" }
                        : { color: "rgba(255,255,255,0.65)" }
                    }
                  >
                    {sp}×
                  </button>
                ))}
              </div>

              <div
                className="flex items-center gap-1 rounded-xl p-1"
                style={{ backgroundColor: theme.pageBg }}
                title="Repeat loop"
              >
                <Repeat className="ml-1.5 h-3.5 w-3.5 text-white/50" />
                {[1, 2, 3, 5].map((rep) => (
                  <button
                    key={rep}
                    type="button"
                    onClick={() => setRepeatTarget(rep)}
                    className="cursor-pointer rounded-lg px-2 py-1 text-xs font-extrabold transition"
                    style={
                      repeatTarget === rep
                        ? { backgroundColor: unit.color, color: "#ffffff" }
                        : { color: "rgba(255,255,255,0.65)" }
                    }
                  >
                    {rep}×
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => playFullAudio(true, speed)}
                title="Restart audio"
                className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl text-white/80 hover:text-white"
                style={{ backgroundColor: theme.controlBg }}
              >
                <RotateCcw className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Clickable Audio Progress Scrubber */}
          <div
            onClick={(e) => {
              const el = audioRef.current;
              if (!el || !audioDuration) return;
              const rect = e.currentTarget.getBoundingClientRect();
              const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
              el.currentTime = ratio * audioDuration;
              setAudioTime(el.currentTime);
            }}
            className="mt-4 h-2 w-full cursor-pointer overflow-hidden rounded-full"
            style={{ backgroundColor: theme.pageBg }}
          >
            <div
              className="h-full rounded-full transition-all duration-100"
              style={{
                width: `${audioDuration ? Math.min(100, (audioTime / audioDuration) * 100) : 0}%`,
                backgroundColor: unit.color,
              }}
            />
          </div>
        </section>

        {/* READING PASSAGE (Warm Cream Editorial Paper) */}
        <section className="mt-6 overflow-hidden rounded-3xl bg-[#f3ece1] text-[#1d1e24]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-black/10 px-6 py-4">
            <div className="flex items-center gap-2">
              <BookOpen className="h-4 w-4" style={{ color: unit.color }} />
              <h2 className="text-sm font-extrabold uppercase tracking-wider">
                Reading Passage
              </h2>
            </div>

            <button
              type="button"
              onClick={() => setHidePassage((v) => !v)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-extrabold text-white transition hover:brightness-110"
              style={{ backgroundColor: unit.color }}
            >
              {hidePassage ? (
                <>
                  <Eye className="h-3.5 w-3.5" />
                  <span>Show Passage</span>
                </>
              ) : (
                <>
                  <EyeOff className="h-3.5 w-3.5" />
                  <span>Hide Passage</span>
                </>
              )}
            </button>
          </div>

          {hidePassage ? (
            <div className="flex flex-col items-center justify-center gap-3 px-6 py-14 text-center">
              <Headphones className="h-10 w-10 opacity-40" />
              <p className="font-ar text-sm font-extrabold text-[#3c3833]" dir="rtl">
                النص مخفي عشان تدرّب ودنك أولاً (Step 01 · Listen)
              </p>
              <p className="text-xs font-semibold text-[#6b645c]">
                Listen 3–5 times, then click &ldquo;Show Passage&rdquo; to shadow and read aloud.
              </p>
            </div>
          ) : (
            <div
              ref={passageBoxRef}
              onMouseUp={handlePassageSelection}
              onTouchEnd={handlePassageSelection}
              className="relative space-y-4 px-6 py-6 text-left text-[17px] leading-[1.85] text-[#1d1e24] sm:px-8 sm:text-[18px]"
            >
              {/* Floating Highlight-to-Translate Popover (for ANY selected word or full sentence!) */}
              {selPopup && (
                <div
                  style={{
                    left: `${selPopup.x}px`,
                    top: `${selPopup.y}px`,
                    transform: "translate(-50%, -100%)",
                    borderColor: unit.color,
                  }}
                  className="absolute z-30 w-72 max-w-[90%] rounded-2xl border-2 bg-[#1d1e24] p-3.5 text-[#f6f1e9] shadow-xl sm:w-80"
                  onMouseUp={(e) => e.stopPropagation()}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="line-clamp-2 text-xs font-bold text-white/75" dir="ltr">
                      &ldquo;{selPopup.text}&rdquo;
                    </p>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          soundEngine.speakFallback(selPopup.text, { rate: 0.95 })
                        }
                        className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-md bg-white/10 text-white hover:bg-white/20"
                        title="Listen"
                      >
                        <Volume2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelPopup(null)}
                        className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-md bg-white/10 text-xs font-bold text-white/75 hover:text-white"
                      >
                        ✕
                      </button>
                    </div>
                  </div>

                  <div className="mt-2 border-t border-white/10 pt-2 text-right" dir="rtl">
                    {selPopup.loading ? (
                      <p className="font-ar text-xs font-bold text-white/60">
                        جاري الترجمة...
                      </p>
                    ) : (
                      <>
                        {selPopup.contextual && (
                          <span className="font-ar mb-1 inline-block rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-bold text-white/70">
                            ترجمة سياقية طبيعية
                          </span>
                        )}
                        <p
                          className="font-ar text-sm font-extrabold leading-relaxed"
                          style={{ color: theme.translationBg }}
                        >
                          {selPopup.ar}
                        </p>
                      </>
                    )}
                    {selPopup.enDef && (
                      <p className="mt-1 text-left text-[11px] font-semibold text-white/65" dir="ltr">
                        {selPopup.enDef}
                      </p>
                    )}
                  </div>
                </div>
              )}

              <p className="font-ar text-right text-xs font-bold text-[#6b645c]" dir="rtl">
                💡 ظـلّـل (Highlight) أي كلمة أو جملة كاملة بالماوس عشان تظهرلك ترجمتها فوراً
              </p>

              {unit.paragraphs.map((_, pIdx) => (
                <p key={pIdx}>
                  {sentences
                    .filter((s) => s.pIdx === pIdx)
                    .map((s) => {
                      const isActiveSent = s.id === activeSentIdx && activeWordIdx === -1;
                      return (
                        <span
                          key={s.id}
                          onClick={() => {
                            const sel = window.getSelection();
                            if (sel && !sel.isCollapsed) return;
                            setSelPopup(null);
                            playSingleSentence(s.id);
                          }}
                          className={`cursor-pointer rounded-md px-0.5 transition-colors ${
                            isActiveSent
                              ? "bg-yellow-300/60"
                              : "hover:bg-black/[0.04]"
                          }`}
                          title="Click to hear this sentence, or highlight to translate"
                        >
                          {renderSentenceWords(s.id)}{" "}
                        </span>
                      );
                    })}
                </p>
              ))}

              {/* Quick Inline Definition Popup when clicking a highlighted word */}
              {selectedWordInfo && (
                <div
                  className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 px-4 py-3 text-sm"
                  style={{
                    borderColor: unit.color,
                    backgroundColor: "#ffffff",
                  }}
                >
                  <div className="flex flex-col gap-1">
                    <div>
                      <span
                        className="font-extrabold"
                        style={{ color: unit.color }}
                      >
                        {selectedWordInfo.word}
                      </span>{" "}
                      <span className="text-xs font-bold text-[#6b645c]">
                        ({selectedWordInfo.pos})
                      </span>{" "}
                      — <span className="font-semibold">{selectedWordInfo.meaningEn}</span>
                    </div>
                    <p className="font-ar text-right text-sm font-extrabold text-[#1d1e24]" dir="rtl">
                      {selectedWordInfo.meaningAr}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedWordInfo(null)}
                    className="cursor-pointer text-xs font-extrabold text-[#6b645c] hover:text-black"
                  >
                    ✕
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Grammar Focus & Quick Tip Footer */}
          <div className="grid grid-cols-1 gap-4 border-t border-black/10 bg-[#ebe2d3] px-6 py-5 sm:grid-cols-2 sm:px-8">
            <div className="text-left">
              <span
                className="inline-block rounded-md px-2 py-0.5 text-[11px] font-extrabold uppercase text-white"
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
              <div className="flex items-center gap-1.5 text-xs font-extrabold" style={{ color: unit.color }}>
                <Lightbulb className="h-4 w-4" />
                <span>Quick Tip</span>
              </div>
              <p className="mt-1.5 text-xs font-semibold leading-relaxed text-[#4b4640]">
                {unit.quickTip}
              </p>
            </div>
          </div>
        </section>

        {/* STEP 04: ACTIVE VOCABULARY + SIGNATURE WORD TRACKING GRID (5 USES = ACTIVATED) */}
        <section
          ref={vocabSectionRef}
          className="mt-7 rounded-3xl border border-white/10 p-6"
          style={{ backgroundColor: theme.surfaceBg }}
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
            <div className="text-left">
              <h2 className="text-lg font-extrabold text-white">
                04 · Active Vocabulary &amp; Word Tracking Grid
              </h2>
              <p className="font-ar mt-0.5 text-xs font-semibold text-white/70" dir="rtl">
                استخدم كل كلمة 5 مرات في كلامك (أو بالميكروفون تحت) عشان تتحول لـ Activated ✓
              </p>
            </div>

            <div className="flex items-center gap-2">
              <span className="rounded-xl bg-emerald-500/20 px-3 py-1.5 text-xs font-extrabold text-[#4ade80] tabular-nums">
                {activatedCount} / {unit.vocabulary.length} Activated
              </span>
            </div>
          </div>

          {/* POS Filter Pills */}
          <div className="mt-4 flex flex-wrap gap-1.5">
            {posOptions.map((pos) => (
              <button
                key={pos}
                type="button"
                onClick={() => setPosFilter(pos)}
                className="cursor-pointer rounded-xl px-3 py-1 text-xs font-extrabold capitalize transition"
                style={
                  posFilter === pos
                    ? { backgroundColor: unit.color, color: "#ffffff" }
                    : { backgroundColor: theme.pageBg, color: "rgba(255,255,255,0.7)" }
                }
              >
                {pos}
              </button>
            ))}
          </div>

          {/* Vocabulary + 5-Use Tracking Rows */}
          <div className="mt-4 flex flex-col gap-3">
            {filteredVocab.map((v) => {
              const key = `${unit.id}::${v.word}`;
              const marks = wordMarks[key] || 0;
              const isActivated = marks >= 5;
              const showAr = revealedAr.has(v.word);

              return (
                <div
                  key={v.word}
                  className="flex flex-col justify-between gap-3 rounded-2xl border border-white/10 p-4 sm:flex-row sm:items-center"
                  style={{
                    backgroundColor: theme.pageBg,
                    borderColor: isActivated
                      ? "rgba(74, 222, 128, 0.45)"
                      : "rgba(255,255,255,0.08)",
                  }}
                >
                  <div className="min-w-0 flex-1 text-left">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => soundEngine.speakFallback(v.word, { rate: 0.95 })}
                        className="inline-flex cursor-pointer items-center gap-1.5 text-base font-extrabold text-white hover:underline"
                      >
                        <span>{v.word}</span>
                        <Volume2 className="h-3.5 w-3.5 opacity-60" />
                      </button>
                      <span className="rounded-md bg-white/10 px-2 py-0.5 text-[10px] font-bold text-white/75">
                        {v.pos}
                      </span>
                      {isActivated && (
                        <span className="rounded-md bg-emerald-500/20 px-2 py-0.5 text-[10px] font-extrabold text-[#4ade80]">
                          Activated ✓
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setRevealedAr((prev) => {
                            const next = new Set(prev);
                            if (next.has(v.word)) next.delete(v.word);
                            else next.add(v.word);
                            return next;
                          })
                        }
                        className="font-ar cursor-pointer rounded-md bg-white/5 px-2 py-0.5 text-[10px] font-bold text-white/60 hover:text-white"
                        title="Optional Arabic hint"
                      >
                        {showAr ? v.meaningAr : "ع"}
                      </button>
                    </div>
                    <p className="mt-1 text-xs font-semibold text-white/80">
                      {v.meaningEn}
                    </p>
                    <p className="mt-0.5 text-xs italic text-white/55">
                      &ldquo;{v.example}&rdquo;
                    </p>
                  </div>

                  {/* 5 Clickable Checkboxes (Signature Word Tracking Grid) */}
                  <div className="flex shrink-0 items-center gap-2">
                    <div className="flex items-center gap-1.5">
                      {[1, 2, 3, 4, 5].map((n) => {
                        const checked = marks >= n;
                        return (
                          <button
                            key={n}
                            type="button"
                            onClick={() => onToggleWordMark(key, n)}
                            aria-label={`Mark use ${n} of 5 for ${v.word}`}
                            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border-2 transition hover:scale-105"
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
                                    borderColor: "rgba(255,255,255,0.22)",
                                  }
                            }
                          >
                            {checked && <Check className="h-3.5 w-3.5 stroke-[3]" />}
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
        </section>

        {/* STEP 05: 4 SPEAKING PROMPTS WITH AUTO-WORD-DETECTION SMART MIC */}
        <section
          ref={speakSectionRef}
          className="mt-7 rounded-3xl border border-white/10 p-6"
          style={{ backgroundColor: theme.surfaceBg }}
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
            <div className="text-left">
              <h2 className="text-lg font-extrabold text-white">
                05 · Speaking Prompts
              </h2>
              <p className="font-ar mt-0.5 text-xs font-semibold text-white/70" dir="rtl">
                جاوب بصوتك عن تجربتك الحقيقية — أي كلمة مستهدفة تنطقها هتتعلم أوتوماتيك في الجدول فوق!
              </p>
            </div>
            <span
              className="font-ar inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-extrabold text-white"
              style={{ backgroundColor: unit.color }}
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>تفعيل تلقائي بالكلام</span>
            </span>
          </div>

          {micError && (
            <p className="font-ar mt-3 text-right text-xs font-bold text-[#f87171]" dir="rtl">
              {micError}
            </p>
          )}

          <div className="mt-5 flex flex-col gap-4">
            {unit.speakingPrompts.map((prompt, pIdx) => {
              const isRec = activePromptIdx === pIdx;
              const transcript = promptTranscripts[pIdx] || "";
              const matched = promptMatchedWords[pIdx] || [];

              return (
                <motion.div
                  key={pIdx}
                  className="rounded-2xl border border-white/10 p-5 text-left"
                  style={{
                    backgroundColor: theme.pageBg,
                    borderColor: isRec ? "#ef4444" : "rgba(255,255,255,0.08)",
                  }}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <span
                        className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-extrabold text-white"
                        style={{ backgroundColor: unit.color }}
                      >
                        {pIdx + 1}
                      </span>
                      <p className="text-base font-extrabold leading-snug text-white">
                        {prompt}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => soundEngine.speakFallback(prompt, { rate: 0.96 })}
                        className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl text-white/80 hover:text-white"
                        style={{ backgroundColor: theme.controlBg }}
                        title="Hear prompt"
                      >
                        <Volume2 className="h-4 w-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => togglePromptMic(pIdx)}
                        className={`inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl px-4 text-xs font-extrabold text-white transition hover:brightness-110 ${
                          isRec ? "animate-pulse ring-2 ring-red-400" : ""
                        }`}
                        style={{
                          backgroundColor: isRec ? "#dc2626" : unit.color,
                        }}
                      >
                        {isRec ? (
                          <>
                            <MicOff className="h-4 w-4" />
                            <span className="font-ar">إيقاف</span>
                          </>
                        ) : (
                          <>
                            <Mic className="h-4 w-4" />
                            <span className="font-ar">جاوب بصوتك</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {transcript && (
                    <div className="mt-4 rounded-xl bg-black/25 p-3.5">
                      <p className="text-sm font-semibold leading-relaxed text-white/90">
                        &ldquo;{transcript}&rdquo;
                      </p>
                      {matched.length > 0 && (
                        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                          <span className="font-ar text-[11px] font-extrabold text-[#4ade80]">
                            كلمات اتفعّلت تلقائياً (+1):
                          </span>
                          {matched.map((w) => (
                            <span
                              key={w}
                              className="rounded-md bg-emerald-500/20 px-2 py-0.5 text-xs font-extrabold text-[#4ade80]"
                            >
                              {w} ✓
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </motion.div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
