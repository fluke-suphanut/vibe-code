// Photos bundled under public/images; sources and licences are in public/images/CREDITS.md.
// Static maps so client and server components can import this without touching the filesystem.

/** Item codes (mock-data/master.json) that have a photo at /images/items/<code>.webp. */
const ITEM_CODES = [
  "PORK-MINCED",
  "CHICKEN-BREAST",
  "SHRIMP",
  "SQUID",
  "EGG",
  "JASMINE-RICE",
  "RICE-NOODLE",
  "HOLY-BASIL",
  "GARLIC",
  "BIRD-CHILI",
  "LEMONGRASS",
  "GALANGAL",
  "KAFFIR-LIME-LEAF",
  "LIME",
  "STRAW-MUSHROOM",
  "BEAN-SPROUT",
  "CHIVES",
  "TOFU",
  "FISH-SAUCE",
  "OYSTER-SAUCE",
  "PALM-SUGAR",
  "TAMARIND",
  "NAM-PRIK-PAO",
  "COCONUT-MILK",
  "VEG-OIL",
  "PEANUT",
] as const;

/** Recipe codes (mock-data/recipes.json) that have a photo at /images/recipes/<code>.webp. */
const RECIPE_CODES = [
  "R-KAPRAO",
  "R-PADTHAI",
  "R-TOMYUM",
  "R-TOMKHA",
  "R-FRIEDRICE",
  "R-RICE",
  "R-OMELETTE",
] as const;

export const ITEM_IMAGES: Readonly<Record<string, string>> = Object.fromEntries(
  ITEM_CODES.map((code) => [code, `/images/items/${code}.webp`]),
);

export const RECIPE_IMAGES: Readonly<Record<string, string>> = Object.fromEntries(
  RECIPE_CODES.map((code) => [code, `/images/recipes/${code}.webp`]),
);

/** Square 320×320 photo of the raw ingredient, or null when the UI should fall back to an icon. */
export function itemImage(code: string): string | null {
  return Object.hasOwn(ITEM_IMAGES, code) ? ITEM_IMAGES[code] : null;
}

/** 800×500 (16:10) photo of the finished dish, or null when there is none. */
export function recipeImage(code: string): string | null {
  return Object.hasOwn(RECIPE_IMAGES, code) ? RECIPE_IMAGES[code] : null;
}

/** Dark 1600 px wide background for the sign-in page; white text reads well on it. */
export const LOGIN_HERO = "/images/hero/login.webp";

/** Calm 800×500 photos for empty states. */
export const EMPTY_IMAGES = {
  pantry: "/images/empty/pantry.webp",
  delivery: "/images/empty/delivery.webp",
  kitchen: "/images/empty/kitchen.webp",
} as const;
