// Interactive Roleplay Conversations:
// 1. Section Mini-Conversation (after finishing each section, pass >= 80% to unlock next section)
// 2. Final Lesson Mastery — 10 Rich Conversations per lesson (pass all 10 to unlock the next lesson)

const LESSON_01_SECTION_CONVS = {
  "01": {
    titleEn: "Quick Chat: General Greetings",
    titleAr: "محادثة سريعة: التحية اليومية",
    partnerName: "Sam",
    turns: [
      {
        partnerEn: "Hey! Hello there!",
        partnerAr: "أهلاً بيك!",
        promptAr: "رد عليه واسأله عامل إيه:",
        answer: "Hello! How are you?",
        options: ["Hello! How are you?", "Goodbye for now.", "Where did you go?"],
      },
      {
        partnerEn: "I'm doing great! What's new with you?",
        partnerAr: "أنا ممتاز! إيه الجديد عندك؟",
        promptAr: "رد واسأله الدنيا ماشية إزاي معاه:",
        answer: "Not much! How's it going?",
        options: ["Not much! How's it going?", "Good night.", "See you tomorrow."],
      },
      {
        partnerEn: "Pretty good, just working hard. How's life?",
        partnerAr: "كويس جداً، مشغول في الشغل. الحياة عاملة إيه معاك؟",
        promptAr: "رد واسأله كل حاجة تمام؟",
        answer: "Great! How's everything?",
        options: ["Great! How's everything?", "Let's hit the road.", "Text me."],
      },
      {
        partnerEn: "Everything is awesome! Nice seeing you!",
        partnerAr: "كل حاجة ممتازة! حلو إني شوفتك!",
        promptAr: "اسأله إيه الأخبار (بطريقة غير رسمية):",
        answer: "What's up?",
        options: ["What's up?", "Good evening.", "Are you ready to leave?"],
      },
    ],
  },
  "02": {
    titleEn: "Quick Chat: Time-of-Day Greetings",
    titleAr: "محادثة سريعة: التحية حسب الوقت",
    partnerName: "Mona",
    turns: [
      {
        partnerEn: "It's 8:30 AM at the office. I just walked in!",
        partnerAr: "الساعة 8:30 الصبح في المكتب ولسه داخلة!",
        promptAr: "حـيّـيها بتحية الصباح:",
        answer: "Good morning",
        options: ["Good morning", "Good evening", "Good night"],
      },
      {
        partnerEn: "Now it's 2:00 PM after lunch.",
        partnerAr: "دلوقتي الساعة 2 الضهر بعد الغدا.",
        promptAr: "حـيّـيها بتحية بعد الظهر:",
        answer: "Good afternoon",
        options: ["Good afternoon", "Good morning", "See you tomorrow"],
      },
      {
        partnerEn: "Now it's 7:30 PM at a dinner event.",
        partnerAr: "دلوقتي الساعة 7:30 بالليل في عشاء.",
        promptAr: "حـيّـيها بتحية المساء:",
        answer: "Good evening",
        options: ["Good evening", "Good morning", "Good afternoon"],
      },
    ],
  },
  "03": {
    titleEn: "Quick Chat: Long Time No See",
    titleAr: "محادثة سريعة: صاحب قديم مختفي",
    partnerName: "Omar",
    turns: [
      {
        partnerEn: "Hey! I haven't seen you in months!",
        partnerAr: "ياااه! مشوفتكش من شهور!",
        promptAr: "اسأله كان مختفي فين:",
        answer: "Where were you?",
        options: ["Where were you?", "Good morning", "Text me."],
      },
      {
        partnerEn: "I was traveling for work!",
        partnerAr: "كنت مسافر عشان الشغل!",
        promptAr: "اسأله كمان: مختفي فين الفترة دي؟",
        answer: "Where have you been?",
        options: ["Where have you been?", "Good night.", "Take care."],
      },
      {
        partnerEn: "I went to Dubai and Riyadh.",
        partnerAr: "روحت دبي والرياض.",
        promptAr: "اسأله روحت فين (بصيغة الماضي):",
        answer: "Where did you go?",
        options: ["Where did you go?", "Bye-bye.", "Let's blow."],
      },
    ],
  },
  "04": {
    titleEn: "Quick Chat: Surprise Encounter",
    titleAr: "محادثة سريعة: مقابلة بالصدفة",
    partnerName: "Laila",
    turns: [
      {
        partnerEn: "Oh! Is that really you at this café?",
        partnerAr: "أوه! معقول ده إنت هنا في الكافيه ده؟",
        promptAr: "عبّر عن مفاجأتك إنك قابلتها هنا:",
        answer: "What a surprise to meet you here!",
        options: ["What a surprise to meet you here!", "Goodbye until later.", "Call when you get there."],
      },
      {
        partnerEn: "I just moved to this neighborhood!",
        partnerAr: "أنا لسه ناقلة للحي ده!",
        promptAr: "اسألها بتعمل إيه في المنطقة دي:",
        answer: "What are you doing in this part of town?",
        options: ["What are you doing in this part of town?", "Good night.", "Ready to go?"],
      },
      {
        partnerEn: "I started a new design studio nearby.",
        partnerAr: "فتحت استوديو تصميم جديد قريب من هنا.",
        promptAr: "اسألها كانت بتعمل إيه الفترة اللي فاتت:",
        answer: "What have you been up to?",
        options: ["What have you been up to?", "See ya.", "Let's hit the road."],
      },
    ],
  },
  "05": {
    titleEn: "Quick Chat: Saying Goodbye",
    titleAr: "محادثة سريعة: الوداع بشياكة",
    partnerName: "Alex",
    turns: [
      {
        partnerEn: "It was really great catching up with you!",
        partnerAr: "كان حلو جداً إني قعدت معاك!",
        promptAr: "قوله كان لطيف الكلام معاك:",
        answer: "Nice talking to you.",
        options: ["Nice talking to you.", "Where were you?", "What's happening?"],
      },
      {
        partnerEn: "Let's meet again soon, okay?",
        partnerAr: "خلّينا نتقابل تاني قريب، تمام؟",
        promptAr: "قوله أشوفك بعدين:",
        answer: "See you later.",
        options: ["See you later.", "Hello there", "What's new?"],
      },
      {
        partnerEn: "Have a safe trip home!",
        partnerAr: "طريق السلامة للبيت!",
        promptAr: "قوله خلي بالك من نفسك:",
        answer: "Take care.",
        options: ["Take care.", "Howdy", "Good morning"],
      },
    ],
  },
  "06": {
    titleEn: "Quick Chat: Leaving a Place",
    titleAr: "محادثة سريعة: يلا نمشي",
    partnerName: "Kareem",
    turns: [
      {
        partnerEn: "We've been at this event for three hours!",
        partnerAr: "بقالنا تلات ساعات في الإيفنت ده!",
        promptAr: "اسأله لو جاهز نمشي:",
        answer: "Are you ready to leave?",
        options: ["Are you ready to leave?", "Good morning", "Nice meeting you."],
      },
      {
        partnerEn: "Yes, I just grabbed my jacket.",
        partnerAr: "أيوة، لسه واخد الجاكيت بتاعي.",
        promptAr: "قوله يلا نتوكل على الله ونمشي:",
        answer: "Let's hit the road.",
        options: ["Let's hit the road.", "How's life?", "Fancy meeting you here!"],
      },
      {
        partnerEn: "Let's head to the parking lot!",
        partnerAr: "يلا نتحرك على الجراج!",
        promptAr: "قوله يلا نتحرك:",
        answer: "Let's head.",
        options: ["Let's head.", "Good evening", "What's up?"],
      },
    ],
  },
  "07": {
    titleEn: "Quick Chat: Keeping in Touch",
    titleAr: "محادثة سريعة: التواصل بعد المقابلة",
    partnerName: "Nour",
    turns: [
      {
        partnerEn: "Let me know when you arrive safely!",
        partnerAr: "عرّفني لما توصل بالسلامة!",
        promptAr: "قوله هكلمك أول ما أوصل البيت:",
        answer: "I'll call you when I get home.",
        options: ["I'll call you when I get home.", "Good afternoon", "Where did you go?"],
      },
      {
        partnerEn: "And send me the photos we took!",
        partnerAr: "وابعتلي الصور اللي اتصورناها!",
        promptAr: "قوله ابعتلي رسالة:",
        answer: "Text me.",
        options: ["Text me.", "Let's blow.", "Howdy"],
      },
      {
        partnerEn: "Don't disappear again!",
        partnerAr: "ما تختفيش تاني!",
        promptAr: "قوله خلّينا على تواصل:",
        answer: "Let's keep in touch.",
        options: ["Let's keep in touch.", "Good day.", "Are you about finished?"],
      },
    ],
  },
};

