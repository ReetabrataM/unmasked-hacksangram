export const TILE_SIZE = 32;
export const MAP_COLS = 40;
export const MAP_ROWS = 28;
export const WORLD_WIDTH = MAP_COLS * TILE_SIZE; // 1280
export const WORLD_HEIGHT = MAP_ROWS * TILE_SIZE; // 896

export type RoomId =
  | "ballroom"
  | "library"
  | "conservatory"
  | "study"
  | "clocktower"
  | "kitchen"
  | "cellar"
  | "foyer"
  | "gallery";

export type FloorStyle = "marble" | "wood" | "stone" | "carpet" | "conservatory";

export type Rect = {
  x: number;
  y: number;
  w: number;
  h: number;
};

export type ManorRoom = {
  id: RoomId;
  name: string;
  floor: FloorStyle;
  bounds: Rect; // pixel coords
  labelAt: { x: number; y: number };
  tint: string;
};

export type ErrandKind =
  | "portraits"
  | "wine"
  | "candelabras"
  | "clock"
  | "letters"
  | "cellar";

export type ErrandStation = {
  id: string;
  kind: ErrandKind;
  label: string;
  roomId: RoomId;
  x: number;
  y: number;
  radius: number;
  minDurationMs: number;
};

export type Waypoint = {
  id: string;
  x: number;
  y: number;
  roomId: RoomId;
  neighbors: string[];
};

export type PropItem = {
  kind:
    | "bookshelf"
    | "table_round"
    | "table_long"
    | "plant"
    | "barrel"
    | "clock_case"
    | "desk"
    | "sofa"
    | "foyer_door"
    | "chandelier_mark"
    | "pillar";
  x: number;
  y: number;
  w: number;
  h: number;
  solid?: boolean;
};

const t = (n: number) => n * TILE_SIZE;

export const MANOR_ROOMS: ManorRoom[] = [
  {
    id: "library",
    name: "Library",
    floor: "wood",
    bounds: { x: t(1), y: t(1), w: t(11), h: t(7) },
    labelAt: { x: t(6.5), y: t(2.2) },
    tint: "#433127",
  },
  {
    id: "conservatory",
    name: "Conservatory",
    floor: "conservatory",
    bounds: { x: t(13), y: t(1), w: t(13), h: t(7) },
    labelAt: { x: t(19.5), y: t(2.2) },
    tint: "#243a35",
  },
  {
    id: "study",
    name: "Study",
    floor: "wood",
    bounds: { x: t(27), y: t(1), w: t(12), h: t(7) },
    labelAt: { x: t(33), y: t(2.2) },
    tint: "#3e2c26",
  },
  {
    id: "clocktower",
    name: "Clock Tower",
    floor: "stone",
    bounds: { x: t(1), y: t(9), w: t(9), h: t(10) },
    labelAt: { x: t(5.5), y: t(10.5) },
    tint: "#2f333e",
  },
  {
    id: "ballroom",
    name: "Grand Ballroom",
    floor: "marble",
    bounds: { x: t(11), y: t(9), w: t(17), h: t(10) },
    labelAt: { x: t(19.5), y: t(10.6) },
    tint: "#342a3c",
  },
  {
    id: "kitchen",
    name: "Kitchen",
    floor: "stone",
    bounds: { x: t(29), y: t(9), w: t(10), h: t(10) },
    labelAt: { x: t(34), y: t(10.5) },
    tint: "#3b3530",
  },
  {
    id: "cellar",
    name: "Wine Cellar",
    floor: "stone",
    bounds: { x: t(1), y: t(20), w: t(11), h: t(7) },
    labelAt: { x: t(6.5), y: t(21.4) },
    tint: "#241e26",
  },
  {
    id: "foyer",
    name: "Front Foyer",
    floor: "carpet",
    bounds: { x: t(13), y: t(20), w: t(13), h: t(7) },
    labelAt: { x: t(19.5), y: t(21.4) },
    tint: "#3f1f28",
  },
  {
    id: "gallery",
    name: "East Gallery",
    floor: "wood",
    bounds: { x: t(27), y: t(20), w: t(12), h: t(7) },
    labelAt: { x: t(33), y: t(21.4) },
    tint: "#362b2c",
  },
];

// Wall rectangles (in pixels). Every interior wall leaves a generous 3-tile (96px) doorway.
const wallRect = (col: number, row: number, cols: number, rows: number): Rect => ({
  x: t(col),
  y: t(row),
  w: t(cols),
  h: t(rows),
});

