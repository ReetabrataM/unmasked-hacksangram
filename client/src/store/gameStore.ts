import { create } from "zustand";
import type {
  ErrandStation,
  PublicRoom,
  RoomId,
  Sighting,
  WorldSnapshot,
} from "@unmasked/shared";

export type NearbyPrompt =
  | { kind: "errand"; station: ErrandStation }
  | { kind: "bell"; canRing: boolean; reason?: string }
  | { kind: "guest"; guestId: string; guestName: string }
  | null;

type GameBridgeState = {
  room: PublicRoom | null;
  playerId: string;
  latestSnapshot: WorldSnapshot | null;
  eveningMeter: number;
  eveningGoal: number;
  sightings: Sighting[];
  currentRoomId: RoomId;
  nearbyPrompt: NearbyPrompt;
  activeErrand: ErrandStation | null;
  activeDialogueTargetId: string | null;
  showRoomLog: boolean;
  inputPaused: boolean;
  reducedEffects: boolean;
  joystickVec: { dx: number; dy: number };
  bellShakeAt: number;
  setRoom: (room: PublicRoom | null) => void;
  setPlayerId: (id: string) => void;
  setSnapshot: (snap: WorldSnapshot) => void;
  setMeter: (value: number, goal: number) => void;
  setSightings: (items: Sighting[]) => void;
  setCurrentRoomId: (roomId: RoomId) => void;
  setNearbyPrompt: (prompt: NearbyPrompt) => void;
  setActiveErrand: (station: ErrandStation | null) => void;
  setActiveDialogueTargetId: (targetId: string | null) => void;
  setShowRoomLog: (show: boolean) => void;
  setInputPaused: (paused: boolean) => void;
  toggleReducedEffects: () => void;
  setJoystickVec: (dx: number, dy: number) => void;
  triggerBellShake: () => void;
};

const REDUCED_KEY = "unmasked.reducedEffects";

export const useGameStore = create<GameBridgeState>((set) => ({
  room: null,
  playerId: "",
  latestSnapshot: null,
  eveningMeter: 0,
  eveningGoal: 100,
  sightings: [],
  currentRoomId: "foyer",
  nearbyPrompt: null,
  activeErrand: null,
  activeDialogueTargetId: null,
  showRoomLog: false,
  inputPaused: false,
  reducedEffects: (() => {
    try {
      return window.localStorage.getItem(REDUCED_KEY) === "1";
    } catch {
      return false;
    }
  })(),
  joystickVec: { dx: 0, dy: 0 },
  bellShakeAt: 0,
  setRoom: (room) =>
    set((s) => ({
      room,
      eveningMeter: room ? room.eveningMeter : s.eveningMeter,
      eveningGoal: room ? room.eveningGoal : s.eveningGoal,
      sightings: room ? room.mySightings : s.sightings,
    })),
  setPlayerId: (playerId) => set({ playerId }),
  setSnapshot: (latestSnapshot) => set({ latestSnapshot }),
  setMeter: (eveningMeter, eveningGoal) => set({ eveningMeter, eveningGoal }),
  setSightings: (sightings) => set({ sightings }),
  setCurrentRoomId: (currentRoomId) => set({ currentRoomId }),
  setNearbyPrompt: (nearbyPrompt) =>
    set((s) => {
      const prev = s.nearbyPrompt;
      if (prev === nearbyPrompt) return s;
      if (prev && nearbyPrompt && prev.kind === nearbyPrompt.kind) {
        if (prev.kind === "guest" && nearbyPrompt.kind === "guest" && prev.guestId === nearbyPrompt.guestId) {
          return s;
        }
        if (
          prev.kind === "errand" &&
          nearbyPrompt.kind === "errand" &&
          prev.station.id === nearbyPrompt.station.id
        ) {
          return s;
        }
        if (
          prev.kind === "bell" &&
          nearbyPrompt.kind === "bell" &&
          prev.canRing === nearbyPrompt.canRing &&
          prev.reason === nearbyPrompt.reason
        ) {
          return s;
        }
      }
      return { nearbyPrompt };
    }),
  setActiveErrand: (activeErrand) =>
    set((s) => ({
      activeErrand,
      activeDialogueTargetId: activeErrand ? null : s.activeDialogueTargetId,
      inputPaused: Boolean(activeErrand || s.activeDialogueTargetId),
    })),
  setActiveDialogueTargetId: (activeDialogueTargetId) =>
    set((s) => ({
      activeDialogueTargetId,
      activeErrand: activeDialogueTargetId ? null : s.activeErrand,
      inputPaused: Boolean(activeDialogueTargetId || s.activeErrand),
    })),
  setShowRoomLog: (showRoomLog) => set({ showRoomLog }),
  setInputPaused: (inputPaused) => set({ inputPaused }),
  toggleReducedEffects: () =>
    set((s) => {
      const next = !s.reducedEffects;
      try {
        window.localStorage.setItem(REDUCED_KEY, next ? "1" : "0");
      } catch {
        // ignore storage errors
      }
      return { reducedEffects: next };
    }),
  setJoystickVec: (dx, dy) => set({ joystickVec: { dx, dy } }),
  triggerBellShake: () => set({ bellShakeAt: Date.now() }),
}));
