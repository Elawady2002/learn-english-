// Smart contextual hint builder for Read to Speak speaking prompts

export function buildPromptHint(prompt, vocabulary = [], promptIdx = 0) {
  const q = (prompt || "").trim();
  const lower = q.toLowerCase();

  // Pick 3 relevant target words from the unit's vocabulary (preferring words mentioned in the prompt first, then rotating)
  const sorted = [...vocabulary].sort((a, b) => {
    const aHit = lower.includes(a.word.toLowerCase()) ? -1 : 0;
    const bHit = lower.includes(b.word.toLowerCase()) ? -1 : 0;
    return aHit - bHit;
  });
  const startOffset = (promptIdx * 2) % Math.max(1, sorted.length - 2);
  const picked = [];
  for (const v of sorted) {
    if (lower.includes(v.word.toLowerCase())) picked.push(v);
  }
  for (let i = startOffset; i < sorted.length && picked.length < 3; i++) {
    if (!picked.some((p) => p.word === sorted[i].word)) picked.push(sorted[i]);
  }
  for (const v of sorted) {
    if (picked.length >= 3) break;
    if (!picked.some((p) => p.word === v.word)) picked.push(v);
  }

  const w1Obj = picked[0];
  const w1 = w1Obj?.word || "routine";
  const w1IsVerb = (w1Obj?.pos || "").toLowerCase().startsWith("v");
  const w2 = picked[1]?.word || "focus";

  let starter = "";
  let tipAr = "";

  if (/^do you\b|^have you\b|^can you\b|^would you\b|^are you\b/i.test(q)) {
    starter = w1IsVerb
      ? `Honestly, yes — usually I try to ${w1} my day carefully, and it makes me feel...`
      : `Honestly, yes — ${w1} really matters to me because it makes me feel...`;
    tipAr = "ابدأ بـ Yes أو No وبعدها اشرح السبب في جملة أو اتنين بمثال من يومك.";
  } else if (/^why\b/i.test(q)) {
    starter = w1IsVerb
      ? `I think the main reason is that when you ${w1} consistently, everything becomes easier. For example,...`
      : `I think the main reason is that ${w1} really affects our daily life. For example,...`;
    tipAr = "اذكر سبباً واحداً واضحاً وبعدها هات مثال سريع من حياتك.";
  } else if (/^what is one\b|^what's one\b/i.test(q)) {
    starter = w1IsVerb
      ? `One habit I would really love to build is learning to ${w1} calmly, because...`
      : `One thing I would really love to improve is my ${w1}, because it helps me...`;
    tipAr = "اختار حاجة واحدة محددة، واشرح ليه عايز تعملها أو ليه هي مهمة لك.";
  } else if (/^what does\b|^how do you\b/i.test(q)) {
    starter = w1IsVerb
      ? `In my daily life, I usually start by taking a calm moment, and then I try to ${w1} my time better.`
      : `In my daily life, I usually start by taking a calm moment, and then I focus on my ${w1}.`;
    tipAr = "احكي الخطوات بالترتيب: الأول بعمل كذا، وبعدين كذا، وده بيخليني أحس بـ...";
  } else if (/^tell me about\b|^describe\b/i.test(q)) {
    starter = w1IsVerb
      ? `I remember a time when I had to ${w1} things differently, and it really taught me...`
      : `I remember a time when I had to deal with ${w1}, and it really taught me...`;
    tipAr = "احكي موقف حقيقي صغير: حصل إمتى؟ عملت إيه؟ وإيه اللي اتعلمته منه؟";
  } else if (/^do you prefer\b|^which\b/i.test(q)) {
    starter = `Personally, I prefer the option that feels more balanced and supports my ${w2}.`;
    tipAr = "اختار اختيار واحد بوضوح وقول ليه بيفيدك أكتر من الاختيار التاني.";
  } else {
    starter = w1IsVerb
      ? `In my experience, learning how to ${w1} well makes a huge difference. Usually, I...`
      : `In my experience, ${w1} plays a big role in this. Usually, I...`;
    tipAr = "ابدأ برأيك الشخصي في جملة بسيطة، وبعدها ادعمه بموقف أو عادة من حياتك.";
  }

  return {
    starter,
    tipAr,
    suggestedWords: picked,
  };
}
