import { aiReplySchema } from "@unmasked/shared";
import type { AIProvider, AIReply, ReplyContext } from "./AIProvider.js";
import { buildSystemInstruction } from "./persona.js";

const DEFAULT_MODEL = "gemini-3.5-flash-lite";

const RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: {
    reply: { type: "STRING" },
    strategy: {
      type: "STRING",
      enum: [
        "build_trust",
        "challenge",
        "redirect",
        "clarify",
        "concede",
        "accuse",
        "defend",
      ],
    },
    suspicion: { type: "INTEGER" },
  },
  required: ["reply", "strategy", "suspicion"],
};

export class GeminiProvider implements AIProvider {
  name = "gemini";

  private async callOnce(ctx: ReplyContext): Promise<AIReply> {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error("GEMINI_API_KEY is not set");
    }
    const model = process.env.GEMINI_MODEL?.trim() || DEFAULT_MODEL;
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const userPayload = {
      topic: ctx.topic,
      players: ctx.players,
      pointedSummary: ctx.pointedSummary,
      recentHumanStyleExamples: ctx.recentHumanMessages.slice(-6),
      transcript: ctx.transcript,
      latestMessage: ctx.latestMessage,
      suspicion: ctx.suspicion,
      priorStrategy: ctx.priorStrategy,
    };

    const response = await fetch(url, {
      method: "POST",
      signal: AbortSignal.timeout(9000),
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: buildSystemInstruction(ctx) }],
        },
        contents: [
          {
            role: "user",
            parts: [{ text: JSON.stringify(userPayload) }],
          },
        ],
        generationConfig: {
          temperature: 0.88,
          maxOutputTokens: 320,
          responseMimeType: "application/json",
          responseSchema: RESPONSE_SCHEMA,
        },
      }),
    });

    if (!response.ok) {
      if (response.status === 404) {
        console.error(
          `[ai:gemini] HTTP 404 for model "${model}" — check GEMINI_MODEL in .env`,
        );
      } else {
        console.error(`[ai:gemini] HTTP ${response.status} for model "${model}"`);
      }
      throw new Error(`Gemini request failed: ${response.status}`);
    }

    const payload = (await response.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const raw = payload.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!raw) throw new Error("Gemini returned no candidate text");

    const parsed = JSON.parse(raw);
    const validated = aiReplySchema.safeParse(parsed);
    if (!validated.success) {
      throw new Error(`Gemini JSON schema mismatch: ${validated.error.message}`);
    }
    return validated.data;
  }

  async reply(ctx: ReplyContext): Promise<AIReply> {
    try {
      return await this.callOnce(ctx);
    } catch (firstError) {
      console.warn("[ai:gemini] Retrying once after failure:", firstError);
      return await this.callOnce(ctx);
    }
  }
}
