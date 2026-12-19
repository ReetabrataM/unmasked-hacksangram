export type TopicEntry = {
  category: string;
  topic: string;
};

export const TOPIC_BANK: TopicEntry[] = [
  // Ethics & Society
  { category: "ethics", topic: "Is money more important than happiness?" },
  { category: "ethics", topic: "Should people be allowed to erase painful memories?" },
  { category: "ethics", topic: "Is it ever okay to lie to protect someone's feelings?" },
  { category: "ethics", topic: "Would you take a job you hate for double your dream salary?" },
  { category: "ethics", topic: "Does privacy still matter if you have nothing to hide?" },
  // Tech & Future
  { category: "tech", topic: "Does technology make us more connected or more lonely?" },
  { category: "tech", topic: "Would you trust an AI with a secret?" },
  { category: "tech", topic: "Should self-driving cars ever be allowed to decide who gets hurt?" },
  { category: "tech", topic: "If you could upload your mind forever, would you actually do it?" },
  { category: "tech", topic: "Has social media done more good or harm to friendships?" },
  // Everyday & Culture
  { category: "culture", topic: "Is working from home better than working in an office?" },
  { category: "culture", topic: "What movie or show do people pretend to like way too much?" },
  { category: "culture", topic: "Is it rude to leave someone on read for a whole day?" },
  { category: "culture", topic: "Should phones be banned at dinner tables with friends?" },
  { category: "culture", topic: "Are morning people actually more productive, or just louder about it?" },
  // Hypotheticals
  { category: "hypothetical", topic: "If you could freeze time for an hour a day, what would you do?" },
  { category: "hypothetical", topic: "Would you rather know how you die or when you die?" },
  { category: "hypothetical", topic: "If you won $10 million today, who is the first person you wouldn't tell?" },
  { category: "hypothetical", topic: "One law you could delete tomorrow with zero warning — which one?" },
  { category: "hypothetical", topic: "Would you move to Mars if you could never come back to Earth?" },
];

export const TOPIC_CATEGORIES = Array.from(
  new Set(TOPIC_BANK.map((t) => t.category)),
);

export function pickTopic(
  category?: string,
  usedTopics: string[] = [],
  customTopic?: string,
): TopicEntry {
  const custom = customTopic?.trim();
  if (custom) {
    return { category: "custom", topic: custom.slice(0, 160) };
  }
  const poolByCat =
    category && category !== "any"
      ? TOPIC_BANK.filter((t) => t.category === category)
      : TOPIC_BANK;
  const basePool = poolByCat.length > 0 ? poolByCat : TOPIC_BANK;
  const unused = basePool.filter((t) => !usedTopics.includes(t.topic));
  const pool = unused.length > 0 ? unused : basePool;
  return pool[Math.floor(Math.random() * pool.length)];
}
