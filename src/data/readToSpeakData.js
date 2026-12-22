// Read to Speak Curriculum Metadata & Hydrator
// All 700 units (100 per level A2 -> C2) are lazy-loaded per level from /data/rts/<LEVEL>.json

import { PALETTES } from "./extraLessons";

export const RTS_LEVELS = [
  { id: "A2", label: "A2 · Foundation", descAr: "عادات يومية، صداقة، صحة، سفر، ووقت" },
  { id: "B1", label: "B1 · Core", descAr: "الصمود، العادات، الوحدة، وتطوير الذات" },
  { id: "B1+", label: "B1+ · Bridge", descAr: "الوعي الذاتي، الرواقية، والذكاء العاطفي" },
  { id: "B2", label: "B2 · Advanced", descAr: "الإدراك، التركيز، والتحيزات العقلية" },
  { id: "B2+", label: "B2+ · Near-Fluent", descAr: "الهوية السردية، الإبداع، والأفكار العميقة" },
  { id: "C1", label: "C1 · Mastery", descAr: "لغة القوة، التأثير، والتفكير الفلسفي" },
  { id: "C2", label: "C2 · Fluency", descAr: "التفكير المباشر بالإنجليزية والارتجال بطلاقة" },
];

export function hydrateRtsUnit(unit, fallbackIdx = 0) {
  const idx = typeof unit.colorIdx === "number" ? unit.colorIdx : fallbackIdx;
  const palette = PALETTES[Math.abs(idx) % PALETTES.length];
  return {
    ...palette,
    ...unit,
    color: unit.color || palette.color,
    theme: unit.theme || palette.theme,
  };
}
