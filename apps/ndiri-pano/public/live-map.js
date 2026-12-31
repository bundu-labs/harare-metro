// The live map at the top: Nyuchi Maps, drawn by MapLibre, with a ripple from your spot.
// It is about 300 KB, so the page opens on the drawing and fetches this afterwards.
import { compass, sayDistance } from "./where.js";

const LIB = "/vendor/maplibre-gl-5.24.2";
const dark = matchMedia("(prefers-color-scheme: dark)");
const still = matchMedia("(prefers-reduced-motion: reduce)");
const styleUrl = () =>
  `https://maps.nyuchi.com/v1/styles/${dark.matches ? "dark" : "light"}.json`;

/** Some old phones can't draw a live map. Better to know before the download. */
export const canDraw = () => {
  const gl = document.createElement("canvas").getContext("webgl2");
  gl?.getExtension("WEBGL_lose_context")?.loseContext();
  return Boolean(gl);
};

let library;
const load = () =>
  (library ??= new Promise((resolve, reject) => {
    const css = Object.assign(document.createElement("link"), {
      rel: "stylesheet",
      href: `${LIB}/map.css`,
    });
    const script = Object.assign(document.createElement("script"), {
      src: `${LIB}/map.js`,
    });
    script.onload = () => {
      globalThis.maplibregl.setWorkerUrl(`${LIB}/worker.js`);
      resolve(globalThis.maplibregl);
    };
    script.onerror = () => {
      library = undefined; // so that a second try can work
      script.remove();
      css.remove();
      reject(new Error("The map couldn’t be fetched"));
    };
    document.head.append(css, script);
  }));

/**
 * Puts the map in `box`. `visible(true)` says it has something to show, and
 * `visible(false)` that the drawing should come back. `pick` gets a landmark's pin.
 */
export async function openMap(box, spot, { visible, pick }) {
  const gl = await load();
  const map = new gl.Map({
    container: box,
    style: styleUrl(),
    center: [spot.here.lng, spot.here.lat],
    zoom: 15,
    maxPitch: 0,
    dragRotate: false,
    pitchWithRotate: false,
    // One finger scrolls the page. Two fingers move the map.
    cooperativeGestures: true,
    // The credits come from Nyuchi Maps itself, and stay open.
    attributionControl: { compact: false },
  });
  map.touchZoomRotate.disableRotation();
  map.addControl(new gl.NavigationControl({ showCompass: false }), "top-right");

  let now = spot;
  let pins = [];
  let ready = false;
  let drew = false; // a piece of the map arrived for this spot
  let missed = false; // a piece of it didn't

  // From the landmark to you, once one is picked.
  const line = () => ({
    type: "FeatureCollection",
    features: now.main
      ? [
          {
            type: "Feature",
            properties: {},
            geometry: {
              type: "LineString",
              coordinates: [now.main, now.here].map((p) => [p.lng, p.lat]),
            },
          },
        ]
      : [],
  });
  const addLine = () => {
    if (map.getSource("way")) return;
    map.addSource("way", { type: "geojson", data: line() });
    map.addLayer({
      id: "way",
      type: "line",
      source: "way",
      layout: { "line-cap": "round" },
      paint: {
        "line-color": getComputedStyle(box).getPropertyValue("--copper").trim(),
        "line-width": 3,
        "line-dasharray": [0.1, 2.4],
      },
    });
  };
  const place = (element, { lng, lat }) =>
    new gl.Marker({ element }).setLngLat([lng, lat]).addTo(map);

  const you = document.createElement("span");
  you.className = "here";
  you.setAttribute("role", "img");
  you.append(...[1, 2, 3].map(() => document.createElement("i")));
  const yours = place(you, spot.here);

  function pinsFor({ landmarks, main, example }) {
    if (pins.of === landmarks) {
      // Only the choice changed, so a pin someone is on keeps its focus.
      landmarks.forEach((p, i) => {
        const pin = pins[i].getElement();
        pin.classList.toggle("main", p === main);
        if (!example) pin.setAttribute("aria-pressed", String(p === main));
      });
      return;
    }
    pins.forEach((p) => p.remove());
    pins = landmarks.map((p, i) => {
      const pin = document.createElement(example ? "span" : "button");
      pin.className = p === main ? "pin main" : "pin";
      const face = document.createElement("b");
      // The example has no list below it, so numbers would point at nothing.
      face.textContent = example ? "" : i + 1;
      pin.append(face);
      pin.setAttribute(
        "aria-label",
        `${p.name}, ${sayDistance(p.metres)} to the ${compass(p.from + 180)}`,
      );
      if (example) pin.setAttribute("role", "img");
      else {
        pin.type = "button";
        pin.setAttribute("aria-pressed", String(p === main));
        pin.addEventListener("click", () => pick(p));
      }
      return place(pin, p);
    });
    pins.of = landmarks;
  }
  function frame(animate) {
    const around = new gl.LngLatBounds();
    for (const { lng, lat } of [now.here, ...now.landmarks])
      around.extend([lng, lat]);
    map.fitBounds(around, {
      padding: { top: 45, right: 56, bottom: 56, left: 45 },
      maxZoom: 16,
      animate: animate && !still.matches,
    });
  }
  function show(next) {
    const moved = next.here !== now.here;
    now = next;
    you.setAttribute(
      "aria-label",
      next.example ? "The gate in the example" : "Your spot",
    );
    yours.setLngLat([next.here.lng, next.here.lat]);
    pinsFor(next);
    map.getSource("way")?.setData(line());
    if (!moved) return;
    drew = missed = false;
    if (ready) visible(navigator.onLine);
    frame(ready);
  }

  map.on("style.load", addLine);
  map.on("sourcedata", (e) => {
    if (e.tile?.state === "loaded" && e.sourceId !== "way") drew = true;
  });
  map.on("error", (e) => {
    if (e.tile) missed = true;
  });
  map.on("idle", () => {
    ready = true;
    visible(drew || !missed);
  });
  dark.addEventListener("change", () => map.setStyle(styleUrl()));

  show(spot);
  frame(false);
  return { show };
}
