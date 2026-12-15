/**
 * The Profit Coach main site V2 (/v2) is a local preview until Zander picks it:
 * production 404s unless PROFIT_COACH_V2_LIVE=1.
 */
export function v2Mode() {
  const production = process.env.NODE_ENV === "production";
  return {
    enabled: !production || process.env.PROFIT_COACH_V2_LIVE === "1",
    preview: !production,
  };
}

/** Search engines stay out until Zander releases it. */
export const v2Robots = { index: false, follow: false };
