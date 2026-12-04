// @ts-nocheck
// Social post, carousel and story designs (job 337). Each design is HTML drawn at its true pixel
// size; the studio shows it live and turns it into a PNG in the browser. The coach's name, photo
// and link come in as `c`; the words a coach can change come in as `v` (see FIELD_SPEC below).
// Generated from the round 1 and 2 design renderer, then kept by hand: edit freely.
import { AREA_EXPLAINERS } from "../profitSystemCopy";

const ASSET = "/social-templates";
const LOGO = "/brand/profit-coach-logo-site.svg";
const LOGO_W = "/brand/profit-coach-logo-site-white.svg";
const BG = (n) => `${ASSET}/bg-${n}.jpg`;

const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** A typed value, safe for HTML, with line breaks kept. */
const X = (s) => esc(s).replace(/\n/g, "<br>");
/** A typed list: one item per line, blanks dropped. */
const LN = (s) => String(s ?? "").split("\n").map((x) => x.trim()).filter(Boolean).map(esc);
/** "a | b | c" into parts. */
const PARTS = (line) => line.split("|").map((x) => x.trim());
const lvl = (n) => Math.min(4, Math.max(0, (Number(n) || 1) - 1));
const POSTER = { yellow: ["#EAB308", "#0d1f31"], navy: ["#0c5290", "#ffffff"], white: ["#ffffff", "#0d1f31"], sky: ["#4eaaf0", "#0d1f31"] };

const T = /** @type {any[]} */ ([]);
const add = (id, family, title, w, h, body) => {
  const i = T.findIndex((t) => t.id === id);
  const entry = { id, family, title, w, h, body };
  if (i >= 0) T[i] = entry;
  else T.push(entry);
};
const FIELD_OVERRIDES = {};

/** Styles every design needs, scoped under `.stpl` so they never touch the page. */
export const TEMPLATE_CSS = `
@font-face{font-family:Fig;src:url(${ASSET}/figtree.woff2) format('woff2');font-weight:100 900;font-display:block}
@font-face{font-family:STCaveat;src:url(${ASSET}/caveat.woff2) format('woff2');font-weight:400 700;font-display:block}
@font-face{font-family:STMarker;src:url(${ASSET}/permanent-marker.woff2) format('woff2');font-display:block}
.stpl,.stpl *{box-sizing:border-box;margin:0;padding:0}
.stpl{font-family:Fig,sans-serif;color:#0d1f31;-webkit-font-smoothing:antialiased;text-rendering:geometricPrecision;line-height:normal;text-align:left}
.stpl img{max-width:none}
.stpl .f{position:relative;overflow:hidden;width:100%;height:100%}
.stpl .band{background:linear-gradient(170deg,#1765ab 0%,#0b4d88 38%,#083764 72%,#05264a 100%);color:#fff}
.stpl .lite{font-weight:300}.stpl .b{font-weight:800;letter-spacing:-.025em}
.stpl .h{line-height:1.04;letter-spacing:-.02em;text-wrap:balance}
.stpl .pill{display:inline-flex;align-items:center;gap:14px;border-radius:999px;background:#0c5290;color:#fff;font-weight:700;padding:.72em 1.35em;line-height:1;white-space:nowrap}
.stpl .pill.light{background:#fff;color:#0c5290}
.stpl .tag{display:inline-block;color:#fff;font-weight:700;border-radius:6px;padding:.3em .6em;line-height:1.1;white-space:nowrap}
.stpl .by{display:flex;align-items:center;gap:16px}.stpl .by img{border-radius:50%;object-fit:cover;border:3px solid #fff;box-shadow:0 2px 8px rgba(13,31,49,.15)}
.stpl .abs{position:absolute}.stpl .row{display:flex;align-items:center}.stpl .col{display:flex;flex-direction:column}
.stpl .hand{font-family:STCaveat,cursive}.stpl .marker{font-family:STMarker,cursive}
`;

const C = { ink: "#0d1f31", slate: "#5b6b80", slate6: "#46566b", ground: "#f6f8fb", mist: "#dce4ec", line: "#e3e8ef", navy: "#0c5290", vision: "#0b4d88", velocity: "#1f7bc7", value: "#0a7fa6", sky: "#4eaaf0" };
const LV = { 1: "#EF4444", 2: "#F97316", 3: "#EAB308", 4: "#22C55E", 5: "#238BF7" };
const BAND = "linear-gradient(170deg,#1765ab 0%,#0b4d88 38%,#083764 72%,#05264a 100%)";
const tint = (hex, a) => hex + Math.round(a * 255).toString(16).padStart(2, "0");

