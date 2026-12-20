import { z } from "zod";

export const MASK_TYPES = [
  "domino",
  "fox",
  "owl",
  "moth",
  "crescent",
  "harlequin",
  "beak",
  "stag",
] as const;

export type MaskType = (typeof MASK_TYPES)[number];

export const ACCESSORY_TYPES = ["none", "tophat", "feather", "rose"] as const;

export type AccessoryType = (typeof ACCESSORY_TYPES)[number];

export type GuestPalette = {
  id: string;
  label: string;
  coat: string;
  coatDark: string;
  trim: string;
  mask: string;
  accent: string;
};

export const GUEST_PALETTES: GuestPalette[] = [
  { id: "crimson", label: "Velvet Crimson", coat: "#7c1d2b", coatDark: "#4e111b", trim: "#d8b26a", mask: "#f3ead8", accent: "#c93b4b" },
  { id: "midnight", label: "Midnight Indigo", coat: "#243058", coatDark: "#151d38", trim: "#c5d3ef", mask: "#e9effa", accent: "#5d7ce0" },
  { id: "emerald", label: "Moss Emerald", coat: "#1e4b3c", coatDark: "#122e25", trim: "#d9b978", mask: "#f1ebd8", accent: "#3ba882" },
  { id: "plum", label: "Gilded Plum", coat: "#4b254f", coatDark: "#2d1431", trim: "#e6b8d8", mask: "#f5edf3", accent: "#a85cb0" },
  { id: "amber", label: "Burnished Amber", coat: "#7a4d1b", coatDark: "#4d2f0e", trim: "#f5d796", mask: "#faf1dc", accent: "#d9923b" },
  { id: "slate", label: "Ash Slate", coat: "#3b4250", coatDark: "#242833", trim: "#a8c5db", mask: "#eaedf2", accent: "#6e88a6" },
  { id: "ivory", label: "Ghost Ivory", coat: "#b5ac9a", coatDark: "#7a7262", trim: "#463f36", mask: "#fffaf0", accent: "#d9ccb4" },
  { id: "cobalt", label: "Moonlit Cobalt", coat: "#1b4568", coatDark: "#102a42", trim: "#8ad4eb", mask: "#ebf6fa", accent: "#3ca1d4" },
  { id: "burgundy", label: "Port Wine", coat: "#571c28", coatDark: "#360f17", trim: "#d498a2", mask: "#f4e6e8", accent: "#9e3d4f" },
  { id: "ochre", label: "Antique Gold", coat: "#6e5c21", coatDark: "#423711", trim: "#f2e19e", mask: "#faf5df", accent: "#c7a83d" },
  { id: "teal", label: "Peacock Teal", coat: "#184f57", coatDark: "#0e3136", trim: "#c9b37e", mask: "#e8f2f2", accent: "#37a3ad" },
  { id: "obsidian", label: "Candle Obsidian", coat: "#28242b", coatDark: "#17141a", trim: "#d4af64", mask: "#ebe3d5", accent: "#8c6977" },
];

export type Appearance = {
  mask: MaskType;
  paletteId: string;
  accessory: AccessoryType;
  silhouette: "coat" | "gown";
};

export const PALETTE_IDS = GUEST_PALETTES.map((p) => p.id) as [string, ...string[]];

export const appearanceSchema = z.object({
  mask: z.enum(MASK_TYPES),
  paletteId: z.string().refine((id) => GUEST_PALETTES.some((p) => p.id === id), {
    message: "Invalid palette",
  }),
  accessory: z.enum(ACCESSORY_TYPES),
  silhouette: z.enum(["coat", "gown"]).default("coat"),
});

export const DEFAULT_APPEARANCE: Appearance = {
  mask: "domino",
  paletteId: "crimson",
  accessory: "none",
  silhouette: "coat",
};

export function getPalette(paletteId: string): GuestPalette {
  return GUEST_PALETTES.find((p) => p.id === paletteId) ?? GUEST_PALETTES[0];
}

export function appearanceKey(a: Appearance): string {
  return `${a.mask}:${a.paletteId}:${a.accessory}:${a.silhouette}`;
}

export function randomAppearance(takenKeys: string[] = []): Appearance {
  const taken = new Set(takenKeys);
  for (let attempt = 0; attempt < 16; attempt++) {
    const candidate: Appearance = {
      mask: MASK_TYPES[Math.floor(Math.random() * MASK_TYPES.length)],
      paletteId: GUEST_PALETTES[Math.floor(Math.random() * GUEST_PALETTES.length)].id,
      accessory: ACCESSORY_TYPES[Math.floor(Math.random() * ACCESSORY_TYPES.length)],
      silhouette: Math.random() < 0.5 ? "coat" : "gown",
    };
    if (!taken.has(appearanceKey(candidate))) return candidate;
  }
  return {
    mask: MASK_TYPES[Math.floor(Math.random() * MASK_TYPES.length)],
    paletteId: GUEST_PALETTES[Math.floor(Math.random() * GUEST_PALETTES.length)].id,
    accessory: ACCESSORY_TYPES[Math.floor(Math.random() * ACCESSORY_TYPES.length)],
    silhouette: Math.random() < 0.5 ? "coat" : "gown",
  };
}
