import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, Gauge } from "lucide-react";
import { soundEngine } from "../utils/soundEngine";

const SPEED_STOPS = [
  { value: 0.5, label: "Very Slow", labelAr: "بطيء جداً" },
  { value: 0.75, label: "Slow · Clear", labelAr: "بطيء وواضح" },
  { value: 1, label: "Normal", labelAr: "طبيعي" },
  { value: 1.25, label: "Brisk", labelAr: "أسرع شوية" },
  { value: 1.5, label: "Fast", labelAr: "سريع متقدم" },
];

export function SpeedDialPopover({ speed, onChangeSpeed, accentColor = "#2563eb" }) {
  const [open, setOpen] = useState(false);
  const [dragging, setDragging] = useState(false);
  const wrapRef = useRef(null);
  const trackRef = useRef(null);

  const currentIdx = Math.max(
    0,
    SPEED_STOPS.findIndex((s) => Math.abs(s.value - speed) < 0.01)
  );
  const activeStop = SPEED_STOPS[currentIdx] || SPEED_STOPS[2];
  const pct = (currentIdx / (SPEED_STOPS.length - 1)) * 100;

  const toggleOpen = () => {
    setOpen((prev) => {
      const next = !prev;
      soundEngine.playDialToggle(next);
      return next;
    });
  };

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setOpen(false);
        soundEngine.playDialToggle(false);
      }
    };
    const onKey = (e) => {
      if (e.key === "Escape") {
        setOpen(false);
        soundEngine.playDialToggle(false);
      }
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const selectIndex = (idx) => {
    const clamped = Math.max(0, Math.min(SPEED_STOPS.length - 1, idx));
    const stop = SPEED_STOPS[clamped];
    if (Math.abs(stop.value - speed) > 0.001) {
      soundEngine.playDetent(clamped);
      onChangeSpeed(stop.value);
    }
  };

  const idxFromClientX = (clientX) => {
    const el = trackRef.current;
    if (!el) return currentIdx;
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    return Math.round(ratio * (SPEED_STOPS.length - 1));
  };

  const handleTrackPointerDown = (e) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setDragging(true);
    selectIndex(idxFromClientX(e.clientX));
  };

  const handleTrackPointerMove = (e) => {
    if (!dragging) return;
    selectIndex(idxFromClientX(e.clientX));
  };

  const handleTrackPointerUp = () => {
    setDragging(false);
  };

  return (
    <div ref={wrapRef} className="relative inline-flex items-center">
      {/* Compact Trigger Pill (speed hidden until opened) */}
      <button
        type="button"
        onClick={toggleOpen}
        aria-expanded={open}
        aria-label="Adjust playback speed"
        className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-3.5 text-xs font-extrabold text-white/90 transition hover:bg-white/[0.11]"
      >
        <Gauge className="h-3.5 w-3.5 opacity-80" />
        <span className="tabular-nums">{activeStop.value}×</span>
        <ChevronDown
          className={`h-3.5 w-3.5 opacity-70 transition-transform duration-200 ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {/* Floating ChatGPT-Style Effort/Speed Slider Card */}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 8, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.95 }}
            transition={{ type: "spring", stiffness: 460, damping: 32 }}
            className="absolute right-0 bottom-full z-40 mb-2.5 w-56 rounded-2xl border border-white/15 bg-[#23252d]/95 p-3 text-center backdrop-blur-xl"
            style={{ boxShadow: "0 14px 36px rgba(0,0,0,0.45)" }}
          >
            {/* Minimal single-line speed readout */}
            <div className="flex items-baseline justify-center gap-1.5">
              <span
                className="text-base font-extrabold tracking-tight tabular-nums"
                style={{ color: accentColor }}
              >
                {activeStop.value}×
              </span>
              <span className="font-ar text-[11px] font-bold text-white/60" dir="rtl">
                {activeStop.labelAr}
              </span>
            </div>

            {/* Slim tactile detented track slider */}
            <div className="mt-2.5">
              <div
                ref={trackRef}
                onPointerDown={handleTrackPointerDown}
                onPointerMove={handleTrackPointerMove}
                onPointerUp={handleTrackPointerUp}
                onPointerCancel={handleTrackPointerUp}
                className="relative flex h-7 cursor-pointer touch-none select-none items-center rounded-full bg-white/[0.12]"
              >
                {/* Filled Active Track */}
                <motion.div
                  className="pointer-events-none absolute top-0 bottom-0 left-0 rounded-full"
                  animate={{
                    width:
                      currentIdx === 0
                        ? "28px"
                        : currentIdx === SPEED_STOPS.length - 1
                        ? "100%"
                        : `calc(${pct}% + 14px - ${pct * 0.28}px)`,
                  }}
                  transition={{ type: "spring", stiffness: 520, damping: 38 }}
                  style={{
                    backgroundColor: accentColor,
                    maxWidth: "100%",
                  }}
                />

                {/* Subtle Snap Dots */}
                <div className="pointer-events-none relative z-10 flex w-full items-center justify-between px-3">
                  {SPEED_STOPS.map((stop, idx) => (
                    <span
                      key={stop.value}
                      className={`h-1 w-1 rounded-full transition-opacity ${
                        idx === currentIdx ? "opacity-0" : "bg-white/45"
                      }`}
                    />
                  ))}
                </div>

                {/* Sleek Circular White Thumb */}
                <motion.div
                  animate={{
                    left: `calc(${pct}% - ${pct * 0.28}px)`,
                    scale: dragging ? 1.1 : 1,
                  }}
                  transition={{ type: "spring", stiffness: 540, damping: 34 }}
                  className="pointer-events-none absolute top-1/2 z-20 h-7 w-7 -translate-y-1/2 rounded-full bg-white"
                  style={{ boxShadow: "0 2px 10px rgba(0,0,0,0.35)" }}
                />
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
