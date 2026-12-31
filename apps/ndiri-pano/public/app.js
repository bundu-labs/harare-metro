import {
  bestLandmark,
  coarse,
  compass,
  decodePlusCode,
  describe,
  encodePlusCode,
  message,
  nearest,
  parsePosition,
  sayDistance,
} from "./where.js";

const $ = (id) => document.getElementById(id);

// Shown before anything is asked, so the first screen works with no signal.
// Real landmarks, read from the API on December 31, 2026. © OpenStreetMap contributors.
const EXAMPLE = {
  title: "Example: a gate in Glen View, Harare",
  here: { lat: -17.9027, lng: 30.9426 },
  places: [
    ["Glen View 1 High School", -17.9035579, 30.9439804],
    ["Munyarari Shops", -17.9027518, 30.9408428],
    ["Texas Chicken GV3", -17.9022924, 30.9410602],
    ["Christ Embassy Glenview", -17.8999187, 30.9417465],
    ["Glen View 3 Community Center", -17.9055308, 30.9429155],
  ].map(([name, lat, lng]) => ({ name, lat, lng })),
};
const TRIES = [
  ["Glen View, Harare", -17.9027, 30.9426],
  ["Mabvuku, Harare", -17.84, 31.1935],
  ["Cowdray Park, Bulawayo", -20.0765, 28.4853],
  ["Gokwe", -18.217, 28.933],
];
const LANGUAGES = { sn: "Shona", nd: "Ndebele", en: "English" };

let spot = null; // { title, here, landmarks, main, example }
let phrases = [];
let live = null; // the live map, once it has been fetched
let mapWanted = false; // off until the page has loaded, or a tap on a slow line

// --- Showing a spot ---
function show(next) {
  spot = next;
  $("where").textContent = spot.title;
  $("direction").textContent = spot.main
    ? describe(spot.main)
    : `Plus Code ${encodePlusCode(spot.here.lat, spot.here.lng)}`;
  draw();
  live?.show(spot);
  still();
  $("tell").hidden = Boolean(spot.example);
  // Once there is a spot, its message comes before the ways to pick another.
  if (!spot.example) $("tell").after($("start"));
  $("landmarks-part").hidden = !spot.landmarks.length;
  $("landmarks").replaceChildren(...spot.landmarks.map(landmarkRow));
  $("keep-note").textContent = "";
  write();
}

function landmarkRow(place, i) {
  const row = document.createElement("li");
  const label = document.createElement("label");
  const pick = Object.assign(document.createElement("input"), {
    type: "radio",
    name: "landmark",
    checked: place === spot.main,
  });
  pick.addEventListener("change", () => choose(place));
  const number = document.createElement("b");
  number.textContent = i + 1;
  const name = document.createElement("span");
  name.textContent = place.name;
  const far = document.createElement("span");
  far.className = "small";
  far.textContent = sayDistance(place.metres);
  label.append(pick, number, name, far);
  row.append(label);
  return row;
}

/** One landmark for the message, picked in the list or on the map. */
function choose(place) {
  spot.main = place;
  $("direction").textContent = describe(place);
  const picks = document.getElementsByName("landmark");
  picks[spot.landmarks.indexOf(place)].checked = true;
  draw();
  live?.show(spot);
  still();
  write();
}

