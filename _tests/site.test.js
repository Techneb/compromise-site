// node _tests/site.test.js — the site’s pages: cache-busted local files, self-hosted fonts, SRI on outside scripts, typography.
const assert = require("assert"), fs = require("fs"), path = require("path");
const root = path.join(__dirname, "..");

// Cache busting: every local script and stylesheet carries the build's time, and its page has front matter so Jekyll renders it
// (a fresh page with a cached script used to come up empty for up to ten minutes after a deploy).
const V = "?v={{ site.time | date: '%s' }}";
for (const f of ["index.html", "en/index.html", "fr/index.html", "es/index.html", "de/index.html",
  "_includes/join.html", "_includes/spots.html", "privacy.html", "_includes/landing-en.html"]) {
  const html = fs.readFileSync(path.join(root, f), "utf8");
  for (const m of html.matchAll(/(?:src|href)="(\/[^"]+\.(?:js|css)[^"]*)"/g)) assert.ok(m[1].endsWith(V), f + ": " + m[1]);
  if (!f.startsWith("_includes") && /(?:src|href)="\/[^"]+\.(?:js|css)/.test(html)) assert.ok(html.startsWith("---\n"), f + " has no front matter");
}
// Fonts are self-hosted: no landing page or its stylesheet calls Google, and every font the CSS names is in /fonts/.
for (const f of ["_includes/landing-en.html", "fr/index.html", "es/index.html", "de/index.html", "landing.css"]) {
  const src = fs.readFileSync(path.join(root, f), "utf8");
  assert.ok(!/googleapis|gstatic/.test(src), f + " references Google Fonts");
  for (const [, u] of src.matchAll(/(\/fonts\/[\w-]+\.woff2)/g)) assert.ok(fs.existsSync(path.join(root, u)), f + ": " + u + " missing");
}
// Every script or stylesheet from another origin carries a Subresource Integrity hash (Google Fonts CSS cannot).
const pages = (d) => fs.readdirSync(path.join(root, d), { withFileTypes: true }).flatMap((e) => e.name.startsWith(".") || e.name === "node_modules" ? []
  : e.isDirectory() ? pages(path.join(d, e.name)) : e.name.endsWith(".html") ? [path.join(d, e.name)] : []);
for (const f of pages("")) for (const [tag] of fs.readFileSync(path.join(root, f), "utf8").matchAll(/<(?:script|link)\b[^>]*>/g)) {
  const u = (/\b(?:src|href)="((?:https?:)?\/\/[^"]+)"/.exec(tag) || [])[1];
  if (!u || /fonts\.googleapis\.com/.test(u) || (tag.startsWith("<link") && !/rel="stylesheet"/.test(tag))) continue;
  assert.ok(/\bintegrity="sha(256|384|512)-[\w+/=]+"/.test(tag) && /\bcrossorigin=/.test(tag), f + ": no integrity on " + u);
}
// Apostrophes (owner, 2026-10-25): visible text, and the copy scripts write into a page, use the typographic ’, never '.
const walk = (d) => fs.readdirSync(path.join(root, d), { withFileTypes: true }).flatMap((e) => e.name.startsWith(".") || ["_site", "_tests", "node_modules"].includes(e.name) ? []
  : e.isDirectory() ? walk(path.join(d, e.name)) : /\.(html|js)$/.test(e.name) ? [path.join(d, e.name)] : []);
