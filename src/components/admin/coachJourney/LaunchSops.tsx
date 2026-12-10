"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { ArrowRight, Check, ChevronDown, Copy, Phone } from "lucide-react";

import { buttonClass } from "@/components/ui/Button";
import {
  LAUNCH_DECISIONS,
  LAUNCH_SOPS,
  PROMISES,
  WHEN_STUCK,
  type BetweenGuide,
  type BetweenWho,
  type CallGuide,
  type GuideLink,
  type GuideMessage,
  type GuideStep,
  type LaunchSop,
} from "@/lib/activation/launchCalls";

/**
 * The SOPs for a launch (job 174, 8 Dec): the three calls and what happens
 * between them, one at a time, in order. BCA only. The words are in
 * src/lib/activation/launchCalls.ts.
 */

export type SopId = LaunchSop["id"] | "overview";
export const isSopId = (id: string | null): id is SopId => id === "overview" || LAUNCH_SOPS.some((s) => s.id === id);

const WHO: Record<BetweenWho, string> = {
  BCA: "bg-[#0c5290] text-white",
  Ava: "bg-sky-100 text-[#0c5290]",
  Coach: "border border-slate-300 bg-white text-slate-700",
};

function To({ link }: { link: GuideLink }) {
  return (
    <Link href={link.href} className="font-medium text-[#0c5290] underline-offset-2 hover:underline">
      {link.label}
    </Link>
  );
}

function Part({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="mt-8">
      <h3 className="text-lg font-semibold text-slate-900">{title}</h3>
      {hint ? <p className="text-sm text-slate-500">{hint}</p> : null}
      <div className="mt-2">{children}</div>
    </section>
  );
}

function Steps({ steps }: { steps: GuideStep[] }) {
  return (
    <ol className="max-w-3xl list-decimal space-y-2 pl-5 text-[15px] leading-relaxed text-slate-700 marker:text-slate-500">
      {steps.map((s) => (
        <li key={s.text}>
          {s.text} {s.link ? <To link={s.link} /> : null}
        </li>
      ))}
    </ol>
  );
}

function Message({ when, text }: GuideMessage) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };
  return (
    <div className="max-w-3xl py-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-[15px] font-semibold text-slate-900">{when}</p>
        <button type="button" onClick={() => void copy()} className={buttonClass("second", "small")}>
          {copied ? <Check className="h-3.5 w-3.5" aria-hidden /> : <Copy className="h-3.5 w-3.5" aria-hidden />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-600">{text}</p>
    </div>
  );
}

function Messages({ messages }: { messages: GuideMessage[] }) {
  if (!messages.length) return null;
  return (
    <Part title={messages.length > 1 ? "Messages to send" : "Message to send"}>
      <div className="divide-y divide-slate-100 border-y border-slate-200">
        {messages.map((m) => (
          <Message key={m.when} {...m} />
        ))}
      </div>
    </Part>
  );
}

function Heading({ name, meta, doneWhen }: { name: string; meta: string; doneWhen: string }) {
  return (
    <>
      <h2 className="text-2xl font-semibold tracking-tight text-slate-900">{name}</h2>
      <p className="mt-1 text-[15px] text-slate-600">{meta}</p>
      <p className="mt-4 max-w-3xl rounded-lg bg-sky-50 px-4 py-3 text-[15px] leading-relaxed text-slate-700">
        <span className="font-semibold text-[#0c5290]">Done when: </span>
        {doneWhen}
      </p>
    </>
  );
}

function CallSop({ call }: { call: CallGuide }) {
  return (
    <>
      <Heading name={call.name} meta={`${call.minutes} minutes. ${call.when}.`} doneWhen={call.doneWhen} />
      <Part title="The day before">
        <Steps steps={call.before} />
      </Part>
      <Part title="On the call" hint="Words in blue are for you to say.">
        <ol className="divide-y divide-slate-100 border-y border-slate-200">
          {call.parts.map((p) => (
            <li key={p.title} className="grid gap-x-6 gap-y-1 py-4 text-[15px] leading-relaxed sm:grid-cols-[72px_minmax(0,1fr)]">
              <span className="tabular-nums text-slate-500">{p.minutes}</span>
              <div className="max-w-3xl">
                <p className="font-semibold text-slate-900">{p.title}</p>
                <p className="whitespace-pre-line text-slate-700">{p.text}</p>
                {p.say ? <p className="mt-1.5 text-[#0c5290]">&ldquo;{p.say}&rdquo;</p> : null}
              </div>
            </li>
          ))}
        </ol>
      </Part>
      <Part title="After, the same day">
        <Steps steps={call.after} />
      </Part>
      <Messages messages={call.messages} />
    </>
  );
}

