import type { AIProvider, AIReply, ReplyContext } from "./AIProvider.js";

const TEMPLATES_EN = [
  (snippet: string) =>
    snippet
      ? `honestly idk about "${snippet}" — feels a bit too safe, why are we all agreeing?`
      : "honestly i'd rather hear where everyone was first",
  (snippet: string) =>
    snippet
      ? `wait why is everyone glossing over "${snippet}"? kinda shady ngl`
      : "that sounds reasonable on paper, not sure i buy it in practice",
  (snippet: string) =>
    snippet
      ? `fair point on "${snippet}" i guess, though someone here is definitely bluffing`
      : "feels like everyone's playing it super safe right now",
  () => "not convinced tbh, check the alibis from the Library and Study",
  () => "i lean the other way on this one, depends who was actually near the bell",
];

const TEMPLATES_HI = [
  (snippet: string) =>
    snippet ? `yaar "${snippet}" thoda safe lag raha hai ngl` : "bhai thoda real alibi do yaar",
  () => "scene thoda doubtful lag raha hai, sab itna agree kyun kar rahe?",
  () => "sahi hai par mujhe nahi lagta sab sach bol rahe hain",
];

const TEMPLATES_BN = [
  (snippet: string) =>
    snippet ? `bhai "${snippet}" ektu safe lagche na?` : "ekdom real kichu bolo bhai",
  () => "sob kichu bishal chill dekhacche, ektu sandeho lagche kintu",
  () => "seta thik ache, kintu keu na keu ekhane bluff marcche",
];

export class FallbackProvider implements AIProvider {
  name = "fallback";

  async reply(ctx: ReplyContext): Promise<AIReply> {
    if (ctx.isDefense) {
      return {
        reply:
          ctx.language === "hinglish"
            ? "yaar mujhe vote mat karo, main literally tum logon ki taraf hi hoon!"
            : ctx.language === "banglish"
              ? "bhai amake vote dio na, ami ekdom legit guest, onno keu bluff korche!"
              : "don't waste the unmasking on me — look at how quiet the real mask got",
        strategy: "defend",
        suspicion: Math.min(100, ctx.suspicion + 15),
      };
    }

    const cleanLatest = ctx.latestMessage
      .replace(/["“”]/g, "")
      .trim()
      .split(/\s+/)
      .slice(0, 6)
      .join(" ");

    const pool =
      ctx.language === "hinglish"
        ? TEMPLATES_HI
        : ctx.language === "banglish"
          ? TEMPLATES_BN
          : TEMPLATES_EN;
    const idx = ctx.recentAIMessages.length % pool.length;
    return {
      reply: pool[idx](cleanLatest),
      strategy:
        ctx.pointedAtMe > 0
          ? "defend"
          : ctx.priorStrategy === "build_trust"
            ? "accuse"
            : "challenge",
      suspicion: ctx.pointedAtMe > 0 ? Math.min(100, ctx.suspicion + 12) : ctx.suspicion,
    };
  }
}
