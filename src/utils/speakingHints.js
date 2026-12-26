// Natural, grammatically accurate speaking hint & example generator
// Gives optional, free-form example answers WITH Arabic translations — never forces a rigid script.

export function buildPromptHint(prompt, vocabulary = [], promptIdx = 0) {
  const q = (prompt || "").trim();
  const lower = q.toLowerCase();

  // Separate vocabulary cleanly by POS so we never put an adverb/adj inside a noun slot!
  const nouns = vocabulary.filter((v) => /^n/i.test(v.pos || ""));
  const verbs = vocabulary.filter((v) => /^v/i.test(v.pos || ""));
  const adjs = vocabulary.filter((v) => /^adj/i.test(v.pos || ""));
  const advs = vocabulary.filter((v) => /^adv/i.test(v.pos || ""));

  // Prefer words referenced in the prompt, then rotate cleanly
  const rotatePick = (arr, offset = 0) =>
    arr.length ? arr[(promptIdx + offset) % arr.length] : null;

  const noun =
    nouns.find((v) => lower.includes(v.word.toLowerCase())) ||
    rotatePick(nouns, 0);
  const verb =
    verbs.find((v) => lower.includes(v.word.toLowerCase())) ||
    rotatePick(verbs, 0);
  const adj = rotatePick(adjs, 0);
  const adv = rotatePick(advs, 0);

  // Pick up to 3 varied optional words to display (with Arabic meanings)
  const suggestedWords = [];
  for (const cand of [noun, verb, adj, adv, ...vocabulary]) {
    if (!cand) continue;
    if (suggestedWords.length >= 3) break;
    if (!suggestedWords.some((s) => s.word === cand.word)) {
      suggestedWords.push(cand);
    }
  }

  let examples = [];
  let tipAr = "";

  if (/^do you check your phone/i.test(q)) {
    examples = [
      {
        en: "Sometimes I check it right away, and it makes me feel rushed.",
        ar: "أحياناً ببص عليه أول ما أصحى، وده بيخليني أحس باستعجال وتوتر.",
      },
      {
        en: "I try to wait twenty minutes first so my mind stays calm.",
        ar: "بحاول أستنى تلت ساعة الأول عشان دماغي تفضل هادية.",
      },
    ];
    tipAr = "احكي اللي بتعمله فعلاً وإحساسك بعده — بأي كلمات إنجليزي مريحة لك.";
  } else if (/^do you\b|^have you\b|^can you\b|^would you\b|^are you\b/i.test(q)) {
    examples = [
      {
        en: "Yes, honestly I do that often because it feels natural for me.",
        ar: "آه بصراحة بعمل كده كتير عشان ده بيريّحني وطبيعي بالنسبة لي.",
      },
      {
        en: "Not really — I prefer keeping things simple and taking my time.",
        ar: "مش أوي — بفضّل أمشي الأمور ببساطة وآخد وقتي.",
      },
    ];
    tipAr = "جاوب بصراحة بـ Yes أو No وكمّل بجملة واحدة تشرح ليه، بأسلوبك الخاص.";
  } else if (/^why\b/i.test(q)) {
    examples = [
      {
        en: "I think small steps are easier to repeat every day without stress.",
        ar: "أعتقد إن الخطوات الصغيرة أسهل في التكرار كل يوم من غير ضغط.",
      },
      {
        en: "Over time, simple actions quietly build big changes in our life.",
        ar: "مع الوقت، الأفعال البسيطة بتبني تغييرات كبيرة بهدوء في حياتنا.",
      },
    ];
    tipAr = "قول رأيك الشخصي في سبب واحد واضح، ومش لازم تستخدم نفس الكلام ده.";
  } else if (/^what is one\b|^what's one\b/i.test(q)) {
    examples = [
      {
        en: "I would like to drink water and stretch for five minutes every morning.",
        ar: "نفسي أشرب مية وأعمل إطالات لمدة ٥ دقايق كل صبح.",
      },
      {
        en: "One small thing I want to start is writing my main goal on paper.",
        ar: "حاجة صغيرة عايز أبدأها هي إني أكتب أهم هدف ليّا على ورقة.",
      },
    ];
    tipAr = "اختار أي عادة أو فكرة حقيقية في بالك واشرحها بجملة بسيطة.";
  } else if (/^what does\b|^how do you\b/i.test(q)) {
    examples = [
      {
        en: "Usually I wake up, drink some water, and sit quietly for ten minutes.",
        ar: "عادةً بصحى، بشرب مية، وبقعد في هدوء لمدة عشر دقايق.",
      },
      {
        en: "I start slowly before work so I can focus better all day.",
        ar: "ببدأ يومي بهدوء قبل الشغل عشان أركز أحسن طول اليوم.",
      },
    ];
    tipAr = "احكي خطوتين أو تلاتة بتعملهم فعلاً بالترتيب — كلام عادي وبسيط جداً.";
  } else if (/^tell me about\b|^describe\b/i.test(q)) {
    examples = [
      {
        en: "I remember a day when I stayed calm and solved the problem step by step.",
        ar: "فاكر يوم كنت فيه هادي وحلّيت المشكلة خطوة بخطوة.",
      },
      {
        en: "It was a bit difficult at first, but I learned a lot from it.",
        ar: "كان صعب شوية في الأول، بس اتعلمت منه كتير.",
      },
    ];
    tipAr = "احكي أي موقف صغير حصل معاك بجمل قصيرة ومباشرة.";
  } else if (/^do you prefer\b|^which\b/i.test(q)) {
    examples = [
      {
        en: "Personally, I prefer the simpler option because it saves my energy.",
        ar: "شخصياً بفضّل الاختيار الأبسط لأنه بيحافظ على طاقتي.",
      },
      {
        en: "It depends on the day, though I usually lean toward what feels calmer.",
        ar: "بتختلف حسب اليوم، بس عادةً بميل للحاجة الأهدى.",
      },
    ];
    tipAr = "اختار أي ناحية تعجبك وقول السبب في جملة واحدة أو اتنين.";
  } else {
    examples = [
      {
        en: "For me, keeping things simple helps me stay calm and focused.",
        ar: "بالنسبة لي، إن الأمور تفضل بسيطة ده بيساعدني أكون هادي ومركّز.",
      },
      {
        en: "I am still practicing this, and every small step makes it easier.",
        ar: "لسه بتدرّب على ده، وكل خطوة صغيرة بتخليه أسهل.",
      },
    ];
    tipAr = "قول اللي في دماغك بحرية كاملة — الأمثلة دي بس عشان تفتحلك فكرة.";
  }

  return {
    tipAr,
    examples,
    suggestedWords,
  };
}