const LESSON_01_MASTERY_CONVS = [
  {
    id: "m1",
    titleEn: "1. Running into an Old Friend at a Café",
    titleAr: "١. مقابلة صاحب قديم بالصدفة في كافيه",
    partnerName: "Youssef",
    turns: [
      { partnerEn: "No way! Is that you?", partnerAr: "مش معقول! ده إنت؟", promptAr: "عبّر عن مفاجأتك:", answer: "What a surprise to meet you here!", options: ["What a surprise to meet you here!", "Good night.", "Call when you get there."] },
      { partnerEn: "I haven't seen you since last year!", partnerAr: "مشوفتكش من السنة اللي فاتت!", promptAr: "اسأله كان مختفي فين الفترة دي:", answer: "Where have you been?", options: ["Where have you been?", "Let's hit the road.", "Bye-bye."] },
      { partnerEn: "I was working abroad! How about you?", partnerAr: "كنت شغال بره! وإنت عامل إيه؟", promptAr: "اسأله الحياة عاملة إيه معاه:", answer: "How's life?", options: ["How's life?", "Text me.", "Good evening"] },
      { partnerEn: "I have to run, let's stay connected!", partnerAr: "لازم أمشي، خلّينا على تواصل!", promptAr: "قوله خلّينا على تواصل:", answer: "Let's keep in touch.", options: ["Let's keep in touch.", "Hello there", "What's happening?"] },
    ],
  },
  {
    id: "m2",
    titleEn: "2. Morning Arrival at the Office",
    titleAr: "٢. تحية الصباح في الشغل",
    partnerName: "Sarah",
    turns: [
      { partnerEn: "Good morning! Ready for the big presentation?", partnerAr: "صباح الخير! جاهز للبرزنتيشن المهم؟", promptAr: "رد بتحية الصباح:", answer: "Good morning", options: ["Good morning", "Good night.", "See ya."] },
      { partnerEn: "How are you doing this morning?", partnerAr: "عامل إيه النهاردة الصبح؟", promptAr: "اسألها هي كمان عاملة إيه:", answer: "How are you?", options: ["How are you?", "Where did you go?", "Let's blow."] },
      { partnerEn: "Pretty busy! Have you been keeping busy too?", partnerAr: "مشغولة جداً! وإنت كمان كنت مشغول؟", promptAr: "اسألها كل حاجة عاملة إيه:", answer: "How's everything?", options: ["How's everything?", "Goodbye until next time.", "Don't forget to call."] },
    ],
  },
  {
    id: "m3",
    titleEn: "3. Afternoon Chat with a Neighbor",
    titleAr: "٣. دردشة بعد الظهر مع جارك",
    partnerName: "Tarek",
    turns: [
      { partnerEn: "Hey neighbor! Nice weather this afternoon.", partnerAr: "أهلاً يا جاري! الجو حلو بعد الضهر.", promptAr: "رد بتحية بعد الظهر:", answer: "Good afternoon", options: ["Good afternoon", "Good morning", "Good night."] },
      { partnerEn: "What's going on? Heading to the gym?", partnerAr: "إيه الدنيا؟ رايح الجيم؟", promptAr: "اسأله إيه الجديد عنده:", answer: "What's new?", options: ["What's new?", "Nice meeting you.", "Ready to go?"] },
      { partnerEn: "Alright, I'll let you go!", partnerAr: "تمام، هسيبك تمشي!", promptAr: "قوله أشوفك بكرة:", answer: "See you tomorrow.", options: ["See you tomorrow.", "Howdy", "Where were you?"] },
    ],
  },
  {
    id: "m4",
    titleEn: "4. Evening Networking Event",
    titleAr: "٤. مقابلة مسائية في مؤتمر عمل",
    partnerName: "Dr. Hany",
    turns: [
      { partnerEn: "Good evening! Welcome to the conference.", partnerAr: "مساء الخير! أهلاً بيك في المؤتمر.", promptAr: "رد بتحية المساء:", answer: "Good evening", options: ["Good evening", "Yo", "See ya."] },
      { partnerEn: "Thank you for joining our panel discussion.", partnerAr: "شكراً على حضورك الجلسة.", promptAr: "قوله كان من دواعي سروري مقابلتك (رسمي):", answer: "It was a pleasure meeting you.", options: ["It was a pleasure meeting you.", "Let's blow.", "What's up?"] },
      { partnerEn: "I look forward to collaborating soon.", partnerAr: "أتطلع للتعاون قريباً.", promptAr: "قوله هفضل على تواصل معاك:", answer: "I'll be in touch.", options: ["I'll be in touch.", "Where did you go?", "Howdy"] },
    ],
  },
  {
    id: "m5",
    titleEn: "5. Casual Street Hangout",
    titleAr: "٥. مقابلة سريعة مع صاحبك في الشارع",
    partnerName: "Ziad",
    turns: [
      { partnerEn: "Yo! Look who it is!", partnerAr: "إزيك يا صاحبي! شوف مين هنا!", promptAr: "رد عليه بتحية ودّية غير رسمية:", answer: "What's up?", options: ["What's up?", "Good day.", "It's been a real pleasure."] },
      { partnerEn: "Not much bro, just grabbing coffee. How's it going?", partnerAr: "مفيش جديد، بجيب قهوة. الدنيا ماشية إزاي؟", promptAr: "اسأله إيه اللي بيحصل وإيه الأخبار:", answer: "What's happening?", options: ["What's happening?", "Good afternoon", "Goodbye until later."] },
      { partnerEn: "Catch you at the match tonight!", partnerAr: "أشوفك في الماتش بالليل!", promptAr: "قوله نتقابل بعدين (غير رسمي):", answer: "Catch you later.", options: ["Catch you later.", "Good day.", "Where have you been?"] },
    ],
  },
  {
    id: "m6",
    titleEn: "6. Unexpected Airport Encounter",
    titleAr: "٦. صدفة غير متوقعة في المطار",
    partnerName: "Nadia",
    turns: [
      { partnerEn: "Wait a second—are you flying to London too?", partnerAr: "استنى ثانية—إنت مسافر لندن إنت كمان؟", promptAr: "قولها متخيلتش إني ممكن أشوفك هنا:", answer: "Never thought I'd see you here.", options: ["Never thought I'd see you here.", "Good night.", "Are you ready to leave?"] },
      { partnerEn: "Small world! What have you been up to?", partnerAr: "الدنيا صغيرة! كنت بتعمل إيه الفترة دي؟", promptAr: "اسألها هي كمان كانت مشغولة الفترة اللي فاتت:", answer: "Have you been keeping busy?", options: ["Have you been keeping busy?", "Bye.", "Text me."] },
      { partnerEn: "Boarding is starting! Call me when you land.", partnerAr: "صعود الطيارة بدأ! كلمني لما توصل.", promptAr: "قولها كلميني لما توصلي هناك:", answer: "Call when you get there.", options: ["Call when you get there.", "Good morning", "Howdy"] },
    ],
  },
  {
    id: "m7",
    titleEn: "7. Wrapping Up a Dinner Party",
    titleAr: "٧. نهاية عزومة عشاء مع الصحاب",
    partnerName: "Rami",
    turns: [
      { partnerEn: "It's almost midnight—everyone is packing up.", partnerAr: "الساعة قربت على 12—الكل بيلم حاجته.", promptAr: "اسأله لو جاهز نتحرك:", answer: "Are you ready to go?", options: ["Are you ready to go?", "Hello there", "What's new?"] },
      { partnerEn: "Yeah, I just said goodbye to the host.", partnerAr: "آه، لسه مسلّم على صاحب البيت.", promptAr: "قوله يلا نتوكل على الله ونمشي:", answer: "Let's hit the road.", options: ["Let's hit the road.", "Good afternoon", "Fancy meeting you here!"] },
      { partnerEn: "Drive safe and message me when you're home!", partnerAr: "سوق بالراحة وابعتلي لما توصل!", promptAr: "قوله هكلمك أول ما أوصل البيت:", answer: "I'll call you when I get home.", options: ["I'll call you when I get home.", "What's going on?", "Yo"] },
    ],
  },
  {
    id: "m8",
    titleEn: "8. Polite Goodbye After a Client Meeting",
    titleAr: "٨. وداع احترافي بعد اجتماع عميل",
    partnerName: "Mr. Khaled",
    turns: [
      { partnerEn: "We covered everything on the agenda today.", partnerAr: "غطينا كل النقط اللي في الأجندة النهاردة.", promptAr: "قوله كانت فعلاً فرصة سعيدة جداً (رسمي):", answer: "It's been a real pleasure.", options: ["It's been a real pleasure.", "Let's blow.", "See ya."] },
      { partnerEn: "I'll send over the updated contract tomorrow.", partnerAr: "هبعتلك العقد المحدّث بكرة.", promptAr: "قوله هكلمك قريب:", answer: "I'll talk to you soon.", options: ["I'll talk to you soon.", "Howdy", "Where were you?"] },
      { partnerEn: "Have a wonderful rest of your day!", partnerAr: "أتمنى لك بقية يوم سعيد!", promptAr: "رد بوداع رسمي (طاب يومك):", answer: "Good day.", options: ["Good day.", "Yo", "What's up?"] },
    ],
  },
  {
    id: "m9",
    titleEn: "9. Making Plans to Reconnect",
    titleAr: "٩. الترتيب لمقابلة قريبة",
    partnerName: "Dina",
    turns: [
      { partnerEn: "It was so nice bumping into you today!", partnerAr: "كان حلو أوي إني قابلتك صدفة النهاردة!", promptAr: "قولها حلو إني اتقابلت بيكِ صدفة:", answer: "Good running into you.", options: ["Good running into you.", "Are you about finished?", "Good night."] },
      { partnerEn: "We really shouldn't wait another year to meet!", partnerAr: "فعلاً ما ينفعش نستنى سنة كمان عشان نتقابل!", promptAr: "قولها خلّينا نتقابل قريب:", answer: "Let's get together soon.", options: ["Let's get together soon.", "Goodbye.", "Where did you go?"] },
      { partnerEn: "Definitely! Just drop me a message this weekend.", partnerAr: "أكيد! ابعتلي رسالة في الويك إند.", promptAr: "قولها ما تنسيش تتصلي:", answer: "Don't forget to call.", options: ["Don't forget to call.", "Good morning", "Let's head."] },
    ],
  },
  {
    id: "m10",
    titleEn: "10. Final Mastery: Full Day Conversation",
    titleAr: "١٠. التحدي الختامي: محادثة شاملة لكل الدرس",
    partnerName: "Coach Emma",
    turns: [
      { partnerEn: "Hello! Welcome to the final challenge of Lesson 01!", partnerAr: "أهلاً! مرحباً بيك في التحدي الختامي للدرس الأول!", promptAr: "ابدأ بسؤالها عاملة إيه الفترة دي:", answer: "How've you been?", options: ["How've you been?", "Good night.", "Bye-bye."] },
      { partnerEn: "I've been great! Imagine seeing an old friend unexpectedly—what do you say?", partnerAr: "تخيّل شوفت صاحب قديم بالصدفة—تقوله إيه؟", promptAr: "اختار جملة المفاجأة:", answer: "Fancy meeting you here!", options: ["Fancy meeting you here!", "Ready to go?", "Text me."] },
      { partnerEn: "Awesome! Now it's time to wrap up and say it was nice seeing them:", partnerAr: "ممتاز! دلوقتي وقت الوداع وتقوله اتبسطت إني شوفتك:", promptAr: "اختار جملة الوداع:", answer: "It was nice to see you.", options: ["It was nice to see you.", "What's going on?", "Where were you?"] },
      { partnerEn: "Last one! Tell them you'll see them very soon:", partnerAr: "آخر واحدة! قوله أشوفك قريب جداً:", promptAr: "اختار الجملة الصح:", answer: "I'll see you real soon.", options: ["I'll see you real soon.", "Good morning", "Let's blow."] },
    ],
  },
];

