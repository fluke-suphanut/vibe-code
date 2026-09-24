import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  EMPTY_IMAGES,
  ITEM_IMAGES,
  LOGIN_HERO,
  RECIPE_IMAGES,
  itemImage,
  recipeImage,
} from "./images";

const root = join(__dirname, "..", "..");
const readJson = (file: string) => JSON.parse(readFileSync(join(root, "mock-data", file), "utf8"));
const itemCodes: string[] = readJson("master.json").items.map((i: { code: string }) => i.code);
const recipeCodes: string[] = readJson("recipes.json").recipes.map((r: { code: string }) => r.code);
const onDisk = (publicPath: string) => existsSync(join(root, "public", publicPath));

describe("itemImage / recipeImage", () => {
  it("every mock-data item has a photo", () => {
    expect(itemCodes.length).toBeGreaterThan(0);
    for (const code of itemCodes) expect(itemImage(code), code).toBe(`/images/items/${code}.webp`);
  });

  it("every mock-data recipe has a photo", () => {
    expect(recipeCodes.length).toBeGreaterThan(0);
    for (const code of recipeCodes) expect(recipeImage(code), code).toBe(`/images/recipes/${code}.webp`);
  });

  it("an unknown code resolves to null so the UI falls back to an icon", () => {
    expect(itemImage("NOT-AN-ITEM")).toBeNull();
    expect(itemImage("toString")).toBeNull();
    expect(recipeImage("R-NOPE")).toBeNull();
  });
});

describe("image files", () => {
  const paths = [
    ...Object.values(ITEM_IMAGES),
    ...Object.values(RECIPE_IMAGES),
    LOGIN_HERO,
    ...Object.values(EMPTY_IMAGES),
  ];

  it.each(paths)("%s exists under public/", (path) => {
    expect(onDisk(path)).toBe(true);
  });

  it("every file is credited in CREDITS.md", () => {
    const credits = readFileSync(join(root, "public", "images", "CREDITS.md"), "utf8");
    for (const path of paths) expect(credits, path).toContain(path.replace(/^\//, ""));
  });
});