export const WALLS: Rect[] = [
  // Outer perimeter
  wallRect(0, 0, MAP_COLS, 1),
  wallRect(0, MAP_ROWS - 1, MAP_COLS, 1),
  wallRect(0, 0, 1, MAP_ROWS),
  wallRect(MAP_COLS - 1, 0, 1, MAP_ROWS),

  // Horizontal divider between row 1 and row 2 (y=8, height 1)
  // Openings: Library<->ClockTower (x=5..7), Conservatory<->Ballroom (x=18..20), Study<->Kitchen (x=32..34)
  wallRect(1, 8, 4, 1),
  wallRect(8, 8, 10, 1),
  wallRect(21, 8, 11, 1),
  wallRect(35, 8, 4, 1),

  // Horizontal divider between row 2 and row 3 (y=19, height 1)
  // Openings: ClockTower<->Cellar (x=5..7), Ballroom<->Foyer (x=18..20), Kitchen<->Gallery (x=32..34)
  wallRect(1, 19, 4, 1),
  wallRect(8, 19, 10, 1),
  wallRect(21, 19, 11, 1),
  wallRect(35, 19, 4, 1),

  // Vertical divider x=12 between Library/Conservatory and Cellar/Foyer
  // Openings: y=4..6 (top) and y=22..24 (bottom)
  wallRect(12, 1, 1, 3),
  wallRect(12, 7, 1, 1),
  wallRect(12, 20, 1, 2),
  wallRect(12, 25, 1, 2),

  // Vertical divider x=26 between Conservatory/Study and Foyer/Gallery
  // Openings: y=4..6 (top) and y=22..24 (bottom)
  wallRect(26, 1, 1, 3),
  wallRect(26, 7, 1, 1),
  wallRect(26, 20, 1, 2),
  wallRect(26, 25, 1, 2),

  // Vertical divider x=10 between ClockTower and Ballroom (y=9..18)
  // Opening: y=13..15
  wallRect(10, 9, 1, 4),
  wallRect(10, 16, 1, 3),

  // Vertical divider x=28 between Ballroom and Kitchen (y=9..18)
  // Opening: y=13..15
  wallRect(28, 9, 1, 4),
  wallRect(28, 16, 1, 3),
];

export const BELL_POSITION = {
  x: t(19.5),
  y: t(14),
  radius: 68,
  roomId: "ballroom" as RoomId,
};

export const FOYER_DOOR = {
  x: t(19.5),
  y: t(26.5),
  w: t(3),
  h: t(0.9),
};

export const ERRAND_STATIONS: ErrandStation[] = [
  {
    id: "errand_portraits",
    kind: "portraits",
    label: "Match the Portraits",
    roomId: "library",
    x: t(3.2),
    y: t(3.4),
    radius: 56,
    minDurationMs: 1200,
  },
  {
    id: "errand_candelabras",
    kind: "candelabras",
    label: "Light the Candelabras",
    roomId: "conservatory",
    x: t(19.5),
    y: t(4.2),
    radius: 56,
    minDurationMs: 1200,
  },
  {
    id: "errand_letters",
    kind: "letters",
    label: "Sort the Letters",
    roomId: "study",
    x: t(35.2),
    y: t(3.6),
    radius: 56,
    minDurationMs: 1200,
  },
  {
    id: "errand_clock",
    kind: "clock",
    label: "Wind the Clock",
    roomId: "clocktower",
    x: t(3.2),
    y: t(14),
    radius: 56,
    minDurationMs: 1200,
  },
  {
    id: "errand_wine",
    kind: "wine",
    label: "Pour the Wine",
    roomId: "kitchen",
    x: t(35.8),
    y: t(14),
    radius: 56,
    minDurationMs: 1200,
  },
  {
    id: "errand_cellar",
    kind: "cellar",
    label: "Check the Vintage",
    roomId: "cellar",
    x: t(3.4),
    y: t(23.5),
    radius: 56,
    minDurationMs: 1200,
  },
];

