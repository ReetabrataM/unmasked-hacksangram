import type { AIProvider, AIReply, ReplyContext } from "./AIProvider.js";

const TEMPLATES = [
  (snippet: string) =>
    snippet
      ? `honestly idk about "${snippet}" — feels a bit too neat, what made you go there?`
      : "honestly i'd rather hear one real example before picking a side",
  (snippet: string) =>
    snippet
      ? `fair point on "${snippet}" i guess, though i think people say that without living it`
      : "that sounds reasonable on paper, not sure i buy it in practice",
  (snippet: string) =>
    snippet
      ? `wait why are we locking in on "${snippet}" already? nobody else seems convinced`
      : "feels like everyone's playing it super safe right now",
  () => "not convinced tbh, someone give a less generic take",
  () => "i lean the other way on this one, depends who you're actually dealing with",
];

export class FallbackProvider implements AIProvider {
  name = "fallback";

  async reply(ctx: ReplyContext): Promise<AIReply> {
    const cleanLatest = ctx.latestMessage
      .replace(/["“”]/g, "")
      .trim()
      .split(/\s+/)
      .slice(0, 6)
      .join(" ");

    const idx = ctx.recentAIMessages.length % TEMPLATES.length;
    const text = TEMPLATES[idx](cleanLatest);
    return {
      reply: text,
      strategy: ctx.priorStrategy === "build_trust" ? "clarify" : "challenge",
      suspicion: ctx.suspicion,
    };
  }
}
