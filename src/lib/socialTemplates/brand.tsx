"use client";

/**
 * Social designs built on the app's own brand graphics, so they never drift from the live
 * Profit System: the 9-step snake, the pillar hexagons, the 5 levels and the BOSS wheel.
 * The graphic sits beside the `.stpl` layer (not inside it) so the design reset never touches
 * its Tailwind styles.
 */
import type { CSSProperties, ReactNode } from "react";
import { NineStepSnake } from "@/components/profitSystem/NineStepSnake";
import { ProfitPillarsHexagons } from "@/components/profitSystem/ProfitPillarsHexagons";
import { OwnerLevelsDiagram } from "@/components/profitSystem/OwnerLevelsDiagram";
import { bossWheelBanded, levelFor, EXAMPLE_AREA_SCORES } from "@/lib/printPack/wheel.js";
import { D } from "@/lib/printPack/brand.js";
import { C, LV, grid, by, logo, pill, hex, cleanHead, cleanFoot, X } from "./designs.js";
import type { FieldValues, SocialCoach, SocialTemplate } from "./index";

const layer = (html: string) => <div className="stpl" style={{ position: "absolute", inset: 0 }} dangerouslySetInnerHTML={{ __html: html }} />;
const at = (style: CSSProperties, node: ReactNode) => (
  <div style={{ position: "absolute", fontFamily: "Fig, sans-serif", ...style }}>{node}</div>
);

function scoresOf(v: FieldValues): number[] {
  const nums = String(v.scores ?? "")
    .split(/[\s,]+/)
    .map((x) => Math.max(0, Math.min(10, Number(x))))
    .filter((n) => Number.isFinite(n));
  return nums.length === 10 ? nums : EXAMPLE_AREA_SCORES;
}

function wheelSvg(scores: number[]): string {
  const w = (bossWheelBanded as (o: { scores: number[] | null; idp: string }) => unknown)({ scores, idp: "stw" }) as { body: string; viewBox: string };
  const body = w.body.replace(/'Inter Tight', Inter, 'Helvetica Neue', Arial, sans-serif|Inter, 'Helvetica Neue', Arial, sans-serif/g, "Fig, sans-serif");
  return `<svg viewBox="${w.viewBox}" width="100%" height="100%" aria-hidden="true">${body}</svg>`;
}

const SCORES_FIELD = { key: "scores", label: "Area scores, 0 to 10 (10 numbers)", kind: "text" as const, default: EXAMPLE_AREA_SCORES.join(", ") };

