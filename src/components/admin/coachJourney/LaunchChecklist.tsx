import { Check } from "lucide-react";

import { LAUNCH_CHECKLIST } from "@/lib/activation/launchPlan";

/** What fully launched means (job 174): three parts, each in two short lists. */
export function LaunchChecklist() {
  return (
    <section className="rounded-lg border border-slate-200 bg-white p-5 md:p-8">
      <h2 className="text-center text-2xl font-semibold tracking-tight text-slate-900">Fully launched</h2>
      <p className="mt-1 text-center text-sm text-slate-600">
        <span className="font-semibold text-slate-900">Live</span> is when the Connect campaign is sending. <span className="font-semibold text-slate-900">Fully launched</span> is everything here.
      </p>
      <div className="mx-auto mt-6 max-w-5xl divide-y divide-slate-200 border-y border-slate-200">
        {LAUNCH_CHECKLIST.map((group) => (
          <div key={group.title} className="grid gap-x-8 gap-y-4 py-5 md:grid-cols-[150px_minmax(0,1fr)_minmax(0,1fr)]">
            <div>
              <h3 className="text-lg font-semibold text-[#0c5290]">{group.title}</h3>
              <p className="text-sm leading-snug text-slate-500">{group.hint}</p>
            </div>
            {group.parts.map((part) => (
              <div key={part.title}>
                <h4 className="text-sm font-semibold text-slate-900">{part.title}</h4>
                <ul className="mt-2 space-y-2">
                  {part.rows.map((row) => (
                    <li key={row.text} className="flex items-start gap-2.5 text-sm text-slate-800">
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded border border-[#0c5290] text-[#0c5290]">
                        <Check className="h-3.5 w-3.5" aria-hidden />
                      </span>
                      <span className="min-w-0 flex-1">
                        {row.text}
                        {row.note ? <span className="block text-xs text-slate-500">{row.note}</span> : null}
                      </span>
                      {row.later ? <span className="shrink-0 text-xs leading-5 text-slate-500">After live is fine</span> : null}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        ))}
      </div>
      <p className="mx-auto mt-4 max-w-5xl text-sm text-slate-600">If a coach&apos;s employer mustn&apos;t know, they skip the content. They&apos;re fully launched without it.</p>
    </section>
  );
}