// Smart dynamic generator for Lessons 02–66 so EVERY lesson has section mini-conversations
// + 10 final mastery conversations built from its own real sentences!
const PARTNERS = ["Alex", "Sarah", "Omar", "Mona", "Sam", "Laila", "Kareem", "Nadia", "Tarek", "Emma"];

function pickDistractors(pool, correctEn, count = 2) {
  const others = pool.filter((s) => s.en !== correctEn);
  const picked = [];
  for (let i = 0; i < others.length && picked.length < count; i++) {
    picked.push(others[i].en);
  }
  while (picked.length < count) {
    picked.push(picked.length === 0 ? "Maybe another time." : "I'm not sure about that.");
  }
  return picked;
}

function deterministicShuffle(arr, seed) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = (seed + i * 7) % (i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function getSectionConversation(lesson, sectionCode, sectionSentences) {
  if (lesson.id === "lesson-01" && LESSON_01_SECTION_CONVS[sectionCode]) {
    return LESSON_01_SECTION_CONVS[sectionCode];
  }

  const chosen = sectionSentences.slice(0, Math.min(4, sectionSentences.length));
  const pool = lesson.sentences;
  const secIndex = Math.max(0, parseInt(sectionCode, 10) - 1);

  return {
    titleEn: `Mini Conversation · ${chosen[0]?.sectionEn || lesson.titleEn}`,
    titleAr: `محادثة تطبيقية: ${chosen[0]?.sectionAr || lesson.titleAr}`,
    partnerName: PARTNERS[secIndex % PARTNERS.length],
    turns: chosen.map((s, i) => {
      const distractors = pickDistractors(pool, s.en, 2);
      const options = deterministicShuffle([s.en, ...distractors], i + secIndex * 3);
      return {
        partnerEn:
          i === 0
            ? `Let's practice "${s.sectionEn}". How would you say this?`
            : `Great! Now respond naturally in this situation:`,
        partnerAr: `الموقف: عايز تقول بالانجليزي "${s.ar}"`,
        promptAr: `اختر أو انطق الجملة المناسبة لمعنى: "${s.ar}"`,
        answer: s.en,
        options,
      };
    }),
  };
}

export function getFinalMasteryConversations(lesson) {
  if (lesson.id === "lesson-01") {
    return LESSON_01_MASTERY_CONVS;
  }

  const sents = lesson.sentences;
  const total = sents.length;
  const scenarios = [
    ["1. Everyday Situation", "١. موقف يومي عملي"],
    ["2. Talking with a Friend", "٢. محادثة مع صديق"],
    ["3. Quick Reply Practice", "٣. تدريب على الرد السريع"],
    ["4. Real-Life Scenario", "٤. موقف من الحياة اليومية"],
    ["5. Polite & Clear Exchange", "٥. حوار مهذب وواضح"],
    ["6. Natural Flow Dialogue", "٦. محادثة طبيعية متصلة"],
    ["7. Handling Follow-Up Questions", "٧. التعامل مع الأسئلة المتكررة"],
    ["8. Confident Speaking Drill", "٨. تدريب التحدث بثقة"],
    ["9. Mixed Lesson Review", "٩. مراجعة شاملة لمواقف الدرس"],
    ["10. Final Mastery Challenge", "١٠. التحدي الختامي لفتح الدرس التالي"],
  ];

  return scenarios.map(([enTitle, arTitle], cIdx) => {
    const turns = [];
    const turnCount = Math.min(4, Math.max(3, total));
    for (let t = 0; t < turnCount; t++) {
      const s = sents[(cIdx * 3 + t * 2) % total];
      const distractors = pickDistractors(sents, s.en, 2);
      const options = deterministicShuffle([s.en, ...distractors], cIdx * 11 + t * 5);
      turns.push({
        partnerEn:
          t === 0
            ? `Welcome to scenario ${cIdx + 1} for ${lesson.titleEn}!`
            : `Nice! Keep the conversation going:`,
        partnerAr: `المطلوب تعبّر عن: "${s.ar}"`,
        promptAr: `رد بالجملة الإنجليزي المناسبة لـ: "${s.ar}"`,
        answer: s.en,
        options,
      });
    }
    return {
      id: `${lesson.id}-m${cIdx + 1}`,
      titleEn: enTitle,
      titleAr: arTitle,
      partnerName: PARTNERS[cIdx % PARTNERS.length],
      turns,
    };
  });
}
