// Get Calls → Content covers (1536 x 864): LinkedIn posts, Newsletter, Lead magnets.
// Same look as the Scripts covers (script-covers.mjs): BCA blue to teal, glowing white line art.
// Usage: node scripts/covers/content-covers.mjs <repoRoot> <outDir>, then
// node scripts/covers/render-covers.cjs <outDir> and copy the .jpg files to public/academy/content.
import fs from "node:fs";
import path from "node:path";

const [repo, outDir] = process.argv.slice(2);
const W = 1536;
const H = 864;
const CX = W / 2;
const CY = H / 2;

let seed = 20261221;
const rand = () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};

function lucide(name) {
  const src = fs.readFileSync(path.join(repo, "node_modules/lucide-react/dist/esm/icons", `${name}.js`), "utf8");
  const arr = src.match(/const __iconNode = (\[[\s\S]*?\]);\n/)[1];
  const nodes = Function(`return ${arr}`)();
  return nodes
    .map(([tag, attrs]) => {
      const a = Object.entries(attrs)
        .filter(([k]) => k !== "key")
        .map(([k, v]) => `${k}="${v}"`)
        .join(" ");
      return `<${tag} ${a}></${tag}>`;
    })
    .join("");
}

/** A lucide icon drawn as glowing white line art, turned `turn` degrees about its centre. */
function icon(name, cx, cy, size, width = 1.6, turn = 0) {
  const s = size / 24;
  const g = (extra) =>
    `<g transform="rotate(${turn} ${cx} ${cy}) translate(${(cx - 12 * s).toFixed(1)} ${(cy - 12 * s).toFixed(1)}) scale(${s.toFixed(3)})" fill="none" stroke="#ffffff" stroke-linecap="round" stroke-linejoin="round" ${extra}>${lucide(name)}</g>`;
  return g(`stroke-width="${(width * 3).toFixed(2)}" opacity="0.35" filter="url(#halo)"`) + g(`stroke-width="${width}"`);
}

/** A glowing white line. */
function line(d, width = 4, opacity = 1, dash = "") {
  const da = dash ? `stroke-dasharray="${dash}"` : "";
  return `<path d="${d}" fill="none" stroke="#ffffff" stroke-width="${width * 3}" stroke-linecap="round" opacity="${(opacity * 0.3).toFixed(2)}" filter="url(#halo)" ${da}/>
<path d="${d}" fill="none" stroke="#ffffff" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" opacity="${opacity}" ${da}/>`;
}

/** A plain rounded bar, for lines of text. */
function bar(x, y, w, h, opacity) {
  return `<rect x="${x}" y="${y - h / 2}" width="${w}" height="${h}" rx="${h / 2}" fill="#ffffff" opacity="${opacity}"/>`;
}

function dot(x, y, r, opacity = 1) {
  return `<circle cx="${x}" cy="${y}" r="${r * 4}" fill="#ffffff" opacity="${(opacity * 0.35).toFixed(2)}" filter="url(#halo)"/><circle cx="${x}" cy="${y}" r="${r}" fill="#ffffff" opacity="${opacity}"/>`;
}