function BetweenSop({ gap }: { gap: BetweenGuide }) {
  return (
    <>
      <Heading name={gap.name} meta={`${gap.when}.`} doneWhen={gap.doneWhen} />
      <Part title="What happens" hint={gap.from}>
        <ol className="divide-y divide-slate-100 border-y border-slate-200">
          {gap.steps.map((s) => (
            <li key={s.title} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-6 gap-y-1 py-4 text-[15px] leading-relaxed sm:grid-cols-[120px_64px_minmax(0,1fr)]">
              <span className="text-slate-500">{s.day}</span>
              <span>
                <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${WHO[s.who]}`}>{s.who}</span>
              </span>
              <div className="col-span-2 max-w-3xl sm:col-span-1">
                <p className="font-semibold text-slate-900">{s.title}</p>
                <p className="text-slate-700">
                  {s.text} {s.link ? <To link={s.link} /> : null}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </Part>
      <Messages messages={gap.messages} />
    </>
  );
}

function Overview({ onOpen }: { onOpen: (id: SopId) => void }) {
  return (
    <>
      <h2 className="text-2xl font-semibold tracking-tight text-slate-900">How we launch a coach</h2>
      <p className="mt-1 text-[15px] text-slate-600">Three calls, and what happens between them.</p>
      <ol className="mt-5 divide-y divide-slate-100 border-y border-slate-200">
        {LAUNCH_SOPS.map((s) => (
          <li key={s.id}>
            <button type="button" onClick={() => onOpen(s.id)} className="group grid w-full gap-x-6 gap-y-0.5 py-3.5 text-left text-[15px] leading-relaxed sm:grid-cols-[190px_minmax(0,1fr)]">
              <span>
                <span className={`block group-hover:underline ${s.kind === "call" ? "font-semibold text-[#0c5290]" : "font-medium text-slate-700"}`}>{s.name}</span>
                {s.kind === "call" ? <span className="block text-sm text-slate-500">{s.minutes} minutes</span> : null}
              </span>
              <span>
                <span className="block text-slate-800">{s.what}</span>
                <span className="block text-sm text-slate-500">{s.when}</span>
              </span>
            </button>
          </li>
        ))}
      </ol>
      <Part title="What we decided" hint="Zander and Pam, 8 December">
        <ul className="max-w-3xl list-disc space-y-1.5 pl-5 text-[15px] leading-relaxed text-slate-700 marker:text-slate-400">
          {LAUNCH_DECISIONS.decided.map((d) => (
            <li key={d}>{d}</li>
          ))}
        </ul>
      </Part>
      <Part title="Still open">
        <ul className="max-w-3xl list-disc space-y-1.5 pl-5 text-[15px] leading-relaxed text-slate-700 marker:text-slate-400">
          {LAUNCH_DECISIONS.open.map((d) => (
            <li key={d}>{d}</li>
          ))}
        </ul>
      </Part>
    </>
  );
}

function Fold({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="group border-t border-slate-200">
      <summary className="flex cursor-pointer list-none items-center gap-1.5 py-3 text-base font-semibold text-slate-900 [&::-webkit-details-marker]:hidden">
        {title}
        <ChevronDown className="h-4 w-4 text-slate-500 transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      <div className="pb-4">{children}</div>
    </details>
  );
}

/** Wanted on any of the calls, so it's under every one of them. */
function Help() {
  return (
    <div className="mt-8">
      <Fold title="If a coach is stuck">
        <dl className="divide-y divide-slate-100">
          {WHEN_STUCK.map((s) => (
            <div key={s.problem} className="grid gap-x-8 gap-y-1 py-2.5 text-sm md:grid-cols-[220px_minmax(0,1fr)]">
              <dt className="font-semibold text-slate-900">{s.problem}</dt>
              <dd className="max-w-2xl leading-relaxed text-slate-700">
                {s.answer} {s.link ? <To link={s.link} /> : null}
              </dd>
            </div>
          ))}
        </dl>
      </Fold>
      <Fold title="What we promise">
        <div className="grid gap-x-12 gap-y-4 text-sm leading-relaxed text-slate-700 md:grid-cols-2">
          {[
            { title: "Say", lines: PROMISES.say },
            { title: "Don't say", lines: PROMISES.dont },
          ].map((side) => (
            <div key={side.title}>
              <p className="font-semibold text-slate-900">{side.title}</p>
              <ul className="mt-1 space-y-1.5">
                {side.lines.map((l) => (
                  <li key={l}>{l}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </Fold>
    </div>
  );
}

export function LaunchSops({ open, onOpen }: { open: SopId; onOpen: (id: SopId) => void }) {
  const at = LAUNCH_SOPS.findIndex((s) => s.id === open);
  const sop = LAUNCH_SOPS[at];
  const next = LAUNCH_SOPS[at + 1];
  const item = (id: SopId, label: string, call: boolean) => (
    <li key={id}>
      <button
        type="button"
        aria-current={id === open ? "page" : undefined}
        onClick={() => onOpen(id)}
        className={`flex w-full items-center gap-2 whitespace-nowrap rounded-md px-3 py-2 text-left text-sm ${call ? "font-semibold" : ""} ${id === open ? "bg-sky-600 text-white" : call ? "text-slate-900 hover:bg-slate-100" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"}`}
      >
        {label}
        {call ? <Phone className="h-4 w-4 opacity-70" aria-hidden /> : null}
      </button>
    </li>
  );
  return (
    <section className="rounded-lg border border-slate-200 bg-white lg:grid lg:grid-cols-[210px_minmax(0,1fr)]">
      <nav aria-label="SOPs" className="border-b border-slate-200 p-3 lg:border-b-0 lg:border-r">
        <ol className="flex gap-1 overflow-x-auto lg:sticky lg:flex-col" style={{ top: "calc(var(--journey-top, 0px) + 12px)" }}>
          {item("overview", "Overview", false)}
          {LAUNCH_SOPS.map((s) => item(s.id, s.name, s.kind === "call"))}
        </ol>
      </nav>
      <article key={open} className="min-w-0 px-5 py-6 md:px-8">
        {!sop ? <Overview onOpen={onOpen} /> : sop.kind === "call" ? <CallSop call={sop} /> : <BetweenSop gap={sop} />}
        {next ? (
          <button type="button" onClick={() => onOpen(next.id)} className={buttonClass("second", "normal", "mt-8")}>
            {sop ? "Next" : "Start"}: {next.name}
            <ArrowRight className="h-4 w-4" aria-hidden />
          </button>
        ) : null}
        <Help />
      </article>
    </section>
  );
}
