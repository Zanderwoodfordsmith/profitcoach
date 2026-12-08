import type { ReactNode } from "react";

/**
 * Everything that happens between a coach joining and their campaign running
 * (job 174, 8 Dec: "a workflow which shows everything: Ava does this, sends
 * them this"). Three columns, one for each person; a call goes across all
 * three. BCA only. One fixed canvas, so boxes and arrows share the same
 * numbers; it scrolls sideways on a phone.
 */

const W = 1004;
const H = 1600;
const BOX = 272;
const LANE = { coach: 12, ava: 366, bca: 720 } as const;
type Lane = keyof typeof LANE;
const mid = (lane: Lane) => LANE[lane] + BOX / 2;

const LANES: { id: Lane; label: string }[] = [
  { id: "coach", label: "Coach" },
  { id: "ava", label: "Ava" },
  { id: "bca", label: "BCA: Pam or Zander" },
];

function Box({ lane, y, h, title, children, strong = false }: { lane: Lane; y: number; h: number; title: string; children: ReactNode; strong?: boolean }) {
  return (
    <div
      className={`absolute flex flex-col justify-center rounded-lg bg-white px-4 text-sm leading-snug text-slate-600 ${strong ? "border-[3px] border-amber-400" : "border border-slate-300"}`}
      style={{ left: LANE[lane], top: y, width: BOX, height: h }}
    >
      <p className="font-semibold text-slate-900">{title}</p>
      <p className="mt-0.5">{children}</p>
    </div>
  );
}

function Call({ y, name, when, children }: { y: number; name: string; when: string; children: ReactNode }) {
  return (
    <div className="absolute inset-x-0 flex items-center gap-8 rounded-lg bg-[#0c5290] px-6 text-white" style={{ top: y, height: 72 }}>
      <p className="w-44 shrink-0">
        <span className="block text-lg font-semibold">{name}</span>
        <span className="block text-sm">{when}</span>
      </p>
      <p className="text-sm leading-snug">{children}</p>
    </div>
  );
}

/** A line through these points, with an arrow at the end. */
function Line({ points, dashed = false }: { points: string; dashed?: boolean }) {
  return <polyline points={points} fill="none" stroke="#475569" strokeWidth={1.75} strokeLinejoin="round" strokeDasharray={dashed ? "5 5" : undefined} markerEnd="url(#flow-arrow)" />;
}