const noComments = (js) => js.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|\s)\/\/.*$/gm, "");
const straight = /\p{L}'\p{L}/u;
for (const f of walk(".")) {
  const src = fs.readFileSync(path.join(root, f), "utf8");
  const scripts = f.endsWith(".js") ? [src] : [...src.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  for (const js of scripts.map(noComments)) {
    assert.ok(!/\\'/.test(js), f + ": an escaped ' in a script string");
    for (const [str] of js.matchAll(/"[^"\n]*"|`[^`]*`/g)) assert.ok(!straight.test(str), f + ": " + str);
  }
  if (f.endsWith(".js")) continue;
  const page = src.replace(/\{%-?\s*comment\s*-?%\}[\s\S]*?\{%-?\s*endcomment\s*-?%\}|<!--[\s\S]*?-->|<(script|style)[^>]*>[\s\S]*?<\/\1>/g, "");
  const texts = [...page.matchAll(/>([^<]+)</g)].map((m) => m[1])
    .concat([...page.matchAll(/\s(?:alt|content|title|aria-label|placeholder)="([^"]*)"/g)].map((m) => m[1]));
  for (const t of texts) assert.ok(!straight.test(t), f + ": " + t.trim().slice(0, 80));
  // French (owner, 2026-10-25): a non-breaking space before ; : ! ? and » and after «, never a plain one or none.
  if (f.startsWith("fr" + path.sep)) for (const t of texts) assert.ok(!/ [;:!?»]|« |[\p{L}\d][;!?»]|«[^\s]/u.test(t), f + ": " + t.trim().slice(0, 80));
}
// The join and spots pages' copy, in each language's own typography (the app's tools/checks/typography.py, 2026-12-17).
const QUOTES = { "pt-PT": "«»", it: "«»", uk: "«»", nb: "«»", "pt-BR": "“”", nl: "“”", pl: "„”", sv: "”", da: "»«", ja: "「」『』", "zh-Hant": "「」『』", el: "«»", he: "״׳", ar: "«»", ca: "«»“”", cs: "„“‚‘", fi: "”’", ro: "„”«»", bg: "„“‚‘" };
const JA = "\\p{Script=Han}\\p{Script=Hiragana}\\p{Script=Katakana}ー";
const copyPages = ["join", "spots"].flatMap((d) => pages(d)).filter((f) => !/^(join|spots)\/index\.html$/.test(f.split(path.sep).join("/")));
for (const f of copyPages) {
  const values = Object.fromEntries([...fs.readFileSync(path.join(root, f), "utf8").split("---\n")[1].matchAll(/^(\w+): "(.*)"$/gm)].map((m) => [m[1], m[2]]));
  const lang = values.join_lang || values.spots_lang;
  for (const [k, t] of Object.entries(values)) {
    const at = f + ": " + k;
    if (QUOTES[lang]) for (const q of t.match(/[«»“”„‟「」『』]/g) || []) assert.ok(QUOTES[lang].includes(q), at + ": " + q + " (use " + QUOTES[lang] + ")");
    if (lang === "pl") assert.strictEqual((t.match(/„/g) || []).length, (t.match(/”/g) || []).length, at + ": unpaired „ ”");
    if (lang === "ja") {
      assert.ok(!new RegExp("[" + JA + "][,.?!:;]", "u").test(t), at + ": half-width punctuation after Japanese");
      assert.ok(!new RegExp("([" + JA + "]|\\d|%@) +[" + JA + "]", "u").test(t), at + ": a space before Japanese");
    }
    // Traditional Chinese (Taiwan): full-width punctuation, no space next to Chinese (the app's term sheet).
    if (lang === "zh-Hant") {
      assert.ok(!/\p{Script=Han}[,.?!:;()]/u.test(t), at + ": half-width punctuation after Chinese");
      assert.ok(!/(\p{Script=Han}|\d|%@) +\p{Script=Han}|\p{Script=Han} +[A-Za-z\d%]/u.test(t), at + ": a space next to Chinese");
    }
    if (lang === "el") assert.ok(!/[\u0370-\u03ff\u1f00-\u1fff]\?/.test(t), at + ": ? after Greek (use ;)");
    if (lang === "ar") assert.ok(!/[\u0600-\u06ff][,;?]/.test(t), at + ": Latin , ; ? after Arabic (use ، ؛ ؟)");
    if (lang === "ro") assert.ok(!/[şţŞŢ]/.test(t), at + ": ş ţ with a cedilla (use ș ț)");
    if (lang === "ca") assert.ok(!/l\.l/i.test(t), at + ": l.l (use the punt volat l·l)");
    if (lang === "he") assert.ok(!/(?<![\u05d0-\u05ea\u05be])[בלמהוכש](\d|%|[A-Za-z])/.test(t), at + ": a prefix letter without a maqaf (־)");
  }
}
// Traditional Chinese gets Taiwan's faces on both pages, the path's script subtag read like a region.
for (const inc of ["join", "spots"]) assert.ok(fs.readFileSync(path.join(root, "_includes", inc + ".html"), "utf8")
  .includes(':root:lang(zh-Hant) {\n  --font: -apple-system, BlinkMacSystemFont, "PingFang TC", "Heiti TC", "Microsoft JhengHei", sans-serif;'), inc + ": zh-Hant fonts");
console.log("ok");
