// Fast, accent-friendly Speech Recognition & fuzzy word matcher
// Solves Chrome Web Speech API slowness (3-6s silence delay) & hanging bugs:
// 1. Instant early-pass on live interim results (0ms wait once matched!)
// 2. Checks top 3 recognition alternatives (handles accents & short words)
// 3. Soft Levenshtein word similarity (tolerates minor phonetic drift)
// 4. Automatic 1.8s silence finish + 7s hard watchdog so it NEVER hangs.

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
  doesnt: "do not",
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
  ya: "you",
};

export function normalizeWords(text) {
  return (text || "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .flatMap((w) => (CONTRACTIONS[w] ? CONTRACTIONS[w].split(" ") : [w]));
}

function levenshtein(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const dp = Array.from({ length: a.length + 1 }, (_, i) => i);
  for (let j = 1; j <= b.length; j++) {
    let prev = dp[0];
    dp[0] = j;
    for (let i = 1; i <= a.length; i++) {
      const temp = dp[i];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i] = Math.min(dp[i] + 1, dp[i - 1] + 1, prev + cost);
      prev = temp;
    }
  }
  return dp[a.length];
}

function wordMatchesAny(targetWord, spokenWords) {
  for (const sw of spokenWords) {
    if (sw === targetWord) return true;
    if (targetWord.length >= 3 && sw.length >= 3) {
      const maxDist = targetWord.length <= 4 ? 1 : Math.floor(targetWord.length * 0.3);
      if (levenshtein(targetWord, sw) <= maxDist) return true;
    }
  }
  return false;
}

export function evaluateSpeech(targetText, spokenText) {
  const targetTokens = (targetText || "").trim().split(/\s+/).filter(Boolean);
  const spokenNorm = normalizeWords(spokenText);

  let matchedCount = 0;
  const words = targetTokens.map((raw) => {
    const parts = normalizeWords(raw);
    const matched =
      parts.length === 0 || parts.every((p) => wordMatchesAny(p, spokenNorm));
    if (matched) matchedCount++;
    return { text: raw, matched };
  });

  const score =
    targetTokens.length > 0
      ? Math.round((matchedCount / targetTokens.length) * 100)
      : 0;
  return { score, passed: score >= 75, words };
}

export function evaluateBestAlternative(targetText, alternatives) {
  let best = null;
  for (const alt of alternatives) {
    if (!alt || !alt.trim()) continue;
    const res = evaluateSpeech(targetText, alt);
    if (!best || res.score > best.score) {
      best = { ...res, transcript: alt.trim() };
    }
    if (best.score === 100) break;
  }
  return best;
}

/**
 * Starts a resilient, instant-response SpeechRecognition session.
 * Returns a stop() function for cleanup.
 */
export function startSmartRecognition({
  targetText,
  onListeningStart,
  onInterim,
  onFinalResult,
  onError,
  onEnd,
}) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) {
    onError?.("المتصفح مش بيدعم الميكروفون الصوتي — جرّب Chrome أو Edge.");
    return () => {};
  }

  let settled = false;
  let silenceTimer = null;
  let watchdogTimer = null;
  let latestAlternatives = [];
  let rec = null;

  const clearTimers = () => {
    if (silenceTimer) {
      clearTimeout(silenceTimer);
      silenceTimer = null;
    }
    if (watchdogTimer) {
      clearTimeout(watchdogTimer);
      watchdogTimer = null;
    }
  };

  const finishWithBest = () => {
    if (settled) return;
    settled = true;
    clearTimers();
    try {
      rec?.stop();
    } catch {}
    const best = evaluateBestAlternative(targetText, latestAlternatives);
    if (best) {
      onFinalResult?.(best);
    } else {
      onError?.("ما سمعتش صوت واضح — قرّب من الميكروفون وجرّب تاني.");
    }
    onEnd?.();
  };

  const abort = () => {
    settled = true;
    clearTimers();
    try {
      rec?.abort();
    } catch {}
    onEnd?.();
  };

  try {
    rec = new SR();
    rec.lang = "en-US";
    rec.interimResults = true;
    rec.maxAlternatives = 3;
    rec.continuous = false;

    rec.onstart = () => {
      onListeningStart?.();
      // 7s hard watchdog so Chrome NEVER hangs in listening state
      watchdogTimer = setTimeout(() => {
        if (!settled) finishWithBest();
      }, 7000);
    };

    rec.onresult = (event) => {
      if (settled) return;
      const alts = new Set();
      let primary = "";

      for (let i = 0; i < event.results.length; i++) {
        const res = event.results[i];
        primary += res[0].transcript + " ";
        for (let a = 0; a < res.length; a++) {
          if (res[a]?.transcript) alts.add(res[a].transcript.trim());
        }
      }
      primary = primary.trim();
      if (primary) alts.add(primary);
      latestAlternatives = Array.from(alts);

      onInterim?.(primary);

      // Instant early-pass! As soon as the user pronounces it right, succeed immediately (0ms wait!)
      const best = evaluateBestAlternative(targetText, latestAlternatives);
      if (best && best.passed) {
        settled = true;
        clearTimers();
        try {
          rec.stop();
        } catch {}
        onFinalResult?.(best);
        onEnd?.();
        return;
      }

      // Otherwise, auto-finalize 1.8s after user pauses speaking (don't wait 5s for Chrome!)
      if (silenceTimer) clearTimeout(silenceTimer);
      silenceTimer = setTimeout(() => {
        if (!settled) finishWithBest();
      }, 1800);
    };

    rec.onerror = (event) => {
      if (settled) return;
      settled = true;
      clearTimers();
      if (event.error === "aborted") {
        onEnd?.();
        return;
      }
      const msg =
        event.error === "not-allowed"
          ? "اسمح للمتصفح باستخدام الميكروفون من أيقونة القفل في شريط العنوان."
          : event.error === "no-speech"
          ? "ما سمعتش صوت — اضغط على الميكروفون واتكلم على طول."
          : event.error === "network"
          ? "محتاج اتصال إنترنت شغال عشان خدمة التعرف على الصوت في المتصفح."
          : "حصلت مشكلة في الميكروفون — جرّب تاني.";
      onError?.(msg);
      onEnd?.();
    };

    rec.onend = () => {
      if (!settled) {
        finishWithBest();
      } else {
        clearTimers();
        onEnd?.();
      }
    };

    // Tiny 80ms delay after stopping audio playback so macOS CoreAudio doesn't clip the first syllable
    setTimeout(() => {
      if (!settled) {
        try {
          rec.start();
        } catch {
          settled = true;
          clearTimers();
          onError?.("تعذّر تشغيل الميكروفون — جرّب تاني.");
          onEnd?.();
        }
      }
    }, 80);
  } catch {
    onError?.("تعذّر تشغيل الميكروفون — جرّب تاني.");
    onEnd?.();
  }

  return abort;
}