// A sketch like the one people draw in the dust: you in the middle, north at the top.
function draw() {
  const { landmarks, main, example } = spot;
  const svg = $("sketch");
  const make = (tag, attrs, text) => {
    const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    if (text !== undefined) el.textContent = text;
    return el;
  };
  const [cx, cy, reach] = [160, 136, 104];
  const far = Math.max(50, ...landmarks.map((p) => p.metres));
  const at = (p) => {
    const a = ((p.from + 180) * Math.PI) / 180; // from you, towards the landmark
    const r = Math.max(26, (p.metres / far) * reach);
    return [cx + r * Math.sin(a), cy - r * Math.cos(a)];
  };
  const out = [make("text", { x: cx, y: 23 }, "N")];
  for (let i = 0; i < 3; i++)
    out.push(make("circle", { class: "wave", cx, cy, r: reach }));
  if (landmarks.length)
    out.push(
      make("circle", { class: "ring", cx, cy, r: reach }),
      make("circle", { class: "ring", cx, cy, r: reach / 2 }),
      make("text", { x: cx, y: 266 }, `${sayDistance(far)} from you`),
    );
  if (main) {
    const [x, y] = at(main);
    out.push(make("line", { class: "path", x1: x, y1: y, x2: cx, y2: cy }));
  }
  landmarks.forEach((p, i) => {
    if (p === main) return;
    const [x, y] = at(p);
    out.push(make("circle", { class: "dot", cx: x, cy: y, r: 12 }));
    // The example has no list below it, so numbers would point at nothing.
    if (!example) out.push(make("text", { x, y: y + 5 }, i + 1));
  });
  if (main) {
    const [x, y] = at(main);
    out.push(make("circle", { class: "dot main", cx: x, cy: y, r: 14 }));
    out.push(
      make(
        "text",
        { class: "in-main", x, y: y + 5 },
        example ? "" : landmarks.indexOf(main) + 1,
      ),
    );
  }
  out.push(make("circle", { class: "you", cx, cy, r: 8 }));
  svg.replaceChildren(...out);
  svg.setAttribute(
    "aria-label",
    landmarks.length
      ? `Sketch with you in the middle and north at the top. ${landmarks
          .map(
            (p, i) =>
              `${i + 1}: ${p.name}, ${sayDistance(p.metres)} to the ${compass(p.from + 180)}`,
          )
          .join(". ")}.`
      : "Sketch with you in the middle and no landmarks around you.",
  );
}

function write() {
  if (!spot || spot.example) return;
  const appLink = document.querySelector('meta[name="app-link"]').content;
  const language = document.querySelector("[name=language]:checked")?.value;
  const text = message({
    here: spot.here,
    main: spot.main,
    others: spot.landmarks.filter((p) => p !== spot.main).slice(0, 2),
    look: $("look").value,
    phrase: phrases.find((p) => p.languageTag === language)?.text,
    link: appLink
      ? `${appLink}#${encodePlusCode(spot.here.lat, spot.here.lng)}`
      : undefined,
  });
  $("message").textContent = text;
  $("whatsapp").href = `https://wa.me/?text=${encodeURIComponent(text)}`;
  $("sent").textContent = "";
}

// --- Finding a spot ---
let asked = 0;
async function find(here, title, { look = "", note = "" } = {}) {
  const ask = ++asked;
  $("note").textContent = "Looking for landmarks…";
  $("look").value = look;
  let places = [];
  let radius = 0;
  try {
    const { lat, lng } = coarse(here);
    const res = await fetch(`/api/nearby?lat=${lat}&lng=${lng}`);
    if (!res.ok) throw new Error(res.status);
    ({ places, radius } = await res.json());
    if (!places.length)
      note +=
        "The open map has no landmarks within 6 km of here, so say what to look for below. The Plus Code still takes people to the exact spot.";
    else if (radius > 1.5)
      note +=
        "The open map knows few places around here, so these are further away.";
  } catch {
    note +=
      "The list of landmarks can’t be reached right now. The Plus Code still works, even with no signal.";
  }
  if (ask !== asked) return; // a newer choice has replaced this one
  const landmarks = nearest(here, places);
  show({ title, here, landmarks, main: bestLandmark(landmarks) });
  $("note").textContent = note.trim();
  history.replaceState(null, "", `#${encodePlusCode(here.lat, here.lng)}`);
  $("direction").focus({ preventScroll: true });
  scrollTo({
    top: 0,
    behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
      ? "auto"
      : "smooth",
  });
}