export function LaunchWorkflow() {
  return (
    <section className="rounded-lg border border-slate-200 bg-white p-5 md:p-8">
      <h2 className="text-center text-2xl font-semibold tracking-tight text-slate-900">How a launch works</h2>
      <div className="mt-6 overflow-x-auto">
        <div className="relative mx-auto" style={{ width: W, height: H }}>
          {LANES.map((l) => (
            <div key={l.id} className="absolute inset-y-0 rounded-lg bg-slate-50 pt-3 text-center text-base font-semibold text-[#0c5290]" style={{ left: LANE[l.id] - 12, width: BOX + 24 }}>
              {l.label}
            </div>
          ))}

          <svg className="absolute inset-0" width={W} height={H} aria-hidden>
            <defs>
              <marker id="flow-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
                <path d="M0,0 L10,5 L0,10 Z" fill="#475569" />
              </marker>
            </defs>
            {/* Joined: BCA hears, and starts Ava. */}
            <Line points={`${LANE.coach + BOX},106 ${LANE.bca},106`} />
            <Line points={`${LANE.bca + 40},152 ${LANE.bca + 40},180 ${mid("ava")},180 ${mid("ava")},208`} />
            <Line points={`${LANE.ava + BOX},260 ${LANE.bca},260`} />
            <Line points={`${mid("bca")},312 ${mid("bca")},364`} />
            {/* Market agreed: Ava writes the rest, round until it's right. */}
            <Line points={`${mid("bca")},436 ${mid("bca")},488`} />
            <Line points={`${LANE.bca},540 ${LANE.ava + BOX},540`} />
            <Line points={`${LANE.ava + BOX},680 ${LANE.bca},680`} />
            <Line points={`${LANE.bca},730 ${LANE.ava + BOX},730`} />
            {/* The coach agrees it, then BCA loads the campaign. */}
            <Line points={`${mid("bca")},760 ${mid("bca")},788 ${mid("coach")},788 ${mid("coach")},816`} />
            <Line points={`${LANE.coach + BOX},868 ${LANE.bca},868`} />
            <Line points={`${mid("bca")},920 ${mid("bca")},972`} />
            {/* Live: two campaigns run, and a yes from either goes to the third. */}
            <Line points={`${mid("ava")},1044 ${mid("ava")},1096`} />
            <Line points={`${mid("coach")},1044 ${mid("coach")},1096`} />
            <Line points={`${LANE.ava + BOX},1148 ${LANE.bca},1148`} dashed />
            <Line points={`${mid("ava")},1200 ${mid("ava")},1256`} />
            <Line points={`${mid("coach")},1200 ${mid("coach")},1228 ${LANE.ava + 60},1228 ${LANE.ava + 60},1256`} />
            <Line points={`${LANE.ava},1308 ${LANE.coach + BOX},1308`} />
            <Line points={`${mid("coach")},1360 ${mid("coach")},1412`} />
            <g className="fill-slate-700 text-[13px] font-medium">
              <text x={LANE.ava + BOX + 41} y={672} textAnchor="middle">
                Draft
              </text>
              <text x={LANE.ava + BOX + 41} y={748} textAnchor="middle">
                Change it
              </text>
              <text x={mid("bca") + 10} y={782}>
                It&apos;s right
              </text>
              <text x={mid("ava") + 10} y={1233}>
                Someone says yes
              </text>
            </g>
          </svg>

          <Box lane="coach" y={60} h={92} title="1. Gets set up">
            About You with Ava. Connects LinkedIn, Sales Navigator and calendar.
          </Box>
          <Box lane="bca" y={60} h={92} title="2. Starts Ava">
            We get an alert when About You is done. Press Start Ava.
          </Box>
          <Box lane="ava" y={208} h={104} title="3. Drafts the Ideal Client">
            From About You and their LinkedIn. It&apos;s a first go, to change on the call.
          </Box>
          <Box lane="bca" y={208} h={104} title="4. Reads it">
            Only the Ideal Client. The rest waits until the market is agreed.
          </Box>

          <Call y={364} name="5. Kick-off call" when="Day 3, 45 minutes">
            The coach picks one market, gets clear on that owner and chooses the first newsletter. Book the Launch call.
          </Call>

          <Box lane="bca" y={488} h={104} title="6. Saves what you agreed">
            Gives Ava the call transcript, then presses Good on the Ideal Client.
          </Box>
          <Box lane="ava" y={488} h={272} title="7. Writes the rest">
            LinkedIn profile, lists of new owners and the Connect campaign. Brings in their connections. Then you ask her for the first newsletter.
          </Box>
          <Box lane="bca" y={644} h={116} title="8. BCA review" strong>
            Pam or Zander reads it all. The coach doesn&apos;t see it until it&apos;s right. On Launch Jobs, under Your check.
          </Box>
          <Box lane="coach" y={816} h={104} title="9. Agrees it in Support">
            Tells us any changes, then copies their new profile to LinkedIn.
          </Box>
          <Box lane="bca" y={816} h={104} title="10. Gets Connect ready">
            Makes the changes and adds the good owners to the campaign. Leaves it off.
          </Box>

          <Call y={972} name="11. Launch call" when="Day 17, 45 minutes">
            The coach switches Connect on, gets their newsletter and messages one VIP. They&apos;re live.
          </Call>

          <Box lane="ava" y={1096} h={104} title="12. Connect campaign">
            Invites and follow-ups send by themselves, a few more each week.
          </Box>
          <Box lane="coach" y={1096} h={104} title="13. VIP campaign">
            Messages the owners they know, one at a time, by hand.
          </Box>
          <Box lane="bca" y={1096} h={104} title="If it's quiet">
            Nobody interested after two weeks? We look at why and change something.
          </Box>
          <Box lane="ava" y={1256} h={104} title="14. Interested campaign">
            Tells the coach straight away, with a reply ready that offers two times.
          </Box>
          <Box lane="coach" y={1256} h={104} title="15. Sends the reply">
            Changes it if they like, sends it, and the call gets booked.
          </Box>

          <Call y={1412} name="16. Check-in call" when="Day 47, 30 minutes">
            Look at the results, change one thing, answer their questions and choose what&apos;s next.
          </Call>

          <div className="absolute inset-x-0 flex items-center gap-8 rounded-lg border-2 border-dashed border-slate-300 bg-white px-6 text-sm text-slate-600" style={{ top: 1524, height: 64 }}>
            <p className="w-44 shrink-0 text-base font-semibold text-slate-900">12 weeks of content</p>
            <p>6 newsletters and 36 posts. The first newsletter is ready for the Launch call. The rest comes after, and never holds it up.</p>
          </div>
        </div>
      </div>
    </section>
  );
}