// ---------- small parts ----------
const ICON = {
  check: '<polyline points="20 6 9 17 4 12"/>',
  arrow: '<line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/>',
  down: '<line x1="12" y1="5" x2="12" y2="19"/><polyline points="19 12 12 19 5 12"/>',
  cal: '<rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>',
  clock: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
  alert: '<circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>',
  eye: '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>',
  x: '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
  back: '<polyline points="15 18 9 12 15 6"/>',
  share: '<path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><polyline points="16 6 12 2 8 6"/><line x1="12" y1="2" x2="12" y2="15"/>',
};
const ic = (n, s = 28, c = "currentColor", w = 2.4) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[n]}</svg>`;
const hexPath = (cx, cy, r) => Array.from({ length: 6 }, (_, i) => { const a = Math.PI / 180 * (60 * i - 90); return `${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`; }).join(" ");
const hex = (size, fill, label, fs = size * 0.42, txt = "#fff") => `<svg width="${size}" height="${size}" viewBox="0 0 100 100" aria-hidden="true"><polygon points="${hexPath(50, 50, 48)}" fill="${fill}"/><text x="50" y="50" dy=".35em" text-anchor="middle" font-family="Fig" font-weight="800" font-size="${fs * 100 / size}" fill="${txt}">${label}</text></svg>`;
const by = (c, { dark = false, size = 64, sub = true } = {}) => `<div class="by"><img src="${c.avatar}" style="width:${size}px;height:${size}px"><div><div style="font-weight:700;font-size:${size * 0.42}px;color:${dark ? "#fff" : C.ink}">${c.name}</div>${sub ? `<div style="font-size:${size * 0.34}px;color:${dark ? "rgba(255,255,255,.72)" : C.slate}">${c.role}</div>` : ""}</div></div>`;
const logo = (dark, h = 34) => `<img src="${dark ? LOGO_W : LOGO}" style="height:${h}px">`;
const pill = (t, { light = false, size = 30, icon = "arrow" } = {}) => `<span class="pill${light ? " light" : ""}" style="font-size:${size}px">${t}${icon ? ic(icon, size * 0.9) : ""}</span>`;
const tag = (t, col, size = 24) => `<span class="tag" style="background:${col};font-size:${size}px">${t}</span>`;
const grid = `background-image:linear-gradient(rgba(255,255,255,.05) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.05) 1px,transparent 1px),${BAND};background-size:60px 60px,60px 60px,100% 100%`;
const glow = (x, y, r, col = "rgba(78,170,240,.55)") => `<div style="position:absolute;left:${x - r}px;top:${y - r}px;width:${2 * r}px;height:${2 * r}px;border-radius:50%;background:radial-gradient(circle,${col},transparent 68%)"></div>`;
const cut = (c, { right = 0, left = null, bottom = 0, h = 800 } = {}) => c.cut ? `<img src="${c.cut}" style="position:absolute;${left !== null ? `left:${left}px` : `right:${right}px`};bottom:${bottom}px;height:${h}px;filter:drop-shadow(0 0 1.5px rgba(255,255,255,.55)) drop-shadow(0 24px 40px rgba(5,38,74,.35))">` : `<img src="${c.avatar}" style="position:absolute;${left !== null ? `left:${Math.max(40, left + h * 0.2)}px` : `right:${Math.max(50, right + h * 0.12)}px`};bottom:${bottom + h * 0.16}px;width:${Math.round(h * 0.56)}px;height:${Math.round(h * 0.56)}px;border-radius:50%;object-fit:cover;border:10px solid #fff;box-shadow:0 24px 50px rgba(5,38,74,.35)">`;
const progress = (i, n, col = C.navy, dark = false) => `<div style="display:flex;gap:8px">${Array.from({ length: n }, (_, k) => `<div style="width:${k === i ? 44 : 14}px;height:8px;border-radius:4px;background:${k === i ? col : dark ? "rgba(255,255,255,.3)" : C.mist}"></div>`).join("")}</div>`;

// BOSS wheel, clean: all areas muted, the weakest one red and labelled (from the Featured card he liked).
function wedge(cx, cy, r0, r1, a0, a1) {
  const p = (r, a) => `${(cx + r * Math.cos(a)).toFixed(1)} ${(cy + r * Math.sin(a)).toFixed(1)}`;
  return `M ${cx} ${cy} L ${p(r1, a0)} A ${r1} ${r1} 0 0 1 ${p(r1, a1)} Z`;
}
function wheel(size, { dark = false, focus = 7, label = true } = {}) {
  const r = size / 2, R = r * 0.86, st = (Math.PI * 2) / 10, s0 = -Math.PI / 2 - st / 2, bg = dark ? "#0b3762" : C.ground;
  const AREA = ["#4C667A", C.vision, C.vision, C.vision, C.velocity, C.velocity, C.velocity, C.value, C.value, C.value];
  const SC = [0.55, 0.72, 0.46, 0.6, 0.82, 0.5, 0.66, 0.36, 0.76, 0.58];
  let s = "";
  for (let i = 0; i < 10; i++) {
    const a0 = s0 + i * st, a1 = a0 + st;
    s += `<path d="${wedge(r, r, 0, R, a0, a1)}" fill="${AREA[i]}" opacity="${dark ? 0.25 : 0.1}" stroke="${bg}" stroke-width="3"/>`;
    s += `<path d="${wedge(r, r, 0, R * SC[i], a0, a1)}" fill="${i === focus ? "#EF4444" : dark ? "rgba(255,255,255,.55)" : "#CBD5E1"}" stroke="${bg}" stroke-width="3"/>`;
  }
  s += `<circle cx="${r}" cy="${r}" r="${R}" fill="none" stroke="${dark ? "rgba(255,255,255,.25)" : "#CBD5E1"}" stroke-width="2"/>`;
  if (label) { const a = s0 + (focus + 0.5) * st, lx = r + R * 1.02 * Math.cos(a), ly = r + R * 1.02 * Math.sin(a); const right = Math.cos(a) > 0; s += `<text x="${lx + (right ? 10 : -10)}" y="${ly + (Math.sin(a) > 0 ? 34 : -10)}" text-anchor="${right ? "start" : "end"}" font-family="Fig" font-weight="800" font-size="${size * 0.05}" fill="#EF4444">Your constraint</text>`; }
  return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-hidden="true" style="overflow:visible">${s}</svg>`;
}

const AREAS = [
  ["Aligned Vision", "vision"], ["Defined Strategy", "vision"], ["Disciplined Planning", "vision"],
  ["Profit & Cash Flow", "velocity"], ["Revenue & Marketing", "velocity"], ["Operations & Delivery", "velocity"],
  ["Financials & Metrics", "value"], ["Infrastructure & Systems", "value"], ["Team & Leadership", "value"],
];
const SHIFTS = [["Foggy future", "Clear direction"], ["Busy tactics", "Deliberate strategy"], ["Endless to-dos", "90-day rhythm"], ["Tight cash", "Reliable margin"], ["Feast or famine", "Predictable demand"], ["Owner-dependent", "Runs without you"], ["Gut feel", "Numbers you trust"], ["Daily heroics", "Repeatable systems"], ["Doing it all", "Team runs the machine"]];
const LEVELS = [
  { n: 1, name: "Overwhelm", line: "Too many fires. No time to think about what comes next.", here: ["You fight fires all day", "You don't know what to fix first"] },
  { n: 2, name: "Overworked", line: "Customers are happy, but every job runs through you.", here: ["Nothing moves unless you push it", "A week off feels impossible"] },
  { n: 3, name: "Organised", line: "Systems and a trained team. You can step away for a week.", here: ["Key jobs are written down", "The team handles most days"] },
  { n: 4, name: "Overseer", line: "Managers run the day to day. You work on the business.", here: ["You lead leaders", "Your diary has room to think"] },
  { n: 5, name: "Owner", line: "The business runs and grows without you in it.", here: ["Someone else runs it", "You choose your role"] },
];


// ---------- templates ----------

// CLASSIC ------------------------------------------------------------
add("classic-level", "Classic", "Level card", 1080, 1080, (c, v) => {
  const L = LEVELS[lvl(v.level)];
  return `<div class="f" style="background:#fff">
  <div class="band abs" style="inset:0 0 auto 0;height:560px;${grid}">
    <div class="abs" style="left:80px;top:80px;right:80px" ><div class="row" style="justify-content:space-between">${tag(`Level ${L.n} of 5`, LV[L.n], 26)}${logo(true, 32)}</div></div>
    <div class="abs h b" style="left:80px;top:196px;font-size:118px;color:#fff">${L.name}</div>
    <div class="abs" style="left:80px;top:350px;width:560px;font-size:36px;line-height:1.35;color:rgba(255,255,255,.85)">${v.line && v.line.trim() ? X(v.line) : L.line}</div>
    <div class="abs" style="right:70px;top:170px;filter:drop-shadow(0 20px 40px rgba(239,68,68,.45))">${hex(230, LV[L.n], L.n)}</div>
  </div>
  <div class="abs" style="left:80px;right:80px;top:630px;display:grid;grid-template-columns:1fr 1fr;gap:56px">
    ${[["Signs", "alert", LV[L.n], LN(v.signs)], ["First fixes", "check", "#16a34a", LN(v.fixes)]].map(([h, i, col, items]) => `
    <div><div class="b" style="font-size:34px;margin-bottom:22px">${h}</div>${items.map((t) => `<div class="row" style="gap:16px;font-size:30px;color:${C.slate6};padding:12px 0;border-top:1px solid ${C.line}">${ic(i, 30, col)}${t}</div>`).join("")}</div>`).join("")}
  </div>
  <div class="abs row" style="left:80px;right:80px;bottom:56px;justify-content:space-between">${by(c, { size: 60 })}<span style="font-size:24px;color:${C.slate}">${c.link}</span></div>
</div>`;
});

add("classic-pillar", "Classic", "Pillar card", 1080, 1080, (c, v) => `<div class="f" style="background:${C.mist}">
  <div class="band abs" style="left:0;top:0;bottom:0;width:620px;${grid}">
    <div class="abs" style="left:80px;top:80px">${logo(true, 32)}</div>
    <div class="abs" style="left:80px;top:250px;font-size:30px;font-weight:600;color:rgba(255,255,255,.7)">Pillar 1 of 3</div>
    <div class="abs h b" style="left:76px;top:296px;font-size:150px">Vision</div>
    <div class="abs" style="left:80px;top:480px;width:470px;font-size:36px;line-height:1.35;color:rgba(255,255,255,.88)">Know where the business is going, and how it wins.</div>
    <div class="abs" style="left:80px;right:70px;top:680px">${AREAS.slice(0, 3).map(([n], i) => `<div class="row" style="gap:20px;padding:20px 0;border-top:1px solid rgba(255,255,255,.18);font-size:32px;font-weight:600"><span style="width:44px;height:44px;border-radius:50%;background:rgba(255,255,255,.14);display:grid;place-items:center;font-size:24px">${i + 1}</span>${n}</div>`).join("")}</div>
  </div>
  <svg class="abs" style="left:640px;top:250px" width="420" height="560" viewBox="0 0 420 560" aria-hidden="true">
    <polygon points="${hexPath(210, 150, 140)}" fill="${C.vision}"/>
    <polygon points="${hexPath(90, 362, 140)}" fill="#fff" opacity=".7"/><polygon points="${hexPath(330, 362, 140)}" fill="#fff" opacity=".7"/>
    <text x="210" y="150" dy=".35em" text-anchor="middle" font-family="Fig" font-weight="800" font-size="40" fill="#fff">Vision</text>
    <text x="90" y="362" dy=".35em" text-anchor="middle" font-family="Fig" font-weight="700" font-size="34" fill="${C.velocity}" opacity=".8">Velocity</text>
    <text x="330" y="362" dy=".35em" text-anchor="middle" font-family="Fig" font-weight="700" font-size="34" fill="${C.value}" opacity=".8">Value</text>
  </svg>
  <div class="abs" style="left:660px;bottom:64px">${by(c, { size: 56 })}</div>
</div>`);

add("classic-quote", "Classic", "Quote with coach photo", 1080, 1080, (c, v) => `<div class="f" style="background:linear-gradient(180deg,#fff,${C.mist})">
  <div class="band abs" style="left:0;right:0;bottom:0;height:170px"></div>
  ${glow(860, 640, 400)}${cut(c, { right: -110, bottom: 0, h: 820 })}
  <div class="abs" style="left:80px;top:80px">${logo(false, 32)}</div>
  <div class="abs b" style="left:72px;top:150px;font-size:220px;line-height:1;color:${C.sky}">&ldquo;</div>
  <div class="abs h" style="left:80px;top:330px;width:470px;font-size:62px;font-weight:700">${X(v.quote)} <span class="lite" style="color:${C.slate}">${X(v.quoteLite)}</span></div>
  <div class="abs" style="left:80px;bottom:52px;color:#fff"><div style="font-size:36px;font-weight:800">${c.name}</div><div style="font-size:26px;color:rgba(255,255,255,.75)">${c.role}</div></div>
</div>`);

add("classic-score", "Classic", "BOSS Score lead magnet", 1080, 1080, (c, v) => `<div class="f" style="background:${C.ground}">
  <div class="abs" style="left:80px;top:84px;font-size:30px;font-weight:700;color:${C.navy}">${X(v.kicker)}</div>
  <div class="abs h" style="left:80px;top:150px;font-size:88px"><div class="lite" style="color:${C.slate}">${X(v.lite)}</div><div class="b">${X(v.bold)}</div></div>
  <div class="abs" style="left:80px;top:410px">${pill(X(v.cta), { size: 34 })}<div style="font-size:28px;color:${C.slate};margin-top:22px">${X(v.sub)}</div></div>
  <div class="abs" style="right:-150px;top:470px">${wheel(640, { focus: 7 })}</div>
  <div class="abs" style="left:80px;top:590px;font-size:26px;color:${C.slate}">${ic("link", 22, C.slate)} ${c.link}</div>
  <div class="abs" style="left:80px;bottom:60px">${by(c, { size: 60 })}</div>
</div>`);

add("classic-number", "Classic", "Big number", 1080, 1080, (c, v) => `<div class="f" style="background:#fff">
  <div class="abs b" style="left:50px;top:-30px;font-size:620px;line-height:1;background:${BAND};-webkit-background-clip:text;color:transparent">${X(v.number)}</div>
  <div class="abs h" style="left:470px;top:170px;width:540px;font-size:66px"><div class="b">${X(v.bold)}</div><div class="lite" style="color:${C.slate};margin-top:14px">${X(v.lite)}</div></div>
  <div class="abs" style="left:80px;right:80px;top:610px;display:grid;grid-template-columns:repeat(3,1fr);gap:14px">${AREAS.map(([n, p], i) => `<div style="background:${i === 3 ? "#fff" : tint(C[p], 0.1)};border:2px solid ${i === 3 ? "#EF4444" : "transparent"};color:${i === 3 ? "#EF4444" : C[p]};border-radius:8px;padding:16px 18px;font-size:24px;font-weight:700;min-height:94px">${i + 1}. ${n}</div>`).join("")}</div>
  <div class="abs row" style="left:80px;right:80px;bottom:56px;justify-content:space-between">${by(c, { size: 56 })}${logo(false, 30)}</div>
</div>`);

add("classic-win", "Classic", "Client win", 1080, 1080, (c, v) => `<div class="f band" style="${grid}">
  <div class="abs" style="left:80px;top:80px;right:80px" ><div class="row" style="justify-content:space-between"><span style="font-size:30px;font-weight:700;color:${C.sky}">Client win</span>${logo(true, 30)}</div></div>
  <div class="abs h b" style="left:80px;top:150px;width:900px;font-size:72px">${X(v.result)}</div>
  <div class="abs" style="left:80px;right:80px;top:380px;background:#fff;color:${C.ink};border-radius:8px;padding:48px;box-shadow:0 30px 60px rgba(0,0,0,.25)">
    <div class="row" style="gap:20px"><div style="width:80px;height:80px;border-radius:50%;background:${C.mist}"></div><div><div style="font-size:32px;font-weight:800">${X(v.client)}</div><div style="font-size:24px;color:${C.slate}">${X(v.clientRole)}</div></div><div style="margin-left:auto;color:#F59E0B;font-size:36px;letter-spacing:4px">★★★★★</div></div>
    <div style="font-size:40px;line-height:1.4;margin-top:34px;font-weight:500">${X(v.words)}</div>
    <div style="font-size:22px;color:${C.slate};margin-top:28px">${X(v.source)}</div>
  </div>
  <div class="abs" style="left:80px;bottom:60px">${by(c, { dark: true, size: 60 })}</div>
</div>`);

const eventBody = (c, v, sq) => `<div class="f band" style="${grid}">
  ${glow(sq ? 760 : 960, sq ? 780 : 420, sq ? 430 : 340)}${cut(c, sq ? { right: -10, bottom: 0, h: 600 } : { right: 20, bottom: 0, h: 560 })}
  <div class="abs" style="left:${sq ? 80 : 64}px;top:${sq ? 80 : 60}px">${logo(true, sq ? 32 : 28)}</div>
  <div class="abs" style="left:${sq ? 80 : 64}px;top:${sq ? 180 : 130}px;width:${sq ? 920 : 680}px">
    <span class="tag" style="background:#fff;color:${C.navy};font-size:${sq ? 26 : 22}px">${X(v.tag)}</span>
    <div class="h" style="font-size:${sq ? 84 : 60}px;margin-top:24px"><div class="lite" style="color:rgba(255,255,255,.75)">${X(v.lite)}</div><div class="b">${X(v.bold)}</div></div>
    <div class="row" style="gap:28px;margin-top:${sq ? 36 : 26}px;font-size:${sq ? 32 : 26}px;font-weight:600">${ic("cal", sq ? 32 : 26)}${X(v.date)} ${ic("clock", sq ? 32 : 26)}${X(v.time)}</div>
    <div style="margin-top:${sq ? 44 : 30}px">${pill(X(v.cta), { light: true, size: sq ? 32 : 26 })}</div>
    <div style="margin-top:16px;font-size:${sq ? 24 : 20}px;color:rgba(255,255,255,.7)">${v.eventLink && v.eventLink.trim() ? X(v.eventLink) : c.link.replace(/score\/.*/, "workshop")}</div>
  </div>
  <div class="abs" style="${sq ? "right:60px;bottom:60px" : "right:40px;bottom:36px"};background:#fff;color:${C.ink};border-radius:8px;padding:14px 22px"><div style="font-size:${sq ? 28 : 22}px;font-weight:800">${c.name}</div><div style="font-size:${sq ? 22 : 18}px;color:${C.slate}">${X(v.host)}</div></div>
</div>`;
add("classic-event-wide", "Classic", "Workshop invite, landscape", 1200, 627, (c, v) => eventBody(c, v, false));
add("classic-event-square", "Classic", "Workshop invite, square", 1080, 1080, (c, v) => eventBody(c, v, true));

// CLEAN (Pierre-style frameworks) -----------------------------------
const cleanHead = (lite, bold, c, top = 80) => `
  <div class="abs h" style="left:70px;top:${top}px;width:800px;font-size:72px"><div class="lite" style="color:${C.slate}">${lite}</div><div class="b">${bold}</div></div>
  <div class="abs" style="right:70px;top:${top + 10}px;text-align:right"><img src="${c.avatar}" style="width:112px;height:112px;border-radius:50%;object-fit:cover;border:4px solid #fff;box-shadow:0 4px 14px rgba(13,31,49,.15)"><div style="font-size:22px;color:${C.slate};margin-top:8px;font-style:italic">By ${c.name}</div></div>`;
const cleanFoot = `<div class="abs" style="left:70px;bottom:46px">${logo(false, 30)}</div>`;
const box = (col, inner, style = "") => `<div style="position:relative;background:${tint(col, 0.1)};border:2px dashed ${tint(col, 0.55)};border-radius:8px;${style}">${inner}</div>`;
const boxTag = (t, col) => `<span class="tag abs" style="left:18px;top:-20px;background:${col};font-size:24px">${t}</span>`;

add("clean-levels", "Clean", "5 Levels ladder", 1080, 1350, (c, v) => `<div class="f" style="background:${C.ground}">
  ${cleanHead(X(v.headLite), X(v.headBold), c)}
  <div class="abs col" style="left:70px;right:70px;top:330px;gap:34px;align-items:center">
    ${[...LEVELS].reverse().map((L, i) => box(LV[L.n], `${boxTag(`${L.n} / ${L.name}`, LV[L.n])}<div style="font-size:29px;line-height:1.35;color:${C.slate6};padding:34px 26px 20px">${L.line}</div>`, `width:${600 + i * 85}px`) + (L.n === 3 ? `<div class="row" style="width:100%;gap:14px;margin:-6px 0 -6px;color:${C.ink};font-size:24px;font-weight:700"><div style="flex:1;border-top:3px dashed ${C.ink}"></div>${ic("eye", 30, C.ink)}${X(v.stall)}<div style="flex:1;border-top:3px dashed ${C.ink}"></div></div>` : "")).join("")}
  </div>
  ${cleanFoot}
</div>`);

add("clean-layers", "Clean", "3 Pillars as layers", 1080, 1350, (c, v) => {
  const cx = 540, cy = 820;
  const ring = (r, col) => `<div class="abs" style="left:${cx - r}px;top:${cy - r}px;width:${2 * r}px;height:${2 * r}px;border-radius:50%;background:${tint(col, 0.12)};border:2px dashed ${tint(col, 0.6)}"></div>`;
  const chip = (t, x, y, col) => `<span class="abs" style="left:${x}px;top:${y}px;transform:translate(-50%,-50%);background:#fff;color:${col};border:1.5px solid ${tint(col, 0.35)};border-radius:6px;padding:6px 12px;font-size:21px;font-weight:700;white-space:nowrap">${t}</span>`;
  const head = (t, y, col) => `<span class="tag abs" style="left:${cx}px;top:${y}px;transform:translate(-50%,-50%);background:${col};font-size:28px">${t}</span>`;
  return `<div class="f" style="background:${C.ground}">
  ${cleanHead(X(v.headLite), X(v.headBold), c)}
  ${ring(470, C.value)}${ring(330, C.velocity)}${ring(190, C.vision)}
  ${head("3. Value", cy - 470, C.value)}${head("2. Velocity", cy - 330, C.velocity)}${head("1. Vision", cy - 190, C.vision)}
  ${chip("Aligned Vision", cx, cy - 92, C.vision)}${chip("Defined Strategy", cx, cy - 22, C.vision)}${chip("Disciplined Planning", cx, cy + 48, C.vision)}
  <div class="abs" style="left:${cx}px;top:${cy + 112}px;transform:translate(-50%,-50%);font-size:20px;color:${C.slate};font-style:italic">${X(v.centre)}</div>
  ${chip("Profit & Cash Flow", cx - 260, cy - 30, C.velocity)}${chip("Revenue & Marketing", cx + 262, cy - 30, C.velocity)}${chip("Operations & Delivery", cx, cy + 262, C.velocity)}
  ${chip("Financials & Metrics", cx - 352, cy + 250, C.value)}${chip("Infrastructure & Systems", cx + 330, cy + 250, C.value)}${chip("Team & Leadership", cx, cy + 402, C.value)}
  </div>`;
});

add("clean-shifts", "Clean", "From / To table", 1080, 1350, (c, v) => `<div class="f" style="background:${C.ground}">
  ${cleanHead(X(v.headLite), X(v.headBold), c)}
  <div class="abs" style="left:70px;right:70px;top:400px">
    <div class="row" style="gap:20px;margin-bottom:22px"><div style="flex:1">${tag("From", LV[1], 26)}</div><div style="width:44px"></div><div style="flex:1">${tag("To", "#16a34a", 26)}</div></div>
    ${SHIFTS.map(([f, t], i) => `<div class="row" style="gap:20px;margin-bottom:14px">
      <div style="flex:1;background:${tint(LV[1], 0.08)};border:2px dashed ${tint(LV[1], 0.4)};border-radius:8px;padding:15px 22px;font-size:30px;color:${C.slate6}"><span style="color:${C.slate};font-size:22px;font-weight:700;margin-right:12px">${i + 1}</span>${f}</div>
      ${ic("arrow", 44, C.ink, 2.2)}
      <div style="flex:1;background:${tint("#16a34a", 0.08)};border:2px dashed ${tint("#16a34a", 0.45)};border-radius:8px;padding:15px 22px;font-size:30px;font-weight:700">${t}</div></div>`).join("")}
  </div>
  ${cleanFoot}
</div>`);

add("clean-quadrant", "Clean", "Quadrant map", 1080, 1350, (c, v) => {
  const q = [["Do it yourself", C.navy, LN(v.q1), 260, 470], ["Protect it", "#16a34a", LN(v.q2), 790, 470], ["Hand it off", LV[2], LN(v.q3), 260, 940], ["Build a system", C.value, LN(v.q4), 790, 940]];
  return `<div class="f" style="background:${C.ground}">
  ${cleanHead(X(v.headLite), X(v.headBold), c)}
  <div class="abs" style="left:540px;top:330px;bottom:150px;border-left:3px solid ${C.ink}"></div>
  <div class="abs" style="left:70px;right:70px;top:740px;border-top:3px solid ${C.ink}"></div>
  <div class="abs" style="left:540px;top:300px;transform:translateX(-50%);background:${C.ground};padding:0 14px;font-size:26px;font-weight:700">Only you can do it</div>
  <div class="abs" style="left:540px;bottom:118px;transform:translateX(-50%);background:${C.ground};padding:0 14px;font-size:26px;font-weight:700">Someone else could</div>
  <div class="abs" style="left:70px;top:752px;font-size:24px;font-weight:700">Pays today</div>
  <div class="abs" style="right:70px;top:752px;font-size:24px;font-weight:700">Pays for years</div>
  ${q.map(([h, col, items, x, y]) => `<div class="abs col" style="left:${x}px;top:${y - 130}px;transform:translateX(-50%);align-items:center;gap:18px"><div style="font-size:38px;font-weight:800;color:${col};margin-bottom:10px">${h}</div>${items.map((t) => `<span style="background:${tint(col, 0.12)};border:2px dashed ${tint(col, 0.5)};color:${C.ink};border-radius:6px;padding:12px 22px;font-size:30px;font-weight:600">${t}</span>`).join("")}</div>`).join("")}
  ${cleanFoot}
</div>`;
});

add("clean-funnel", "Clean", "Funnel", 1080, 1350, (c, v) => {
  const F = [["1/Leads", "People who could buy from you", C.vision], ["2/Conversations", "People you talk to this week", C.velocity], ["3/Calls booked", "People who agree to a proper chat", C.value], ["4/Clients won", "People who say yes", "#16a34a"]];
  return `<div class="f" style="background:${C.ground}">
  ${cleanHead(X(v.headLite), X(v.headBold), c)}
  ${F.map(([t, d, col], i) => { const w = 940 - i * 150, top = 340 + i * 205; return `<div class="abs" style="left:${540 - w / 2}px;top:${top}px;width:${w}px;height:170px;clip-path:polygon(0 0,100% 0,${100 - 7}% 100%,7% 100%);background:${tint(col, 0.13)}"></div><div class="abs" style="left:${540 - w / 2}px;top:${top}px;width:${w}px;height:170px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px">${tag(t, col, 26)}<div style="font-size:27px;color:${C.slate6}">${d}</div></div>`; }).join("")}
  <div class="abs" style="left:70px;right:70px;bottom:120px;background:#fff;border-radius:8px;padding:26px 30px;font-size:28px;line-height:1.4;box-shadow:0 2px 10px rgba(13,31,49,.06)"><b>${X(v.tipBold)}</b> <span style="color:${C.slate6}">${X(v.tip)}</span></div>
  ${cleanFoot}
</div>`;
});

add("clean-checklist", "Clean", "Checklist", 1080, 1350, (c, v) => `<div class="f" style="background:${C.ground}">
  ${cleanHead(X(v.headLite), X(v.headBold), c)}
  <div class="abs" style="left:70px;right:70px;top:340px">${box(LV[2], `${boxTag("2 / Overworked", LV[2])}<div style="padding:44px 34px 18px">${LN(v.items).map((t) => `<div class="row" style="gap:20px;font-size:33px;padding:19px 0;color:${C.ink}"><span style="width:40px;height:40px;border-radius:6px;border:3px solid ${LV[2]};display:grid;place-items:center;flex:none">${ic("check", 26, LV[2], 3.2)}</span>${t}</div>`).join("")}</div>`)}</div>
  <div class="abs" style="left:70px;right:70px;bottom:118px;background:${C.ink};color:#fff;border-radius:8px;padding:28px 32px;font-size:29px;line-height:1.4"><b>${X(v.tipBold)}</b> ${X(v.tip)}</div>
  ${cleanFoot}
</div>`);

// NATIVE ------------------------------------------------------------
const textPost = (c, v, dark) => `<div class="f" style="background:${dark ? BAND : C.ground};display:grid;place-items:center">
  <div style="width:900px;background:${dark ? "#0e2236" : "#fff"};color:${dark ? "#fff" : C.ink};border-radius:8px;padding:64px 64px 52px;box-shadow:0 20px 50px rgba(13,31,49,${dark ? ".4" : ".08"})">
    <div class="row" style="gap:22px">${`<img src="${c.avatar}" style="width:104px;height:104px;border-radius:50%;object-fit:cover">`}<div><div style="font-size:36px;font-weight:800">${c.name}</div><div style="font-size:27px;color:${dark ? "rgba(255,255,255,.6)" : C.slate}">${c.role}</div></div></div>
    <div style="font-size:50px;line-height:1.3;font-weight:500;margin-top:44px;letter-spacing:-.01em">${X(v.text)}</div>
    <div style="font-size:24px;color:${dark ? "rgba(255,255,255,.5)" : C.slate};margin-top:44px;padding-top:24px;border-top:1px solid ${dark ? "rgba(255,255,255,.12)" : C.line}">${X(v.stamp)}</div>
  </div></div>`;
add("native-text-light", "Native", "Text post, light", 1080, 1080, (c, v) => textPost(c, v, false));
add("native-text-dark", "Native", "Text post, dark", 1080, 1080, (c, v) => textPost(c, v, true));

add("native-notes", "Native", "Phone notes", 1080, 1350, (c, v) => `<div class="f" style="background:#fbfaf6">
  <div class="abs row" style="left:56px;right:56px;top:56px;justify-content:space-between;color:#d99a00;font-size:34px;font-weight:600"><span class="row" style="gap:4px">${ic("back", 40, "#d99a00", 2.6)}Notes</span><span class="row" style="gap:34px">${ic("share", 34, "#d99a00")}<span>Done</span></span></div>
  <div class="abs" style="left:0;right:0;top:150px;text-align:center;font-size:24px;color:#9a9a92">${X(v.date)}</div>
  <div class="abs" style="left:80px;right:80px;top:220px">
    <div class="b" style="font-size:72px;letter-spacing:-.02em">${X(v.title)}</div>
    <div style="font-size:34px;color:#55554f;margin-top:18px;line-height:1.4">${X(v.intro)}</div>
    ${LN(v.items).map((t, i) => `<div class="row" style="gap:24px;font-size:40px;margin-top:${i ? 26 : 46}px"><span style="width:44px;height:44px;border-radius:50%;border:3px solid ${i < 2 ? "#d99a00" : "#c9c9c0"};background:${i < 2 ? "#d99a00" : "transparent"};display:grid;place-items:center;flex:none">${i < 2 ? ic("check", 28, "#fff", 3.4) : ""}</span><span style="${i < 2 ? "color:#9a9a92;text-decoration:line-through" : ""}">${t}</span></div>`).join("")}
    <div style="font-size:34px;color:#55554f;margin-top:56px;line-height:1.45">${X(v.outro)}</div>
  </div>
  <div class="abs row" style="left:80px;right:80px;bottom:56px;justify-content:space-between">${by(c, { size: 56 })}<span style="font-size:22px;color:#9a9a92">${c.link}</span></div>
</div>`);

add("native-paper", "Native", "Handwritten page", 1080, 1080, (c, v) => `<div class="f" style="background:#d9cbb8 url(${BG("studio")}) center/cover">
  <div class="abs" style="inset:0;background:rgba(220,228,236,.55)"></div>
  <div class="abs" style="left:110px;top:70px;width:860px;height:940px;transform:rotate(-2deg);background:#fffdf7;background-image:repeating-linear-gradient(transparent 0 62px,#c9dbee 62px 64px);background-position:0 40px;box-shadow:0 30px 60px rgba(13,31,49,.28),0 2px 0 rgba(0,0,0,.05)">
    <div class="abs" style="left:96px;top:0;bottom:0;border-left:3px solid #f3a6a6"></div>
    <div class="abs hand" style="left:130px;top:48px;font-size:84px;font-weight:700;color:#1c3d7a">${X(v.title)}</div>
    <svg class="abs" style="left:126px;top:150px" width="560" height="30" viewBox="0 0 560 30" aria-hidden="true"><path d="M4 18 C 150 4, 320 26, 552 10" stroke="#1c3d7a" stroke-width="5" fill="none" stroke-linecap="round"/></svg>
    ${LN(v.items).map((t, i) => `<div class="abs hand" style="left:130px;top:${232 + i * 128}px;font-size:56px;color:#1c3d7a;width:720px;line-height:1.1;white-space:nowrap">${i + 1}. ${t}</div>`).join("")}
    <svg class="abs" style="left:100px;top:318px" width="720" height="150" viewBox="0 0 720 150" aria-hidden="true"><ellipse cx="360" cy="75" rx="350" ry="62" stroke="#e03131" stroke-width="5" fill="none" transform="rotate(-1.5 360 75)"/></svg>
    <div class="abs marker" style="right:50px;top:462px;font-size:40px;color:#e03131;transform:rotate(-6deg)">${X(v.note)}</div>
  </div>
  <div class="abs" style="right:60px;bottom:46px;background:#fff;border-radius:8px;padding:12px 18px;box-shadow:0 6px 16px rgba(0,0,0,.15)">${by(c, { size: 50 })}</div>
</div>`);

add("native-messages", "Native", "Text messages", 1080, 1350, (c, v) => {
  const msgs = LN(v.chat).map((m, i) => [i % 2, m]);
  return `<div class="f" style="background:#fff">
  <div class="abs col" style="left:0;right:0;top:0;height:230px;align-items:center;justify-content:flex-end;padding-bottom:22px;background:#f7f7f9;border-bottom:1px solid #e5e5ea"><img src="${c.avatar}" style="width:96px;height:96px;border-radius:50%;object-fit:cover"><div style="font-size:26px;margin-top:10px;font-weight:600">${c.name}</div></div>
  <div class="abs col" style="left:56px;right:56px;top:290px;gap:22px">
    <div style="text-align:center;font-size:22px;color:#8e8e93;margin-bottom:6px">${X(v.when)}</div>
    ${msgs.map(([me, t]) => `<div style="align-self:${me ? "flex-end" : "flex-start"};max-width:760px;background:${me ? "#1f7bc7" : "#e9e9eb"};color:${me ? "#fff" : "#111"};border-radius:36px;padding:26px 34px;font-size:38px;line-height:1.3">${t}</div>`).join("")}
  </div>
  <div class="abs" style="left:56px;right:56px;bottom:60px;background:${C.ground};border-radius:8px;padding:24px 30px" ><div class="row" style="justify-content:space-between"><div style="font-size:28px;font-weight:700">${X(v.foot)}</div>${logo(false, 26)}</div></div>
</div>`;
});

// CAROUSELS (4:5) ---------------------------------------------------
add("car-levels-1", "Carousel: 5 Levels (Classic)", "1 Cover", 1080, 1350, (c, v) => `<div class="f band" style="${grid}">
  ${glow(760, 1080, 520)}${cut(c, { right: -60, bottom: 0, h: 760 })}
  <div class="abs" style="left:80px;top:80px">${logo(true, 32)}</div>
  <div class="abs h" style="left:80px;top:220px;width:900px;font-size:104px"><div class="lite" style="color:rgba(255,255,255,.75)">${X(v.coverLite)}</div><div class="b">${X(v.coverBold)}</div></div>
  <div class="abs row" style="left:80px;top:560px;gap:12px">${[1, 2, 3, 4, 5].map((n) => hex(78, LV[n], n)).join("")}</div>
  <div class="abs" style="left:80px;bottom:70px;color:#fff"><div style="font-size:34px;font-weight:800">${c.name}</div><div style="font-size:26px;color:rgba(255,255,255,.72)">${c.role}</div></div>
  <div class="abs" style="left:80px;bottom:200px;width:64px;height:64px;border-radius:50%;border:2px solid rgba(255,255,255,.5);display:grid;place-items:center">${ic("arrow", 30, "#fff")}</div>
</div>`);
LEVELS.forEach((L, i) => add(`car-levels-${i + 2}`, "Carousel: 5 Levels (Classic)", `${i + 2} Level ${L.n}`, 1080, 1350, (c, v) => `<div class="f" style="background:#fff">
  <div class="abs" style="left:0;right:0;top:0;height:14px;background:${LV[L.n]}"></div>
  <div class="abs row" style="left:80px;right:80px;top:84px;justify-content:space-between">${progress(L.n - 1, 5, LV[L.n])}<span style="font-size:24px;color:${C.slate}">${i + 2} / 7</span></div>
  <div class="abs" style="left:66px;top:190px;filter:drop-shadow(0 18px 30px ${tint(LV[L.n], 0.45)})">${hex(230, LV[L.n], L.n)}</div>
  <div class="abs" style="left:80px;top:470px;font-size:30px;font-weight:700;color:${LV[L.n]}">Level ${L.n} of 5</div>
  <div class="abs h b" style="left:76px;top:516px;font-size:132px">${L.name}</div>
  <div class="abs" style="left:80px;top:690px;width:900px;font-size:44px;line-height:1.35;color:${C.slate6}">${X(v[`l${L.n}line`] ?? L.line)}</div>
  <div class="abs" style="left:80px;right:80px;top:900px;background:${tint(LV[L.n], 0.09)};border-radius:8px;padding:34px 38px"><div style="font-size:28px;font-weight:800;margin-bottom:14px">You're here if</div>${(v[`l${L.n}here`] != null ? LN(v[`l${L.n}here`]) : L.here.map(esc)).slice(0, 3).map((t) => `<div class="row" style="gap:16px;font-size:34px;padding:8px 0">${ic("check", 32, LV[L.n], 3)}${t}</div>`).join("")}</div>
  <div class="abs row" style="left:80px;right:80px;bottom:60px;justify-content:space-between">${by(c, { size: 54, sub: false })}${logo(false, 28)}</div>
</div>`));
add("car-levels-7", "Carousel: 5 Levels (Classic)", "7 Call to action", 1080, 1350, (c, v) => `<div class="f band" style="${grid}">
  <div class="abs" style="left:80px;top:80px">${logo(true, 32)}</div>
  <div class="abs h" style="left:80px;top:260px;width:920px;font-size:96px"><div class="lite" style="color:rgba(255,255,255,.75)">${X(v.ctaLite)}</div><div class="b">${X(v.ctaBold)}</div></div>
  <div class="abs" style="left:80px;top:540px;font-size:38px;line-height:1.4;width:860px;color:rgba(255,255,255,.88)">${X(v.ctaBody)}</div>
  <div class="abs" style="left:80px;top:760px">${pill(X(v.ctaButton), { light: true, size: 36 })}<div style="margin-top:22px;font-size:28px;color:rgba(255,255,255,.72)">${c.link}</div></div>
  <div class="abs" style="left:80px;right:80px;bottom:70px;padding-top:40px;border-top:1px solid rgba(255,255,255,.2)">${by(c, { dark: true, size: 84 })}</div>
</div>`);

const MYTHS = [0, 1, 2];
const myths = (v) => { const m = LN(v.myths).map(PARTS); return [0, 1, 2].map((i) => m[i] || ["", ""]); };
add("car-myths-1", "Carousel: 3 Myths (Clean)", "1 Cover", 1080, 1350, (c, v) => `<div class="f" style="background:${C.ground}">
  <div class="abs" style="left:80px;top:80px">${logo(false, 30)}</div>
  <div class="abs h" style="left:80px;top:200px;width:920px;font-size:104px"><div class="b">${X(v.coverBold)}</div><div class="lite" style="color:${C.slate}">${X(v.coverLite)}</div></div>
  <div class="abs col" style="left:80px;right:80px;top:600px;gap:44px">${myths(v).map(([m], i) => box(LV[1], `${boxTag(`Myth ${i + 1}`, LV[1])}<div style="font-size:42px;color:${C.slate6};padding:40px 30px 28px;text-decoration:line-through;text-decoration-color:${LV[1]};text-decoration-thickness:3px">${m}</div>`)).join("")}</div>
  <div class="abs row" style="left:80px;right:80px;bottom:60px;justify-content:space-between">${by(c, { size: 64 })}<span class="row" style="gap:10px;font-size:26px;color:${C.slate}">Swipe ${ic("arrow", 26, C.slate)}</span></div>
</div>`);
MYTHS.forEach((i) => add(`car-myths-${i + 2}`, "Carousel: 3 Myths (Clean)", `${i + 2} Myth ${i + 1}`, 1080, 1350, (c, v) => `<div class="f" style="background:${C.ground}">
  <div class="abs row" style="left:80px;right:80px;top:84px;justify-content:space-between">${progress(i + 1, 5)}<span style="font-size:24px;color:${C.slate}">${i + 2} / 6</span></div>
  <div class="abs b" style="left:80px;top:170px;font-size:44px;color:${C.slate}">Myth ${i + 1}</div>
  <div class="abs" style="left:80px;right:80px;top:280px">${box(LV[1], `${boxTag("Myth", LV[1])}<div class="h" style="font-size:60px;font-weight:700;color:${C.slate6};padding:56px 40px 44px;text-decoration:line-through;text-decoration-color:${LV[1]};text-decoration-thickness:4px">${myths(v)[i][0]}</div>`)}</div>
  <div class="abs" style="left:500px;top:610px">${ic("down", 80, C.ink, 2)}</div>
  <div class="abs" style="left:80px;right:80px;top:740px">${box("#16a34a", `${boxTag("Truth", "#16a34a")}<div class="h" style="font-size:56px;font-weight:800;padding:56px 40px 48px">${myths(v)[i][1]}</div>`)}</div>
  <div class="abs row" style="left:80px;right:80px;bottom:56px;justify-content:space-between">${by(c, { size: 54, sub: false })}${logo(false, 26)}</div>
</div>`));
add("car-myths-5", "Carousel: 3 Myths (Clean)", "5 Summary", 1080, 1350, (c, v) => `<div class="f" style="background:${C.ground}">
  <div class="abs row" style="left:80px;right:80px;top:84px;justify-content:space-between">${progress(4, 5)}<span style="font-size:24px;color:${C.slate}">5 / 6</span></div>
  <div class="abs h b" style="left:80px;top:190px;font-size:96px">${X(v.rememberTitle)}</div>
  <div class="abs col" style="left:80px;right:80px;top:380px;gap:28px">${LN(v.remember).map((t, i) => `<div class="row" style="gap:26px;background:#fff;border-radius:8px;padding:34px 36px;box-shadow:0 2px 10px rgba(13,31,49,.06)"><span style="width:64px;height:64px;border-radius:50%;background:#16a34a;display:grid;place-items:center;flex:none">${ic("check", 36, "#fff", 3)}</span><span style="font-size:42px;font-weight:700;line-height:1.25">${t}</span></div>`).join("")}</div>
  <div class="abs row" style="left:80px;right:80px;bottom:56px;justify-content:space-between">${by(c, { size: 54, sub: false })}${logo(false, 26)}</div>
</div>`);
add("car-myths-6", "Carousel: 3 Myths (Clean)", "6 Call to action", 1080, 1350, (c, v) => `<div class="f" style="background:${C.ground}">
  <div class="abs" style="right:-170px;top:640px">${wheel(640, { label: false })}</div>
  <div class="abs h" style="left:80px;top:170px;width:900px;font-size:92px"><div class="lite" style="color:${C.slate}">${X(v.ctaLite)}</div><div class="b">${X(v.ctaBold)}</div></div>
  <div class="abs" style="left:80px;top:440px;width:520px;font-size:38px;line-height:1.4;color:${C.slate6}">${X(v.ctaBody)}</div>
  <div class="abs" style="left:80px;top:700px">${pill(X(v.ctaButton), { size: 34 })}<div style="margin-top:20px;font-size:26px;color:${C.slate}">${c.link}</div></div>
  <div class="abs" style="left:80px;right:80px;bottom:60px;padding-top:36px;border-top:1px solid ${C.line}">${by(c, { size: 80 })}</div>
</div>`);

// STORIES / REELS (9:16) --------------------------------------------
add("story-reel", "Story and reel", "Reel cover", 1080, 1920, (c, v) => `<div class="f band" style="background:url(${BG("streaks")}) center/cover">
  <div class="abs" style="inset:0;background:linear-gradient(180deg,rgba(5,38,74,.2),rgba(5,38,74,.75))"></div>
  ${glow(540, 1460, 560)}${cut(c, { left: 540 - 0.842 * 1050 / 2, bottom: 0, h: 1050 })}
  <div class="abs h" style="left:80px;right:80px;top:250px;text-align:center"><div class="b" style="font-size:150px;line-height:.95;text-transform:uppercase;color:#fff">${X(v.bold)}</div><div class="lite" style="font-size:66px;margin-top:26px;color:rgba(255,255,255,.85)">${X(v.lite)}</div></div>
  <div class="abs" style="left:0;right:0;bottom:110px;text-align:center"><span style="background:#fff;color:${C.ink};border-radius:8px;padding:14px 24px;font-size:32px;font-weight:800">${c.name}</span></div>
</div>`);
add("story-poll", "Story and reel", "Story poll", 1080, 1920, (c, v) => `<div class="f" style="background:${C.ground}">
  <div class="abs row" style="left:40px;right:40px;top:40px;gap:8px">${[1, 0, 0].map((on) => `<div style="flex:1;height:6px;border-radius:3px;background:${on ? C.ink : C.mist}"></div>`).join("")}</div>
  <div class="abs" style="left:80px;top:110px">${by(c, { size: 72 })}</div>
  <div class="abs h" style="left:80px;right:80px;top:330px;font-size:104px"><div class="lite" style="color:${C.slate}">${X(v.lite)}</div><div class="b">${X(v.bold)}</div></div>
  <div class="abs col" style="left:80px;right:80px;top:700px;gap:22px">${[...LEVELS].reverse().map((L) => `<div class="row" style="gap:28px;background:#fff;border-radius:8px;padding:22px 28px;box-shadow:0 2px 10px rgba(13,31,49,.06)">${hex(84, LV[L.n], L.n)}<div><div style="font-size:42px;font-weight:800">${L.name}</div><div style="font-size:26px;color:${C.slate}">${L.line.split(".")[0]}.</div></div></div>`).join("")}</div>
  <div class="abs" style="left:0;right:0;bottom:180px;text-align:center;font-size:32px;color:${C.slate}">${X(v.foot)}</div>
</div>`);
add("story-link", "Story and reel", "Story with link", 1080, 1920, (c, v) => `<div class="f band" style="${grid}">
  <div class="abs" style="left:80px;top:120px">${logo(true, 34)}</div>
  <div class="abs h" style="left:80px;right:80px;top:300px;font-size:110px"><div class="lite" style="color:rgba(255,255,255,.75)">${X(v.lite)}</div><div class="b">${X(v.bold)}</div></div>
  <div class="abs" style="left:150px;top:700px">${wheel(780, { dark: true, focus: 4 })}</div>
  <div class="abs" style="left:0;right:0;top:1640px;text-align:center"><span class="row" style="display:inline-flex;gap:14px;background:#fff;color:${C.navy};border-radius:12px;padding:22px 34px;font-size:34px;font-weight:800;box-shadow:0 10px 30px rgba(0,0,0,.25)">${ic("link", 34, C.navy, 2.6)}${X(v.button)}</span><div style="margin-top:20px;font-size:28px;color:rgba(255,255,255,.75)">${X(v.sub)}</div></div>
</div>`);

// ROUND 2 ---------------------------------------------------------------
const PHOTO_ROOM = `${ASSET}/room-workshop.jpg`;
const PILLARS = [["Vision", "vision", "Know where you're going", [0, 1, 2]], ["Velocity", "velocity", "Make profit come in faster", [3, 4, 5]], ["Value", "value", "Build a business that runs without you", [6, 7, 8]]];

// Classic
add("classic-beforeafter", "Classic", "Before / after", 1080, 1080, (c, v) => `<div class="f" style="background:#fff">
  <div class="abs" style="left:0;top:0;bottom:0;width:540px;background:${C.ground}"></div>
  <div class="band abs" style="right:0;top:0;bottom:0;width:540px;${grid}"></div>
  <div class="abs" style="left:70px;top:80px;font-size:30px;font-weight:700;color:${C.slate}">${X(v.beforeLabel)}</div>
  <div class="abs" style="left:610px;top:80px;font-size:30px;font-weight:700;color:${C.sky}">${X(v.afterLabel)}</div>
  <div class="abs h b" style="left:70px;top:140px;width:420px;font-size:72px;color:${C.slate}">${X(v.beforeTitle)}</div>
  <div class="abs h b" style="left:610px;top:140px;width:420px;font-size:72px;color:#fff">${X(v.afterTitle)}</div>
  <div class="abs col" style="left:70px;top:300px;width:420px">${LN(v.before).map((t) => `<div class="row" style="gap:16px;font-size:31px;color:${C.slate6};padding:20px 0;border-top:1px solid ${C.line}">${ic("x", 30, LV[1], 3)}${t}</div>`).join("")}</div>
  <div class="abs col" style="left:610px;top:300px;width:420px">${LN(v.after).map((t) => `<div class="row" style="gap:16px;font-size:31px;color:#fff;padding:20px 0;border-top:1px solid rgba(255,255,255,.18)">${ic("check", 30, "#4ade80", 3)}${t}</div>`).join("")}</div>
  <div class="abs" style="left:70px;bottom:60px">${by(c, { size: 56 })}</div>
  <div class="abs" style="right:70px;bottom:72px">${logo(true, 30)}</div>
  <div class="abs" style="left:540px;top:540px;transform:translate(-50%,-50%);width:96px;height:96px;border-radius:50%;background:#fff;display:grid;place-items:center;box-shadow:0 10px 30px rgba(13,31,49,.25)">${ic("arrow", 44, C.navy, 2.6)}</div>
</div>`);

add("classic-step", "Classic", "Step card", 1080, 1080, (c, v) => `<div class="f" style="background:${C.ground}">
  <div class="abs" style="left:0;right:0;top:0;height:360px;background:linear-gradient(120deg,${C.velocity},${C.sky})"></div>
  <div class="abs row" style="left:80px;right:80px;top:76px;justify-content:space-between;color:#fff"><span style="font-size:30px;font-weight:700">Velocity · Step 4 of 9</span>${logo(true, 30)}</div>
  <div class="abs h b" style="left:80px;top:150px;font-size:104px;color:#fff">Profit & Cash Flow</div>
  <div class="abs" style="left:80px;right:80px;top:410px;display:grid;grid-template-columns:1fr 80px 1fr;align-items:center">
    <div style="background:#fff;border-radius:8px;padding:30px 32px;box-shadow:0 2px 10px rgba(13,31,49,.06)"><div style="font-size:24px;font-weight:700;color:${LV[1]}">From</div><div style="font-size:46px;font-weight:800;margin-top:8px">Tight cash</div></div>
    <div style="justify-self:center">${ic("arrow", 50, C.ink, 2.2)}</div>
    <div style="background:#fff;border-radius:8px;padding:30px 32px;box-shadow:0 2px 10px rgba(13,31,49,.06)"><div style="font-size:24px;font-weight:700;color:#16a34a">To</div><div style="font-size:46px;font-weight:800;margin-top:8px">Reliable margin</div></div>
  </div>
  <div class="abs" style="left:80px;right:80px;top:640px;font-size:38px;line-height:1.4;color:${C.slate6}">The business makes a healthy profit and always has the cash to pay its bills.</div>
  <div class="abs" style="left:80px;right:80px;top:800px;background:#fff;border-radius:8px;padding:24px 30px;font-size:30px;box-shadow:0 2px 10px rgba(13,31,49,.06)"><span style="color:${C.velocity};font-weight:800">Ask yourself:</span> do you know your margin on every job?</div>
  <div class="abs row" style="left:80px;bottom:150px;gap:10px">${AREAS.map((_, i) => `<span style="width:${i === 3 ? 60 : 30}px;height:10px;border-radius:5px;background:${i === 3 ? C.velocity : C.mist}"></span>`).join("")}</div>
  <div class="abs" style="left:80px;bottom:60px">${by(c, { size: 56 })}</div>
</div>`);

add("classic-countdown", "Classic", "Workshop countdown", 1080, 1080, (c, v) => `<div class="f band" style="${grid}">
  ${glow(540, 470, 420, "rgba(78,170,240,.35)")}
  <div class="abs" style="left:80px;top:80px">${logo(true, 32)}</div>
  <div class="abs" style="left:0;right:0;top:170px;text-align:center"><span class="tag" style="background:${LV[1]};font-size:28px">${X(v.tag)}</span></div>
  <div class="abs b" style="left:0;right:0;top:230px;text-align:center;font-size:400px;line-height:1">${X(v.number)}</div>
  <div class="abs" style="left:0;right:0;top:620px;text-align:center;font-size:44px;font-weight:300;color:rgba(255,255,255,.8)">${X(v.unit)}</div>
  <div class="abs" style="left:0;right:0;top:720px;text-align:center;font-size:40px;font-weight:800">${X(v.title)}</div>
  <div class="abs row" style="left:0;right:0;top:800px;justify-content:center;gap:26px;font-size:30px;font-weight:600">${ic("cal", 30)}${X(v.date)} ${ic("clock", 30)}${X(v.time)}</div>
  <div class="abs" style="left:0;right:0;bottom:80px;text-align:center">${pill(X(v.cta), { light: true, size: 30 })}</div>
</div>`);

add("classic-replay", "Classic", "Replay ready", 1080, 1080, (c, v) => `<div class="f" style="background:#000">
  <div class="abs" style="inset:0;background:url(${PHOTO_ROOM}) center/cover;filter:saturate(.8)"></div>
  <div class="abs" style="inset:0;background:linear-gradient(180deg,rgba(5,38,74,.35),rgba(5,38,74,.92) 70%)"></div>
  <div class="abs" style="left:80px;top:80px">${logo(true, 32)}</div>
  <div class="abs" style="left:540px;top:380px;transform:translate(-50%,-50%);width:170px;height:170px;border-radius:50%;background:rgba(255,255,255,.95);display:grid;place-items:center;box-shadow:0 20px 50px rgba(0,0,0,.35)"><svg width="70" height="70" viewBox="0 0 24 24" aria-hidden="true"><polygon points="7,4 20,12 7,20" fill="${C.navy}"/></svg></div>
  <div class="abs" style="left:80px;right:80px;top:600px;color:#fff"><span class="tag" style="background:#fff;color:${C.navy};font-size:26px">${X(v.tag)}</span><div class="h b" style="font-size:76px;margin-top:22px">${X(v.title)}</div><div style="font-size:30px;margin-top:22px;color:rgba(255,255,255,.75)">${X(v.sub)} · ${v.replayLink && v.replayLink.trim() ? X(v.replayLink) : c.link.replace(/score\/.*/, "replay")}</div></div>
</div>`);

add("classic-tip", "Classic", "Quick tip", 1080, 1080, (c, v) => `<div class="f" style="background:${C.mist}">
  <div class="abs" style="left:80px;top:80px;right:80px;bottom:80px;background:#fff;border-radius:8px;box-shadow:0 20px 50px rgba(13,31,49,.1)"></div>
  <div class="abs" style="left:150px;top:150px;width:120px;height:120px;border-radius:50%;background:${tint(C.navy, 0.1)};display:grid;place-items:center"><svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="${C.navy}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18h6"/><path d="M10 22h4"/><path d="M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.3 1 2.1V17h6v-.2c0-.8.4-1.6 1-2.1A7 7 0 0 0 12 2z"/></svg></div>
  <div class="abs" style="left:150px;top:310px;font-size:30px;font-weight:700;color:${C.navy}">${X(v.kicker)}</div>
  <div class="abs h" style="left:150px;top:360px;width:780px;font-size:70px"><span class="b">${X(v.bold)}</span> <span class="lite" style="color:${C.slate}">${X(v.lite)}</span></div>
  <div class="abs row" style="left:150px;right:150px;bottom:140px;justify-content:space-between;padding-top:30px;border-top:1px solid ${C.line}">${by(c, { size: 56 })}${logo(false, 30)}</div>
</div>`);

add("classic-question", "Classic", "Question card", 1080, 1080, (c, v) => `<div class="f band" style="${grid}">
  <div class="abs" style="left:80px;top:80px">${logo(true, 32)}</div>
  <div class="abs row" style="left:80px;right:80px;top:210px;gap:26px">${LN(v.cards).slice(0, 3).map(PARTS).map(([l, n, u], i) => [l, n, u || "", [LV[1], LV[3], "#4ade80"][i]]).map(([l, n, u, col], i) => `<div style="flex:1;background:#fff;color:${C.ink};border-radius:8px;overflow:hidden;transform:rotate(${[-3, 1.5, -1][i]}deg);box-shadow:0 20px 40px rgba(0,0,0,.25)"><div style="background:${col};color:#fff;font-size:22px;font-weight:700;padding:10px 18px">${l}</div><div style="padding:22px 18px"><div class="b" style="font-size:76px;line-height:1">${n}</div><div style="font-size:24px;color:${C.slate}">${u}</div></div></div>`).join("")}</div>
  <div class="abs" style="left:80px;top:610px;font-size:30px;font-weight:700;color:${C.sky}">${X(v.kicker)}</div>
  <div class="abs h b" style="left:80px;top:656px;width:900px;font-size:80px">${X(v.question)}</div>
  <div class="abs" style="left:80px;bottom:60px">${by(c, { dark: true, size: 56 })}</div>
</div>`);

add("classic-guide", "Classic", "Free guide", 1080, 1080, (c, v) => `<div class="f" style="background:${C.ground}">
  <div class="abs" style="right:-40px;top:0;bottom:0;width:520px;background:${BAND};clip-path:polygon(28% 0,100% 0,100% 100%,0 100%)"></div>
  <div class="abs" style="right:110px;top:220px;width:400px;height:540px;transform:perspective(1400px) rotateY(-18deg) rotateZ(2deg);border-radius:4px 10px 10px 4px;background:#fff;box-shadow:-18px 30px 60px rgba(5,38,74,.45);overflow:hidden">
    <div style="height:220px;background:linear-gradient(120deg,#08396a,#1a6fb8);padding:32px;color:#fff"><div style="font-size:20px;font-weight:700;opacity:.8">Free guide</div><div class="b" style="font-size:44px;line-height:1.05;margin-top:12px">${X(v.book)}</div></div>
    <div style="padding:28px 32px">${LN(v.items).map((t, i) => `<div class="row" style="gap:12px;font-size:21px;padding:9px 0;border-bottom:1px solid ${C.line}"><span style="width:26px;height:26px;border-radius:50%;background:${tint(C.navy, 0.1)};color:${C.navy};font-size:15px;font-weight:800;display:grid;place-items:center">${i + 1}</span>${t}</div>`).join("")}</div>
    <div class="abs" style="left:0;top:0;bottom:0;width:14px;background:linear-gradient(90deg,rgba(0,0,0,.18),transparent)"></div>
  </div>
  <div class="abs" style="left:80px;top:80px">${logo(false, 32)}</div>
  <div class="abs" style="left:80px;top:250px;font-size:28px;font-weight:700;color:${C.navy}">${X(v.kicker)}</div>
  <div class="abs h" style="left:80px;top:300px;width:470px;font-size:72px"><div class="b">${X(v.bold)}</div><div class="lite" style="color:${C.slate}">${X(v.lite)}</div></div>
  <div class="abs" style="left:80px;top:600px">${pill(X(v.cta), { size: 32, icon: "down" })}<div style="margin-top:18px;font-size:24px;color:${C.slate}">${X(v.note)}</div></div>
  <div class="abs" style="left:80px;bottom:60px">${by(c, { size: 56 })}</div>
</div>`);

add("classic-thumb", "Classic", "YouTube thumbnail", 1280, 720, (c, v) => `<div class="f band" style="${grid}">
  ${glow(980, 420, 380)}${cut(c, { right: 20, bottom: 0, h: 680 })}
  <div class="abs" style="left:70px;top:70px"><span class="tag" style="background:${LV[1]};font-size:30px">${X(v.tag)}</span></div>
  <div class="abs b" style="left:62px;top:150px;width:760px;font-size:150px;line-height:.92;letter-spacing:-.04em;text-transform:uppercase">${X(v.big)}</div>
  <div class="abs" style="left:70px;top:470px;width:640px;font-size:44px;font-weight:300;color:rgba(255,255,255,.85)">${X(v.sub)}</div>
  <svg class="abs" style="left:58px;top:136px" width="700" height="300" viewBox="0 0 700 300" aria-hidden="true"><path d="M20 160 C 120 40, 560 20, 670 120" stroke="${LV[1]}" stroke-width="10" fill="none" stroke-linecap="round" opacity=".0"/></svg>
  <div class="abs" style="left:70px;bottom:50px">${logo(true, 30)}</div>
</div>`);

// Clean
add("clean-venn", "Clean", "Venn", 1080, 1350, (c, v) => {
  const circ = (x, y, col, t, tx, ty) => `<div class="abs" style="left:${x - 250}px;top:${y - 250}px;width:500px;height:500px;border-radius:50%;background:${tint(col, 0.14)};border:2px dashed ${tint(col, 0.6)}"></div><span class="tag abs" style="left:${tx}px;top:${ty}px;transform:translate(-50%,-50%);background:${col};font-size:30px">${t}</span>`;
  return `<div class="f" style="background:${C.ground}">
  ${cleanHead(X(v.headLite), X(v.headBold), c)}
  ${circ(390, 640, C.vision, "Vision", 300, 520)}${circ(690, 640, C.velocity, "Velocity", 780, 520)}${circ(540, 900, C.value, "Value", 540, 1080)}
  <div class="abs" style="left:540px;top:740px;transform:translate(-50%,-50%);background:#fff;border-radius:8px;padding:14px 20px;font-size:26px;font-weight:800;text-align:center;box-shadow:0 4px 14px rgba(13,31,49,.12);line-height:1.2">Runs<br>without you</div>
  ${[["Growing, but it<br>all hangs on you", 540, 560], ["Clear plan,<br>tight cash", 410, 835], ["Cash and systems,<br>no direction", 670, 835]].map(([t, x, y]) => `<div class="abs" style="left:${x}px;top:${y}px;transform:translate(-50%,-50%);font-size:23px;color:${C.slate6};text-align:center;font-style:italic;line-height:1.25">${t}</div>`).join("")}
  ${cleanFoot}
</div>`;
});

add("clean-timeline", "Clean", "90-day timeline", 1080, 1350, (c, v) => `<div class="f" style="background:${C.ground}">
  ${cleanHead(X(v.headLite), X(v.headBold), c)}
  <div class="abs" style="left:150px;top:330px;bottom:200px;border-left:4px dashed ${C.mist}"></div>
  ${LN(v.months).slice(0, 3).map(PARTS).map(([t, items], i) => [`Month ${i + 1}`, t, [C.vision, C.velocity, C.value][i], (items || "").split(",").map((s) => s.trim()).filter(Boolean)]).map(([m, t, col, items], i) => `
  <div class="abs" style="left:122px;top:${360 + i * 280}px;width:60px;height:60px;border-radius:50%;background:${col};display:grid;place-items:center;color:#fff;font-weight:800;font-size:28px;box-shadow:0 0 0 8px ${C.ground}">${i + 1}</div>
  <div class="abs" style="left:220px;right:70px;top:${340 + i * 280}px">${box(col, `${boxTag(m, col)}<div style="padding:34px 28px 22px"><div class="b" style="font-size:40px">${t}</div><div class="row" style="gap:12px;flex-wrap:wrap;margin-top:14px">${items.map((x) => `<span style="background:#fff;border-radius:6px;padding:8px 14px;font-size:23px;color:${C.slate6}">${x}</span>`).join("")}</div></div>`)}</div>`).join("")}
  ${cleanFoot}
</div>`);

add("clean-pyramid", "Clean", "Fix-in-order pyramid", 1080, 1350, (c, v) => {
  const L = LN(v.layers).slice(0, 4).map(PARTS).map(([t, d], i, a) => [`${a.length - i}/${t}`, d || "", ["#16a34a", C.value, C.velocity, C.vision][4 - a.length + i]]);
  return `<div class="f" style="background:${C.ground}">
  ${cleanHead(X(v.headLite), X(v.headBold), c)}
  ${L.map(([t, d, col], i) => { const w = 360 + i * 200, top = 330 + i * 182; return `<div class="abs" style="left:${540 - w / 2}px;top:${top}px;width:${w}px;height:170px;clip-path:polygon(${i === 0 ? "50% 0,50% 0" : "8% 0,92% 0"},100% 100%,0 100%);background:${tint(col, 0.16)}"></div><div class="abs col" style="left:${540 - w / 2}px;top:${top + (i === 0 ? 40 : 0)}px;width:${w}px;height:${i === 0 ? 130 : 170}px;align-items:center;justify-content:center;gap:10px">${tag(t, col, 26)}<div style="font-size:${i === 0 ? 22 : 27}px;color:${C.slate6}">${d}</div></div>`; }).join("")}
  <div class="abs row" style="left:70px;right:70px;bottom:120px;gap:18px;background:#fff;border-radius:8px;padding:24px 30px;box-shadow:0 2px 10px rgba(13,31,49,.06)">${ic("alert", 40, LV[2])}<div style="font-size:27px;line-height:1.4"><b>${X(v.tipBold)}</b> <span style="color:${C.slate6}">${X(v.tip)}</span></div></div>
  ${cleanFoot}
</div>`;
});

add("clean-compare", "Clean", "Comparison table", 1080, 1350, (c, v) => `<div class="f" style="background:${C.ground}">
  ${cleanHead(X(v.headLite), X(v.headBold), c)}
  <div class="abs" style="left:70px;right:70px;top:330px;background:#fff;border-radius:8px;overflow:hidden;box-shadow:0 2px 10px rgba(13,31,49,.06)">
    <div style="display:grid;grid-template-columns:1fr 1fr"><div style="background:${tint(LV[1], 0.12)};padding:20px 28px;font-size:28px;font-weight:800;color:${LV[1]}">${X(v.left)}</div><div style="background:${tint("#16a34a", 0.12)};padding:20px 28px;font-size:28px;font-weight:800;color:#16a34a">${X(v.right)}</div></div>
    ${LN(v.rows).slice(0, 7).map(PARTS).map(([a, b]) => `<div style="display:grid;grid-template-columns:1fr 1fr;border-top:1px solid ${C.line}"><div class="row" style="gap:14px;padding:36px 28px;font-size:29px;color:${C.slate6}">${ic("x", 28, LV[1], 3)}${a}</div><div class="row" style="gap:14px;padding:36px 28px;font-size:29px;font-weight:700;border-left:1px solid ${C.line}">${ic("check", 28, "#16a34a", 3)}${b}</div></div>`).join("")}
  </div>
  ${cleanFoot}
</div>`);

add("clean-loop", "Clean", "Weekly loop", 1080, 1350, (c, v) => {
  const cx = 540, cy = 800, R = 300;
  const N = LN(v.steps).slice(0, 4).map(PARTS).map(([t, w, d], i) => [t, w || "", d || "", [C.vision, C.velocity, C.value, "#16a34a"][i], [-90, 0, 90, 180][i]]);
  return `<div class="f" style="background:${C.ground}">
  ${cleanHead(X(v.headLite), X(v.headBold), c)}
  <svg class="abs" style="left:${cx - R}px;top:${cy - R}px" width="${2 * R}" height="${2 * R}" viewBox="0 0 ${2 * R} ${2 * R}" aria-hidden="true"><circle cx="${R}" cy="${R}" r="${R - 4}" fill="none" stroke="${C.ink}" stroke-width="3" stroke-dasharray="12 12"/></svg>
  ${[45, 135, 225, 315].map((a) => { const r = Math.PI / 180 * a, x = cx + (R - 2) * Math.cos(r), y = cy + (R - 2) * Math.sin(r); return `<div class="abs" style="left:${x - 18}px;top:${y - 18}px;transform:rotate(${a + 90}deg)">${ic("arrow", 36, C.ink, 2.6)}</div>`; }).join("")}
  ${N.map(([t, when, d, col, a]) => { const r = Math.PI / 180 * a, x = cx + R * Math.cos(r), y = cy + R * Math.sin(r); return `<div class="abs" style="left:${x}px;top:${y}px;transform:translate(-50%,-50%);width:290px">${box(col, `${boxTag(t, col)}<div style="padding:30px 18px 16px;text-align:center"><div style="font-size:22px;font-weight:700;color:${col}">${when}</div><div style="font-size:24px;color:${C.slate6};margin-top:4px;line-height:1.3">${d}</div></div>`, "background:#fff")}</div>`; }).join("")}
  <div class="abs" style="left:${cx}px;top:${cy}px;transform:translate(-50%,-50%);text-align:center"><div class="b" style="font-size:56px">${X(v.centre)}</div><div style="font-size:26px;color:${C.slate}">${X(v.centreSub)}</div></div>
  ${cleanFoot}
</div>`;
});

add("clean-gap", "Clean", "Sales vs profit chart", 1080, 1350, (c, v) => `<div class="f" style="background:${C.ground}">
  ${cleanHead(X(v.headLite), X(v.headBold), c)}
  <div class="abs" style="left:70px;right:70px;top:330px;height:640px;background:#fff;border-radius:8px;box-shadow:0 2px 10px rgba(13,31,49,.06)">
    <svg class="abs" style="left:0;top:0" width="940" height="640" viewBox="0 0 940 640" aria-hidden="true">
      ${[0, 1, 2, 3].map((i) => `<line x1="80" x2="900" y1="${120 + i * 130}" y2="${120 + i * 130}" stroke="${C.line}" stroke-width="2"/>`).join("")}
      <path d="M80 500 C 300 470, 500 330, 900 130" stroke="${C.velocity}" stroke-width="8" fill="none" stroke-linecap="round"/>
      <path d="M80 540 C 300 530, 600 520, 900 515" stroke="${LV[1]}" stroke-width="8" fill="none" stroke-linecap="round"/>
      <line x1="860" x2="860" y1="155" y2="505" stroke="${C.ink}" stroke-width="3" stroke-dasharray="8 8"/>
      ${["Year 1", "Year 2", "Year 3"].map((t, i) => `<text x="${110 + i * 380}" y="600" font-family="Fig" font-size="24" fill="${C.slate}">${t}</text>`).join("")}
    </svg>
    <span class="tag abs" style="left:520px;top:200px;background:${C.velocity};font-size:26px">Sales</span>
    <span class="tag abs" style="left:520px;top:450px;background:${LV[1]};font-size:26px">Profit</span>
    <div class="abs" style="left:600px;top:300px;width:230px;text-align:right;font-size:26px;font-weight:800">${X(v.gap)}<div style="font-size:21px;font-weight:500;color:${C.slate6}">${X(v.gapNote)}</div></div>
  </div>
  <div class="abs row" style="left:70px;right:70px;top:1010px;gap:18px;background:#fff;border-radius:8px;padding:28px 30px;font-size:30px;line-height:1.4;box-shadow:0 2px 10px rgba(13,31,49,.06)">${ic("alert", 40, LV[2])}<div><b>${X(v.tipBold)}</b> <span style="color:${C.slate6}">${X(v.tip)}</span></div></div>
  ${cleanFoot}
</div>`);

// Native
add("native-stickies", "Native", "Sticky notes", 1080, 1080, (c, v) => `<div class="f" style="background:#f4f5f2">
  <div class="abs" style="inset:40px;background:#fff;border:14px solid #d6dae0;border-radius:8px;box-shadow:inset 0 0 60px rgba(0,0,0,.04)"></div>
  <div class="abs marker" style="left:110px;top:100px;font-size:62px;color:${C.ink}">${X(v.title)}</div>
  ${LN(v.notes).slice(0, 3).map((t, i) => [t, ...[["#fde68a", -4, 110, 230], ["#fbcfe8", 3, 560, 260], ["#bae6fd", -2, 330, 600]][i]]).map(([t, col, r, x, y], i) => `<div class="abs hand" style="left:${x}px;top:${y}px;width:390px;height:350px;background:${col};transform:rotate(${r}deg);box-shadow:0 14px 24px rgba(0,0,0,.14);padding:40px 34px;font-size:56px;line-height:1.05;color:#1f2937"><div class="marker" style="font-size:34px;color:${[LV[1], LV[2], C.navy][i]};margin-bottom:14px">${i + 1}</div>${t}</div>`).join("")}
  <div class="abs" style="right:80px;bottom:76px;background:#fff;border-radius:8px;padding:10px 16px;box-shadow:0 6px 16px rgba(0,0,0,.1)">${by(c, { size: 48 })}</div>
</div>`);

add("native-calendar", "Native", "Calendar week", 1080, 1350, (c, v) => {
  const days = ["Mon", "Tue", "Wed", "Thu", "Fri"];
  const ev = [[0, 0, 2, "Fix the van", 1], [0, 3, 3, "Quotes", 2], [1, 0, 4, "Staff cover", 1], [1, 5, 2, "Invoices", 2], [2, 1, 2, "Supplier call", 2], [2, 4, 3, "Site visit", 1], [3, 0, 3, "Quotes", 2], [3, 4, 1, "Payroll", 1], [4, 0, 2, "Complaint", 1], [4, 3, 1, "Strategy", 0], [4, 5, 2, "Catch up", 2], [0, 6, 2, "Cover shift", 1], [1, 7, 2, "Emails", 2], [2, 7, 2, "Quotes", 2], [3, 5, 3, "Late delivery", 1], [4, 7, 2, "Emails", 2]];
  return `<div class="f" style="background:#fff">
  <div class="abs" style="left:56px;right:56px;top:56px"><div class="row" style="justify-content:space-between"><div class="b" style="font-size:52px">${X(v.month)}</div><span style="font-size:26px;color:${C.slate}">${X(v.week)}</span></div></div>
  <div class="abs" style="left:56px;right:56px;top:150px;display:grid;grid-template-columns:70px repeat(5,minmax(0,1fr));font-size:24px;color:${C.slate}"><div></div>${days.map((d, i) => `<div style="text-align:center;font-weight:700;color:${C.ink}">${d} ${7 + i}</div>`).join("")}</div>
  <div class="abs" style="left:56px;right:56px;top:200px;height:900px;border-top:1px solid ${C.line}">
    ${Array.from({ length: 9 }, (_, h) => `<div class="abs" style="left:0;right:0;top:${h * 100}px;border-top:1px solid ${C.line}"><span style="font-size:20px;color:${C.slate};position:absolute;top:6px">${8 + h}:00</span></div>`).join("")}
    ${ev.map(([d, s, len, t, k]) => `<div class="abs" style="left:${70 + d * 182 + 4}px;top:${s * 100 + 4}px;width:174px;height:${len * 100 - 8}px;border-radius:6px;padding:10px 12px;font-size:21px;font-weight:700;background:${[tint("#16a34a", 0.18), tint(LV[1], 0.16), tint(LV[2], 0.16)][k]};border-left:4px solid ${["#16a34a", LV[1], LV[2]][k]};color:${C.ink}">${t}</div>`).join("")}
  </div>
  <svg class="abs" style="left:${56 + 70 + 4 * 182 - 10}px;top:${200 + 300 - 14}px" width="200" height="130" viewBox="0 0 200 130" aria-hidden="true"><ellipse cx="100" cy="64" rx="94" ry="58" stroke="#e03131" stroke-width="5" fill="none"/></svg>
  <div class="abs" style="left:56px;right:56px;bottom:56px;background:${C.ground};border-radius:8px;padding:26px 30px;font-size:31px;line-height:1.4"><b>${X(v.noteBold)}</b> <span style="color:${C.slate6}">${X(v.note)}</span></div>
</div>`;
});

add("native-receipt", "Native", "Receipt", 1080, 1350, (c, v) => `<div class="f" style="background:${C.mist}">
  <div class="abs" style="left:230px;top:80px;width:620px;background:#fffefb;padding-bottom:90px!important;transform:rotate(1.5deg);box-shadow:0 30px 60px rgba(13,31,49,.2);font-family:'Courier New',monospace;color:#222;padding:60px 54px;-webkit-mask:radial-gradient(14px at 50% 100%,#0000 98%,#000) 0 0/28px 100% repeat-x">
    <div style="text-align:center;font-size:34px;font-weight:700;letter-spacing:2px">${X(v.title)}</div>
    <div style="text-align:center;font-size:22px;margin-top:8px">${X(v.sub)}</div>
    <div style="text-align:center;font-size:20px;margin-top:6px;color:#666">${X(v.meta)}</div>
    <div style="border-top:3px dashed #999;margin:34px 0 22px"></div>
    ${LN(v.rows).slice(0, 9).map(PARTS).map(([a, b]) => `<div class="row" style="justify-content:space-between;font-size:28px;padding:12px 0">${a}<span>${b}</span></div>`).join("")}
    <div style="border-top:3px dashed #999;margin:22px 0"></div>
    <div class="row" style="justify-content:space-between;font-size:34px;font-weight:700">${X(v.totalLabel)}<span>${X(v.total)}</span></div>
    <div style="font-size:22px;color:#666;margin-top:12px">${X(v.totalNote)}</div>
    <div style="border-top:3px dashed #999;margin:34px 0 26px"></div>
    <div style="text-align:center;font-size:22px">${X(v.foot)}</div>
    <div style="text-align:center;font-size:22px;font-weight:700;margin-top:6px">${c.link}</div>
    <div style="margin:30px auto 0;width:360px;height:70px;background:repeating-linear-gradient(90deg,#222 0 3px,transparent 3px 6px,#222 6px 7px,transparent 7px 11px)"></div>
  </div>
  <div class="abs" style="left:60px;bottom:60px">${by(c, { size: 52 })}</div>
</div>`);

add("native-search", "Native", "Search bar", 1080, 1080, (c, v) => `<div class="f" style="background:#fff">
  <div class="abs" style="left:80px;top:80px">${logo(false, 30)}</div>
  <div class="abs" style="left:90px;right:90px;top:330px;border-radius:40px;box-shadow:0 4px 20px rgba(13,31,49,.14);background:#fff">
    <div class="row" style="gap:22px;padding:28px 36px;font-size:36px"><svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="${C.slate}" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>${X(v.query)}<span style="width:3px;height:42px;background:${C.ink};margin-left:-14px"></span></div>
    <div style="border-top:1px solid ${C.line};padding:10px 0 18px">${LN(v.suggestions).slice(0, 5).map((t) => `<div class="row" style="gap:22px;padding:16px 36px;font-size:30px;color:${C.slate6}"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="${C.slate}" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg><span>${t}</span></div>`).join("")}</div>
  </div>
  <div class="abs h" style="left:90px;right:90px;top:150px;font-size:54px"><span class="lite" style="color:${C.slate}">${X(v.kicker)}</span></div>
  <div class="abs h b" style="left:90px;right:90px;bottom:170px;font-size:50px">${X(v.answer)}</div>
  <div class="abs" style="left:90px;bottom:70px">${by(c, { size: 56 })}</div>
</div>`);

add("native-polaroid", "Native", "Photo with caption", 1080, 1350, (c, v) => `<div class="f" style="background:#e9e4dc">
  <div class="abs" style="left:110px;top:90px;width:860px;padding:36px 36px 170px;background:#fff;transform:rotate(-2.5deg);box-shadow:0 30px 60px rgba(0,0,0,.22)">
    <div style="height:640px;background:url(${PHOTO_ROOM}) center/cover"></div>
    <div class="abs hand" style="left:46px;bottom:92px;font-size:62px;color:#1c3d7a;line-height:1">${X(v.line1)}</div>
    <div class="abs hand" style="left:46px;bottom:28px;font-size:62px;color:#1c3d7a;line-height:1">${X(v.line2)}</div>
  </div>
  <div class="abs" style="left:460px;top:60px;width:180px;height:56px;background:rgba(253,230,138,.75);transform:rotate(3deg)"></div>
  <div class="abs" style="left:110px;right:110px;bottom:180px;font-size:34px;line-height:1.4;color:${C.ink}">${X(v.text)}</div>
  <div class="abs" style="left:110px;bottom:70px">${by(c, { size: 56 })}</div>
</div>`);

add("native-index", "Native", "Index card", 1080, 1080, (c, v) => `<div class="f" style="background:${C.navy} url(${BG("studio")}) center/cover">
  <div class="abs" style="inset:0;background:rgba(11,77,136,.72)"></div>
  <div class="abs" style="left:120px;top:200px;width:840px;height:560px;background:#fffdf7;transform:rotate(-3deg);box-shadow:0 30px 60px rgba(0,0,0,.3);background-image:linear-gradient(transparent 104px,#f3a6a6 104px 107px,transparent 107px),repeating-linear-gradient(transparent 0 58px,#cfe0f2 58px 60px);background-position:0 0,0 108px">
    <div class="abs marker" style="left:46px;top:30px;font-size:52px;color:${LV[1]}">${X(v.kicker)}</div>
    <div class="abs hand" style="left:46px;top:150px;width:760px;font-size:76px;line-height:.97;color:#1c3d7a">${X(v.text)}</div>
  </div>
  <div class="abs" style="left:0;right:0;bottom:90px;text-align:center"><span style="display:inline-block;background:#fff;border-radius:8px;padding:10px 16px">${by(c, { size: 50 })}</span></div>
</div>`);

add("native-poster", "Native", "Big-type poster", 1080, 1080, (c, v) => `<div class="f" style="background:${POSTER[v.colour] ? POSTER[v.colour][0] : LV[3]}">
  <div class="abs b" style="left:70px;top:90px;right:70px;font-size:190px;line-height:.9;letter-spacing:-.045em;color:${POSTER[v.colour] ? POSTER[v.colour][1] : C.ink}">${X(v.text)}</div>
  <div class="abs" style="left:76px;bottom:70px;right:76px;border-top:3px solid ${C.ink};padding-top:26px" ><div class="row" style="justify-content:space-between"><span style="font-size:30px;font-weight:800;color:${C.ink}">${c.name}</span><span style="font-size:26px;font-weight:600;color:${C.ink}">${c.role}</span></div></div>
</div>`);

// Carousel 3: the 3 pillars as step cards (Classic)
add("car-pillars-1", "Carousel: 3 Pillars (Classic)", "1 Cover", 1080, 1350, (c, v) => `<div class="f band" style="${grid}">
  <div class="abs" style="left:80px;top:80px">${logo(true, 32)}</div>
  <div class="abs h" style="left:80px;top:230px;width:920px;font-size:104px"><div class="lite" style="color:rgba(255,255,255,.75)">${X(v.coverLite)}</div><div class="b">${X(v.coverBold)}</div></div>
  <div class="abs" style="left:80px;right:80px;top:760px;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px">${AREAS.map(([n, p], i) => `<div style="background:rgba(255,255,255,${0.06 + (["vision", "velocity", "value"].indexOf(p)) * 0.05});border:1px solid rgba(255,255,255,.16);border-radius:8px;padding:16px 18px;font-size:22px;font-weight:600;min-height:84px"><span style="opacity:.6">${i + 1}</span> ${n}</div>`).join("")}</div>
  <div class="abs" style="left:80px;bottom:70px">${by(c, { dark: true, size: 64 })}</div>
</div>`);
PILLARS.forEach(([name, key, line, idx], i) => add(`car-pillars-${i + 2}`, "Carousel: 3 Pillars (Classic)", `${i + 2} ${name}`, 1080, 1350, (c, v) => `<div class="f" style="background:${C.ground}">
  <div class="abs" style="left:0;right:0;top:0;height:420px;background:${key === "vision" ? "linear-gradient(120deg,#08396a,#1a6fb8)" : key === "velocity" ? `linear-gradient(120deg,${C.velocity},${C.sky})` : "linear-gradient(120deg,#0a7fa6,#17abd6)"}"></div>
  <div class="abs row" style="left:80px;right:80px;top:80px;justify-content:space-between;color:#fff"><span style="font-size:28px;font-weight:700">Pillar ${i + 1} of 3</span><span style="font-size:24px;opacity:.8">${i + 2} / 6</span></div>
  <div class="abs h b" style="left:76px;top:160px;font-size:140px;color:#fff">${name}</div>
  <div class="abs" style="left:80px;top:330px;font-size:38px;color:rgba(255,255,255,.88)">${v[`p${i + 1}line`] != null ? X(v[`p${i + 1}line`]) : line}</div>
  <div class="abs col" style="left:80px;right:80px;top:470px;gap:30px">${idx.map((a) => `<div style="background:#fff;border-radius:8px;overflow:hidden;box-shadow:0 2px 10px rgba(13,31,49,.06)"><div class="row" style="justify-content:space-between;background:${tint(C[key], 0.1)};padding:12px 26px;font-size:22px;font-weight:800;color:${C[key]}">Step ${a + 1}${ic("arrow", 22, C[key])}</div><div style="padding:30px 26px"><div class="b" style="font-size:44px">${AREAS[a][0]}</div><div class="row" style="gap:12px;font-size:29px;color:${C.slate6};margin-top:8px">${SHIFTS[a][0]} ${ic("arrow", 24, C.slate)} <b style="color:${C.ink}">${SHIFTS[a][1]}</b></div></div></div>`).join("")}</div>
  <div class="abs row" style="left:80px;right:80px;bottom:56px;justify-content:space-between">${by(c, { size: 54, sub: false })}${logo(false, 28)}</div>
</div>`));
add("car-pillars-5", "Carousel: 3 Pillars (Classic)", "5 How it fits", 1080, 1350, (c, v) => `<div class="f" style="background:#fff">
  <div class="abs row" style="left:80px;right:80px;top:84px;justify-content:space-between">${progress(4, 6)}<span style="font-size:24px;color:${C.slate}">5 / 6</span></div>
  <div class="abs h" style="left:80px;top:170px;font-size:84px"><div class="lite" style="color:${C.slate}">${X(v.stackLite)}</div><div class="b">${X(v.stackBold)}</div></div>
  <div class="abs col" style="left:80px;right:80px;top:470px;gap:16px">${[...PILLARS].reverse().map(([n, k, l]) => `<div class="row" style="gap:26px;background:${C[k]};color:#fff;border-radius:8px;padding:52px 34px"><div class="b" style="font-size:46px;width:250px">${n}</div><div style="font-size:30px;opacity:.9">${l}</div></div>`).join("")}<div class="row" style="gap:26px;background:#4C667A;color:#fff;border-radius:8px;padding:52px 34px"><div class="b" style="font-size:46px;width:250px">You</div><div style="font-size:30px;opacity:.9">The owner's habits hold it all up</div></div></div>
  <div class="abs row" style="left:80px;right:80px;bottom:56px;justify-content:space-between">${by(c, { size: 54, sub: false })}${logo(false, 28)}</div>
</div>`);
add("car-pillars-6", "Carousel: 3 Pillars (Classic)", "6 Call to action", 1080, 1350, (c, v) => `<div class="f band" style="${grid}">
  ${glow(800, 1100, 480)}${cut(c, { right: -60, bottom: 0, h: 700 })}
  <div class="abs" style="left:80px;top:80px">${logo(true, 32)}</div>
  <div class="abs h" style="left:80px;top:240px;width:900px;font-size:92px"><div class="lite" style="color:rgba(255,255,255,.75)">${X(v.ctaLite)}</div><div class="b">${X(v.ctaBold)}</div></div>
  <div class="abs" style="left:80px;top:520px">${pill(X(v.ctaButton), { light: true, size: 34 })}<div style="margin-top:20px;font-size:26px;color:rgba(255,255,255,.72)">${X(v.ctaSub)}</div></div>
  <div class="abs" style="left:80px;top:690px;color:#fff;border-left:4px solid ${C.sky};padding-left:22px"><div style="font-size:34px;font-weight:800">${c.name}</div><div style="font-size:26px;color:rgba(255,255,255,.72)">${c.link}</div></div>
</div>`);

// Carousel 4: a text-post thread (Native)
const THREAD = [0, 1, 2, 3, 4, 5, 6, 7, 8];
const posts = (v) => LN(v.posts);
THREAD.forEach((i) => add(`car-thread-${i + 1}`, "Carousel: Thread (Native)", `${i + 1} ${i ? "Post " + (i + 1) : "Cover"}`, 1080, 1350, (c, v) => `<div class="f" style="background:${i === 0 ? BAND : C.ground};display:grid;place-items:center">
  <div style="width:900px;background:#fff;border-radius:8px;padding:64px 64px 52px;box-shadow:0 20px 50px rgba(13,31,49,${i === 0 ? ".35" : ".08"})">
    <div class="row" style="gap:22px"><img src="${c.avatar}" style="width:104px;height:104px;border-radius:50%;object-fit:cover"><div><div style="font-size:36px;font-weight:800">${c.name}</div><div style="font-size:27px;color:${C.slate}">${c.role}</div></div><span style="margin-left:auto;font-size:28px;font-weight:700;color:${C.slate}">${i + 1}/${posts(v).length}</span></div>
    <div style="font-size:${i === 0 ? 62 : 54}px;line-height:1.28;font-weight:${i === 0 ? 700 : 500};margin-top:44px;letter-spacing:-.01em">${posts(v)[i] || ""}</div>
    <div class="row" style="justify-content:space-between;font-size:24px;color:${C.slate};margin-top:44px;padding-top:24px;border-top:1px solid ${C.line}"><span>${i === posts(v).length - 1 ? c.link : "Keep reading"}</span>${i === posts(v).length - 1 ? "" : ic("arrow", 28, C.slate)}</div>
  </div></div>`));

// Stories
add("story-thisorthat", "Story and reel", "This or that", 1080, 1920, (c, v) => `<div class="f" style="background:#fff">
  <div class="abs row" style="left:40px;right:40px;top:40px;gap:8px">${[1, 1, 0].map((on) => `<div style="flex:1;height:6px;border-radius:3px;background:${on ? C.ink : C.mist}"></div>`).join("")}</div>
  <div class="abs" style="left:80px;top:110px">${by(c, { size: 72 })}</div>
  <div class="abs h b" style="left:80px;right:80px;top:300px;font-size:100px">${X(v.title)}</div>
  <div class="abs" style="left:80px;right:80px;top:480px;font-size:40px;color:${C.slate}">${X(v.question)}</div>
  ${[["A", X(v.a), C.velocity], ["B", X(v.b), C.value]].map(([k, t, col], i) => `<div class="abs" style="left:80px;right:80px;top:${700 + i * 470}px;height:420px;border-radius:8px;background:${tint(col, 0.12)};border:3px solid ${col};display:flex;flex-direction:column;justify-content:center;padding:0 60px"><div class="b" style="font-size:44px;color:${col}">${k}</div><div class="b h" style="font-size:84px;margin-top:10px">${t}</div></div>`).join("")}
  <div class="abs" style="left:0;right:0;bottom:120px;text-align:center;font-size:32px;color:${C.slate}">${X(v.foot)}</div>
</div>`);
add("story-countdown", "Story and reel", "Countdown", 1080, 1920, (c, v) => `<div class="f band" style="${grid}">
  ${glow(540, 1500, 560)}${cut(c, { left: 540 - 0.842 * 900 / 2, bottom: 0, h: 900 })}
  <div class="abs" style="left:80px;top:120px">${logo(true, 34)}</div>
  <div class="abs" style="left:0;right:0;top:300px;text-align:center"><span class="tag" style="background:${LV[1]};font-size:32px">${X(v.tag)}</span></div>
  <div class="abs h" style="left:80px;right:80px;top:390px;text-align:center;font-size:96px"><div class="lite" style="color:rgba(255,255,255,.75)">${X(v.lite)}</div><div class="b">${X(v.bold)}</div></div>
  <div class="abs row" style="left:0;right:0;top:700px;justify-content:center;gap:20px">${LN(v.clock).slice(0, 3).map(PARTS).map(([n, u]) => `<div style="width:220px;background:#fff;color:${C.ink};border-radius:8px;padding:24px 0;text-align:center"><div class="b" style="font-size:92px;line-height:1">${n}</div><div style="font-size:26px;color:${C.slate}">${u}</div></div>`).join("")}</div>
  <div class="abs" style="left:0;right:0;top:930px;text-align:center;font-size:32px;color:rgba(255,255,255,.8)">${X(v.foot)}</div>
</div>`);
add("story-quote", "Story and reel", "Story quote", 1080, 1920, (c, v) => `<div class="f" style="background:${C.ground}">
  <div class="abs" style="left:80px;top:120px">${logo(false, 34)}</div>
  <svg class="abs" style="left:80px;top:400px" width="150" height="120" viewBox="0 0 150 120" aria-hidden="true"><path fill="${C.sky}" d="M0 120V70C0 30 20 6 60 0v24C40 30 32 44 32 62h28v58zm90 0V70c0-40 20-64 60-70v24c-20 6-28 20-28 38h28v58z"/></svg>
  <div class="abs h" style="left:80px;right:80px;top:600px;font-size:96px"><span class="b">${X(v.quote)}</span></div>
  <div class="abs" style="left:80px;right:80px;top:1080px;font-size:44px;line-height:1.4;color:${C.slate6}">${X(v.sub)}</div>
  <div class="abs" style="left:80px;bottom:260px">${by(c, { size: 96 })}</div>
</div>`);
add("story-reel-text", "Story and reel", "Reel cover, type only", 1080, 1920, (c, v) => `<div class="f" style="background:${C.ink}">
  <div class="abs b" style="left:70px;right:70px;top:300px;font-size:200px;line-height:.88;letter-spacing:-.045em;color:#fff;text-transform:uppercase">${X(v.line1)}</div>
  <div class="abs b" style="left:70px;right:70px;top:700px;font-size:200px;line-height:.88;letter-spacing:-.045em;color:${C.sky};text-transform:uppercase">${X(v.line2)}</div>
  <div class="abs" style="left:70px;right:70px;top:1150px;font-size:44px;font-weight:300;color:rgba(255,255,255,.75)">${X(v.sub)}</div>
  <div class="abs row" style="left:70px;bottom:200px;gap:20px"><img src="${c.avatar}" style="width:110px;height:110px;border-radius:50%;object-fit:cover;border:4px solid #fff"><div style="color:#fff"><div style="font-size:38px;font-weight:800">${c.name}</div><div style="font-size:28px;color:rgba(255,255,255,.65)">${c.role}</div></div></div>
</div>`);


// ---------- templates with a picker (pillar, step) ----------
const PILLAR_INFO = {
  vision: { n: 1, name: "Vision", line: "Know where the business is going, and how it wins.", areas: [0, 1, 2] },
  velocity: { n: 2, name: "Velocity", line: "Make profit come in faster, and keep more of it.", areas: [3, 4, 5] },
  value: { n: 3, name: "Value", line: "Build a business that runs without you.", areas: [6, 7, 8] },
};
add("classic-pillar", "Classic", "Pillar card", 1080, 1080, (c, v) => {
  const key = PILLAR_INFO[v.pillar] ? v.pillar : "vision";
  const P = PILLAR_INFO[key];
  const others = ["vision", "velocity", "value"].filter((k) => k !== key);
  return `<div class="f" style="background:${C.mist}">
  <div class="band abs" style="left:0;top:0;bottom:0;width:620px;${grid}">
    <div class="abs" style="left:80px;top:80px">${logo(true, 32)}</div>
    <div class="abs" style="left:80px;top:250px;font-size:30px;font-weight:600;color:rgba(255,255,255,.7)">Pillar ${P.n} of 3</div>
    <div class="abs h b" style="left:76px;top:296px;font-size:150px">${P.name}</div>
    <div class="abs" style="left:80px;top:480px;width:470px;font-size:36px;line-height:1.35;color:rgba(255,255,255,.88)">${v.line && v.line.trim() ? X(v.line) : P.line}</div>
    <div class="abs" style="left:80px;right:70px;top:680px">${P.areas.map((a) => `<div class="row" style="gap:20px;padding:20px 0;border-top:1px solid rgba(255,255,255,.18);font-size:32px;font-weight:600"><span style="width:44px;height:44px;border-radius:50%;background:rgba(255,255,255,.14);display:grid;place-items:center;font-size:24px">${a + 1}</span>${AREAS[a][0]}</div>`).join("")}</div>
  </div>
  <svg class="abs" style="left:640px;top:250px" width="420" height="560" viewBox="0 0 420 560" aria-hidden="true">
    <polygon points="${hexPath(210, 150, 140)}" fill="${C[key]}"/>
    <polygon points="${hexPath(90, 362, 140)}" fill="#fff" opacity=".7"/><polygon points="${hexPath(330, 362, 140)}" fill="#fff" opacity=".7"/>
    <text x="210" y="150" dy=".35em" text-anchor="middle" font-family="Fig" font-weight="800" font-size="40" fill="#fff">${P.name}</text>
    <text x="90" y="362" dy=".35em" text-anchor="middle" font-family="Fig" font-weight="700" font-size="34" fill="${C[others[0]]}" opacity=".8">${PILLAR_INFO[others[0]].name}</text>
    <text x="330" y="362" dy=".35em" text-anchor="middle" font-family="Fig" font-weight="700" font-size="34" fill="${C[others[1]]}" opacity=".8">${PILLAR_INFO[others[1]].name}</text>
  </svg>
  <div class="abs" style="left:660px;bottom:64px">${by(c, { size: 56 })}</div>
</div>`;
});
FIELD_OVERRIDES["classic-pillar"] = [
  { key: "pillar", label: "Pillar", kind: "select", default: "vision", options: [["vision", "1 Vision"], ["velocity", "2 Velocity"], ["value", "3 Value"]] },
  { key: "line", label: "Line under the name", kind: "text", default: "", placeholder: "Leave empty to use the pillar's own line" },
];

const STEP_GRAD = { vision: "linear-gradient(120deg,#08396a,#1a6fb8)", velocity: `linear-gradient(120deg,${C.velocity},${C.sky})`, value: "linear-gradient(120deg,#0a7fa6,#17abd6)" };
add("classic-step", "Classic", "Step card", 1080, 1080, (c, v) => {
  const n = Math.min(9, Math.max(1, Number(v.step) || 4));
  const [name, key] = AREAS[n - 1];
  const [from, to] = SHIFTS[n - 1];
  const pName = PILLAR_INFO[key].name;
  return `<div class="f" style="background:${C.ground}">
  <div class="abs" style="left:0;right:0;top:0;height:360px;background:${STEP_GRAD[key]}"></div>
  <div class="abs row" style="left:80px;right:80px;top:76px;justify-content:space-between;color:#fff"><span style="font-size:30px;font-weight:700">${pName} · Step ${n} of 9</span>${logo(true, 30)}</div>
  <div class="abs h b" style="left:80px;top:150px;font-size:${name.length > 20 ? 84 : 104}px;color:#fff">${name}</div>
  <div class="abs" style="left:80px;right:80px;top:410px;display:grid;grid-template-columns:1fr 80px 1fr;align-items:center">
    <div style="background:#fff;border-radius:8px;padding:30px 32px;box-shadow:0 2px 10px rgba(13,31,49,.06)"><div style="font-size:24px;font-weight:700;color:${LV[1]}">From</div><div style="font-size:46px;font-weight:800;margin-top:8px">${from}</div></div>
    <div style="justify-self:center">${ic("arrow", 50, C.ink, 2.2)}</div>
    <div style="background:#fff;border-radius:8px;padding:30px 32px;box-shadow:0 2px 10px rgba(13,31,49,.06)"><div style="font-size:24px;font-weight:700;color:#16a34a">To</div><div style="font-size:46px;font-weight:800;margin-top:8px">${to}</div></div>
  </div>
  <div class="abs" style="left:80px;right:80px;top:640px;font-size:38px;line-height:1.4;color:${C.slate6}">${v.line && v.line.trim() ? X(v.line) : AREA_EXPLAINERS[n]}</div>
  ${v.ask && v.ask.trim() ? `<div class="abs" style="left:80px;right:80px;top:800px;background:#fff;border-radius:8px;padding:24px 30px;font-size:30px;box-shadow:0 2px 10px rgba(13,31,49,.06)"><span style="color:${C[key]};font-weight:800">Ask yourself:</span> ${X(v.ask)}</div>` : ""}
  <div class="abs row" style="left:80px;bottom:150px;gap:10px">${AREAS.map((_, i) => `<span style="width:${i === n - 1 ? 60 : 30}px;height:10px;border-radius:5px;background:${i === n - 1 ? C[key] : C.mist}"></span>`).join("")}</div>
  <div class="abs" style="left:80px;bottom:60px">${by(c, { size: 56 })}</div>
</div>`;
});
// 5 Levels carousel: each level slide's words can change; the level names stay (brand canon).
LEVELS.forEach((L) => {
  FIELD_OVERRIDES[`car-levels-${L.n + 1}`] = [
    { key: `l${L.n}line`, label: `Level ${L.n} (${L.name}), line`, kind: "text", default: L.line },
    { key: `l${L.n}here`, label: `Level ${L.n}, you're here if (one per line)`, kind: "lines", default: L.here.join("\n") },
  ];
});
// 3 Pillars carousel: the line under each pillar can change; names and steps stay (brand canon).
PILLARS.forEach(([name, , line], i) => {
  FIELD_OVERRIDES[`car-pillars-${i + 2}`] = [{ key: `p${i + 1}line`, label: `${name}, line`, kind: "text", default: line }];
});
FIELD_OVERRIDES["classic-step"] = [
  { key: "step", label: "Step", kind: "select", default: "4", options: AREAS.map(([n], i) => [String(i + 1), `${i + 1} ${n}`]) },
  { key: "line", label: "Line under the step", kind: "text", default: "", placeholder: "Leave empty to use the step's own line" },
  { key: "ask", label: "Ask yourself", kind: "text", default: "do you know your margin on every job?" },
];

