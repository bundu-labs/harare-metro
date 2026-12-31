import { test } from "node:test";
import assert from "node:assert/strict";
import { placeOf } from "../public/card-deck.js";

const places = (count) =>
  Array.from({ length: count }, (_, depth) => placeOf(depth, count));

test("one card is in front, and the one before it is the one just turned", () => {
  assert.deepEqual(places(5), ["front", "next", "after", "waiting", "turned"]);
  assert.deepEqual(places(3), ["front", "next", "turned"]);
  assert.deepEqual(places(2), ["front", "next"]);
});
