import React from "react";

// Semantic transparent kawaii filled-outline illustrations for individual sentences.
// Zero background — floats directly on top of any lesson's dynamic theme!

function pickSceneKey(en = "", sectionEn = "") {
  const s = `${en} ${sectionEn}`.toLowerCase();
  if (/morning|sunrise|wake/.test(s)) return "morning";
  if (/afternoon|noon|sun|hot|warm/.test(s)) return "afternoon";
  if (/evening|night|sleep|bed|nap|dream|snore|snooze/.test(s)) return "night";
  if (/surprise|fancy|never thought|believe|guess what|scoop/.test(s)) return "surprise";
  if (/call|phone|text|ring|signal|message|touch/.test(s)) return "phone";
  if (/road|leave|blow|head|go|run|late|bye|goodbye|see you|see ya|tomorrow|later/.test(s)) return "goodbye";
  if (/time|clock|date|day|monday|september|january|o'clock|minute/.test(s)) return "time";
  if (/busy|swamped|breathe|work|business|office|meeting|deadline/.test(s)) return "busy";
  if (/sorry|apolog|fault|forgive|mistake|excuse/.test(s)) return "apology";
  if (/thank|grateful|pleasure|welcome|kind|million/.test(s)) return "thanks";
  if (/rain|cold|chilly|freez|shiver|weather|wind/.test(s)) return "weather";
  if (/family|mother|father|brother|sister|child|kid|son|home|house/.test(s)) return "family";
  if (/friend|meet|introduce|name|common|face to face|nice to meet/.test(s)) return "handshake";
  if (/coffee|lunch|dinner|eat|food|pizza|bread|cook|restaurant|hungry|starving/.test(s)) return "food";
  if (/sick|doctor|pain|headache|fever|medicine|pharmacy|hospital|hurt|under the weather|lousy|crummy|not good|not well/.test(s)) return "health";
  if (/money|bank|atm|cash|price|buy|shop|budget|pay|card|discount/.test(s)) return "money";
  if (/travel|flight|airport|passport|taxi|bus|train|car|gas|hotel|directions/.test(s)) return "travel";
  if (/great|fine|happy|clam|good|cool|dandy|love|excited|moon|wonderful/.test(s)) return "happy";
  if (/where|what|how|who|why|\?/.test(s)) return "question";
  return "wave";
}

const SCENES = {
  wave: (
    <>
      <path d="M44 82 C34 82 28 73 28 60 V36 C28 31 35 31 35 36 V52 V24 C35 19 43 19 43 24 V50 V20 C43 15 51 15 51 20 V50 V26 C51 21 59 21 59 26 V56 L66 48 C70 44 76 49 72 54 L59 74 C55 80 50 82 44 82 Z" fill="#FDE68A" stroke="#1D1E24" strokeWidth="4.2" strokeLinejoin="round" />
      <path d="M18 32 Q12 42 18 52 M80 26 Q87 36 80 46" stroke="#38BDF8" strokeWidth="4.5" strokeLinecap="round" />
      <circle cx="80" cy="18" r="5" fill="#FACC15" stroke="#1D1E24" strokeWidth="3" />
    </>
  ),
  morning: (
    <>
      <path d="M16 74 H84" stroke="#1D1E24" strokeWidth="4.5" strokeLinecap="round" />
      <path d="M26 74 A24 24 0 0 1 74 74 Z" fill="#FACC15" stroke="#1D1E24" strokeWidth="4.5" strokeLinejoin="round" />
      <path d="M50 22 V32 M26 36 L33 43 M74 36 L67 43 M16 56 H24 M76 56 H84" stroke="#FDE047" strokeWidth="4.5" strokeLinecap="round" />
      <circle cx="43" cy="60" r="2.6" fill="#1D1E24" />
      <circle cx="57" cy="60" r="2.6" fill="#1D1E24" />
      <path d="M46 66 Q50 70 54 66" stroke="#1D1E24" strokeWidth="3.2" strokeLinecap="round" />
    </>
  ),
  afternoon: (
    <>
      <circle cx="50" cy="50" r="22" fill="#FACC15" stroke="#1D1E24" strokeWidth="4.5" />
      <path d="M50 14 V22 M50 78 V86 M14 50 H22 M78 50 H86 M25 25 L31 31 M69 69 L75 75 M75 25 L69 31 M25 75 L31 69" stroke="#FDE047" strokeWidth="4.5" strokeLinecap="round" />
      <circle cx="43" cy="48" r="2.8" fill="#1D1E24" />
      <circle cx="57" cy="48" r="2.8" fill="#1D1E24" />
      <path d="M45 56 Q50 61 55 56" stroke="#1D1E24" strokeWidth="3.4" strokeLinecap="round" />
    </>
  ),
  night: (
    <>
      <path d="M64 22 C44 22 30 37 30 55 C30 73 45 86 64 84 C52 78 48 64 52 50 C55 39 62 31 72 28 C69 24 67 22 64 22 Z" fill="#FDE047" stroke="#1D1E24" strokeWidth="4.5" strokeLinejoin="round" />
      <path d="M74 26 L77 33 L84 35 L77 37 L74 44 L71 37 L64 35 L71 33 Z" fill="#FFFFFF" stroke="#1D1E24" strokeWidth="2.8" strokeLinejoin="round" />
      <circle cx="24" cy="28" r="4" fill="#A78BFA" stroke="#1D1E24" strokeWidth="2.8" />
    </>
  ),
  surprise: (
    <>
      <path d="M50 14 L57 34 L78 36 L62 49 L67 70 L50 58 L33 70 L38 49 L22 36 L43 34 Z" fill="#FACC15" stroke="#1D1E24" strokeWidth="4.5" strokeLinejoin="round" />
      <circle cx="80" cy="20" r="5" fill="#FB7185" stroke="#1D1E24" strokeWidth="3" />
      <circle cx="20" cy="76" r="5" fill="#38BDF8" stroke="#1D1E24" strokeWidth="3" />
      <line x1="50" y1="74" x2="50" y2="86" stroke="#FDE047" strokeWidth="4.5" strokeLinecap="round" />
    </>
  ),
  phone: (
    <>
      <rect x="30" y="14" width="40" height="72" rx="10" fill="#E0F2FE" stroke="#1D1E24" strokeWidth="4.5" />
      <line x1="43" y1="23" x2="57" y2="23" stroke="#1D1E24" strokeWidth="3.5" strokeLinecap="round" />
      <circle cx="50" cy="76" r="3.5" fill="#1D1E24" />
      <circle cx="43" cy="48" r="2.8" fill="#1D1E24" />
      <circle cx="57" cy="48" r="2.8" fill="#1D1E24" />
      <path d="M45 56 Q50 61 55 56" stroke="#1D1E24" strokeWidth="3.2" strokeLinecap="round" />
      <path d="M78 28 Q86 36 78 44" stroke="#FACC15" strokeWidth="4.2" strokeLinecap="round" />
    </>
  ),
  goodbye: (
    <>
      <circle cx="50" cy="52" r="30" fill="#38BDF8" stroke="#1D1E24" strokeWidth="4.5" />
      <path d="M36 52 H62 M54 42 L64 52 L54 62" stroke="#FFFFFF" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="82" cy="24" r="5.5" fill="#FDE047" stroke="#1D1E24" strokeWidth="3" />
    </>
  ),
  time: (
    <>
      <circle cx="50" cy="52" r="30" fill="#FFFFFF" stroke="#1D1E24" strokeWidth="4.5" />
      <circle cx="50" cy="52" r="4" fill="#1D1E24" />
      <line x1="50" y1="52" x2="50" y2="34" stroke="#1D1E24" strokeWidth="4.5" strokeLinecap="round" />
      <line x1="50" y1="52" x2="64" y2="52" stroke="#EF4444" strokeWidth="4.5" strokeLinecap="round" />
      <circle cx="28" cy="24" r="7" fill="#FACC15" stroke="#1D1E24" strokeWidth="3.8" />
      <circle cx="72" cy="24" r="7" fill="#FACC15" stroke="#1D1E24" strokeWidth="3.8" />
    </>
  ),
  busy: (
    <>
      <rect x="20" y="34" width="60" height="46" rx="10" fill="#FB923C" stroke="#1D1E24" strokeWidth="4.5" />
      <path d="M38 34 V24 C38 20 41 18 44 18 H56 C59 18 62 20 62 24 V34" stroke="#1D1E24" strokeWidth="4.5" />
      <rect x="44" y="52" width="12" height="10" rx="3" fill="#FDE047" stroke="#1D1E24" strokeWidth="3.5" />
    </>
  ),
  apology: (
    <>
      <path d="M50 82 C50 82 20 64 20 42 C20 30 29 22 39 22 C44 22 48 25 50 30 C52 25 56 22 61 22 C71 22 80 30 80 42 C80 64 50 82 50 82 Z" fill="#FBCFE8" stroke="#1D1E24" strokeWidth="4.5" strokeLinejoin="round" />
      <rect x="34" y="44" width="32" height="12" rx="6" transform="rotate(-18 50 50)" fill="#FEF3C7" stroke="#1D1E24" strokeWidth="3.5" />
    </>
  ),
  thanks: (
    <>
      <path d="M50 82 C50 82 18 62 18 40 C18 28 27 20 38 20 C44 20 48 23 50 28 C52 23 56 20 62 20 C73 20 82 28 82 40 C82 62 50 82 50 82 Z" fill="#FDE047" stroke="#1D1E24" strokeWidth="4.5" strokeLinejoin="round" />
      <circle cx="41" cy="46" r="3" fill="#1D1E24" />
      <circle cx="59" cy="46" r="3" fill="#1D1E24" />
      <path d="M44 54 Q50 60 56 54" stroke="#1D1E24" strokeWidth="3.5" strokeLinecap="round" />
    </>
  ),
  weather: (
    <>
      <path d="M24 66 H74 C82 66 88 60 88 52 C88 45 82 39 74 39 C72 29 63 22 52 22 C41 22 32 30 31 40 C22 40 16 46 16 54 C16 61 19 66 24 66 Z" fill="#FFFFFF" stroke="#1D1E24" strokeWidth="4.5" strokeLinejoin="round" />
      <path d="M36 74 L32 84 M52 74 L48 84 M68 74 L64 84" stroke="#38BDF8" strokeWidth="4.5" strokeLinecap="round" />
    </>
  ),
  family: (
    <>
      <path d="M22 50 V84 H78 V50" fill="#FEF3C7" stroke="#1D1E24" strokeWidth="4.5" strokeLinejoin="round" />
      <path d="M14 52 L50 20 L86 52" fill="#FB923C" stroke="#1D1E24" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="42" y="60" width="16" height="24" rx="4" fill="#38BDF8" stroke="#1D1E24" strokeWidth="3.8" />
    </>
  ),
  handshake: (
    <>
      <circle cx="34" cy="54" r="20" fill="#FDE047" stroke="#1D1E24" strokeWidth="4.5" />
      <circle cx="66" cy="54" r="20" fill="#67E8F9" stroke="#1D1E24" strokeWidth="4.5" />
      <path d="M50 32 C50 32 39 25 39 18 C39 14 42 11 46 11 C48 11 49.5 12 50 14 C50.5 12 52 11 54 11 C58 11 61 14 61 18 C61 25 50 32 50 32 Z" fill="#FB7185" stroke="#1D1E24" strokeWidth="3.5" />
    </>
  ),
  food: (
    <>
      <path d="M24 44 H70 V68 C70 79 60 86 47 86 C34 86 24 79 24 68 V44 Z" fill="#FEF3C7" stroke="#1D1E24" strokeWidth="4.5" />
      <path d="M70 50 H78 C84 50 88 54 88 60 C88 66 84 70 78 70 H70" stroke="#1D1E24" strokeWidth="4.5" strokeLinecap="round" />
      <path d="M36 32 Q39 24 36 18 M50 30 Q53 22 50 16" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" />
    </>
  ),
  health: (
    <>
      <rect x="18" y="28" width="64" height="54" rx="12" fill="#FFFFFF" stroke="#1D1E24" strokeWidth="4.5" />
      <path d="M44 38 H56 V48 H66 V60 H56 V70 H44 V60 H34 V48 H44 V38 Z" fill="#F43F5E" stroke="#1D1E24" strokeWidth="3.8" strokeLinejoin="round" />
    </>
  ),
  money: (
    <>
      <rect x="18" y="34" width="64" height="48" rx="12" fill="#4ADE80" stroke="#1D1E24" strokeWidth="4.5" />
      <rect x="58" y="48" width="26" height="18" rx="6" fill="#FEF08A" stroke="#1D1E24" strokeWidth="3.8" />
      <circle cx="48" cy="24" r="11" fill="#FACC15" stroke="#1D1E24" strokeWidth="3.8" />
    </>
  ),
  travel: (
    <>
      <circle cx="48" cy="54" r="28" fill="#38BDF8" stroke="#1D1E24" strokeWidth="4.5" />
      <path d="M62 20 L88 14 L80 38 L72 28 Z" fill="#FFFFFF" stroke="#1D1E24" strokeWidth="4" strokeLinejoin="round" />
    </>
  ),
  happy: (
    <>
      <circle cx="50" cy="50" r="32" fill="#4ADE80" stroke="#1D1E24" strokeWidth="4.5" />
      <circle cx="39" cy="45" r="3.5" fill="#1D1E24" />
      <circle cx="61" cy="45" r="3.5" fill="#1D1E24" />
      <path d="M37 56 Q50 70 63 56" stroke="#1D1E24" strokeWidth="4.2" strokeLinecap="round" />
    </>
  ),
  question: (
    <>
      <circle cx="50" cy="50" r="32" fill="#A78BFA" stroke="#1D1E24" strokeWidth="4.5" />
      <path d="M40 40 C40 32 45 28 51 28 C58 28 62 32 62 38 C62 44 55 46 52 50 C50 52 50 55 50 58" stroke="#FFFFFF" strokeWidth="6" strokeLinecap="round" />
      <circle cx="50" cy="69" r="3.8" fill="#FFFFFF" />
    </>
  ),
};

export function SentenceIllustration({ en, sectionEn, className = "h-12 w-12" }) {
  const key = pickSceneKey(en, sectionEn);
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 100 100"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      {SCENES[key] || SCENES.wave}
    </svg>
  );
}
