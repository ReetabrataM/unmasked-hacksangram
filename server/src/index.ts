import dotenv from "dotenv";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
dotenv.config({
  path: resolve(dirname(fileURLToPath(import.meta.url)), "../../.env"),
});
import express from "express";
import cors from "cors";
import { createServer } from "node:http";
import { Server } from "socket.io";
import { generateUndercoverReply } from "./ai/provider.js";
type Phase = "lobby" | "discussion" | "voting" | "reveal";
type Player = {
  id: string;
  name: string;
  isAI: boolean;
  ready: boolean;
  connected: boolean;
};
type Message = {
  id: string;
  playerId: string;
  name: string;
  text: string;
  at: number;
  isAI?: boolean;
};
type Room = {
  code: string;
  topic: string;
  phase: Phase;
  players: Player[];
  messages: Message[];
  votes: Record<string, string>;
  aiId: string;
  aiSuspicion: number;
  aiStrategy: string;
  aiBusy: boolean;
  startedAt?: number;
};
const rooms = new Map<string, Room>();
const topics = [
  "Is money more important than happiness?",
  "Does technology make us more connected?",
  "Would you trust an AI with a secret?",
];
const app = express();
app.use(cors());
app.use(express.json());
app.get("/health", (_, res) =>
  res.json({ ok: true, service: "unmasked-server", rooms: rooms.size }),
);
const http = createServer(app);
const io = new Server(http, { cors: { origin: "*" } });
const code = () => Math.random().toString(36).slice(2, 8).toUpperCase();
const id = () => Math.random().toString(36).slice(2, 10);
function publicRoom(r: Room, viewer?: string) {
  return {
    ...r,
    aiId: r.phase === "reveal" ? r.aiId : "",
    players: r.players.map((p) => ({
      ...p,
      isAI: r.phase === "reveal" ? p.isAI : p.id === viewer ? p.isAI : false,
    })),
  };
}
function emitRoom(r: Room) {
  r.players.forEach((p) => io.to(p.id).emit("room:state", publicRoom(r, p.id)));
}
async function botReply(r: Room) {
  const bot = r.players.find((p) => p.id === r.aiId)!;
  io.to(r.code).emit("ai:thinking", { playerId: bot.id, thinking: true });
  const transcript = r.messages.map((m) => `${m.name}: ${m.text}`).join("\n");
  const latestMessage =
    r.messages[r.messages.length - 1]?.text ||
    "Open the discussion with a clear opinion.";
  const latest = r.messages[r.messages.length - 1]?.text || "that point";
  let text = `You focused on “${latest.slice(0, 72)}${latest.length > 72 ? "…" : ""}”. I’m not sure the strongest answer is the loudest one, but I do think the trade-off matters here.`;
  try {
    const result = await generateUndercoverReply({
      name: bot.name,
      topic: r.topic,
      transcript,
      latestMessage,
      players: r.players.map((p) => p.name),
      suspicion: r.aiSuspicion,
      priorStrategy: r.aiStrategy,
    });
    if (
      result?.reply &&
      !r.messages.some((m) => m.isAI && m.text === result.reply)
    ) {
      text = result.reply;
      r.aiSuspicion = Math.max(0, Math.min(100, result.suspicion));
      r.aiStrategy = result.strategy;
    }
  } catch (error) {
    console.error("AI provider unavailable; using safe fallback", error);
  }
  const m = {
    id: id(),
    playerId: bot.id,
    name: bot.name,
    text,
    at: Date.now(),
    isAI: true,
  };
  r.messages.push(m);
  r.aiBusy = false;
  io.to(r.code).emit("ai:thinking", { playerId: bot.id, thinking: false });
  emitRoom(r);
}
io.on("connection", (socket) => {
  socket.on("room:create", ({ name }, ack) => {
    const playerId = socket.id;
    const r: Room = {
      code: code(),
      topic: topics[Math.floor(Math.random() * topics.length)],
      phase: "lobby",
      players: [
        {
          id: playerId,
          name: String(name).slice(0, 24),
          isAI: false,
          ready: false,
          connected: true,
        },
      ],
      messages: [],
      votes: {},
      aiId: "",
      aiSuspicion: 0,
      aiStrategy: "build_trust",
      aiBusy: false,
    };
    rooms.set(r.code, r);
    socket.join(r.code);
    ack({ code: r.code, playerId });
    emitRoom(r);
  });
  socket.on("room:join", ({ code, name }, ack) => {
    const r = rooms.get(String(code).toUpperCase());
    if (!r) return ack({ error: "Room not found" });
    if (r.phase !== "lobby")
      return ack({ error: "This hunt has already started" });
    if (r.players.length >= 8) return ack({ error: "Room is full" });
    const playerId = socket.id;
    r.players.push({
      id: playerId,
      name: String(name).slice(0, 24),
      isAI: false,
      ready: false,
      connected: true,
    });
    socket.join(r.code);
    ack({ code: r.code, playerId });
    emitRoom(r);
  });
  socket.on("room:ready", ({ code }) => {
    const r = rooms.get(code);
    if (!r) return;
    const p = r.players.find((x) => x.id === socket.id);
    if (p) p.ready = !p.ready;
    emitRoom(r);
  });
  socket.on("room:start", ({ code }) => {
    const r = rooms.get(code);
    if (!r || r.players[0]?.id !== socket.id) return;
    const ai = {
      id: `ai-${id()}`,
      name: ["Shadow", "Echo", "Nox", "Vesper"][Math.floor(Math.random() * 4)],
      isAI: true,
      ready: true,
      connected: true,
    };
    r.aiId = ai.id;
    r.players.splice(Math.floor(Math.random() * (r.players.length + 1)), 0, ai);
    r.phase = "discussion";
    r.startedAt = Date.now();
    emitRoom(r);
    r.aiBusy = true;
    void botReply(r);
  });
  socket.on("chat:send", ({ code, text }) => {
    const r = rooms.get(code);
    if (!r || r.phase !== "discussion" || !String(text).trim()) return;
    const p = r.players.find((x) => x.id === socket.id);
    if (!p) return;
    r.messages.push({
      id: id(),
      playerId: p.id,
      name: p.name,
      text: String(text).slice(0, 500),
      at: Date.now(),
    });
    emitRoom(r);
    if (!r.aiBusy) {
      r.aiBusy = true;
      void botReply(r);
    }
  });
  socket.on("game:vote", ({ code, targetId }) => {
    const r = rooms.get(code);
    if (!r || r.phase !== "voting") return;
    r.votes[socket.id] = targetId;
    if (
      Object.keys(r.votes).length >= r.players.filter((p) => !p.isAI).length
    ) {
      r.phase = "reveal";
      emitRoom(r);
    }
  });
  socket.on("game:interrogate", ({ code, targetId, text }) => {
    const r = rooms.get(code);
    if (!r || r.phase !== "discussion") return;
    const target = r.players.find((p) => p.id === targetId);
    if (!target) return;
    r.messages.push({
      id: id(),
      playerId: target.id,
      name: target.name,
      text: `${target.isAI ? "I remember saying that the question was more complicated than the first answer. " : "I want to think about that carefully before answering."}${text ? ` You asked: “${String(text).slice(0, 120)}”` : ""}`,
      at: Date.now(),
      isAI: target.isAI,
    });
    emitRoom(r);
  });
  socket.on("game:beginVote", ({ code }) => {
    const r = rooms.get(code);
    if (!r || r.phase !== "discussion") return;
    r.phase = "voting";
    emitRoom(r);
  });
  socket.on("disconnect", () => {
    for (const r of rooms.values()) {
      const p = r.players.find((x) => x.id === socket.id);
      if (p) {
        p.connected = false;
        emitRoom(r);
      }
    }
  });
});
http.listen(Number(process.env.PORT || 4000), () =>
  console.log(`UNMASKED server listening on ${process.env.PORT || 4000}`),
);
