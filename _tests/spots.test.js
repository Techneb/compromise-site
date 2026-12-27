// node _tests/spots.test.js — the spots page in every language the join page has: /spots/, /spots/fr/, /spots/pt-BR/…
const assert = require("assert"), fs = require("fs"), path = require("path");
const root = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(root, "_includes", "spots.html"), "utf8");
const fm = (d) => {
  const page = fs.readFileSync(path.join(root, d, "index.html"), "utf8");
  assert.ok(page.startsWith("---\n") && page.includes("{% include spots.html %}"), d + " is not the spots page");
  return Object.fromEntries([...page.split("---\n")[1].matchAll(/^(spots_\w+): "(.*)"$/gm)].map((m) => [m[1], m[2]]));
};
// Every line of copy is in the four pages' front matter, in that page's language: the same keys on all four,
// every key the include reads, no English value on fr, es or de, and no text left in the include itself.
const english = fm("spots"), used = [...new Set([...html.matchAll(/page\.(spots_\w+)/g)].map((m) => m[1]))];
for (const k of used) assert.ok(k in english, "spots: no " + k);
// The join page's languages (join.test.js): a regional variant only where the app's words differ.
const LANGS = ["fr", "es", "de", "es-419", "pt-PT", "pt-BR", "it", "nl", "pl", "uk", "sv", "da", "nb", "ja", "el", "he", "zh-Hant", "ar", "ca", "cs", "fi", "ro", "bg"];
// Words that are the same in that language; home is the language's landing page, else its base's, else the English one.
const same = { it: ["spots_nav_privacy"], nl: ["spots_nav_privacy"] };
for (const lang of LANGS) {
  const t = fm("spots/" + lang);
  const landing = [lang, lang.split("-")[0]].find((l) => fs.existsSync(path.join(root, l, "index.html")));
  assert.strictEqual(t.spots_home, landing ? "/" + landing + "/" : "/", lang + ": spots_home");
  assert.strictEqual(t.spots_join, "/join/" + lang, lang + ": spots_join");
  assert.deepStrictEqual(Object.keys(t).sort(), Object.keys(english).sort(), lang + ": not the English page's keys");
  for (const [k, v] of Object.entries(t)) {
    if (!(same[lang] || []).includes(k) && k !== "spots_home") assert.notStrictEqual(v, english[k], lang + ": " + k + " is English");
    assert.strictEqual((v.match(/%@/g) || []).length, (english[k].match(/%@/g) || []).length, lang + ": " + k + " placeholders");
  }
  assert.strictEqual(t.spots_lang, lang);
  if (lang === "fr") for (const [k, v] of Object.entries(t)) assert.ok(!/ [;:!?»]|« |[\p{L}\d%@][;!?»]|«[^\s]/u.test(v), "fr: " + k + " typography");
  if (lang === "de") for (const [k, v] of Object.entries(t)) assert.ok(!/[«»”"]/.test(v), "de: " + k + " quotes");
}
assert.ok(html.includes('<html lang="{{ page.spots_lang }}"{% if page.spots_lang == "he" or page.spots_lang == "ar" %} dir="rtl"{% endif %}>'), "<html lang> is the page's, Hebrew and Arabic right to left");
const markup = html.replace(/\{%-?\s*comment\s*-?%\}[\s\S]*?\{%-?\s*endcomment\s*-?%\}|<(script|style)[^>]*>[\s\S]*?<\/\1>/g, "");
for (const [, t] of markup.matchAll(/>([^<]*)</g)) assert.ok(/^\s*(\{\{ page\.\w+ \}\}|Compromise|\{% include back-alephb\.html %\})?\s*$/.test(t), "text in the include: " + t.trim());
for (const [, t] of markup.matchAll(/\s(?:alt|title|aria-label|placeholder|content)="([^"]+)"/g)) {
  if (/^(og|twitter|apple|width|light|noindex|no-referrer|website|Compromise|summary|https:\/\/compromise\.alephb\.uk\/img|\d)/.test(t) || !/\p{L}{3,} \p{L}{3,}/u.test(t)) continue;
  assert.ok(/^\{\{ page\.\w+ \}\}$/.test(t), "attribute text in the include: " + t);
}
const script = html.slice(html.indexOf("(function () {"));
for (const [str] of script.replace(/(^|\s)\/\/.*$/gm, "").matchAll(/"[^"\n]*"/g)) assert.ok(["\"use strict\"", "\"noopener noreferrer\""].includes(str) || !/\p{L}{3,} \p{L}{3,}/u.test(str), "English in the script: " + str);
// A language page reads the links /spots reads (the app writes /spots/fr…, GROUP_LINK.md).
assert.ok(html.includes('.replace(/^\\/spots\\/[a-z]{2}(-[A-Za-z0-9]+)?$/, "/spots")'), "a language page reads the links /spots reads");
for (const l of LANGS) assert.strictEqual(("/spots/" + l).replace(/^\/spots\/[a-z]{2}(-[A-Za-z0-9]+)?$/, "/spots"), "/spots", l);
// One selected spot (owner, 2026-12-27): the app writes it with a trailing slash (/spots/, /spots/fr/), served from
// spots/index.html and spots/fr/index.html, whose preview shows one spot; the top three keep /spots and /spots/fr,
// served from spots.html and spots/fr.html. The host never sees the fragment, so only the path can tell them apart.
const raw = (f) => fs.readFileSync(path.join(root, f), "utf8");
const keys = (page) => Object.fromEntries([...page.split("---\n")[1].matchAll(/^(spots_\w+): "(.*)"$/gm)].map((m) => [m[1], m[2]]));
for (const lang of [""].concat(LANGS)) {
  const top = raw(lang ? "spots/" + lang + ".html" : "spots.html"), one = raw(path.join("spots", lang, "index.html"));
  assert.ok(top.includes("{% include spots.html %}") && new RegExp("^permalink: /spots" + (lang ? "/" + lang : "") + "$", "m").test(top), lang + ": the top three, served with no slash");
  assert.ok(!/^permalink:/m.test(one), lang + ": one spot, served at the slash form");
  const t = keys(top), o = keys(one);
  assert.deepStrictEqual(Object.keys(t).sort(), Object.keys(o).sort(), lang + ": the two pages' keys");
  for (const k of Object.keys(t)) if (!["spots_og_title", "spots_description", "spots_image_alt"].includes(k)) assert.strictEqual(t[k], o[k], lang + ": " + k);
  assert.notStrictEqual(t.spots_og_title, o.spots_og_title, lang + ": one spot's preview must say so");
  assert.ok(/^og_image: "og-card-spot\.png"$/m.test(one) && !/^og_image:/m.test(top), lang + ": one spot's picture");
}
assert.ok(fs.existsSync(path.join(root, "img", "og-card-spot.png")), "no one-spot picture");
assert.ok(html.includes('content="https://compromise.alephb.uk/img/{{ page.og_image | default: "og-card-spots.png" }}"'), "the picture is the page's");
// The app opens every language's page itself (universal links).
const aasa = JSON.parse(fs.readFileSync(path.join(root, ".well-known", "apple-app-site-association"), "utf8"));
assert.ok(aasa.applinks.details[0].components.some((c) => c["/"] === "/spots/*"), "the app does not open /spots/fr");
console.log("spots: ok");
