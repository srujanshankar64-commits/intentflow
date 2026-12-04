import { normalize } from "./normalize";
import type { Category, SearchEntry } from "./types";

// Illustrative catalogue, with seed ranking weights. These are not customer metrics.
const rows: [string, Category, number, string[]][] = [
  ["Camera phone", "shopping", 95, ["phone", "camera", "photography"]],
  ["Camera lens", "shopping", 80, ["camera", "photography"]],
  ["Camera tripod", "shopping", 72, ["camera", "photography"]],
  ["Camera bag", "shopping", 62, ["camera", "travel"]],
  ["Camera memory card", "shopping", 58, ["camera", "storage"]],
  ["Camera cleaning kit", "shopping", 42, ["camera", "accessory"]],
  ["Camera strap", "shopping", 35, ["camera", "accessory"]],
  ["Canvas backpack", "shopping", 50, ["travel", "bag"]],
  ["Phone with optical zoom", "shopping", 90, ["phone", "camera", "photography"]],
  ["Phone case", "shopping", 70, ["phone", "accessory"]],
  ["Wireless headphones", "shopping", 88, ["audio", "headphones"]],
  ["Running shoes", "shopping", 85, ["fitness", "shoes"]],
  ["Laptop stand", "shopping", 60, ["desk", "computer"]],
  ["Mechanical keyboard", "shopping", 65, ["desk", "computer"]],
  ["Vegetable biryani", "food", 92, ["rice", "vegetarian", "dinner"]],
  ["Chicken biryani", "food", 96, ["rice", "chicken", "dinner"]],
  ["Paneer tikka", "food", 85, ["vegetarian", "dinner"]],
  ["Masala dosa", "food", 84, ["vegetarian", "breakfast"]],
  ["Margherita pizza", "food", 80, ["vegetarian", "pizza"]],
  ["Cold coffee", "food", 75, ["coffee", "drink"]],
  ["Cappuccino", "food", 70, ["coffee", "drink"]],
  ["Caramel latte", "food", 65, ["coffee", "drink"]],
  ["Classical piano", "music", 85, ["piano", "instrumental", "focus"]],
  ["Calm acoustic", "music", 80, ["acoustic", "relax"]],
  ["Carnatic essentials", "music", 70, ["classical", "indian"]],
  ["Lo-fi study", "music", 90, ["focus", "instrumental"]],
  ["Jazz for evenings", "music", 75, ["jazz", "relax"]],
  ["Indie discoveries", "music", 60, ["indie", "discovery"]],
  ["Workout beats", "music", 78, ["fitness", "energetic"]],
  ["Ambient soundscapes", "music", 68, ["ambient", "focus"]],
];
export const demoCatalogue: SearchEntry[] = rows.map(([text, category, popularity, tags], index) => ({
  id: `00000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
  text, category, popularity, tags, normalizedText: normalize(text),
  priceInr: ({ "Running shoes": 1799, "Wireless headphones": 1499, "Canvas backpack": 1299, "Camera bag": 899 } as Record<string, number>)[text] ?? null,
}));
