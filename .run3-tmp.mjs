import { createClient } from "@supabase/supabase-js";
import http from "node:http";
const sb = createClient(process.env.U, process.env.A, { auth: { persistSession: false } });
const { data: sess, error } = await sb.auth.signInWithPassword({ email: process.env.E, password: process.env.P });
if (error) { console.log("login failed", error.message); process.exit(1); }
const tok = sess.session.access_token;
const call = (body) => new Promise((resolve) => {
  const t = Date.now(); const data = JSON.stringify(body);
  const req = http.request({ host: "localhost", port: 3002, path: "/api/admin/launch/activity", method: "POST", headers: { Authorization: `Bearer ${tok}`, "Content-Type": "application/json", "Content-Length": Buffer.byteLength(data) } }, (res) => {
    let out = ""; res.on("data", (c) => (out += c)); res.on("end", () => { let j = {}; try { j = JSON.parse(out); } catch {} console.log(new Date().toISOString().slice(11,19), body.action, (body.coachId ?? body.id).slice(0,8), res.statusCode, Math.round((Date.now()-t)/1000)+"s", j.error ?? "ok"); resolve(); });
  });
  req.setTimeout(0); req.on("error", (e) => { console.log(new Date().toISOString().slice(11,19), "error", (body.coachId ?? body.id).slice(0,8), e.message); resolve(); }); req.write(data); req.end();
});
const split = {
  "7ed47e84-d031-4726-98fc-604321f44c87": "Paul O'Rourke-Walker, another BCA coach, already messages general engineering companies and precision machining firms. So Peter's lists should not overlap: focus on engineering services and technical trades (NDT and inspection, controls and automation, electrical and instrumentation contractors, technical contracting and site services, process and plant engineering, aerospace and defence engineering). Leave out general engineering companies, precision machining and general manufacturers.",
  "1f10eb8c-542b-4f47-90ce-30ca02a0e740": "Paul O'Rourke-Walker, another BCA coach, already messages general engineering companies and precision machining firms. So Peter's lists should not overlap: focus on product manufacturers (food and drink manufacturing, plastics and composites, electronics and hardware, product design, building products). Leave out general engineering companies and precision machining.",
};
for (const id of ["0162e24a-a41b-44ce-b923-53d6b733126f", "7ed47e84-d031-4726-98fc-604321f44c87", "1f10eb8c-542b-4f47-90ce-30ca02a0e740"]) await call({ action: "draft_searches", coachId: id, text: split[id] });
console.log("done");
