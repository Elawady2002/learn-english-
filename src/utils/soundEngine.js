// Reliable Real MP3 Audio Player (HTMLAudioElement) + Neural /api/tts Word/Sentence Player + Crisp Web Audio API SFX

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.audioEl = null;
    this.ttsEl = null;
    this.currentUrl = null;
    this.stopTimer = null;
    this.rafId = null;
    this.sfxEnabled = true;
    this.keyStreak = 0;
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    if (!this.audioEl) {
      this.audioEl = new Audio();
      this.audioEl.preload = "auto";
    }
  }

  preloadAudio(url) {
    if (!url) return;
    if (!this.audioEl) {
      this.audioEl = new Audio();
      this.audioEl.preload = "auto";
    }
    if (this.currentUrl !== url) {
      this.currentUrl = url;
      this.audioEl.src = url;
      this.audioEl.load();
    }
  }

  stopVoice() {
    if (this.stopTimer) {
      clearTimeout(this.stopTimer);
      this.stopTimer = null;
    }
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.audioEl) {
      try {
        this.audioEl.pause();
      } catch {}
    }
    if (this.ttsEl) {
      try {
        this.ttsEl.pause();
      } catch {}
      this.ttsEl = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  }

  // Real studio neural audio for any word, phrase, sentence, or speaking question
  async speakText(text, { rate = 1, onStart, onEnd } = {}) {
    const clean = (text || "").replace(/\s+/g, " ").trim();
    if (!clean) {
      if (onEnd) onEnd();
      return;
    }
    this.unlock();
    this.stopVoice();

    const browserFallback = () => {
      if (typeof window === "undefined" || !("speechSynthesis" in window)) {
        if (onEnd) onEnd();
        return;
      }
      try {
        const utt = new SpeechSynthesisUtterance(clean);
        utt.lang = "en-US";
        utt.rate = Math.max(0.5, Math.min(1.6, rate * 0.94));
        const voices = window.speechSynthesis.getVoices();
        const nice = voices.find((v) =>
          /Samantha|Aaron|Daniel|Google US English|Microsoft.*Natural/i.test(v.name)
        );
        if (nice) utt.voice = nice;
        if (onStart) onStart();
        utt.onend = () => onEnd && onEnd();
        utt.onerror = () => onEnd && onEnd();
        window.speechSynthesis.speak(utt);
      } catch {
        if (onEnd) onEnd();
      }
    };

    try {
      const url = `/api/tts?text=${encodeURIComponent(clean.slice(0, 500))}`;
      const el = new Audio(url);
      el.playbackRate = Math.max(0.5, Math.min(2, rate));
      this.ttsEl = el;

      el.onplay = () => {
        if (this.ttsEl === el && onStart) onStart();
      };
      el.onended = () => {
        if (this.ttsEl === el) this.ttsEl = null;
        if (onEnd) onEnd();
      };
      el.onerror = () => {
        if (this.ttsEl === el) {
          this.ttsEl = null;
          browserFallback();
        }
      };

      await el.play();
    } catch {
      browserFallback();
    }
  }

  // Backward-compatible alias used across components
  speakFallback(text, options = {}) {
    return this.speakText(text, options);
  }

  async playSegment(
    audioUrl,
    start,
    end,
    { rate = 1, fallbackText = "", onStart, onEnd } = {}
  ) {
    this.unlock();
    this.stopVoice();

    if (audioUrl && typeof start === "number" && typeof end === "number" && end > start) {
      const el = this.audioEl;
      if (this.currentUrl !== audioUrl) {
        this.currentUrl = audioUrl;
        el.src = audioUrl;
      }

      const startPlayback = async () => {
        try {
          el.playbackRate = rate;
          el.currentTime = Math.max(0, start);
          await el.play();
          if (onStart) onStart();

          const checkEnd = () => {
            if (!this.audioEl || this.audioEl.paused) {
              if (onEnd) onEnd();
              return;
            }
            if (this.audioEl.currentTime >= end) {
              this.audioEl.pause();
              if (onEnd) onEnd();
              return;
            }
            this.rafId = requestAnimationFrame(checkEnd);
          };
          this.rafId = requestAnimationFrame(checkEnd);

          const maxMs = Math.max(300, ((end - start) / rate) * 1000 + 250);
          this.stopTimer = setTimeout(() => {
            if (this.audioEl && !this.audioEl.paused) {
              this.audioEl.pause();
            }
            if (onEnd) onEnd();
          }, maxMs);
        } catch {
          if (onEnd) onEnd();
        }
      };

      if (el.readyState >= 1) {
        await startPlayback();
      } else {
        const onMeta = () => {
          el.removeEventListener("loadedmetadata", onMeta);
          startPlayback();
        };
        el.addEventListener("loadedmetadata", onMeta);
        el.load();
      }
      return;
    }

    if (fallbackText) {
      await this.speakText(fallbackText, { rate, onStart, onEnd });
    }
  }

  async _withCtx(fn) {
    if (!this.sfxEnabled) return;
    this.unlock();
    if (!this.ctx) return;
    if (this.ctx.state === "suspended") {
      try {
        await this.ctx.resume();
      } catch {
        return;
      }
    }
    fn(this.ctx);
  }

  // Tactile mechanical ratchet/detent click for speed dial slider
  playDetent(stepIndex = 2) {
    this._withCtx((ctx) => {
      const now = ctx.currentTime;
      const baseFreq = 320 + stepIndex * 75;

      // Crisp short tick transient
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(baseFreq * 1.4, now);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.65, now + 0.028);

      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.036);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.04);

      // Subtle low body resonance
      const body = ctx.createOscillator();
      const bodyGain = ctx.createGain();
      body.type = "sine";
      body.frequency.setValueAtTime(140 + stepIndex * 20, now);
      bodyGain.gain.setValueAtTime(0.08, now);
      bodyGain.gain.exponentialRampToValueAtTime(0.001, now + 0.022);
      body.connect(bodyGain);
      bodyGain.connect(ctx.destination);
      body.start(now);
      body.stop(now + 0.025);
    });
  }

  // Soft mechanical pop when opening/closing the speed dial drawer
  playDialToggle(opening = true) {
    this._withCtx((ctx) => {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(opening ? 340 : 480, now);
      osc.frequency.exponentialRampToValueAtTime(opening ? 540 : 280, now + 0.055);
      gain.gain.setValueAtTime(0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.07);
    });
  }

  // Crisp rising confirmation tick for checkboxes & rep counters
  playCheck(level = 1) {
    this._withCtx((ctx) => {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      const freq = 460 + Math.min(5, Math.max(0, level)) * 58;
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.15, now + 0.055);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.09);
    });
  }

  // Crisp, audible mechanical keystroke pop
  playKey(isSpace = false) {
    this._withCtx((ctx) => {
      this.keyStreak = (this.keyStreak + 1) % 8;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = isSpace ? "sine" : "triangle";
      const freq = isSpace ? 300 : 520 + this.keyStreak * 28;
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.18, now + 0.045);

      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.075);
    });
  }

  // Clear soft error thud
  playError() {
    this._withCtx((ctx) => {
      this.keyStreak = 0;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(175, now);
      osc.frequency.exponentialRampToValueAtTime(105, now + 0.12);

      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.14);
    });
  }

  // Warm celebratory chord on sentence completion
  playSuccess() {
    this._withCtx((ctx) => {
      this.keyStreak = 0;
      const now = ctx.currentTime;
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "triangle";
        const t = now + i * 0.055;
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.16, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.32);
      });
    });
  }
}

export const soundEngine = new SoundEngine();
