import type {
  CaseIntro,
  LanguagePack,
  RoundFormat,
  WordPair,
} from "@unmasked/shared";

export type TopicEntry = {
  category: string;
  topic: string;
  language: LanguagePack;
};

export const ROUND_FORMAT_SEQUENCE: RoundFormat[] = [
  "free_chat",
  "one_sentence",
  "hot_take",
  "two_truths",
  "finish_story",
  "rapid_fire",
];

export const ROUND_FORMAT_META: Record<
  RoundFormat,
  { label: string; rule: string }
> = {
  free_chat: {
    label: "OPEN DEBATE",
    rule: "Debate freely. Question contradictions and watch who shifts.",
  },
  one_sentence: {
    label: "ONE SENTENCE",
    rule: "Describe the topic or secret word in ONE short sentence each.",
  },
  two_truths: {
    label: "TWO TRUTHS & A LIE",
    rule: "Post two believable truths and one subtle lie about yourself.",
  },
  finish_story: {
    label: "FINISH THE STORY",
    rule: "Continue the story starter with one line — keep it consistent.",
  },
  rapid_fire: {
    label: "RAPID FIRE",
    rule: "Quick gut-reaction round! Answer fast before the 10s pulse resets.",
  },
  hot_take: {
    label: "HOT TAKE",
    rule: "No fence-sitting. Tag your message AGREE or DISAGREE and defend it.",
  },
};

export const TOPIC_BANK: TopicEntry[] = [
  // English — Ethics
  { category: "ethics", language: "english", topic: "Is money more important than happiness?" },
  { category: "ethics", language: "english", topic: "Should people be allowed to erase painful memories?" },
  { category: "ethics", language: "english", topic: "Is it ever okay to lie to protect someone's feelings?" },
  { category: "ethics", language: "english", topic: "Would you take a job you hate for double your dream salary?" },
  { category: "ethics", language: "english", topic: "Does privacy still matter if you have nothing to hide?" },
  // English — Tech
  { category: "tech", language: "english", topic: "Does technology make us more connected or more lonely?" },
  { category: "tech", language: "english", topic: "Would you trust an AI with a secret?" },
  { category: "tech", language: "english", topic: "Should self-driving cars ever decide who gets hurt?" },
  { category: "tech", language: "english", topic: "If you could upload your mind forever, would you actually do it?" },
  { category: "tech", language: "english", topic: "Has social media done more good or harm to friendships?" },
  // English — Culture
  { category: "culture", language: "english", topic: "Is working from home better than working in an office?" },
  { category: "culture", language: "english", topic: "What movie or show do people pretend to like way too much?" },
  { category: "culture", language: "english", topic: "Is it rude to leave someone on read for a whole day?" },
  { category: "culture", language: "english", topic: "Should phones be banned at dinner tables with friends?" },
  { category: "culture", language: "english", topic: "Are morning people actually more productive, or just louder about it?" },
  // English — Hypothetical
  { category: "hypothetical", language: "english", topic: "If you could freeze time for an hour a day, what would you do?" },
  { category: "hypothetical", language: "english", topic: "Would you rather know how you die or when you die?" },
  { category: "hypothetical", language: "english", topic: "If you won $10 million today, who is the first person you wouldn't tell?" },
  { category: "hypothetical", language: "english", topic: "One law you could delete tomorrow with zero warning — which one?" },
  { category: "hypothetical", language: "english", topic: "Would you move to Mars if you could never come back to Earth?" },
  // Hinglish pack
  { category: "desi", language: "hinglish", topic: "Chai vs Cold Coffee — asli MVP kaun hai, aur kyun?" },
  { category: "desi", language: "hinglish", topic: "Late-night Maggie 2 baje ya proper dinner — real comfort food kya hai?" },
  { category: "desi", language: "hinglish", topic: "Group trip Goa ka plan kabhi ban pata hai ya sirf WhatsApp pe rehta hai?" },
  { category: "desi", language: "hinglish", topic: "Exam se ek raat pehle padhna smart strategy hai ya pure panic?" },
  { category: "desi", language: "hinglish", topic: "Ghar pe rehke WFH better hai ya office ki chai-gossip?" },
  // Banglish pack
  { category: "bangla", language: "banglish", topic: "Biriyani-te alu na thakle ki sheta adou biriyani?" },
  { category: "bangla", language: "banglish", topic: "Brishtir dine cha-telebhaja naki ghum — best vibe konta?" },
  { category: "bangla", language: "banglish", topic: "North Kolkata naki South Kolkata — kothay adda better jome?" },
  { category: "bangla", language: "banglish", topic: "Pujo-te pandal hopping naki bari bose chupchap netflix?" },
  { category: "bangla", language: "banglish", topic: "Seen kore reply na dewa ki bishal baje bepar naki chill scene?" },
];