/** A frosted round badge with an icon in it. */
function badge(name, cx, cy, r, iconSize = r * 1.05) {
  return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#ffffff" fill-opacity="0.12" stroke="#ffffff" stroke-opacity="0.75" stroke-width="2.5"/>
${icon(name, cx, cy, iconSize, 1.7)}`;
}

/** A frosted card: soft fill, glowing outline. */
function card(x, y, w, h, fill = 0.12, outline = 1) {
  const d = `M ${x + 34} ${y} H ${x + w - 34} Q ${x + w} ${y} ${x + w} ${y + 34} V ${y + h - 34} Q ${x + w} ${y + h} ${x + w - 34} ${y + h} H ${x + 34} Q ${x} ${y + h} ${x} ${y + h - 34} V ${y + 34} Q ${x} ${y} ${x + 34} ${y} Z`;
  return `<path d="${d}" fill="#ffffff" fill-opacity="${fill}"/>${line(d, 3, outline)}`;
}

/** Background: a light blue to teal sweep, soft light, a faint dot grid and sparkles. */
function background(from, via, to, lightX, lightY) {
  const grid = [];
  for (let x = 24; x < W; x += 48) for (let y = 24; y < H; y += 48) grid.push(`<circle cx="${x}" cy="${y}" r="1.4" fill="#ffffff" opacity="0.10"/>`);
  const sparkles = Array.from({ length: 60 }, () => {
    const x = rand() * W;
    const y = rand() * H;
    return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(0.8 + rand() * 1.8).toFixed(2)}" fill="#ffffff" opacity="${(0.2 + rand() * 0.5).toFixed(2)}"/>`;
  }).join("");
  return `<defs>
  <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="${from}"/><stop offset="0.55" stop-color="${via}"/><stop offset="1" stop-color="${to}"/>
  </linearGradient>
  <radialGradient id="light" cx="${lightX}" cy="${lightY}" r="0.55">
    <stop offset="0" stop-color="#ffffff" stop-opacity="0.38"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/>
  </radialGradient>
  <radialGradient id="vignette" cx="0.5" cy="0.5" r="0.8">
    <stop offset="0.6" stop-color="#062a4a" stop-opacity="0"/><stop offset="1" stop-color="#062a4a" stop-opacity="0.35"/>
  </radialGradient>
  <filter id="halo" x="-100%" y="-100%" width="300%" height="300%"><feGaussianBlur stdDeviation="8"/></filter>
  <filter id="big" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="40"/></filter>
</defs>
<rect width="${W}" height="${H}" fill="url(#bg)"/>
<rect width="${W}" height="${H}" fill="url(#light)"/>
${grid.join("")}
${sparkles}
<rect width="${W}" height="${H}" fill="url(#vignette)"/>`;
}

