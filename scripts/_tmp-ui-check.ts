import { loadEnvConfig } from "@next/env";
loadEnvConfig(process.cwd());
const OUT = process.argv[2];
async function main() {
  const { supabaseAdmin: db } = await import("../src/lib/supabaseAdmin");
  const { createClient } = await import("@supabase/supabase-js");
  const { chromium } = await import("playwright");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
  const email = "zander+demo@businesscoachacademy.com";
  const { data: demo } = await db.from("profiles").select("id, full_name").eq("full_name", "Demo").single();
  const { data: user } = await db.auth.admin.getUserById(demo!.id);
  if (user.user?.email !== email) throw new Error("Demo login is not " + email);
  const { data: link, error } = await db.auth.admin.generateLink({ type: "magiclink", email });
  if (error) throw error;
  const anon = createClient(url, key, { auth: { persistSession: false } });
  const { data: s, error: e2 } = await anon.auth.verifyOtp({ token_hash: link.properties!.hashed_token, type: "magiclink" });
  if (e2) throw e2;
  const { data: camps } = await db.from("linkedin_campaigns").select("id,name,status").eq("coach_id", demo!.id);
  console.log("demo campaigns:", (camps ?? []).map((c) => `${c.name} (${c.status})`).join("; "));
  const before = await db.from("linkedin_campaign_leads").select("id", { count: "exact", head: true }).eq("coach_id", demo!.id);
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const ref = new URL(url).hostname.split(".")[0];
  await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [`sb-${ref}-auth-token`, JSON.stringify(s.session)]);
  const errors: string[] = []; page.on("pageerror", (err) => errors.push(err.message));
  await page.route("http://localhost:3002/api/**", (route) => {
    const r = route.request();
    if (r.method() === "GET" || /other-coaches|add-to-campaign/.test(r.url())) return route.continue();
    return route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: "blocked in test" }) });
  });
  await page.route("**/add-to-campaign", (route) => route.fulfill({ contentType: "application/json", body: JSON.stringify({ added: 3, skipped: 2, blacklisted: 0, badFit: 0, bcaMembers: 2 }) }));
  const camp = (camps ?? []).find((c) => c.name === "New tester")!;
  await page.goto("http://localhost:3002/coach/campaigns/" + camp.id, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(9000);
  await page.screenshot({ path: OUT + "/m-1.png" });
  console.log("buttons:", (await page.getByRole("button").allTextContents()).map((t) => t.trim()).filter(Boolean).join(" | "));
  const add = page.getByRole("button", { name: /Already in the system/ }).first();
  if (await add.count()) { await add.click(); await page.waitForTimeout(2500); await page.screenshot({ path: OUT + "/m-2.png" });
    console.log("after open:", (await page.getByRole("dialog").last().innerText().catch(() => "no dialog")).slice(0, 900)); }
  await page.waitForTimeout(6000);
  const dlg = page.getByRole("dialog").last();
  console.log("dialog buttons:", (await dlg.getByRole("button").allTextContents()).map((t) => t.trim()).filter(Boolean).slice(0, 30).join(" | "), "| boxes", await dlg.locator("input[type=checkbox]").count(), "| selects", await dlg.locator("select").count());
  const boxes = dlg.locator("input[type=checkbox]");
  if (await boxes.count() > 2) { await boxes.nth(1).click(); await boxes.nth(2).click(); await page.waitForTimeout(500); }
  await page.screenshot({ path: OUT + "/m-3.png" });
  const go = dlg.getByRole("button", { name: /^Add \d|^Add .*(campaign|people|person)/i }).last();
  if (await go.count()) { console.log("pressing:", await go.textContent()); await go.click(); await page.waitForTimeout(6000); }
  await page.screenshot({ path: OUT + "/m-4.png" });
  console.log("says left out:", await page.getByText(/BCA members left out/).allTextContents());
  console.log("errors", errors);
  await browser.close();
}
main().catch((e) => { console.error(e); process.exit(1); });