// Decorative props (some solid for richer room shape; never block doors)
export const PROPS: PropItem[] = [
  // Library bookshelves
  { kind: "bookshelf", x: t(2), y: t(1.1), w: t(4), h: t(1.1), solid: true },
  { kind: "bookshelf", x: t(7.5), y: t(1.1), w: t(3.5), h: t(1.1), solid: true },
  { kind: "sofa", x: t(7.5), y: t(5.4), w: t(3), h: t(1.1), solid: true },
  // Conservatory plants
  { kind: "plant", x: t(14), y: t(1.6), w: t(1.4), h: t(1.4), solid: true },
  { kind: "plant", x: t(24), y: t(1.6), w: t(1.4), h: t(1.4), solid: true },
  { kind: "plant", x: t(14), y: t(6), w: t(1.2), h: t(1.2), solid: true },
  { kind: "plant", x: t(24.2), y: t(6), w: t(1.2), h: t(1.2), solid: true },
  // Study desk
  { kind: "desk", x: t(33), y: t(1.7), w: t(4), h: t(1.3), solid: true },
  { kind: "bookshelf", x: t(28), y: t(1.1), w: t(3.2), h: t(1.1), solid: true },
  // Clock tower
  { kind: "clock_case", x: t(1.4), y: t(12.2), w: t(1.4), h: t(3.4), solid: true },
  // Ballroom pillars (corner accents)
  { kind: "pillar", x: t(12.2), y: t(10.2), w: t(1.1), h: t(1.1), solid: true },
  { kind: "pillar", x: t(25.7), y: t(10.2), w: t(1.1), h: t(1.1), solid: true },
  { kind: "pillar", x: t(12.2), y: t(16.7), w: t(1.1), h: t(1.1), solid: true },
  { kind: "pillar", x: t(25.7), y: t(16.7), w: t(1.1), h: t(1.1), solid: true },
  // Kitchen
  { kind: "table_long", x: t(34.5), y: t(12), w: t(3.2), h: t(1.4), solid: true },
  { kind: "barrel", x: t(36.5), y: t(16.2), w: t(1.4), h: t(1.4), solid: true },
  // Cellar
  { kind: "barrel", x: t(1.6), y: t(21), w: t(1.4), h: t(1.4), solid: true },
  { kind: "barrel", x: t(1.6), y: t(24.6), w: t(1.4), h: t(1.4), solid: true },
  { kind: "table_round", x: t(7.8), y: t(23), w: t(1.8), h: t(1.8), solid: true },
  // Gallery
  { kind: "sofa", x: t(30), y: t(24.6), w: t(4), h: t(1.1), solid: true },
  { kind: "plant", x: t(36.5), y: t(21.2), w: t(1.3), h: t(1.3), solid: true },
  // Front Foyer door marker
  { kind: "foyer_door", x: FOYER_DOOR.x - FOYER_DOOR.w / 2, y: t(26.1), w: FOYER_DOOR.w, h: t(0.9), solid: false },
];

export const SOLID_OBSTACLES: Rect[] = [
  ...WALLS,
  ...PROPS.filter((p) => p.solid).map(({ x, y, w, h }) => ({ x, y, w, h })),
];

export const CANDLES: Array<{ x: number; y: number; radius: number }> = [
  { x: t(19.5), y: t(14), radius: 150 },
  { x: t(14), y: t(12), radius: 105 },
  { x: t(25), y: t(12), radius: 105 },
  { x: t(14), y: t(16), radius: 105 },
  { x: t(25), y: t(16), radius: 105 },
  { x: t(3.5), y: t(3.8), radius: 105 },
  { x: t(19.5), y: t(4.2), radius: 120 },
  { x: t(35), y: t(4), radius: 105 },
  { x: t(5.5), y: t(14), radius: 110 },
  { x: t(33.5), y: t(14), radius: 115 },
  { x: t(6.5), y: t(23.5), radius: 95 },
  { x: t(19.5), y: t(23.5), radius: 125 },
  { x: t(33), y: t(23.5), radius: 105 },
];

export const MOONLIGHT_WINDOWS: Array<{ x: number; y: number; w: number; h: number }> = [
  { x: t(16), y: t(1), w: t(2), h: t(4.5) },
  { x: t(21), y: t(1), w: t(2), h: t(4.5) },
  { x: t(19.5 - 1), y: t(20.5), w: t(2), h: t(5) },
];

export const BALLROOM_SPAWNS: Array<{ x: number; y: number }> = Array.from(
  { length: 10 },
  (_, i) => {
    const angle = (i / 10) * Math.PI * 2;
    return {
      x: t(19.5) + Math.cos(angle) * 112,
      y: t(14) + Math.sin(angle) * 86,
    };
  },
);

