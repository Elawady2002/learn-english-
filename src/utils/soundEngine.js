// Reliable Real MP3 Audio Sprite Player (HTMLAudioElement) + Crisp Web Audio API SFX

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.audioEl = null;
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
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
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

          // Safety timer fallback in case tab is backgrounded
          const maxMs = Math.max(300, ((end - start) / rate) * 1000 + 250);
          this.stopTimer = setTimeout(() => {
            if (this.audioEl && !this.audioEl.paused) {
              this.audioEl.pause();
            }
            if (onEnd) onEnd();
          }, maxMs);
        } catch (err) {
          // Autoplay blocked before first user gesture — silently ignore until user clicks/types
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

    // Clean Web Speech fallback for lessons without MP3 yet
    if (fallbackText && "speechSynthesis" in window) {
      try {
        const utt = new SpeechSynthesisUtterance(fallbackText);
        utt.lang = "en-US";
        utt.rate = rate * 0.94;
        const voices = window.speechSynthesis.getVoices();
        const nice = voices.find((v) =>
          /Samantha|Aaron|Daniel|Google US English/.test(v.name)
        );
        if (nice) utt.voice = nice;
        if (onStart) onStart();
        utt.onend = () => onEnd && onEnd();
        utt.onerror = () => onEnd && onEnd();
        window.speechSynthesis.speak(utt);
      } catch {
        if (onEnd) onEnd();
      }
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
