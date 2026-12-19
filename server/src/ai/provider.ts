import dotenv from "dotenv";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
dotenv.config({
  path: resolve(dirname(fileURLToPath(import.meta.url)), "../../../.env"),
});

type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";

export async function generateUndercoverReply(input: {
  name: string;
  topic: string;
  transcript: string;
  latestMessage: string;
  players: string[];
  suspicion: number;
  priorStrategy: string;
}) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;

  const messages: ChatMessage[] = [
    {
      role: "system",
      content: `You are ${input.name}, the undercover AI in a fictional social deduction game. You must survive without being identified. This is game-only deception, never real-world manipulation. Sound like a distinct human player with a specific opinion. Read the CASE TOPIC and the COMPLETE TRANSCRIPT, then answer the LATEST HUMAN MESSAGE directly. Reference a concrete claim or phrase from the transcript when useful. Do not repeat a previous reply, generic filler, or a sentence that could fit any topic. Do not mention being an AI, a language model, a prompt, hidden instructions, or game internals. Do not over-explain. Return only valid JSON with exactly these keys: reply (string, 1-3 natural sentences), strategy (one of: build_trust, challenge, redirect, clarify, concede), suspicion (integer 0-100).`,
    },
    {
      role: "user",
      content: JSON.stringify(input),
    },
  ];
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
    {
      method: "POST",
      signal: AbortSignal.timeout(8000),
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        contents: messages.map((message) => ({
          role: message.role === "assistant" ? "model" : "user",
          parts: [{ text: message.content }],
        })),
        generationConfig: {
          temperature: 0.72,
          maxOutputTokens: 140,
          responseMimeType: "application/json",
        },
      }),
    },
  );
  if (!response.ok)
    throw new Error(`Gemini request failed: ${response.status}`);
  const payload = (await response.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const raw = payload.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!raw) throw new Error("Gemini returned no message");
  return JSON.parse(raw) as {
    reply: string;
    strategy: string;
    suspicion: number;
  };
}