$("locate").addEventListener("click", () => {
  const button = $("locate");
  const done = (text) => {
    button.disabled = false;
    button.textContent = "Use where I am";
    if (text) $("note").textContent = text;
  };
  if (!navigator.geolocation)
    return done(
      "This phone can’t share its position. Paste a Plus Code instead.",
    );
  button.disabled = true;
  button.textContent = "Finding you…";
  const ask = asked; // if someone picks another spot meanwhile, theirs stays
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => {
      done();
      if (ask !== asked) return;
      const sure = Math.round(coords.accuracy);
      find(
        { lat: coords.latitude, lng: coords.longitude },
        "Where you are now",
        {
          note:
            sure > 60
              ? `Your phone is only sure to within ${sayDistance(sure)}. Step outside and try again for a better spot. `
              : "",
        },
      );
    },
    (error) =>
      done(
        ask !== asked
          ? ""
          : error.code === 1
            ? "The app isn’t allowed to see your position. Allow it in your browser, or paste a Plus Code."
            : "Your phone couldn’t find its position. Step outside and try again.",
      ),
    { enableHighAccuracy: true, timeout: 20000, maximumAge: 10000 },
  );
});

$("paste").addEventListener("submit", (event) => {
  event.preventDefault();
  const here = parsePosition($("position").value);
  if (here) return find(here, "The spot you pasted");
  $("note").textContent =
    "That isn’t a full Plus Code. It looks like 5GJG3WWV+HH, with eight characters before the plus.";
  $("note").scrollIntoView({ block: "center" });
});

$("tries").append(
  ...TRIES.map(([name, lat, lng]) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = name;
    button.addEventListener("click", () =>
      find({ lat, lng }, `Trying ${name}`),
    );
    return button;
  }),
);

// --- Telling people ---
$("look").addEventListener("input", write);
$("send").hidden = !navigator.share;
$("send").addEventListener("click", () =>
  navigator.share({ text: $("message").textContent }).catch(() => {}),
);
$("copy").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText($("message").textContent);
    $("sent").textContent = "Copied. Paste it into any message.";
  } catch {
    getSelection().selectAllChildren($("message"));
    $("sent").textContent = "Press and hold the message to copy it.";
  }
});

// --- The map ---
// The drawing shows at once and with no signal. A still map takes its place, then the live one.
const view = $("view").classList;

/** Tells the site how the map went, in one word from a short list. Never where, or who. */
const noted = new Set();
function note(how, more = {}) {
  const words = new URLSearchParams({ how, ...more }).toString();
  if (noted.has(words)) return;
  noted.add(words);
  navigator.sendBeacon?.(`/api/map-note?${words}`);
}
// The site's own rules on what a page may load stopped something: which rule, and whose
// address. Only the host, because the rest of a map piece's address says where it is.
addEventListener("securitypolicyviolation", (event) =>
  note("blocked", {
    rule: event.effectiveDirective,
    host: URL.canParse(event.blockedURI)
      ? new URL(event.blockedURI).host || "local"
      : event.blockedURI,
  }),
);

let stillFor = null; // the position the still map shows
async function still() {
  if (!mapWanted || view.contains("live")) return;
  const wanted = spot;
  const box = $("still");
  if (stillFor !== wanted.here) view.remove("still");
  const pins = [...box.querySelectorAll(".pin")];
  const held = pins.indexOf(document.activeElement);
  try {
    const { drawStill } = await import("./still-map.js");
    // Drawn aside, so that a slow answer can't replace a newer spot.
    const next = document.createElement("div");
    next.className = "map";
    box.before(next);
    try {
      await drawStill(next, wanted, {
        dark: matchMedia("(prefers-color-scheme: dark)").matches,
        pick: choose,
      });
      if (spot !== wanted) return;
      box.replaceChildren(...next.childNodes);
    } finally {
      next.remove();
    }
    stillFor = wanted.here;
    view.add("still");
    if (held >= 0) box.querySelectorAll(".pin")[held]?.focus();
    note("still");
  } catch {
    note("still-failed");
  }
}

// The still map is drawn for one size and one theme.
let turning;
const again = () => {
  clearTimeout(turning);
  turning = setTimeout(still, 210);
};
addEventListener("resize", again);
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", again);