const covers = {
  // A LinkedIn post being written: the post card, a pen, and reactions coming back.
  "linkedin-posts": () => {
    const x = CX - 330;
    const y = CY - 250;
    return `${background("#0c5290", "#1a8fd4", "#2dd4c4", 0.4, 0.45)}
<circle cx="${CX - 90}" cy="${CY}" r="280" fill="#ffffff" opacity="0.10" filter="url(#big)"/>
${card(x, y, 480, 500)}
<circle cx="${x + 72}" cy="${y + 76}" r="34" fill="#ffffff" fill-opacity="0.22" stroke="#ffffff" stroke-width="2.5"/>
${bar(x + 126, y + 62, 170, 12, 0.9)}${bar(x + 126, y + 94, 110, 8, 0.5)}
${bar(x + 40, y + 162, 380, 9, 0.7)}${bar(x + 40, y + 198, 340, 9, 0.7)}${bar(x + 40, y + 234, 250, 9, 0.7)}
<rect x="${x + 40}" y="${y + 270}" width="400" height="140" rx="18" fill="#ffffff" fill-opacity="0.14" stroke="#ffffff" stroke-opacity="0.5" stroke-width="2"/>
${icon("thumbs-up", x + 90, y + 456, 34, 1.8)}${icon("message-circle", x + 240, y + 456, 34, 1.8)}${icon("repeat-2", x + 390, y + 456, 34, 1.8)}
${badge("pen-line", CX + 300, CY - 170, 72)}
${line(`M ${CX + 236} ${CY - 136} C ${CX + 190} ${CY - 110}, ${CX + 160} ${CY - 100}, ${x + 440} ${y + 236}`, 3, 0.85, "2 14")}
${badge("thumbs-up", CX + 330, CY + 130, 52)}
${badge("user-round", CX + 470, CY + 250, 44)}
${line(`M ${x + 480} ${y + 456} C ${CX + 230} ${CY + 230}, ${CX + 260} ${CY + 180}, ${CX + 288} ${CY + 160}`, 3, 0.8, "2 14")}
${dot(CX + 470, CY - 300, 5, 0.8)}${dot(x - 60, CY + 260, 4, 0.7)}`;
  },

  // A stack of issues, the latest on top, going out to readers.
  newsletter: () => {
    const x = CX - 300;
    const y = CY - 230;
    const readers = [
      [1210, 230],
      [1270, 432],
      [1210, 634],
    ];
    const trails = readers
      .map(([rx, ry], i) => line(`M ${x + 500} ${CY - 40 + i * 40} C ${x + 640} ${CY - 60 + i * 40}, ${rx - 200} ${ry}, ${rx - 62} ${ry}`, 3, 0.85, "2 16"))
      .join("");
    return `${background("#0a3d6e", "#1483c8", "#22b8c9", 0.42, 0.45)}
<circle cx="${CX - 80}" cy="${CY}" r="280" fill="#ffffff" opacity="0.10" filter="url(#big)"/>
${card(x + 84, y - 56, 400, 500, 0.05, 0.3)}
${card(x + 42, y - 28, 400, 500, 0.07, 0.5)}
${card(x, y, 400, 500)}
${icon("newspaper", x + 72, y + 70, 60, 1.7)}
${bar(x + 126, y + 70, 220, 14, 0.9)}
${line(`M ${x + 40} ${y + 124} L ${x + 360} ${y + 124}`, 2.5, 0.7)}
<rect x="${x + 40}" y="${y + 150}" width="320" height="130" rx="16" fill="#ffffff" fill-opacity="0.14" stroke="#ffffff" stroke-opacity="0.5" stroke-width="2"/>
${bar(x + 40, y + 322, 300, 9, 0.7)}${bar(x + 40, y + 358, 320, 9, 0.7)}${bar(x + 40, y + 394, 260, 9, 0.7)}${bar(x + 40, y + 430, 170, 9, 0.7)}
${trails}
${readers.map(([rx, ry]) => badge("user-round", rx, ry, 60)).join("")}
${dot(240, 180, 5, 0.8)}${dot(300, 700, 4, 0.7)}`;
  },

  // A magnet drawing owners in: what you give away brings them to you.
  "lead-magnets": () => {
    const mx = CX + 230;
    const my = CY;
    const owners = [
      [330, 210, "building-2"],
      [270, 432, "store"],
      [330, 654, "factory"],
    ];
    const trails = owners
      .map(([ox, oy], i) => line(`M ${ox + 70} ${oy} C ${ox + 300} ${oy}, ${mx - 340} ${my - 70 + i * 70}, ${mx - 150} ${my + 20 + i * 45}`, 3, 0.85, "2 16"))
      .join("");
    const field = [190, 250, 310]
      .map((r, i) => `<path d="M ${mx - 40} ${my - r} A ${r} ${r} 0 0 0 ${mx - 40} ${my + r}" fill="none" stroke="#ffffff" stroke-width="${2.2 - i * 0.5}" opacity="${0.45 - i * 0.12}" stroke-dasharray="3 12"/>`)
      .join("");
    return `${background("#0c5290", "#1673b8", "#1fb5b0", 0.62, 0.5)}
<circle cx="${mx}" cy="${my}" r="260" fill="#ffffff" opacity="0.14" filter="url(#big)"/>
${field}
${trails}
${owners.map(([ox, oy, n]) => badge(n, ox, oy, 62)).join("")}
${icon("magnet", mx, my - 20, 250, 1.5)}
${dot(mx - 150, my + 20, 5, 0.9)}${dot(mx - 150, my + 110, 5, 0.9)}
${dot(1330, 170, 5, 0.8)}${dot(1290, 720, 4, 0.7)}`;
  },
};

fs.mkdirSync(outDir, { recursive: true });
for (const [name, draw] of Object.entries(covers)) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${draw()}</svg>`;
  fs.writeFileSync(path.join(outDir, `${name}.html`), `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0}</style></head><body>${svg}</body></html>`);
}
console.log("ok", Object.keys(covers).join(" "));
