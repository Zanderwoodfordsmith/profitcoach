import "./helpCentre.css";

import Link from "next/link";

/** What a member earns for bringing someone to BCA, and what to do. The rule is the "referral-fees" Help answer: change both together. */
export function ReferCoach() {
  return (
    <div className="bp-doc mx-auto flex w-full max-w-5xl flex-col gap-10 pb-16">
      <section className="hc-band px-6 py-14 sm:px-10 sm:py-16">
        <div className="mx-auto flex w-full max-w-2xl flex-col items-center text-center">
          <h1 className="hc-headline bp-display text-4xl font-semibold sm:text-5xl">Refer a coach, earn £1,000</h1>
          <p className="mt-3 max-w-md text-base text-white/80 sm:text-lg">
            Know someone who would make a good Profit Coach? Tell us their name. When they join BCA, we pay you £1,000.
          </p>
          <Link
            href="/coach/support?new=1"
            className="mt-8 inline-flex items-center rounded-md bg-white px-5 py-3 text-base font-semibold text-[#0c5290] hover:bg-sky-50"
          >
            Tell us who
          </Link>
        </div>
      </section>

      <div className="mx-auto grid w-full max-w-4xl gap-10 md:grid-cols-2 md:gap-14">
        <section>
          <h2 className="text-xl font-semibold text-[#0b1b2e]">How it works</h2>
          <ol className="hc-steps mt-4">
            <li>Send us their name in Support before they join, so we know they came from you.</li>
            <li>We tell you when they join.</li>
            <li>Each time they pay us, we pay you your share.</li>
          </ol>
        </section>
        <section>
          <h2 className="text-xl font-semibold text-[#0b1b2e]">When you get paid</h2>
          <p className="mt-4 text-base text-[#55657a]">You get 10% of each payment they make, until you have had £1,000.</p>
          <dl className="mt-4 divide-y divide-[#e8edf3] border-y border-[#e8edf3] text-base">
            <div className="flex justify-between gap-4 py-3">
              <dt className="text-[#55657a]">They pay in full</dt>
              <dd className="font-semibold text-[#0b1b2e]">£1,000 in one go</dd>
            </div>
            <div className="flex justify-between gap-4 py-3">
              <dt className="text-[#55657a]">They pay 4 × £2,500</dt>
              <dd className="font-semibold text-[#0b1b2e]">£250 each time</dd>
            </div>
          </dl>
          <p className="mt-4 text-base text-[#55657a]">You can take it off your own monthly fee instead.</p>
        </section>
      </div>
    </div>
  );
}
