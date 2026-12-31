import { test } from "node:test";
import assert from "node:assert/strict";
import * as w from "../public/where.js";

// Real records from https://api.nyuchi.com/v1/places/nearby, read on December 31, 2026.
// © OpenStreetMap contributors, ODbL 1.0.
const GLEN_VIEW = [
  ["Christ Embassy Glenview", 30.9417465, -17.8999187, "5GJG4W2R+2M"],
  ["Texas Chicken GV3", 30.9410602, -17.9022924, "5GJG3WXR+3C"],
  ["Glenview 3 Shopping Center", 30.9406533, -17.9023747, "5GJG3WXR+37"],
  ["Munyarari Shops", 30.9408428, -17.9027518, "5GJG3WWR+V8"],
  ["Glenview ZAOGA F.I.F", 30.9400852, -17.8984345, "5GJG4W2R+J2"],
  ["Glen View 1 High School", 30.9439804, -17.9035579, "5GJG3WWV+HH"],
  ["Glen View 3 Community Center", 30.9429155, -17.9055308, "5GJG3WVV+Q5"],
  [
    "Glen View 3 United Methodist Church",
    30.9371384,
    -17.9022086,
    "5GJG3WXP+4V",
  ],
  ["Glen View 2 High School", 30.9486168, -17.9028928, "5GJG3WWX+RC"],
  ["Glenview Police Station", 30.9468667, -17.90599, "5GJG3WVW+JP"],
  ["Budiriro 2 Primary School", 30.9358516, -17.8973417, "5GJG4W3P+38"],
  ["Glenview Post Office", 30.9484267, -17.9052647, "5GJG3WVX+V9"],
  ["Methodist Church in Zimbabwe", 30.950087, -17.9012096, "5GJG3XX2+G2"],
  ["Cafe Coffee Day", 30.9338146, -17.9037158, "5GJG3WWM+GG"],
];
const places = GLEN_VIEW.map(([name, lng, lat]) => ({ name, lng, lat }));

test("Plus Codes match the API's own, for every record", () => {
  for (const [name, lng, lat, code] of GLEN_VIEW)
    assert.equal(w.encodePlusCode(lat, lng), code, name);
  assert.equal(w.encodePlusCode(-1.2925138, 36.8217308), "6GCRPR4C+XM"); // Nairobi
  assert.equal(w.encodePlusCode(-1.9191648, 30.056246), "6GCG33J4+8F"); // Kigali
});

test("a Plus Code comes back to within its own square", () => {
  for (const [, lng, lat, code] of GLEN_VIEW) {
    const back = w.decodePlusCode(code);
    assert.ok(w.distance(back, { lat, lng }) < 10);
    assert.equal(w.encodePlusCode(back.lat, back.lng), code);
  }
});

test("reads what people paste, and refuses the rest", () => {
  assert.ok(w.parsePosition(" 5gjg3wwv+hh "));
  assert.deepEqual(w.parsePosition("-17.9035, 30.9439"), {
    lat: -17.9035,
    lng: 30.9439,
  });
  for (const bad of [
    "",
    "Glen View",
    "3WWV+HH Harare",
    "95, 30",
    "AAAA0000+00",
  ])
    assert.equal(w.parsePosition(bad), null, bad);
});

test("distance and direction", () => {
  const a = { lat: -17.9, lng: 30.94 };
  assert.ok(Math.abs(w.distance(a, { lat: -17.91, lng: 30.94 }) - 1112) < 1);
  assert.equal(w.compass(w.bearing(a, { lat: -17.91, lng: 30.94 })), "south");
  assert.equal(w.compass(w.bearing(a, { lat: -17.9, lng: 30.95 })), "east");
  assert.equal(w.compass(359), "north");
  assert.equal(w.sayDistance(4), "10 m");
  assert.equal(w.sayDistance(154), "150 m");
  assert.equal(w.sayDistance(2449), "2.4 km");
});

test("following the words from the landmark brings you back to the spot", () => {
  // The rounding in "150 m south-west" is the error we accept: half of 45 degrees each way.
  for (let i = 0; i < 500; i++) {
    const here = {
      lat: -17.9 - Math.sin(i) * 0.006,
      lng: 30.942 + Math.cos(i * 7) * 0.006,
    };
    const p = w.nearest(here, places)[0];
    const said = [0, 45, 90, 135, 180, 225, 270, 315][
      [
        "north",
        "north-east",
        "east",
        "south-east",
        "south",
        "south-west",
        "west",
        "north-west",
      ].indexOf(w.compass(p.from))
    ];
    const m =
      Number(w.sayDistance(p.metres).replace(/ (m|km)$/, "")) *
      (p.metres < 1000 ? 1 : 1000);
    const end = {
      lat: p.lat + (m * Math.cos((said * Math.PI) / 180)) / 111195,
      lng:
        p.lng +
        (m * Math.sin((said * Math.PI) / 180)) /
          (111195 * Math.cos((p.lat * Math.PI) / 180)),
    };
    assert.ok(
      w.distance(end, here) <= p.metres * 0.4 + 6,
      `${i}: ${w.distance(end, here)} of ${p.metres}`,
    );
  }
});

test("somebody's house is never a landmark", () => {
  for (const name of [
    "Home",
    "my home",
    "3109 Retreat",
    "12",
    "",
    undefined,
    "House 4",
  ])
    assert.equal(w.isLandmark(name), false, String(name));
  for (const name of ["Munyarari Shops", "OK Makomva", "Home Affairs Office"])
    assert.equal(w.isLandmark(name), true, name);
});

test("starts from a place people know when one is close", () => {
  const list = w.nearest({ lat: -17.9021, lng: 30.9411 }, places);
  assert.equal(list[0].name, "Texas Chicken GV3");
  assert.equal(w.bestLandmark(list).name, "Glenview 3 Shopping Center");
  assert.equal(w.bestLandmark([]), null);
});

test("the message is complete, and works with no landmarks at all", () => {
  const here = { lat: -17.904, lng: 30.943 };
  const list = w.nearest(here, places);
  const full = w.message({
    here,
    main: list[0],
    others: list.slice(1, 3),
    look: " Green gate ",
    phrase: "Ndiendesei pano pamepu.",
  });
  assert.match(full, /Glen View 1 High School/);
  assert.match(full, /Look for: Green gate\n/);
  assert.match(full, /Plus Code: 5GJG3WWV\+/);
  const bare = w.message({ here, main: null });
  assert.equal(bare.split("\n").length, 3);
  const link = "https://hararemetro.co.zw/#5GJG3WWV+W2";
  const linked = w.message({ here, main: null, link });
  assert.ok(linked.includes(link));
  assert.doesNotMatch(linked, /google/);
});

test("only a rounded position leaves the phone", () => {
  assert.deepEqual(w.coarse({ lat: -17.903558, lng: 30.94398 }), {
    lat: -17.904,
    lng: 30.944,
  });
});