async function goLive() {
  const button = $("live-button");
  button.disabled = true;
  button.textContent = "Fetching the map…";
  mapWanted = true;
  await still();
  try {
    const { canDraw, openMap } = await import("./live-map.js");
    if (!canDraw()) {
      button.hidden = true;
      note("no-webgl");
      return;
    }
    note("live-start");
    live = await openMap($("map"), spot, {
      visible: (yes) => {
        view.toggle("live", yes);
        if (!yes) still();
      },
      pick: choose,
      note,
    });
    live.show(spot); // it may have changed while the map was on its way
    button.hidden = true;
  } catch {
    note("live-failed");
    button.disabled = false;
    button.textContent = "Try the live map again";
    button.hidden = false;
  }
}
$("live-button").addEventListener("click", goLive);
const { saveData, effectiveType = "" } = navigator.connection ?? {};
if (saveData || effectiveType.includes("2g")) $("live-button").hidden = false;
else if (document.readyState === "complete") goLive();
else addEventListener("load", goLive, { once: true });

async function loadPhrases() {
  try {
    phrases = await (await fetch("/api/phrases")).json();
  } catch {
    return; // the message works without them
  }
  if (!phrases.length) return;
  $("languages").append(
    ...phrases.map(({ languageTag }, i) => {
      const label = document.createElement("label");
      const pick = Object.assign(document.createElement("input"), {
        type: "radio",
        name: "language",
        value: languageTag,
        checked: i === 0,
      });
      pick.addEventListener("change", write);
      label.append(pick, LANGUAGES[languageTag]);
      return label;
    }),
  );
  $("driver-part").hidden = false;
  write();
}

// --- Spots kept on this phone, and nowhere else ---
const KEY = "harare-metro.kept";
const kept = () => {
  try {
    return JSON.parse(localStorage.getItem(KEY)) ?? [];
  } catch {
    return [];
  }
};
function keep(list) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
    listKept();
    return true;
  } catch {
    return false;
  }
}
function listKept() {
  const list = kept();
  $("saved").hidden = !list.length;
  $("saved-list").replaceChildren(
    ...list.map((item, i) => {
      const row = document.createElement("li");
      const open = Object.assign(document.createElement("button"), {
        type: "button",
        textContent: item.name,
      });
      // The landmarks were kept too, so this opens with no signal.
      open.addEventListener("click", () => {
        asked++;
        const landmarks = nearest(item.here, item.places);
        $("look").value = item.look;
        $("note").textContent = "";
        show({
          title: item.name,
          here: item.here,
          landmarks,
          main:
            landmarks.find((p) => p.name === item.main) ??
            bestLandmark(landmarks),
        });
        scrollTo({ top: 0 });
      });
      const remove = Object.assign(document.createElement("button"), {
        type: "button",
        textContent: "Remove",
      });
      remove.setAttribute("aria-label", `Remove ${item.name}`);
      remove.addEventListener("click", () =>
        keep(kept().filter((_, k) => k !== i)),
      );
      row.append(open, remove);
      return row;
    }),
  );
}
$("keep").addEventListener("submit", (event) => {
  event.preventDefault();
  const name = $("keep-name").value.trim();
  if (!name) return;
  const item = {
    name,
    here: spot.here,
    look: $("look").value,
    main: spot.main?.name,
    places: spot.landmarks.map(({ name, lat, lng }) => ({ name, lat, lng })),
  };
  const ok = keep([...kept().filter((k) => k.name !== name), item]);
  $("keep-name").value = "";
  $("keep-name").blur();
  $("keep-note").textContent = ok
    ? `Kept as “${name}”. It opens with no signal.`
    : "This browser won’t let the app keep anything.";
});

// --- Start ---
listKept();
const landmarks = nearest(EXAMPLE.here, EXAMPLE.places);
show({
  title: EXAMPLE.title,
  here: EXAMPLE.here,
  landmarks,
  main: bestLandmark(landmarks),
  example: true,
});
const sentHere = () => {
  const here = decodePlusCode(decodeURIComponent(location.hash.slice(1)));
  if (here) find(here, "The spot you were sent");
};
sentHere();
addEventListener("hashchange", sentHere);
loadPhrases();
if ("serviceWorker" in navigator)
  navigator.serviceWorker.register("/sw.js").catch(() => {});
