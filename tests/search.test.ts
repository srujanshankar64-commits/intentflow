import { test } from "node:test";
import assert from "node:assert/strict";
import { Trie } from "../src/lib/search/trie";
import { normalize } from "../src/lib/search/normalize";
import { searchIndex } from "../src/lib/search/service";
import { demoCatalogue } from "../src/lib/search/catalogue";
import { fullScan, runBenchmark } from "../src/lib/search/benchmark";
import { retrieveIntent } from "../src/lib/search/intent";
const make = (id: string, text: string, popularity = 0) => ({ id, text, normalizedText: normalize(text), popularity, category: "shopping" as const, tags: [] });
test("insertion, prefix matching, no match and constant-time subtree count", () => {
  const trie = new Trie([make("1", "Camera"), make("2", "Camcorder"), make("3", "Coffee")]);
  assert.equal(trie.size, 3); assert.equal(trie.count("CAM"), 2);
  assert.deepEqual(trie.search("cam").entries.map(e => e.text), ["Camcorder", "Camera"]);
  assert.equal(trie.search("zzz").entries.length, 0);
  assert.equal(trie.search(123).nodesVisited, 0); assert.equal(trie.count(null), 0);
  assert.equal(trie.search("").entries.length, 3);
});
test("normalizes Unicode compatibility, case and whitespace without mutating input", () => {
  const entry = make("1", "  ＣＡＭＥＲＡ   Lens  ");
  const trie = new Trie([entry]);
  assert.equal(trie.search(" CAMERA   L").entries[0].id, "1");
  assert.equal(entry.text, "  ＣＡＭＥＲＡ   Lens  ");
});
test("ID upserts move nodes, update ranks and keep duplicate labels with different IDs", () => {
  const trie = new Trie([make("1", "Camera", 5), make("2", "Camera", 4)]);
  trie.insert(make("1", "Coffee", 10));
  assert.equal(trie.size, 2); assert.equal(trie.count("cam"), 1); assert.equal(trie.count("cof"), 1);
  trie.insert(make("2", "Coffee", 11));
  assert.equal(trie.count("cam"), 0);
  assert.deepEqual(trie.search("").entries.map(e => e.id), ["2", "1"]);
  assert.equal(trie.remove("2"), true); assert.equal(trie.remove("missing"), false);
  trie.rebuild([make("3", "New")]); assert.equal(trie.size, 1); assert.equal(trie.count("cof"), 0);
});
test("rejects invalid records without deleting an existing entry", () => {
  const trie = new Trie([make("1", "Valid")]);
  assert.equal(trie.insert(make("1", " ")), false);
  assert.equal(trie.insert(make("", "Text")), false);
  assert.equal(trie.insert(make("2", "Text", NaN)), false);
  assert.equal(trie.insert(make("3", "Text", -1)), false);
  assert.equal(trie.insert(make("4", "a".repeat(257))), false);
  assert.equal(trie.count(""), 1);
});
test("popularity ties use normalized text then ID; returned records cannot corrupt the index", () => {
  const trie = new Trie([make("b", "Beta", 5), make("a", "Beta", 5), make("c", "Alpha", 5), make("d", "Zebra", 9)]);
  const found = trie.search("");
  assert.deepEqual(found.entries.map(e => e.id), ["d", "c", "a", "b"]);
  found.entries[0].text = "corrupted"; found.entries[0].tags.push("new");
  assert.equal(trie.search("z").entries[0].text, "Zebra");
  assert.equal(trie.search("z").entries[0].tags.length, 0);
});
test("actual node/entry counts for a small, hand-checkable index", () => {
  const trie = new Trie([make("1", "cat"), make("2", "car"), make("3", "dog")]);
  assert.equal(trie.search("ca").nodesVisited, 5); // root, c, a, t, r
  assert.equal(trie.search("ca").entriesExamined, 2);
  assert.equal(trie.search("z").nodesVisited, 1);
  assert.equal(trie.search("").nodesVisited, 8);
  assert.equal(fullScan([make("1", "cat"), make("2", "dog")], "z").entriesExamined, 2);
});
test("pagination retrieves every match once and total remains independent of page size", () => {
  const trie = new Trie(demoCatalogue);
  const ids: string[] = []; let offset: number | null = 0;
  while (offset !== null) {
    const response = searchIndex(trie, "cam", offset, 2, "demo", "test");
    assert.equal(response.totalMatches, 7); assert.ok(response.returned <= 2);
    ids.push(...response.results.map(e => e.id)); offset = response.nextOffset;
  }
  assert.equal(new Set(ids).size, 7);
  const beyond = searchIndex(trie, "cam", 999, 2, "demo", "test");
  assert.equal(beyond.returned, 0); assert.equal(beyond.totalMatches, 7); assert.equal(beyond.nextOffset, null);
});
for (const size of [100, 1000, 10000, 50000]) {
  test(`benchmark equivalence and measured counts at ${size} entries`, () => {
    for (const prefix of ["cam", "  PHONE  ", "", "absent"]) {
      const run = runBenchmark(size, prefix);
      assert.equal(run.equivalent, true); assert.equal(run.scan.entriesExamined, size);
      assert.equal(run.trie.entriesExamined, run.totalMatches);
      assert.equal(run.entryExaminationsAvoided, size - run.totalMatches);
      assert.ok(run.trie.durationMs >= 0 && run.scan.durationMs >= 0 && run.indexBuildMs >= 0);
    }
  });
}
test("intent retrieval requires all terms and never invents records or mixes categories", () => {
  const result = retrieveIntent(demoCatalogue, { category: "shopping", terms: ["phone", "camera"] });
  assert.equal(result.length, 2);
  assert.ok(result.every(e => demoCatalogue.some(original => original.id === e.id)));
  assert.deepEqual(retrieveIntent(demoCatalogue, { category: "food", terms: ["phone"] }), []);
});
test("intent retrieval matches canonical term equivalents without weakening category or price filters", () => {
  const shoes = retrieveIntent(demoCatalogue, { category: "shopping", terms: ["running shoes", "footwear"], maxPriceInr: 2000 });
  assert.deepEqual(shoes.map(e => e.text), ["Running shoes"]);
  assert.equal(shoes[0].priceInr, 1799);
  assert.deepEqual(retrieveIntent(demoCatalogue, { category: "shopping", terms: ["running shoes", "footwear"], maxPriceInr: 1000 }), []);
  assert.deepEqual(retrieveIntent(demoCatalogue, { category: "food", terms: ["running shoes", "footwear"], maxPriceInr: 2000 }), []);
  assert.deepEqual(retrieveIntent(demoCatalogue, { category: "shopping", terms: ["running shoes", "nonexistent"], maxPriceInr: 2000 }), []);
});
test("regression: Gemini intent with overlapping terms matches Running shoes while preserving strict independent terms and filters", () => {
  const result = retrieveIntent(demoCatalogue, {
    category: "shopping",
    terms: ["running shoes", "footwear", "sports shoes"],
    maxPriceInr: 2000,
  });
  assert.deepEqual(result.map(e => e.text), ["Running shoes"]);
  assert.equal(result[0].priceInr, 1799);

  // Rule 1: Independent concepts remain strictly conjunctive
  assert.deepEqual(
    retrieveIntent(demoCatalogue, { category: "shopping", terms: ["phone", "camera"] }).map(e => e.text),
    ["Camera phone", "Phone with optical zoom"],
  );

  // Rule 3: An unrelated/missing concept is never made optional by a matching term
  assert.deepEqual(
    retrieveIntent(demoCatalogue, { category: "shopping", terms: ["running shoes", "nonexistent"], maxPriceInr: 2000 }),
    [],
  );

  // Rule 4: Category and maxPriceInr filters remain strict
  assert.deepEqual(
    retrieveIntent(demoCatalogue, { category: "shopping", terms: ["running shoes", "footwear", "sports shoes"], maxPriceInr: 1000 }),
    [],
  );
  assert.deepEqual(
    retrieveIntent(demoCatalogue, { category: "food", terms: ["running shoes", "footwear", "sports shoes"], maxPriceInr: 2000 }),
    [],
  );
});
