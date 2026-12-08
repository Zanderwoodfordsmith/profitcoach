"use client";

import { UserPlus, Video } from "lucide-react";
import { Fragment } from "react";

import { LAUNCH_DAYS, type LaunchCallId } from "@/lib/activation/launchPlan";

/**
 * The launch as four days on one line (job 174, after Brian's install
 * picture): the days are the dots, and what happens between them sits on the
 * line. Written to the coach. Pass onPick to make the calls clickable.
 */
export function LaunchPlanPicture({ onPick }: { onPick?: (id: LaunchCallId) => void }) {
  return (
    <div>
      <h2 className="text-center text-2xl font-semibold tracking-tight text-slate-900">The four dates that matter</h2>

      <ol className="mt-8 flex flex-col lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1.3fr)_minmax(0,1fr)]">
        {LAUNCH_DAYS.map((d) => {
          const Icon = d.call ? Video : UserPlus;
          const body = (
            <>
              <span className="w-20 shrink-0 text-lg font-semibold text-[#0c5290] lg:mb-3 lg:w-auto lg:text-2xl">Day {d.day}</span>
              <span className={`z-10 flex h-16 w-16 shrink-0 items-center justify-center rounded-full lg:h-20 lg:w-20 ${d.call ? "bg-[#0c5290] text-white" : "border-2 border-[#0c5290] bg-white text-[#0c5290]"}`}>
                <Icon className="h-7 w-7 lg:h-9 lg:w-9" aria-hidden />
              </span>
              <span className="min-w-0 lg:mt-4">
                <span className="block text-lg font-semibold text-slate-900">{d.title}</span>
                {d.minutes ? <span className="block text-sm font-medium text-slate-600">{d.minutes} minutes</span> : null}
                <span className="mt-1 block text-sm leading-snug text-slate-600">{d.text}</span>
              </span>
            </>
          );
          const box = "flex w-full items-center gap-4 text-left lg:flex-col lg:gap-0 lg:text-center";
          return (
            <Fragment key={d.day}>
              <li>
                {d.call && onPick ? (
                  <button type="button" onClick={() => onPick(d.call!)} className={`${box} rounded-lg outline-none transition-opacity hover:opacity-80 focus-visible:ring-2 focus-visible:ring-[#0c5290]/40 focus-visible:ring-offset-4`}>
                    {body}
                  </button>
                ) : (
                  <div className={box}>{body}</div>
                )}
              </li>
              {d.then ? (
                <li className="relative py-5 pl-40 lg:px-2 lg:pb-0 lg:pt-[4.6rem]">
                  {/* The line from dot to dot: down the side on a phone, across on a wide screen. */}
                  <span className="absolute bottom-0 left-32 top-0 w-1 -translate-x-1/2 bg-sky-200 lg:-left-[calc(38.46%-2.5rem)] lg:-right-[calc(38.46%-2.5rem)] lg:bottom-auto lg:top-[5.15rem] lg:h-1 lg:w-auto lg:translate-x-0" aria-hidden />
                  <div className="lg:mt-9 lg:rounded-lg lg:bg-sky-50 lg:px-4 lg:py-3">
                    <p className="text-sm font-semibold text-[#0c5290]">{d.then.title}</p>
                    <ul className="mt-1.5 space-y-1.5 text-sm leading-snug text-slate-700">
                      {d.then.items.map((t) => (
                        <li key={t.text}>
                          {t.name ? <span className="font-semibold text-slate-900">{t.name}: </span> : null}
                          {t.text}
                        </li>
                      ))}
                    </ul>
                  </div>
                </li>
              ) : null}
            </Fragment>
          );
        })}
      </ol>

      <p className="mt-8 text-center text-sm text-slate-600">We aim to have you live two weeks after your Kick-off call. We promise day 30.</p>
    </div>
  );
}
