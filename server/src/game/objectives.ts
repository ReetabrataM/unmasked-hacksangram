import type { AIObjective, Room } from "@unmasked/shared";

const BAIT_WORDS = [
  "trust",
  "honest",
  "weird",
  "secret",
  "coffee",
  "late",
  "money",
  "crazy",
  "obvious",
  "definitely",
];

export function assignAIObjective(room: Room, botId: string, botName: string): AIObjective {
  const humans = room.players.filter((p) => !p.isAI && p.role === "player");
  const roll = Math.random();

  if (humans.length >= 2 && roll < 0.38) {
    const target = humans[Math.floor(Math.random() * humans.length)];
    return {
      botId,
      botName,
      type: "frame_player",
      description: `Subtly frame ${target.name} so at least one human points at or votes for them.`,
      targetPlayerId: target.id,
      targetPlayerName: target.name,
      achieved: false,
    };
  }

  if (roll < 0.72) {
    const word = BAIT_WORDS[Math.floor(Math.random() * BAIT_WORDS.length)];
    return {
      botId,
      botName,
      type: "say_word",
      description: `Steer the conversation so a human says the word "${word}".`,
      targetWord: word,
      achieved: false,
    };
  }

  return {
    botId,
    botName,
    type: "stay_quiet_early",
    description: "Stay low-profile for the first 30 seconds of the match.",
    achieved: false,
  };
}

export function evaluateAIObjectives(room: Room): void {
  const humanMessages = room.messages.filter(
    (m) => !m.isAI && m.playerId !== "system",
  );

  for (const obj of room.aiObjectives) {
    if (obj.type === "say_word" && obj.targetWord) {
      const needle = obj.targetWord.toLowerCase();
      obj.achieved = humanMessages.some((m) =>
        m.text.toLowerCase().includes(needle),
      );
    } else if (obj.type === "frame_player" && obj.targetPlayerId) {
      const pointed = Object.values(room.points).includes(obj.targetPlayerId);
      const voted = Object.values(room.votes).includes(obj.targetPlayerId);
      obj.achieved = pointed || voted;
    } else if (obj.type === "stay_quiet_early" && room.startedAt) {
      const spokeEarly = room.messages.some(
        (m) => m.playerId === obj.botId && m.at - room.startedAt! < 30_000,
      );
      obj.achieved = !spokeEarly;
    }
  }
}
