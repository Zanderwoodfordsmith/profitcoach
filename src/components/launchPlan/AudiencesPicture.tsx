import { AUDIENCES } from "@/lib/activation/launchPlan";

/**
 * Who gets which campaign (job 174). Rings inside rings: connections, the ones
 * who own a business, then the VIPs the coach picks. Owners they don't know
 * are outside until they accept. Written to the coach.
 */
export function AudiencesPicture() {
  return (
    <div>
      <h2 className="text-center text-2xl font-semibold tracking-tight text-slate-900">Who gets which message</h2>

      <div className="overflow-x-auto">
        <svg
          viewBox="0 0 860 400"
          className="mx-auto mt-6 block h-auto w-full min-w-[620px] max-w-[860px]"
          role="img"
          aria-label="Owners you don't know get Connect. When they accept, they join your connections. Inside your connections are the connected owners, and inside those are the VIPs you choose."
        >
          <defs>
            <marker id="aud-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0,0 L10,5 L0,10 Z" fill="#0c5290" />
            </marker>
          </defs>

          <circle cx="150" cy="200" r="128" fill="white" stroke="#1a8fd4" strokeWidth="2.5" />
          <text x="150" y="182" textAnchor="middle" className="fill-slate-900 text-[18px] font-semibold">
            Owners you
          </text>
          <text x="150" y="205" textAnchor="middle" className="fill-slate-900 text-[18px] font-semibold">
            don&apos;t know
          </text>
          <text x="150" y="232" textAnchor="middle" className="fill-[#0c5290] text-[15px] font-semibold">
            get Connect
          </text>

          <line x1="290" y1="200" x2="446" y2="200" stroke="#0c5290" strokeWidth="2.5" markerEnd="url(#aud-arrow)" />
          <text x="366" y="186" textAnchor="middle" className="fill-slate-700 text-[14px]">
            They accept
          </text>

          <circle cx="650" cy="200" r="192" fill="#e3f1fa" />
          <text x="650" y="52" textAnchor="middle" className="fill-slate-900 text-[18px] font-semibold">
            Your connections
          </text>
          <circle cx="650" cy="232" r="150" fill="#a9d4ef" />
          <text x="650" y="124" textAnchor="middle" className="fill-slate-900 text-[18px] font-semibold">
            Connected owners
          </text>
          <circle cx="650" cy="264" r="98" fill="#0c5290" />
          <text x="650" y="250" textAnchor="middle" className="fill-white text-[20px] font-semibold">
            Your VIPs
          </text>
          <text x="650" y="274" textAnchor="middle" className="fill-white text-[15px]">
            You choose 50
          </text>
          <text x="650" y="298" textAnchor="middle" className="fill-white text-[15px] font-semibold">
            get VIP
          </text>
        </svg>
      </div>

      <ul className="mx-auto mt-6 max-w-4xl divide-y divide-slate-200 border-y border-slate-200">
        {AUDIENCES.map((a) => (
          <li key={a.campaign} className="grid gap-x-8 gap-y-1 py-3 text-sm sm:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] sm:items-center">
            <div>
              <p className="text-base font-semibold text-slate-900">{a.who}</p>
              <p className="text-slate-600">{a.what}</p>
            </div>
            <div>
              <p className="text-base font-semibold text-[#0c5290]">{a.campaign}</p>
              <p className="text-slate-600">{a.how}</p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