export const FOYER_SPAWNS: Array<{ x: number; y: number }> = [
  { x: t(16.2), y: t(22.6) },
  { x: t(19.5), y: t(22.2) },
  { x: t(22.8), y: t(22.6) },
  { x: t(15.5), y: t(24.6) },
  { x: t(18.0), y: t(24.8) },
  { x: t(21.0), y: t(24.8) },
  { x: t(23.5), y: t(24.6) },
  { x: t(19.5), y: t(23.6) },
  { x: t(17.2), y: t(23.8) },
  { x: t(21.8), y: t(23.8) },
];

// Waypoint graph for AI avatar navigation across every room and doorway
export const WAYPOINTS: Waypoint[] = [
  { id: "wp_lib", x: t(6), y: t(5), roomId: "library", neighbors: ["wp_d_lc", "wp_d_lct"] },
  { id: "wp_d_lc", x: t(12.5), y: t(5), roomId: "library", neighbors: ["wp_lib", "wp_cons"] },
  { id: "wp_cons", x: t(19.5), y: t(5.2), roomId: "conservatory", neighbors: ["wp_d_lc", "wp_d_cs", "wp_d_cb"] },
  { id: "wp_d_cs", x: t(26.5), y: t(5), roomId: "conservatory", neighbors: ["wp_cons", "wp_study"] },
  { id: "wp_study", x: t(33), y: t(5), roomId: "study", neighbors: ["wp_d_cs", "wp_d_sk"] },

  { id: "wp_d_lct", x: t(6), y: t(8.5), roomId: "library", neighbors: ["wp_lib", "wp_ct"] },
  { id: "wp_d_cb", x: t(19.5), y: t(8.5), roomId: "conservatory", neighbors: ["wp_cons", "wp_ball_n"] },
  { id: "wp_d_sk", x: t(33), y: t(8.5), roomId: "study", neighbors: ["wp_study", "wp_kitch"] },

  { id: "wp_ct", x: t(5.8), y: t(14), roomId: "clocktower", neighbors: ["wp_d_lct", "wp_d_ctb", "wp_d_ctc"] },
  { id: "wp_d_ctb", x: t(10.5), y: t(14), roomId: "clocktower", neighbors: ["wp_ct", "wp_ball_w"] },

  { id: "wp_ball_n", x: t(19.5), y: t(11.6), roomId: "ballroom", neighbors: ["wp_d_cb", "wp_ball_w", "wp_ball_e"] },
  { id: "wp_ball_w", x: t(15.2), y: t(14), roomId: "ballroom", neighbors: ["wp_d_ctb", "wp_ball_n", "wp_ball_s"] },
  { id: "wp_ball_e", x: t(23.8), y: t(14), roomId: "ballroom", neighbors: ["wp_d_bk", "wp_ball_n", "wp_ball_s"] },
  { id: "wp_ball_s", x: t(19.5), y: t(16.6), roomId: "ballroom", neighbors: ["wp_ball_w", "wp_ball_e", "wp_d_bf"] },

  { id: "wp_d_bk", x: t(28.5), y: t(14), roomId: "kitchen", neighbors: ["wp_ball_e", "wp_kitch"] },
  { id: "wp_kitch", x: t(33), y: t(14.5), roomId: "kitchen", neighbors: ["wp_d_sk", "wp_d_bk", "wp_d_kg"] },

  { id: "wp_d_ctc", x: t(6), y: t(19.5), roomId: "clocktower", neighbors: ["wp_ct", "wp_cellar"] },
  { id: "wp_d_bf", x: t(19.5), y: t(19.5), roomId: "ballroom", neighbors: ["wp_ball_s", "wp_foyer"] },
  { id: "wp_d_kg", x: t(33), y: t(19.5), roomId: "kitchen", neighbors: ["wp_kitch", "wp_gal"] },

  { id: "wp_cellar", x: t(5.8), y: t(23), roomId: "cellar", neighbors: ["wp_d_ctc", "wp_d_cf"] },
  { id: "wp_d_cf", x: t(12.5), y: t(23), roomId: "cellar", neighbors: ["wp_cellar", "wp_foyer"] },
  { id: "wp_foyer", x: t(19.5), y: t(23.2), roomId: "foyer", neighbors: ["wp_d_bf", "wp_d_cf", "wp_d_fg"] },
  { id: "wp_d_fg", x: t(26.5), y: t(23), roomId: "foyer", neighbors: ["wp_foyer", "wp_gal"] },
  { id: "wp_gal", x: t(33), y: t(22.8), roomId: "gallery", neighbors: ["wp_d_kg", "wp_d_fg"] },
];
