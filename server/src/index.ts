import dotenv from "dotenv";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

dotenv.config({
  path: resolve(dirname(fileURLToPath(import.meta.url)), "../../.env"),
});

import express from "express";
import cors from "cors";
import { createServer } from "node:http";
import { networkInterfaces } from "node:os";
import { Server } from "socket.io";
import type { ClientToServerEvents, ServerToClientEvents } from "@unmasked/shared";
import { MemoryStore } from "./store/MemoryStore.js";
import { ROOM_IDLE_TTL_MS, RoomTimers } from "./game/timers.js";
import { ServerContext } from "./handlers/context.js";
import { registerRoomHandlers } from "./handlers/room.js";
import { registerChatHandlers } from "./handlers/chat.js";
import { registerVoteHandlers } from "./handlers/vote.js";
import { registerInterrogateHandlers } from "./handlers/interrogate.js";
import { registerSocialHandlers } from "./handlers/social.js";
import { getDailyChallenge, getDailyLeaderboard } from "./daily.js";

const isProd = process.env.NODE_ENV === "production";
const allowedOrigin = process.env.CLIENT_ORIGIN?.trim();
const corsOrigin = isProd && allowedOrigin ? allowedOrigin : true;

const app = express();
app.use(cors({ origin: corsOrigin, credentials: true }));
app.use(express.json());

const store = new MemoryStore();
const timers = new RoomTimers();

app.get("/health", (_, res) =>
  res.json({ ok: true, service: "unmasked-server", rooms: store.size() }),
);

function getLanIPv4(): string | null {
  const nets = networkInterfaces();
  for (const entries of Object.values(nets)) {
    for (const entry of entries ?? []) {
      if (entry.family === "IPv4" && !entry.internal) {
        return entry.address;
      }
    }
  }
  return null;
}

app.get("/network", (_, res) => res.json({ lanHost: getLanIPv4() }));

app.get("/daily", (_, res) =>
  res.json({
    challenge: getDailyChallenge(),
    leaderboard: getDailyLeaderboard(),
  }),
);

const http = createServer(app);
const io = new Server<ClientToServerEvents, ServerToClientEvents>(http, {
  cors: { origin: corsOrigin, credentials: true },
});

const ctx = new ServerContext(io, store, timers);

io.on("connection", (socket) => {
  registerRoomHandlers(ctx, socket);
  registerChatHandlers(ctx, socket);
  registerVoteHandlers(ctx, socket);
  registerInterrogateHandlers(ctx, socket);
  registerSocialHandlers(ctx, socket);
});

setInterval(() => {
  const removed = store.sweepInactive(ROOM_IDLE_TTL_MS);
  for (const code of removed) {
    timers.clearRoom(code);
  }
}, 5 * 60 * 1000).unref();

const port = Number(process.env.PORT || 4000);
http.listen(port, () => console.log(`UNMASKED server listening on ${port}`));
