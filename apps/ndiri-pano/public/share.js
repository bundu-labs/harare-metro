// The Share button. It passes on this page's public address, never the address bar,
// because the address bar can hold somebody's spot.
const $ = (id) => document.getElementById(id);
const url = document.querySelector('link[rel="canonical"]').href;
const title = document.querySelector('meta[property="og:title"]').content;
const said = document.querySelector('meta[property="og:description"]').content;

const button = $("share");
const ways = $("share-ways");
$("share-whatsapp").href =
  `https://wa.me/?text=${encodeURIComponent(`${said} ${url}`)}`;
button.hidden = false;
if (!navigator.share) button.setAttribute("aria-expanded", "false");

button.addEventListener("click", async () => {
  if (navigator.share) {
    try {
      return await navigator.share({ title, text: said, url });
    } catch (err) {
      if (err.name === "AbortError") return; // they closed the sheet
    }
  }
  ways.hidden = !ways.hidden;
  button.setAttribute("aria-expanded", String(!ways.hidden));
});

$("share-copy").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(url);
    $("shared").textContent = "Link copied.";
  } catch {
    $("shared").textContent = `Copy this address: ${url}`;
  }
});
