// A decision board for Andy: serves items.json as a page with pictures, one choice and a note per item.
// On "Send", it writes decisions-<time>.json beside this file and exits, so the session that started it is told.
import { createServer } from "node:http";
import { readFileSync, writeFileSync, existsSync, statSync } from "node:fs";
import { dirname, join, resolve, extname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url)), port = Number(process.env.PORT ?? 4717);
const read = () => JSON.parse(readFileSync(join(here, "items.json"), "utf8"));
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const TYPES = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp" };
const REPO = "https://github.com/william-wei-zhu/opencities";

function page(board) {
  const items = board.items ?? board, title = board.title ?? "Decisions";
  const cards = items.map((it, i) => {
    const options = it.options?.length ? it.options : ["Go", "Not yet", "No"], rec = String(it.recommendation ?? "").toLowerCase();
    const pictures = (it.pictures ?? []).map((p, n) => `<figure><a href="${/^https:/.test(p.path) ? esc(p.path) : `/img/${i}/${n}`}" target="_blank"><img loading="lazy" src="${/^https:/.test(p.path) ? esc(p.path) : `/img/${i}/${n}`}" alt=""></a><figcaption>${esc(p.caption)}</figcaption></figure>`).join("");
    // The recommended option: the one that equals the recommendation, else the first that starts with it as a whole word.
    const lower = options.map((o) => o.toLowerCase()), whole = (o) => o.startsWith(rec) && !/[a-z]/.test(o[rec.length] ?? "");
    const best = !rec ? -1 : lower.indexOf(rec) >= 0 ? lower.indexOf(rec) : lower.findIndex(whole);
    const radios = options.map((o, n) => `<label class="opt"><input type="radio" name="c-${esc(it.id)}" value="${esc(o)}"${n === best ? " data-rec" : ""}> ${esc(o)}${n === best ? ' <span class="rec">recommended</span>' : ""}</label>`).join("") + `<label class="opt"><input type="radio" name="c-${esc(it.id)}" value="" checked> <span class="later">Decide later</span></label>`;
    return `<section class="card" id="${esc(it.id)}">
      <header><span class="kind">${esc(it.kind)}</span><h2>${it.number ? `<a href="${REPO}/pull/${it.number}" target="_blank">#${it.number}</a> ` : ""}${esc(it.title)}</h2><p class="by">${esc(it.author ?? "")}${it.sha ? ` · <code>${esc(String(it.sha).slice(0, 9))}</code>` : ""}</p></header>
      <p class="sum">${esc(it.summary)}</p>
      ${pictures ? `<div class="pics n${Math.min((it.pictures ?? []).length, 3)}">${pictures}</div>` : '<p class="none">No picture.</p>'}
      ${it.evidence?.length ? `<ul class="ev">${it.evidence.map((e) => `<li>${esc(e)}</li>`).join("")}</ul>` : ""}
      ${it.risk ? `<p class="risk"><b>Risk:</b> ${esc(it.risk)}</p>` : ""}
      ${it.blocked_by ? `<p class="risk"><b>First:</b> ${esc(it.blocked_by)}</p>` : ""}
      ${it.why ? `<p class="why"><b>Recommendation:</b> ${esc(it.recommendation)}. ${esc(it.why)}</p>` : ""}
      <div class="choose">${radios}</div>
      <textarea name="n-${esc(it.id)}" rows="2" placeholder="Note (optional): a condition, a question, what to change"></textarea>
    </section>`;
  }).join("");
  return `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title>
<style>
:root{color-scheme:light dark;--fg:#1c1b19;--mut:#6b675f;--line:#e4e0d8;--bg:#faf8f3;--card:#fff;--acc:#1f5eff;--good:#1c7a45}
@media(prefers-color-scheme:dark){:root{--fg:#ece8e0;--mut:#a39e93;--line:#34322e;--bg:#161513;--card:#1f1e1b;--acc:#7da2ff;--good:#62c28a}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.5 ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:1080px;margin:0 auto;padding:28px 20px 120px}h1{font:600 28px/1.2 ui-serif,Georgia,serif;margin:0 0 6px}.lead{color:var(--mut);margin:0 0 22px}
.card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:20px 22px;margin:0 0 18px}
header{display:grid;grid-template-columns:auto 1fr;gap:4px 12px;align-items:baseline}.kind{font:600 11px/1 ui-monospace,monospace;text-transform:uppercase;letter-spacing:.06em;color:var(--mut);border:1px solid var(--line);border-radius:6px;padding:4px 6px}
h2{font-size:19px;margin:0}h2 a{color:var(--acc);text-decoration:none}.by{grid-column:2;margin:0;color:var(--mut);font-size:13px}
.sum{margin:12px 0}.pics{display:grid;gap:10px;margin:12px 0}.pics.n2{grid-template-columns:1fr 1fr}.pics.n3{grid-template-columns:1fr 1fr 1fr}
figure{margin:0}img{width:100%;border-radius:8px;border:1px solid var(--line);display:block;background:#0002}figcaption{font-size:12.5px;color:var(--mut);margin-top:4px}
.ev{margin:10px 0;padding-left:20px;font-size:14.5px}.risk,.why,.none{font-size:14.5px;margin:6px 0}.none{color:var(--mut)}.why{color:var(--good)}
.choose{display:flex;flex-wrap:wrap;gap:8px;margin:14px 0 10px}.opt{border:1px solid var(--line);border-radius:999px;padding:7px 14px;cursor:pointer;font-weight:500}
.opt:has(input:checked){border-color:var(--acc);box-shadow:inset 0 0 0 1px var(--acc)}.opt input{accent-color:var(--acc);margin-right:4px}.rec{font-size:11.5px;color:var(--good);font-weight:600}.later{color:var(--mut);font-weight:400}
textarea{width:100%;border:1px solid var(--line);border-radius:8px;padding:8px 10px;font:inherit;background:transparent;color:inherit;resize:vertical}
.bar{position:fixed;left:0;right:0;bottom:0;background:var(--card);border-top:1px solid var(--line);padding:12px 20px;display:flex;gap:14px;align-items:center;justify-content:center}
button{font:600 16px/1 inherit;padding:12px 22px;border-radius:10px;border:0;background:var(--acc);color:#fff;cursor:pointer}button.ghost{background:transparent;color:var(--acc);border:1px solid var(--line)}#count{color:var(--mut);font-size:14px;min-width:150px}
@media(max-width:720px){.pics.n2,.pics.n3{grid-template-columns:1fr}}
</style>
<main><h1>${esc(title)}</h1><p class="lead">${esc(board.lead ?? "Choose for each, add a note where you want something changed, then send. Anything left on “Decide later” stays as it is.")}</p>
<form method="post" action="/submit" id="f">${cards}
<div class="bar"><span id="count"></span><button type="button" class="ghost" id="recs">Take every recommendation</button><button>Send decisions</button></div></form></main>
<script>
const f=document.getElementById("f"),count=document.getElementById("count");
const tally=()=>{const n=[...f.querySelectorAll(".card")].filter(c=>c.querySelector("input:checked")?.value).length;count.textContent=n+" of "+f.querySelectorAll(".card").length+" decided"};
f.addEventListener("change",tally);tally();
document.getElementById("recs").onclick=()=>{f.querySelectorAll("input[data-rec]").forEach(i=>i.checked=true);tally()};
</script>`;
}

const server = createServer((req, res) => {
  try {
    const url = new URL(req.url, "http://x");
    if (req.method === "GET" && url.pathname === "/") { res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" }); return res.end(page(read())); }
    const img = /^\/img\/(\d+)\/(\d+)$/.exec(url.pathname);
    if (req.method === "GET" && img) {
      const board = read(), items = board.items ?? board, p = items[+img[1]]?.pictures?.[+img[2]]?.path, file = p && resolve(here, p);
      if (!file || !TYPES[extname(file).toLowerCase()] || !existsSync(file) || !statSync(file).isFile()) { res.writeHead(404); return res.end("no picture"); }
      res.writeHead(200, { "Content-Type": TYPES[extname(file).toLowerCase()], "Cache-Control": "no-store" }); return res.end(readFileSync(file));
    }
    if (req.method === "POST" && url.pathname === "/submit") {
      let body = "";
      req.on("data", (c) => { body += c; if (body.length > 1e6) req.destroy(); });
      req.on("end", () => {
        const form = new URLSearchParams(body), board = read(), items = board.items ?? board;
        const decisions = items.map((it) => ({ id: it.id, number: it.number ?? null, title: it.title, sha: it.sha ?? null, choice: form.get(`c-${it.id}`) || null, note: (form.get(`n-${it.id}`) || "").trim() || null, recommended: it.recommendation ?? null }));
        const at = new Date().toISOString(), name = `decisions-${at.replace(/[:.]/g, "-")}.json`;
        writeFileSync(join(here, name), JSON.stringify({ at, board: board.title ?? null, decisions }, null, 2));
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        res.end(`<!doctype html><meta charset="utf-8"><body style="font:18px/1.5 system-ui;max-width:640px;margin:15vh auto;padding:0 20px"><h1 style="font:600 28px Georgia,serif">Sent.</h1><p>${decisions.filter((d) => d.choice).length} of ${decisions.length} decided. The coordinating session has them and will act on each.</p>`);
        console.log(`DECISIONS ${join(here, name)}`);
        setTimeout(() => process.exit(0), 300);
      });
      return;
    }
    res.writeHead(404); res.end("not found");
  } catch (e) { res.writeHead(500); res.end(String(e.message)); }
});
server.listen(port, "127.0.0.1", () => console.log(`board on http://127.0.0.1:${port}`));