export const FIELD_SPEC = {
"classic-event-wide": [
{
"key": "tag",
"label": "Label",
"kind": "text",
"default": "Free online workshop"
},
{
"key": "lite",
"label": "Headline, light",
"kind": "text",
"default": "Fix the one thing"
},
{
"key": "bold",
"label": "Headline, bold",
"kind": "text",
"default": "holding your business back"
},
{
"key": "date",
"label": "Date",
"kind": "text",
"default": "Wed 14 January"
},
{
"key": "time",
"label": "Time",
"kind": "text",
"default": "10am UK"
},
{
"key": "cta",
"label": "Button",
"kind": "text",
"default": "Save your seat"
},
{
"key": "eventLink",
"label": "Booking link",
"kind": "text",
"default": "",
"placeholder": "Leave empty for your workshop link"
},
{
"key": "host",
"label": "Under your name",
"kind": "text",
"default": "Your host"
}
],
"classic-event-square": [
{
"key": "tag",
"label": "Label",
"kind": "text",
"default": "Free online workshop"
},
{
"key": "lite",
"label": "Headline, light",
"kind": "text",
"default": "Fix the one thing"
},
{
"key": "bold",
"label": "Headline, bold",
"kind": "text",
"default": "holding your business back"
},
{
"key": "date",
"label": "Date",
"kind": "text",
"default": "Wed 14 January"
},
{
"key": "time",
"label": "Time",
"kind": "text",
"default": "10am UK"
},
{
"key": "cta",
"label": "Button",
"kind": "text",
"default": "Save your seat"
},
{
"key": "eventLink",
"label": "Booking link",
"kind": "text",
"default": "",
"placeholder": "Leave empty for your workshop link"
},
{
"key": "host",
"label": "Under your name",
"kind": "text",
"default": "Your host"
}
],
"classic-level": [
{
"key": "level",
"label": "Level",
"kind": "select",
"default": "1",
"options": [
[
"1",
"1 Overwhelm"
],
[
"2",
"2 Overworked"
],
[
"3",
"3 Organised"
],
[
"4",
"4 Overseer"
],
[
"5",
"5 Owner"
]
]
},
{
"key": "line",
"label": "Line under the name",
"kind": "text",
"default": "",
"placeholder": "Leave empty to use the level's own line"
},
{
"key": "signs",
"label": "Signs (one per line)",
"kind": "lines",
"default": "Fires all day\nNo time to plan\nCash always tight"
},
{
"key": "fixes",
"label": "First fixes (one per line)",
"kind": "lines",
"default": "Write the week down\nFix one thing first\nCheck cash every Monday"
}
],
"classic-quote": [
{
"key": "quote",
"label": "Quote",
"kind": "text",
"default": "Your prices are a decision."
},
{
"key": "quoteLite",
"label": "Second line (lighter)",
"kind": "text",
"default": "Most owners never make it."
}
],
"classic-score": [
{
"key": "kicker",
"label": "Small line on top",
"kind": "text",
"default": "For owners of £1m+ businesses"
},
{
"key": "lite",
"label": "Headline, light",
"kind": "text",
"default": "Find the one thing"
},
{
"key": "bold",
"label": "Headline, bold",
"kind": "text",
"default": "holding you back."
},
{
"key": "cta",
"label": "Button",
"kind": "text",
"default": "Get your BOSS Score"
},
{
"key": "sub",
"label": "Under the button",
"kind": "text",
"default": "Free. Takes 3 minutes."
}
],
"classic-number": [
{
"key": "number",
"label": "Big number",
"kind": "text",
"default": "9"
},
{
"key": "bold",
"label": "Bold line",
"kind": "text",
"default": "areas run every business."
},
{
"key": "lite",
"label": "Light line",
"kind": "text",
"default": "One of them holds the other eight back."
}
],
"classic-win": [
{
"key": "result",
"label": "The result",
"kind": "text",
"default": "[The result, in a few words]"
},
{
"key": "client",
"label": "Client name",
"kind": "text",
"default": "[Client name]"
},
{
"key": "clientRole",
"label": "Their role and business",
"kind": "text",
"default": "[Their role and business]"
},
{
"key": "words",
"label": "Their words",
"kind": "text",
"default": "[Their own words, copied from the message they sent you.]"
},
{
"key": "source",
"label": "Where it came from",
"kind": "text",
"default": "From a LinkedIn message, shared with permission"
}
],
"clean-levels": [
{
"key": "headLite",
"label": "Title, light",
"kind": "text",
"default": "The 5 Levels"
},
{
"key": "headBold",
"label": "Title, bold",
"kind": "text",
"default": "of Business Owner"
},
{
"key": "stall",
"label": "Dashed line note",
"kind": "text",
"default": "Most owners stall below this line"
}
],
"clean-layers": [
{
"key": "headLite",
"label": "Title, light",
"kind": "text",
"default": "The 3 Layers"
},
{
"key": "headBold",
"label": "Title, bold",
"kind": "text",
"default": "Every Business Needs"
},
{
"key": "centre",
"label": "Centre note",
"kind": "text",
"default": "You, the owner, at the centre"
}
],
"clean-shifts": [
{
"key": "headLite",
"label": "Title, light",
"kind": "text",
"default": "9 Shifts"
},
{
"key": "headBold",
"label": "Title, bold",
"kind": "text",
"default": "from Busy to Profitable"
}
],
"clean-quadrant": [
{
"key": "headLite",
"label": "Title, light",
"kind": "text",
"default": "Where Your Week"
},
{
"key": "headBold",
"label": "Title, bold",
"kind": "text",
"default": "Really Goes"
},
{
"key": "q1",
"label": "Do it yourself (one per line)",
"kind": "lines",
"default": "Sales calls\nPricing"
},
{
"key": "q2",
"label": "Protect it",
"kind": "lines",
"default": "Strategy day\nKey client calls"
},
{
"key": "q3",
"label": "Hand it off",
"kind": "lines",
"default": "Chasing invoices\nQuoting\nBooking jobs"
},
{
"key": "q4",
"label": "Build a system",
"kind": "lines",
"default": "Weekly numbers\nHiring\nOnboarding"
}
],
"clean-funnel": [
{
"key": "headLite",
"label": "Title, light",
"kind": "text",
"default": "4 Numbers"
},
{
"key": "headBold",
"label": "Title, bold",
"kind": "text",
"default": "Behind Every Client"
},
{
"key": "tipBold",
"label": "Tip, bold",
"kind": "text",
"default": "Count all four every Friday."
},
{
"key": "tip",
"label": "Tip",
"kind": "text",
"default": "The smallest jump between two numbers is the one to fix."
}
],
"clean-checklist": [
{
"key": "headLite",
"label": "Title, light",
"kind": "text",
"default": "7 signs"
},
{
"key": "headBold",
"label": "Title, bold",
"kind": "text",
"default": "You're at Level 2"
},
{
"key": "items",
"label": "Signs (one per line)",
"kind": "lines",
"default": "You're the first in and the last out\nCustomers ask for you by name\nQuotes wait until you have time\nYou check every job before it goes out\nHolidays mean working from the beach\nThe team waits for you to decide\nSales go up, but so do your hours"
},
{
"key": "tipBold",
"label": "Tip, bold",
"kind": "text",
"default": "Three or more?"
},
{
"key": "tip",
"label": "Tip",
"kind": "text",
"default": "Write down the job you do most. Then teach it to someone this month."
}
],
"native-text-light": [
{
"key": "text",
"label": "Post",
"kind": "long",
"default": "Before you chase more sales, check how much of each sale you keep.\n\nThat number decides how hard you work."
},
{
"key": "stamp",
"label": "Time line",
"kind": "text",
"default": "7:42 am · 3 Dec 2026"
}
],
"native-text-dark": [
{
"key": "text",
"label": "Post",
"kind": "long",
"default": "Your business can only grow as fast as its weakest area.\n\nFind that one first. Fix it. Then find the next."
},
{
"key": "stamp",
"label": "Time line",
"kind": "text",
"default": "7:42 am · 3 Dec 2026"
}
],
"native-notes": [
{
"key": "date",
"label": "Date line",
"kind": "text",
"default": "3 December 2026 at 07:42"
},
{
"key": "title",
"label": "Title",
"kind": "text",
"default": "Monday numbers"
},
{
"key": "intro",
"label": "First line",
"kind": "text",
"default": "Five numbers. Ten minutes. Every week."
},
{
"key": "items",
"label": "List (first two show as done)",
"kind": "lines",
"default": "Cash in the bank\nMoney owed to us\nSales booked this week\nCalls booked\nGross margin %"
},
{
"key": "outro",
"label": "Last line",
"kind": "text",
"default": "If one moves the wrong way two weeks running, that's your job this week."
}
],
"native-paper": [
{
"key": "title",
"label": "Title",
"kind": "text",
"default": "How to raise prices"
},
{
"key": "items",
"label": "List (the second is circled)",
"kind": "lines",
"default": "Start with your best clients\nTell them first, face to face\nAdd value, then raise\nGive 30 days' notice\nHold your nerve"
},
{
"key": "note",
"label": "Red note",
"kind": "text",
"default": "this one!"
}
],
"native-messages": [
{
"key": "chat",
"label": "Messages, one per line (they ask, you answer, in turn)",
"kind": "long",
"default": "Sales are up 30% this year. So why is there no money in the bank?\nGood question. Three places to look: your prices, your costs, and how fast customers pay you.\nWhere do I start?\nPrices. It's the quickest one to fix, and nobody else has to change."
},
{
"key": "when",
"label": "Time",
"kind": "text",
"default": "Today 09:14"
},
{
"key": "foot",
"label": "Bottom line",
"kind": "text",
"default": "A question I get every month"
}
],
"car-levels-1": [
{
"key": "coverLite",
"label": "Cover, light",
"kind": "text",
"default": "The 5 levels"
},
{
"key": "coverBold",
"label": "Cover, bold",
"kind": "text",
"default": "every owner goes through"
}
],
"car-levels-7": [
{
"key": "ctaLite",
"label": "Last slide, light",
"kind": "text",
"default": "Find your level"
},
{
"key": "ctaBold",
"label": "Last slide, bold",
"kind": "text",
"default": "in 3 minutes."
},
{
"key": "ctaBody",
"label": "Last slide, text",
"kind": "text",
"default": "The free BOSS Score shows your level and the one area holding you back."
},
{
"key": "ctaButton",
"label": "Button",
"kind": "text",
"default": "Get your BOSS Score"
}
],
"car-myths-1": [
{
"key": "coverBold",
"label": "Cover, bold",
"kind": "text",
"default": "3 profit myths"
},
{
"key": "coverLite",
"label": "Cover, light",
"kind": "text",
"default": "that keep owners busy"
},
{
"key": "myths",
"label": "Myths: myth | truth, one per line (3)",
"kind": "long",
"default": "More sales will fix the cash. | Sales on long payment terms drain cash. Get paid faster first.\nLow prices win more work. | Low prices win the customers who leave for cheaper. Price for the ones you want.\nIf I step back, it all falls apart. | It falls apart when nothing is written down. Write the job down, then step back."
}
],
"car-myths-5": [
{
"key": "rememberTitle",
"label": "Summary title",
"kind": "text",
"default": "Remember"
},
{
"key": "remember",
"label": "Summary (one per line)",
"kind": "lines",
"default": "Get paid faster before you sell more.\nPrice for the customers you want to keep.\nWrite the job down, then step back."
}
],
"car-myths-6": [
{
"key": "ctaLite",
"label": "Last slide, light",
"kind": "text",
"default": "Which one costs"
},
{
"key": "ctaBold",
"label": "Last slide, bold",
"kind": "text",
"default": "you the most?"
},
{
"key": "ctaBody",
"label": "Last slide, text",
"kind": "text",
"default": "The free BOSS Score shows your weakest area in 3 minutes."
},
{
"key": "ctaButton",
"label": "Button",
"kind": "text",
"default": "Get your BOSS Score"
}
],
"story-reel": [
{
"key": "bold",
"label": "Big line",
"kind": "text",
"default": "Raise your prices"
},
{
"key": "lite",
"label": "Second line",
"kind": "text",
"default": "without losing clients"
}
],
"story-poll": [
{
"key": "lite",
"label": "Headline, light",
"kind": "text",
"default": "Which level is"
},
{
"key": "bold",
"label": "Headline, bold",
"kind": "text",
"default": "your business at?"
},
{
"key": "foot",
"label": "Bottom line",
"kind": "text",
"default": "Reply with your number. I'll send you the first fix."
}
],
"story-link": [
{
"key": "lite",
"label": "Headline, light",
"kind": "text",
"default": "Find the one area"
},
{
"key": "bold",
"label": "Headline, bold",
"kind": "text",
"default": "holding you back"
},
{
"key": "button",
"label": "Link sticker",
"kind": "text",
"default": "GET YOUR BOSS SCORE"
},
{
"key": "sub",
"label": "Under the sticker",
"kind": "text",
"default": "Free. Takes 3 minutes."
}
],
"classic-beforeafter": [
{
"key": "beforeLabel",
"label": "Left label",
"kind": "text",
"default": "Monday, before"
},
{
"key": "afterLabel",
"label": "Right label",
"kind": "text",
"default": "Monday, after"
},
{
"key": "beforeTitle",
"label": "Left title",
"kind": "text",
"default": "Firefighting"
},
{
"key": "afterTitle",
"label": "Right title",
"kind": "text",
"default": "Fixing"
},
{
"key": "before",
"label": "Left list",
"kind": "lines",
"default": "Inbox at 6am\nThree staff questions before 9\nQuote for Hendersons, late\nNo idea what's in the bank"
},
{
"key": "after",
"label": "Right list",
"kind": "lines",
"default": "Five numbers, ten minutes\nTeam meeting at 9:30\nQuotes go out without you\nOne fix chosen for the week"
}
],
"classic-countdown": [
{
"key": "tag",
"label": "Label",
"kind": "text",
"default": "Starts tomorrow"
},
{
"key": "number",
"label": "Big number",
"kind": "text",
"default": "1"
},
{
"key": "unit",
"label": "Under the number",
"kind": "text",
"default": "day to go"
},
{
"key": "title",
"label": "Event",
"kind": "text",
"default": "Fix the one thing holding your business back"
},
{
"key": "date",
"label": "Date",
"kind": "text",
"default": "Wed 14 January"
},
{
"key": "time",
"label": "Time",
"kind": "text",
"default": "10am UK"
},
{
"key": "cta",
"label": "Button",
"kind": "text",
"default": "Save your seat"
}
],
"classic-replay": [
{
"key": "tag",
"label": "Label",
"kind": "text",
"default": "Replay ready"
},
{
"key": "title",
"label": "Title",
"kind": "text",
"default": "Fix the one thing holding your business back"
},
{
"key": "sub",
"label": "Line under",
"kind": "text",
"default": "Watch free until Sunday"
},
{
"key": "replayLink",
"label": "Replay link",
"kind": "text",
"default": "",
"placeholder": "Leave empty for your replay link"
}
],
"classic-tip": [
{
"key": "kicker",
"label": "Label",
"kind": "text",
"default": "Quick tip"
},
{
"key": "bold",
"label": "Tip, bold",
"kind": "text",
"default": "Send the invoice the day the job ends."
},
{
"key": "lite",
"label": "Tip, light",
"kind": "text",
"default": "Every day you wait is a day you lend them money."
}
],
"classic-question": [
{
"key": "cards",
"label": "Cards: label | number | unit (3)",
"kind": "long",
"default": "Hours you work | 60 | a week\nHours you'd like | 40 | a week\nThe gap | 20 | hours"
},
{
"key": "kicker",
"label": "Label",
"kind": "text",
"default": "Question"
},
{
"key": "question",
"label": "Question",
"kind": "text",
"default": "What would you do with 20 hours back?"
}
],
"classic-guide": [
{
"key": "kicker",
"label": "Small line",
"kind": "text",
"default": "Free download"
},
{
"key": "bold",
"label": "Headline, bold",
"kind": "text",
"default": "5 numbers"
},
{
"key": "lite",
"label": "Headline, light",
"kind": "text",
"default": "to check every Monday"
},
{
"key": "book",
"label": "Guide title",
"kind": "text",
"default": "The Monday Numbers"
},
{
"key": "items",
"label": "Guide contents",
"kind": "lines",
"default": "Cash in the bank\nMoney owed to you\nSales booked\nCalls booked\nGross margin"
},
{
"key": "cta",
"label": "Button",
"kind": "text",
"default": "Get the guide"
},
{
"key": "note",
"label": "Under the button",
"kind": "text",
"default": "Comment NUMBERS and I'll send it"
}
],
"classic-thumb": [
{
"key": "tag",
"label": "Label",
"kind": "text",
"default": "Stop doing this"
},
{
"key": "big",
"label": "Big words",
"kind": "text",
"default": "Cheap prices"
},
{
"key": "sub",
"label": "Second line",
"kind": "text",
"default": "cost you the best clients"
}
],
"clean-venn": [
{
"key": "headLite",
"label": "Title, light",
"kind": "text",
"default": "Where a Business"
},
{
"key": "headBold",
"label": "Title, bold",
"kind": "text",
"default": "Starts to Run Itself"
}
],
"clean-timeline": [
{
"key": "headLite",
"label": "Title, light",
"kind": "text",
"default": "Your First"
},
{
"key": "headBold",
"label": "Title, bold",
"kind": "text",
"default": "90 Days"
},
{
"key": "months",
"label": "Months: title | item, item, item (3)",
"kind": "long",
"default": "Get clear | Take the BOSS Score, Find your constraint, Pick one fix\nFix what matters | Weekly team meeting, Prices reviewed, Cash checked every Monday\nMake it last | Key jobs written down, One task handed off, Next 90 days planned"
}
],
"clean-pyramid": [
{
"key": "headLite",
"label": "Title, light",
"kind": "text",
"default": "Fix It"
},
{
"key": "headBold",
"label": "Title, bold",
"kind": "text",
"default": "in This Order"
},
{
"key": "layers",
"label": "Layers, top to bottom: name | line (4)",
"kind": "long",
"default": "Team | Right people, right seats\nSystems | Jobs written down\nSales | Steady flow of good leads\nCash | Know it. Protect it."
},
{
"key": "tipBold",
"label": "Tip, bold",
"kind": "text",
"default": "Start at the bottom."
},
{
"key": "tip",
"label": "Tip",
"kind": "text",
"default": "Hiring before the cash is steady makes everything above it wobble."
}
],
"clean-compare": [
{
"key": "headLite",
"label": "Title, light",
"kind": "text",
"default": "Busy Owner vs"
},
{
"key": "headBold",
"label": "Title, bold",
"kind": "text",
"default": "Profitable Owner"
},
{
"key": "left",
"label": "Left column",
"kind": "text",
"default": "Busy owner"
},
{
"key": "right",
"label": "Right column",
"kind": "text",
"default": "Profitable owner"
},
{
"key": "rows",
"label": "Rows: left | right",
"kind": "long",
"default": "Counts sales | Counts profit\nSays yes to every job | Picks the right jobs\nChecks the bank when worried | Checks numbers every Monday\nDoes it to get it right | Writes it down, hands it off\nPlans when there's time | Plans every 90 days\nHolidays with a laptop | Holidays"
}
],
"clean-loop": [
{
"key": "headLite",
"label": "Title, light",
"kind": "text",
"default": "The Weekly"
},
{
"key": "headBold",
"label": "Title, bold",
"kind": "text",
"default": "Profit Loop"
},
{
"key": "steps",
"label": "Steps: name | when | what (4)",
"kind": "long",
"default": "Plan | Monday | Pick this week's one fix\nDo | Tue to Thu | Work the fix, not the fires\nCheck | Friday | Look at the five numbers\nLearn | Friday pm | Keep it, change it or drop it"
},
{
"key": "centre",
"label": "Centre, big",
"kind": "text",
"default": "1 fix"
},
{
"key": "centreSub",
"label": "Centre, small",
"kind": "text",
"default": "a week"
}
],
"clean-gap": [
{
"key": "headLite",
"label": "Title, light",
"kind": "text",
"default": "Sales Went Up."
},
{
"key": "headBold",
"label": "Title, bold",
"kind": "text",
"default": "Profit Didn't."
},
{
"key": "gap",
"label": "Gap label",
"kind": "text",
"default": "The gap"
},
{
"key": "gapNote",
"label": "Gap note",
"kind": "text",
"default": "costs, discounts and slow payers"
},
{
"key": "tipBold",
"label": "Tip, bold",
"kind": "text",
"default": "More sales won't close it."
},
{
"key": "tip",
"label": "Tip",
"kind": "text",
"default": "Prices, costs and payment terms will."
}
],
"native-stickies": [
{
"key": "title",
"label": "Title",
"kind": "text",
"default": "This week's 3"
},
{
"key": "notes",
"label": "Notes (3, one per line)",
"kind": "lines",
"default": "Raise prices on new quotes\nChase the 3 oldest invoices\nWrite down how we quote"
}
],
"native-calendar": [
{
"key": "month",
"label": "Month",
"kind": "text",
"default": "December 2026"
},
{
"key": "week",
"label": "Week",
"kind": "text",
"default": "Week 49"
},
{
"key": "noteBold",
"label": "Note, bold",
"kind": "text",
"default": "One hour of strategy all week."
},
{
"key": "note",
"label": "Note",
"kind": "text",
"default": "The rest went on fires. That's Level 2."
}
],
"native-receipt": [
{
"key": "title",
"label": "Title",
"kind": "text",
"default": "THE REAL COST"
},
{
"key": "sub",
"label": "Under the title",
"kind": "text",
"default": "of doing it all yourself"
},
{
"key": "meta",
"label": "Small line",
"kind": "text",
"default": "One week · Level 2 owner"
},
{
"key": "rows",
"label": "Rows: item | amount",
"kind": "long",
"default": "Quotes | 6 hrs\nChasing invoices | 4 hrs\nStaff questions | 5 hrs\nFixing mistakes | 4 hrs\nAdmin | 5 hrs\nThinking time | 0 hrs"
},
{
"key": "totalLabel",
"label": "Total label",
"kind": "text",
"default": "TOTAL"
},
{
"key": "total",
"label": "Total",
"kind": "text",
"default": "24 hrs"
},
{
"key": "totalNote",
"label": "Under the total",
"kind": "text",
"default": "That's three working days a week."
},
{
"key": "foot",
"label": "Above your link",
"kind": "text",
"default": "Get a better receipt:"
}
],
"native-search": [
{
"key": "kicker",
"label": "Top line",
"kind": "text",
"default": "Every owner has typed this."
},
{
"key": "query",
"label": "What they type",
"kind": "text",
"default": "how to take a holiday when you"
},
{
"key": "suggestions",
"label": "Suggestions (one per line)",
"kind": "lines",
"default": "how to take a holiday when you run a business\nhow to take a holiday when you're the boss\nhow to take a holiday without checking emails\nhow to take a holiday when nobody can cover"
},
{
"key": "answer",
"label": "Answer",
"kind": "text",
"default": "The answer is a business that runs without you."
}
],
"native-polaroid": [
{
"key": "line1",
"label": "Caption, line 1",
"kind": "text",
"default": "Workshop day. One question:"
},
{
"key": "line2",
"label": "Caption, line 2",
"kind": "text",
"default": "what's holding you back?"
},
{
"key": "text",
"label": "Text under the photo",
"kind": "text",
"default": "Every owner in the room had a different answer. Every answer sat in one of nine areas."
}
],
"native-index": [
{
"key": "kicker",
"label": "Red heading",
"kind": "text",
"default": "Rule #1"
},
{
"key": "text",
"label": "Card text",
"kind": "text",
"default": "If you do it twice, write it down. If you do it three times, hand it over."
}
],
"native-poster": [
{
"key": "text",
"label": "Big words",
"kind": "text",
"default": "Busy is not a strategy."
},
{
"key": "colour",
"label": "Colour",
"kind": "select",
"default": "yellow",
"options": [
[
"yellow",
"Yellow"
],
[
"navy",
"Navy"
],
[
"white",
"White"
],
[
"sky",
"Sky blue"
]
]
}
],
"car-pillars-1": [
{
"key": "coverLite",
"label": "Cover, light",
"kind": "text",
"default": "9 areas."
},
{
"key": "coverBold",
"label": "Cover, bold",
"kind": "long",
"default": "3 pillars.\n1 business that runs without you."
}
],
"car-pillars-5": [
{
"key": "stackLite",
"label": "Slide 5, light",
"kind": "text",
"default": "Build it"
},
{
"key": "stackBold",
"label": "Slide 5, bold",
"kind": "text",
"default": "from the bottom up"
}
],
"car-pillars-6": [
{
"key": "ctaLite",
"label": "Last slide, light",
"kind": "text",
"default": "Which area is"
},
{
"key": "ctaBold",
"label": "Last slide, bold",
"kind": "text",
"default": "holding you back?"
},
{
"key": "ctaButton",
"label": "Button",
"kind": "text",
"default": "Get your BOSS Score"
},
{
"key": "ctaSub",
"label": "Under the button",
"kind": "text",
"default": "Free. Takes 3 minutes."
}
],
"car-thread-1": [
{
"key": "posts",
"label": "Posts, one per line (up to 9 slides)",
"kind": "long",
"default": "I spent 11 years running a business that couldn't run without me. Here's what I'd do differently.\nWrite down every job you do for one week. Most owners find 60% of it someone else could do.\nPick the job you hate most on that list. Teach it to one person. Check their work for a month.\nThen raise your prices. The time you just freed is worth more than you think.\nThat's it. One job a month. In a year you've handed off twelve."
}
],
"story-thisorthat": [
{
"key": "title",
"label": "Title",
"kind": "text",
"default": "This or that?"
},
{
"key": "question",
"label": "Question",
"kind": "text",
"default": "You get one extra hour a day. Where does it go?"
},
{
"key": "a",
"label": "Option A",
"kind": "text",
"default": "More sales calls"
},
{
"key": "b",
"label": "Option B",
"kind": "text",
"default": "Fixing how we work"
},
{
"key": "foot",
"label": "Bottom line",
"kind": "text",
"default": "Answer in the poll. My pick tomorrow."
}
],
"story-countdown": [
{
"key": "tag",
"label": "Label",
"kind": "text",
"default": "Live tomorrow"
},
{
"key": "lite",
"label": "Headline, light",
"kind": "text",
"default": "Fix the one thing"
},
{
"key": "bold",
"label": "Headline, bold",
"kind": "text",
"default": "holding you back"
},
{
"key": "clock",
"label": "Countdown: number | unit (3)",
"kind": "lines",
"default": "14 | hours\n32 | mins\n10 | secs"
},
{
"key": "foot",
"label": "Under the countdown",
"kind": "text",
"default": "Tap the link to save your seat"
}
],
"story-quote": [
{
"key": "quote",
"label": "Quote",
"kind": "text",
"default": "Price for the customers you want to keep."
},
{
"key": "sub",
"label": "Line under",
"kind": "text",
"default": "The cheap ones leave first anyway."
}
],
"story-reel-text": [
{
"key": "line1",
"label": "Line 1 (white)",
"kind": "text",
"default": "3 numbers"
},
{
"key": "line2",
"label": "Line 2 (blue)",
"kind": "text",
"default": "I check daily"
},
{
"key": "sub",
"label": "Small line",
"kind": "text",
"default": "They take two minutes. They tell me everything."
}
]
};
// Lines that started blank (and fell back to a standard line) now start with that line, so
// they can be typed on the slide. Picking another level, pillar or step brings its own line.
function fillFrom(id, selKey, lineKey, map) {
  const list = FIELD_OVERRIDES[id] ?? FIELD_SPEC[id];
  const sel = list?.find((f) => f.key === selKey);
  const line = list?.find((f) => f.key === lineKey);
  if (!sel || !line) return;
  sel.fills = { ...(sel.fills || {}), [lineKey]: map };
  line.default = map[sel.default] ?? "";
  delete line.placeholder;
}
fillFrom("classic-level", "level", "line", Object.fromEntries(LEVELS.map((L) => [String(L.n), L.line])));
fillFrom("classic-pillar", "pillar", "line", Object.fromEntries(Object.entries(PILLAR_INFO).map(([k, P]) => [k, P.line])));
fillFrom("classic-step", "step", "line", Object.fromEntries(AREAS.map((_, i) => [String(i + 1), AREA_EXPLAINERS[i + 1]])));
for (const [id, key, link] of [["classic-event-square", "eventLink", "theprofitcoach.com/workshop"], ["classic-event-wide", "eventLink", "theprofitcoach.com/workshop"], ["classic-replay", "replayLink", "theprofitcoach.com/replay"]]) {
  const f = FIELD_SPEC[id]?.find((x) => x.key === key);
  if (f) {
    f.default = link;
    delete f.placeholder;
  }
}

/** @type {any[]} */
const DESIGNS = T;
export { DESIGNS, FIELD_OVERRIDES };
export { C, LV, BAND, grid, glow, cut, by, logo, pill, tag, ic, hex, wheel, cleanHead, cleanFoot, box, boxTag, X, LN, PARTS, AREAS, LEVELS };