export const BRAND_TEMPLATES: SocialTemplate[] = [
  {
    id: "brand-snake",
    code: "I1",
    family: "Brand graphics",
    name: "The 9 steps",
    w: 1080,
    h: 1350,
    linkedin: true,
    fields: [
      { key: "headLite", label: "Title, light", kind: "text", default: "9 Steps to a Business" },
      { key: "headBold", label: "Title, bold", kind: "text", default: "That Runs Without You" },
      { key: "tipBold", label: "Note, bold", kind: "text", default: "Most owners get stuck at one step." },
      { key: "tip", label: "Note", kind: "text", default: "The free BOSS Score shows you which one." },
    ],
    slides: [
      {
        id: "brand-snake",
        title: "The 9 steps",
        render: (c: SocialCoach, v: FieldValues) => (
          <>
            {layer(`<div class="f" style="width:1080px;height:1350px;background:${C.ground}">
  ${cleanHead(X(v.headLite), X(v.headBold), c)}
  <div class="abs" style="left:70px;right:70px;bottom:120px;background:#fff;border-radius:8px;padding:26px 30px;font-size:29px;line-height:1.4;box-shadow:0 2px 10px rgba(13,31,49,.06)"><b>${X(v.tipBold)}</b> <span style="color:#46566b">${X(v.tip)}</span><div style="font-size:24px;color:#5b6b80;margin-top:8px">${c.link}</div></div>
  ${cleanFoot}
</div>`)}
            {at({ left: 50, right: 50, top: 330 }, <NineStepSnake />)}
          </>
        ),
      },
    ],
  },
  {
    id: "brand-pillars",
    code: "I2",
    family: "Brand graphics",
    name: "The 3 pillars",
    w: 1080,
    h: 1350,
    linkedin: true,
    fields: [
      { key: "headLite", label: "Title, light", kind: "text", default: "3 Pillars" },
      { key: "headBold", label: "Title, bold", kind: "text", default: "Every Business Stands On" },
      { key: "tipBold", label: "Note, bold", kind: "text", default: "Vision, Velocity, Value." },
      { key: "tip", label: "Note", kind: "text", default: "Fix them in that order and the business starts to run itself." },
    ],
    slides: [
      {
        id: "brand-pillars",
        title: "The 3 pillars",
        render: (c, v) => (
          <>
            {layer(`<div class="f" style="width:1080px;height:1350px;background:${C.ground}">
  ${cleanHead(X(v.headLite), X(v.headBold), c)}
  <div class="abs" style="left:70px;right:70px;bottom:120px;background:#fff;border-radius:8px;padding:26px 30px;font-size:29px;line-height:1.4;box-shadow:0 2px 10px rgba(13,31,49,.06)"><b>${X(v.tipBold)}</b> <span style="color:#46566b">${X(v.tip)}</span></div>
  ${cleanFoot}
</div>`)}
            {at({ left: 540 - 280, top: 330, width: 560, transform: "scale(1.42)", transformOrigin: "50% 0" }, <ProfitPillarsHexagons animate={false} />)}
          </>
        ),
      },
    ],
  },
  {
    id: "brand-levels",
    code: "I3",
    family: "Brand graphics",
    name: "The 5 levels",
    w: 1080,
    h: 1350,
    linkedin: true,
    fields: [
      { key: "headLite", label: "Title, light", kind: "text", default: "The 5 Levels" },
      { key: "headBold", label: "Title, bold", kind: "text", default: "Which One Are You?" },
      { key: "tipBold", label: "Note, bold", kind: "text", default: "Find your level in 3 minutes." },
      { key: "tip", label: "Note", kind: "text", default: "Take the free BOSS Score." },
    ],
    slides: [
      {
        id: "brand-levels",
        title: "The 5 levels",
        render: (c, v) => (
          <>
            {layer(`<div class="f" style="width:1080px;height:1350px;background:${C.ground}">
  ${cleanHead(X(v.headLite), X(v.headBold), c)}
  <div class="abs" style="left:70px;right:70px;top:330px;height:780px;background:#fff;border-radius:8px;box-shadow:0 2px 10px rgba(13,31,49,.06)"></div>
  <div class="abs" style="left:70px;right:70px;bottom:120px;background:#fff;border-radius:8px;padding:26px 30px;font-size:29px;line-height:1.4;box-shadow:0 2px 10px rgba(13,31,49,.06)"><b>${X(v.tipBold)}</b> <span style="color:#46566b">${X(v.tip)}</span> <span style="color:#5b6b80">${c.link}</span></div>
  ${cleanFoot}
</div>`)}
            {at({ left: 110, width: 860 / 1.35, top: 370, transform: "scale(1.35)", transformOrigin: "0 0" }, <OwnerLevelsDiagram animate={false} />)}
          </>
        ),
      },
    ],
  },
  {
    id: "brand-wheel",
    code: "I4",
    family: "Brand graphics",
    name: "BOSS Score wheel",
    w: 1080,
    h: 1080,
    linkedin: true,
    fields: [
      { key: "lite", label: "Headline, light", kind: "text", default: "What's your" },
      { key: "bold", label: "Headline, bold", kind: "text", default: "BOSS Score?" },
      { key: "sub", label: "Line under", kind: "text", default: "10 areas. 3 minutes. Free." },
      { key: "cta", label: "Button", kind: "text", default: "Get your score" },
      SCORES_FIELD,
    ],
    slides: [
      {
        id: "brand-wheel",
        title: "BOSS Score wheel",
        html: (c, v) => `<div class="f band" style="width:1080px;height:1080px;${grid}">
  <div class="abs" style="left:80px;top:80px">${logo(true, 32)}</div>
  <div class="abs h" style="left:80px;top:200px;width:460px;font-size:84px"><div class="lite" style="color:rgba(255,255,255,.75)">${X(v.lite)}</div><div class="b">${X(v.bold)}</div></div>
  <div class="abs" style="left:80px;top:430px;width:420px;font-size:32px;line-height:1.4;color:rgba(255,255,255,.85)">${X(v.sub)}</div>
  <div class="abs" style="left:80px;top:560px">${pill(X(v.cta), { light: true, size: 30 })}<div style="margin-top:18px;font-size:24px;color:rgba(255,255,255,.7)">${c.link}</div></div>
  <div class="abs" style="right:-40px;top:200px;width:620px;height:620px;background:#fff;border-radius:50%;padding:22px;box-shadow:0 30px 70px rgba(0,0,0,.35)">${wheelSvg(scoresOf(v))}</div>
  <div class="abs" style="left:80px;bottom:60px">${by(c, { dark: true, size: 60 })}</div>
</div>`,
      },
    ],
  },
  {
    id: "brand-scorecard",
    code: "I5",
    family: "Brand graphics",
    name: "BOSS Score result",
    w: 1080,
    h: 1350,
    linkedin: true,
    fields: [
      { key: "headLite", label: "Title, light", kind: "text", default: "A Real BOSS Score" },
      { key: "headBold", label: "Title, bold", kind: "text", default: "and What It Says" },
      SCORES_FIELD,
      { key: "note", label: "What it means", kind: "text", default: "Strong at selling, weak on cash. Fix Profit & Cash Flow first." },
    ],
    slides: [
      {
        id: "brand-scorecard",
        title: "BOSS Score result",
        html: (c, v) => {
          const s = scoresOf(v);
          const total = Math.round(s.reduce((a, b) => a + b, 0));
          const L = levelFor(total) as { level: 1 | 2 | 3 | 4 | 5; name: string };
          const low = s.indexOf(Math.min(...s));
          const areas = D.AREAS as { name: string }[];
          const colors = D.WHEEL_COLORS as string[];
          return `<div class="f" style="width:1080px;height:1350px;background:${C.ground}">
  ${cleanHead(X(v.headLite), X(v.headBold), c)}
  <div class="abs row" style="left:70px;right:70px;top:320px;gap:30px;background:#fff;border-radius:8px;padding:30px 34px;box-shadow:0 2px 10px rgba(13,31,49,.06)">
    <div><div style="font-size:24px;font-weight:700;color:${C.slate}">BOSS Score</div><div class="b" style="font-size:110px;line-height:1">${total}<span style="font-size:40px;color:${C.slate};font-weight:600">/100</span></div></div>
    <div style="margin-left:auto" class="row">${hex(120, LV[L.level], String(L.level))}<div style="margin-left:18px"><div style="font-size:24px;font-weight:700;color:${LV[L.level]}">Level ${L.level}</div><div class="b" style="font-size:44px">${L.name}</div></div></div>
  </div>
  <div class="abs col" style="left:70px;right:70px;top:540px;gap:12px">${areas
    .map(
      (a, i) => `<div class="row" style="gap:18px"><div style="width:340px;font-size:25px;font-weight:${i === low ? 800 : 600};color:${i === low ? "#EF4444" : C.ink}">${a.name}</div><div style="flex:1;height:30px;background:#e3e8ef;border-radius:6px;overflow:hidden"><div style="width:${s[i] * 10}%;height:100%;background:${i === low ? "#EF4444" : colors[i]}"></div></div><div style="width:40px;text-align:right;font-size:25px;font-weight:800">${s[i]}</div></div>`,
    )
    .join("")}</div>
  <div class="abs" style="left:70px;right:70px;bottom:120px;background:${C.ink};color:#fff;border-radius:8px;padding:26px 32px;font-size:29px;line-height:1.4">${X(v.note)}</div>
  ${cleanFoot}
</div>`;
        },
      },
    ],
  },
];
