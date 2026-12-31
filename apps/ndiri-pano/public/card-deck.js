// Mzizi's card deck, for a page without React: the same markup, sizes and
// behaviour as `card-deck` in the Mzizi registry (Apache 2.0), whose
// stylesheet is in vendor/. Without this script, or in a browser too old for
// that stylesheet, the cards are a row to scroll sideways.

const DRAG_FROM = 8; // sideways pixels that start a drag
const TURN_AT = 40; // and that turn a card
const ICONS = { "-1": "M15 5l-7 7 7 7", 1: "M9 5l7 7-7 7" };

/** Where a card sits, by how many cards are in front of it. */
export function placeOf(depth, count) {
  if (depth === 0) return "front";
  // The card before the front one has just left, or is the next to come back.
  if (count > 2 && depth === count - 1) return "turned";
  return depth === 1 ? "next" : depth === 2 ? "after" : "waiting";
}

export function makeDeck(deck) {
  const stack = deck.firstElementChild;
  const cards = [...stack.children];
  const count = cards.length;
  if (count < 2) return;

  let front = 0;
  let drag = null;
  let skipClick = false; // the press that ends a drag must not open the card

  const at = document.createElement("p");
  at.dataset.slot = "card-deck-count";
  at.setAttribute("aria-live", "polite");

  function show() {
    cards.forEach((card, i) => {
      const depth = (i - front + count) % count;
      card.dataset.place = placeOf(depth, count);
      card.inert = depth > 0;
    });
    at.textContent = `${front + 1} of ${count}`;
  }
  function turn(by) {
    const keepFocus = stack.contains(document.activeElement);
    front = (front + by + count) % count;
    show();
    if (keepFocus) cards[front].querySelector("a, button")?.focus();
  }
  function button(by, label) {
    const b = document.createElement("button");
    b.type = "button";
    b.dataset.slot = "card-deck-turn";
    b.setAttribute("aria-label", label);
    b.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICONS[by]}"/></svg>`;
    b.addEventListener("click", () => turn(by));
    return b;
  }
  const nav = document.createElement("div");
  nav.dataset.slot = "card-deck-nav";
  nav.append(button(-1, "Previous card"), button(1, "Next card"), at);

  deck.dataset.slot = "card-deck";
  deck.setAttribute("aria-roledescription", "carousel");
  stack.dataset.slot = "card-deck-stack";
  stack.dataset.many = "";
  cards.forEach((card, i) => {
    card.dataset.slot = "card-deck-card";
    card.setAttribute("role", "group");
    card.setAttribute("aria-roledescription", "slide");
    card.setAttribute("aria-label", `${i + 1} of ${count}`);
  });
  deck.append(nav);
  show();

  deck.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    skipClick = false;
    turn(event.key === "ArrowRight" ? 1 : -1);
  });

  function down(event) {
    skipClick = false;
    const onButton = event.currentTarget !== stack;
    // A mouse on a button only presses it.
    if (onButton && event.pointerType === "mouse") return;
    if (event.isPrimary && event.button === 0)
      drag = {
        card: cards[front],
        from: event.clientX,
        by: 0,
        moving: false,
        onButton,
      };
  }
  function move(event) {
    if (!drag) return;
    // A mouse says when its button is up. A finger stays down until it lifts.
    if (event.pointerType === "mouse" && event.buttons === 0) return end(false);
    drag.by = event.clientX - drag.from;
    if (!drag.moving) {
      if (Math.abs(drag.by) < DRAG_FROM) return;
      drag.moving = true;
      stack.dataset.dragging = "";
      if (!drag.onButton) stack.setPointerCapture(event.pointerId);
    }
    drag.card.style.transform = `translateX(${drag.by}px)`;
  }
  function end(turns) {
    const was = drag;
    drag = null;
    if (!was?.moving) return;
    delete stack.dataset.dragging;
    was.card.style.removeProperty("transform");
    const far = turns && Math.abs(was.by) >= TURN_AT;
    // A tap on a button that slipped a little is still a tap.
    skipClick = was.onButton ? far : turns;
    if (far) turn(was.by < 0 ? 1 : -1);
  }
  // Both the cards and the buttons take a swipe.
  for (const part of [stack, nav]) {
    part.addEventListener("pointerdown", down);
    part.addEventListener("pointermove", move);
    part.addEventListener("pointerup", () => end(true));
    part.addEventListener("pointercancel", () => end(false));
    part.addEventListener(
      "click",
      (event) => {
        if (!skipClick) return;
        skipClick = false;
        event.preventDefault();
        event.stopPropagation();
      },
      true,
    );
  }
  // A fast mouse can be off the card before its first move is seen.
  stack.addEventListener("pointerleave", (event) => {
    if (event.pointerType === "mouse") move(event);
  });
  stack.addEventListener("dragstart", (event) => event.preventDefault());
}

// A picture that doesn't load goes, and the paper's name behind it shows.
if (globalThis.document)
  for (const img of document.querySelectorAll(".deck img"))
    img.addEventListener("error", () => img.remove());

// The stylesheet nests its rules, which older browsers can't read.
if (globalThis.CSS?.supports?.("selector(&)"))
  document.querySelectorAll(".deck").forEach(makeDeck);
