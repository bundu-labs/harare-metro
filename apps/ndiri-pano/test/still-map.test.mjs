import { test } from "node:test";
import assert from "node:assert/strict";
import { frameFor, readTile, work } from "../public/still-map.js";

// One line and one triangle, written by vt-pbf 3.
const TILE = Buffer.from(
  "GpEBeAIKBXJvYWRzKIAgEhYSCAAAAQECAgMDGAIiCAkAgCAKgEAAEhYSAgQEGAMiDgmAIIAgEoAQtQ0Atg0PEhISCAAAAQECAgMDGAIiBAkAgCAaBG5hbWUaBWxhbmVzGgZvbmV3YXkaBWdyYWRlGgRraW5kIgkKB01haW4gUmQiAigCIgI4ASICMAUiBgoEcGFyaw==",
  "base64",
);

test("reads the shapes and tags in a piece of the map", () => {
  const [line, area] = readTile(new Uint8Array(TILE)).roads;
  assert.equal(line.type, "LineString");
  assert.deepEqual(line.tags, {
    name: "Main Rd",
    lanes: 2,
    oneway: true,
    grade: -3,
  });
  assert.deepEqual(line.lines, [
    [
      [0, 0.5],
      [1, 0.5],
    ],
  ]);
  assert.equal(area.type, "Polygon");
  assert.deepEqual(area.lines[0][0], area.lines[0].at(-1));
});

test("works out the style's rules", () => {
  const road = { type: "LineString", tags: { kind: "minor_road", rank: 2 } };
  const is = (rule, zoom = 15) => work(rule, road, zoom);
  assert.equal(is(["all", ["!has", "is_tunnel"], ["==", "kind", "x"]]), false);
  assert.equal(is(["in", "kind", "x", "minor_road"]), true);
  assert.equal(is(["==", "$type", "Polygon"]), false);
  assert.equal(is(["<=", "rank", 2]), true);
  assert.equal(is(["in", ["get", "kind"], ["literal", ["minor_road"]]]), true);
  assert.equal(is(["match", ["get", "kind"], ["a", "minor_road"], 1, 0]), 1);
  assert.equal(
    is(["case", ["has", "x"], 1, ["==", ["get", "rank"], 2], 5, 0]),
    5,
  );
  assert.deepEqual(
    is(["step", ["zoom"], ["literal", [2, 0]], 4, ["literal", [2, 1]]]),
    [2, 1],
  );
  const width = [
    "interpolate",
    ["exponential", 1.6],
    ["zoom"],
    11,
    0,
    15,
    2,
    18,
    11,
  ];
  assert.equal(is(width), 2);
  assert.equal(is(width, 20), 11);
  assert.ok(is(width, 16) > 2 && is(width, 16) < 5);
  assert.deepEqual(is([3, 2]), [3, 2]);
});

test("frames the spot and its landmarks", () => {
  const near = { lat: -17.9027, lng: 30.9426 };
  const far = { lat: -17.9056, lng: 30.945 };
  const { size, left, top } = frameFor([near, far], 390, 337);
  const x = (near.lng / 360 + 0.5) * size - left;
  assert.ok(x > 45 && x < 195);
  assert.ok(Number.isFinite(top));
  // One spot alone is not zoomed in past the streets around it.
  assert.equal(frameFor([near], 390, 337).size, 512 * 2 ** 16);
});
