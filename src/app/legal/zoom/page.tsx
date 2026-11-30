import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Zoom for Profit Coach",
  description:
    "How coaches connect Zoom to Profit Coach, what it does, and how to remove it.",
  robots: { index: true, follow: true },
};

export default function ZoomAppDocsPage() {
  return (
    <main className="min-h-screen bg-slate-50 px-6 py-16 text-slate-900">
      <article className="mx-auto max-w-2xl space-y-6 text-[15px] leading-relaxed">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">
          Profit Coach / Business Coach Academy
        </p>
        <h1 className="text-3xl font-semibold tracking-tight">
          Zoom for Profit Coach
        </h1>
        <p className="text-slate-600">Last updated: 30 November 2026</p>

        <section className="space-y-3">
          <h2 className="text-lg font-semibold">What it does</h2>
          <p>
            Profit Coach is the members&apos; app for business coaches trained
            by the Business Coach Academy. When you connect Zoom, each call a
            client books on your booking page gets its own Zoom meeting link.
          </p>
          <ul className="list-disc space-y-2 pl-5 text-slate-700">
            <li>A new booking creates a Zoom meeting.</li>
            <li>A moved booking updates the meeting time.</li>
            <li>A cancelled booking deletes the meeting.</li>
            <li>
              After the call, we save the recording link and transcript of that
              meeting to the client&apos;s record, so your notes sit in one
              place.
            </li>
          </ul>
          <p>
            We only touch meetings made from Profit Coach bookings. We leave
            your other meetings and recordings alone.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-semibold">Connect Zoom</h2>
          <ol className="list-decimal space-y-2 pl-5 text-slate-700">
            <li>Log in to Profit Coach.</li>
            <li>
              Go to <strong>Get Calls → Calls</strong> and click{" "}
              <strong>Calendar settings</strong>.
            </li>
            <li>
              In <strong>Integrations</strong>, click <strong>Connect</strong>{" "}
              next to Zoom.
            </li>
            <li>Sign in to Zoom and click Allow.</li>
          </ol>
          <p>
            You come back to Profit Coach, and Zoom shows as connected with your
            Zoom email.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-semibold">Use it</h2>
          <p>
            There is nothing else to do. Turn on a booking calendar, share your
            booking page, and each new booking gets its own Zoom link.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-semibold">Remove Zoom</h2>
          <p>You can remove it from either side.</p>
          <ul className="list-disc space-y-2 pl-5 text-slate-700">
            <li>
              <strong>In Profit Coach:</strong> go to Get Calls → Calls →
              Calendar settings, and click <strong>Disconnect</strong> next to
              Zoom.
            </li>
            <li>
              <strong>In Zoom:</strong> sign in at marketplace.zoom.us, open{" "}
              <strong>Manage → Added Apps</strong>, find Profit Coach and click{" "}
              <strong>Remove</strong>.
            </li>
          </ul>
          <p>
            Either way, we delete your Zoom keys straight away. New bookings
            stop getting Zoom links. Meetings already made stay in your Zoom
            account.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-semibold">Your data</h2>
          <p>
            We keep your Zoom keys on our server only. They never reach your
            browser. We don&apos;t sell your data or use it for ads. Read our{" "}
            <a
              href="https://www.businesscoachacademy.com/privacy-policy"
              className="font-medium text-sky-700 hover:underline"
            >
              privacy policy
            </a>{" "}
            and{" "}
            <a
              href="https://www.businesscoachacademy.com/terms-and-conditions"
              className="font-medium text-sky-700 hover:underline"
            >
              terms
            </a>
            .
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-semibold">Help</h2>
          <p>
            Message us from <strong>Support</strong> in the app, or use our{" "}
            <a
              href="https://www.theprofitcoach.com/support"
              className="font-medium text-sky-700 hover:underline"
            >
              support page
            </a>
            .
          </p>
        </section>
      </article>
    </main>
  );
}