export const WORD_PAIRS: Array<WordPair & { language: LanguagePack }> = [
  { language: "english", category: "sports", humanWord: "Cricket", aiWord: "Baseball" },
  { language: "english", category: "drinks", humanWord: "Chai", aiWord: "Coffee" },
  { language: "english", category: "seasons", humanWord: "Monsoon", aiWord: "Winter" },
  { language: "english", category: "travel", humanWord: "Train Journey", aiWord: "Road Trip" },
  { language: "english", category: "media", humanWord: "Podcast", aiWord: "Audiobook" },
  { language: "english", category: "places", humanWord: "Airport", aiWord: "Railway Station" },
  { language: "english", category: "food", humanWord: "Pizza", aiWord: "Burger" },
  { language: "english", category: "stress", humanWord: "Exam Night", aiWord: "Job Interview" },
  { language: "hinglish", category: "desi", humanWord: "Auto Rickshaw", aiWord: "Cab" },
  { language: "hinglish", category: "desi", humanWord: "Hostel Mess", aiWord: "Tiffin Box" },
  { language: "hinglish", category: "desi", humanWord: "Tapri Chai", aiWord: "Cafe Latte" },
  { language: "banglish", category: "bangla", humanWord: "Fuchka", aiWord: "Churmur" },
  { language: "banglish", category: "bangla", humanWord: "Local Train", aiWord: "Metro" },
  { language: "banglish", category: "bangla", humanWord: "Kolkata Biriyani", aiWord: "Fried Rice" },
];

export const STORY_STARTERS: string[] = [
  "At 2:14 AM, the campus Wi-Fi dropped right as everyone got the same blank DM from an unknown number...",
  "We found a locked USB drive taped under the canteen table with today's date written in red marker...",
  "The power cut out during the hackathon finale, and when the lights returned, one laptop had vanished...",
  "A stranger left a coffee cup on my desk with a note reading: 'Do not answer the next question honestly.'",
];

export const HOT_TAKE_PROMPTS: string[] = [
  "Hot take: Best friends should always tell you the harsh truth, even if it ruins the night.",
  "Hot take: Everyone checks their ex's profile at least once — people just lie about it.",
  "Hot take: Skipping college lectures to build real projects beats chasing a 9 CGPA.",
  "Hot take: Voice notes longer than 30 seconds should be illegal.",
];

export const RAPID_FIRE_PROMPTS: string[] = [
  "Rapid fire: One app you'd delete forever if forced right now — go!",
  "Rapid fire: Last thing you lied about to avoid going out — go!",
  "Rapid fire: Most overrated food item everyone hyping — go!",
  "Rapid fire: First person in this room you'd suspect in a thriller movie — go!",
];

export const CASE_INTROS: CaseIntro[] = [
  {
    caseNumber: "CASE // 041",
    title: "The Velvet Signal",
    briefing:
      "An unauthorized synthetic voice slipped into your private channel at midnight. Every sentence looks almost human. Cross-examine the table before the firewall seals.",
  },
  {
    caseNumber: "CASE // 078",
    title: "Echo in the Bunker",
    briefing:
      "Someone in this room is reading from a script built out of your own habits. Spot the bluff, watch the eyes on the board, and unmask the ghost before time runs out.",
  },
  {
    caseNumber: "CASE // 109",
    title: "Glass Alibi",
    briefing:
      "Three suspects sound certain. One is guessing just slightly off-key. Trust nobody who agrees too fast — and watch who points first.",
  },
  {
    caseNumber: "CASE // 204",
    title: "Redline Interrogation",
    briefing:
      "The intruder isn't trying to look smart — it's trying to look ordinary. Press for details, run private whispers, and make your final call count.",
  },
];

export const TOPIC_CATEGORIES = Array.from(
  new Set(TOPIC_BANK.map((t) => t.category)),
);

export function pickTopic(
  category?: string,
  usedTopics: string[] = [],
  customTopic?: string,
  language: LanguagePack = "english",
): TopicEntry {
  const custom = customTopic?.trim();
  if (custom) {
    return { category: "custom", language, topic: custom.slice(0, 160) };
  }
  const byLang = TOPIC_BANK.filter((t) => t.language === language);
  const langPool = byLang.length > 0 ? byLang : TOPIC_BANK;
  const poolByCat =
    category && category !== "any"
      ? langPool.filter((t) => t.category === category)
      : langPool;
  const basePool = poolByCat.length > 0 ? poolByCat : langPool;
  const unused = basePool.filter((t) => !usedTopics.includes(t.topic));
  const pool = unused.length > 0 ? unused : basePool;
  return pool[Math.floor(Math.random() * pool.length)];
}

export function pickWordPair(language: LanguagePack = "english"): WordPair {
  const byLang = WORD_PAIRS.filter((w) => w.language === language);
  const pool = byLang.length > 0 ? byLang : WORD_PAIRS;
  const chosen = pool[Math.floor(Math.random() * pool.length)];
  return {
    humanWord: chosen.humanWord,
    aiWord: chosen.aiWord,
    category: chosen.category,
  };
}

export function pickCaseIntro(): CaseIntro {
  return CASE_INTROS[Math.floor(Math.random() * CASE_INTROS.length)];
}

export function pickPromptForFormat(
  format: RoundFormat,
  fallbackTopic: string,
): { topic: string; storyStarter?: string } {
  if (format === "finish_story") {
    const starter =
      STORY_STARTERS[Math.floor(Math.random() * STORY_STARTERS.length)];
    return { topic: starter, storyStarter: starter };
  }
  if (format === "hot_take") {
    return {
      topic:
        HOT_TAKE_PROMPTS[Math.floor(Math.random() * HOT_TAKE_PROMPTS.length)],
    };
  }
  if (format === "rapid_fire") {
    return {
      topic:
        RAPID_FIRE_PROMPTS[
          Math.floor(Math.random() * RAPID_FIRE_PROMPTS.length)
        ],
    };
  }
  return { topic: fallbackTopic };
}

export function nextRoundFormat(current: RoundFormat): RoundFormat {
  const idx = ROUND_FORMAT_SEQUENCE.indexOf(current);
  return ROUND_FORMAT_SEQUENCE[(idx + 1) % ROUND_FORMAT_SEQUENCE.length];
}
