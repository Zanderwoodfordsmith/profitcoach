"use client";

import { Check, ExternalLink, Send, Star, ThumbsUp, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { AvaHalo } from "@/components/ava/AvaHalo";
import { prospectInitials } from "@/components/prospects/ProspectTableAvatar";
import { buttonClass } from "@/components/ui/Button";
import { useImpersonation } from "@/contexts/ImpersonationContext";
import { getCoachAuthHeaders } from "@/lib/coachAuthHeaders";
import type { OwnerPost } from "@/lib/today/ownerFeed";

/**
 * What these owners posted lately, with a comment from Ava already written
 * beside each one. Nothing goes to LinkedIn until Like or Send is pressed.
 */

/** People asked for in one go, the same as the server's limit. */
const BATCH = 8;
/** Keep looking, up to this many goes, until there are a few posts to read. */
const ROUNDS = 3;
const ENOUGH = 3;
/** Posts on screen at first. Ava only writes for the ones on screen. */
const SHOWN = 10;

async function post<T>(url: string, body: unknown): Promise<T> {
  const headers = await getCoachAuthHeaders();
  if (!headers) throw new Error("Please sign in again.");
  const res = await fetch(url, { method: "POST", headers: { ...headers, "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = (await res.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!res.ok || !data) throw new Error(data?.error ?? "Something went wrong. Try again.");
  return data;
}
const act = (action: string, id: string, text?: string) => post<{ text?: string | null }>("/api/coach/today-plan/action", { action, id, text });

function ago(iso: string | null): string {
  if (!iso) return "";
  const hours = Math.floor((Date.now() - new Date(iso).getTime()) / 3_600_000);
  if (hours < 1) return "Just now";
  if (hours < 24) return hours === 1 ? "1 hour ago" : `${hours} hours ago`;
  const days = Math.floor(hours / 24);
  return days === 1 ? "Yesterday" : `${days} days ago`;
}

export function OwnerPostFeed({ title, people, vips, onClose }: { title: string; people: string[]; vips: Set<string>; onClose: () => void }) {
  const { impersonatingCoachId } = useImpersonation();
  // The people to look at are fixed when the feed opens, so it doesn't shuffle while it's being read.
  const [queue] = useState(people);
  const [posts, setPosts] = useState<OwnerPost[]>([]);
  const [looked, setLooked] = useState(0);
  const [limited, setLimited] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shown, setShown] = useState(SHOWN);
  const box = useRef<HTMLElement>(null);
  const started = useRef(false);

  const look = useCallback(
    async (from: number) => {
      setLoading(true);
      setError(null);
      let at = from;
      let found = 0;
      try {
        for (let round = 0; round < ROUNDS && at < queue.length && found < ENOUGH; round++) {
          const part = queue.slice(at, at + BATCH);
          const res = await post<{ posts: OwnerPost[]; limited: boolean }>("/api/coach/pool/feed", { ids: part });
          found += res.posts.length;
          setPosts((all) => [...all, ...res.posts.filter((p) => !all.some((a) => a.id === p.id))]);
          if (res.limited) {
            setLimited(true);
            break;
          }
          at += part.length;
          setLooked(at);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not load their posts.");
      }
      setLoading(false);
    },
    [queue]
  );

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    box.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    queueMicrotask(() => void look(0));
  }, [look]);

  const left = queue.length - looked;
  return (
    <section ref={box} aria-label={title} className={`scroll-mt-4 overflow-hidden rounded-lg border border-slate-200 bg-white ${looked ? "" : "min-h-[70vh]"}`}>
      <div className="flex items-start justify-between gap-3 px-5 pb-4 pt-5">
        <div>
          <h3 className="text-subhead font-semibold text-slate-900">{title}</h3>
          <p className="mt-0.5 text-caption text-slate-500">
            From the last two weeks. Ava has written a comment for each: change it or send it as it is.
          </p>
        </div>
        <button type="button" onClick={onClose} aria-label="Close their posts" className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900">
          <X className="h-4 w-4" aria-hidden />
        </button>
      </div>
      {impersonatingCoachId ? (
        <p className="border-t border-slate-100 bg-slate-50 px-5 py-2.5 text-caption text-slate-600">
          You&apos;re viewing as this coach, so Like and Send are off. They go out from the coach&apos;s own LinkedIn.
        </p>
      ) : null}
      <ul className="divide-y divide-slate-200 border-t border-slate-200">
        {posts.slice(0, shown).map((item) => (
          <PostRow
            key={item.id}
            post={item}
            vip={vips.has(item.itemId)}
            locked={Boolean(impersonatingCoachId)}
            onHide={() => {
              setPosts((all) => all.filter((p) => p.id !== item.id));
              void act("vip-done", item.id).catch(() => null);
            }}
          />
        ))}
      </ul>
      <div className="px-5 py-4" aria-live="polite">
        {loading ? (
          <p className="text-ui text-slate-600">
            Reading LinkedIn, {Math.min(looked + BATCH, queue.length)} of {queue.length} people so far...
          </p>
        ) : (
          <>
            {error ? <p className="mb-3 text-ui text-rose-700">{error}</p> : null}
            {!posts.length && !error ? (
              <p className="text-ui text-slate-600">{looked ? `No new posts from the ${looked} ${looked === 1 ? "person" : "people"} we looked at.` : "Nothing to show yet."}</p>
            ) : null}
            {limited ? (
              <p className="mt-1 text-ui text-slate-600">That&apos;s enough reading for today, to keep the LinkedIn account safe. Come back tomorrow for more.</p>
            ) : null}
            <div className="mt-3 flex flex-wrap gap-2 empty:hidden">
              {posts.length > shown ? (
                <button type="button" onClick={() => setShown((s) => s + SHOWN)} className={buttonClass("second", "small")}>
                  Show more posts
                </button>
              ) : null}
              {left > 0 && !limited && posts.length <= shown ? (
                <button type="button" onClick={() => void look(looked)} className={buttonClass("second", "small")}>
                  {error ? "Try again" : `Look at more people (${left} left)`}
                </button>
              ) : null}
            </div>
          </>
        )}
      </div>
    </section>
  );
}

function PostRow({ post: item, vip, locked, onHide }: { post: OwnerPost; vip: boolean; locked: boolean; onHide: () => void }) {
  const [text, setText] = useState(item.suggestion ?? "");
  const [writing, setWriting] = useState(!item.suggestion);
  const [liked, setLiked] = useState(Boolean(item.likedAt));
  const [busy, setBusy] = useState<"like" | "send" | null>(null);
  const [sent, setSent] = useState(false);
  const [more, setMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const asked = useRef(false);
  const long = item.text.length > 420 || item.text.split("\n").filter((line) => line.trim()).length > 6;

  useEffect(() => {
    if (item.suggestion || asked.current) return;
    asked.current = true;
    act("vip-suggest", item.id)
      // Never over anything already typed.
      .then((res) => setText((typed) => typed || res.text || ""))
      .catch(() => setError("Ava couldn't write one for this post. Write your own below."))
      .finally(() => setWriting(false));
  }, [item.id, item.suggestion]);

  const run = async (kind: "like" | "send") => {
    setBusy(kind);
    setError(null);
    try {
      await act(kind === "like" ? "vip-like" : "vip-comment", item.id, kind === "send" ? text : undefined);
      if (kind === "like") setLiked(true);
      else setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "LinkedIn didn't take it. Try again.");
    }
    setBusy(null);
  };

  return (
    <li className="grid gap-x-8 gap-y-4 px-5 py-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
      <article className="flex min-w-0 gap-3">
        {item.avatar ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={item.avatar} alt="" className="h-10 w-10 shrink-0 rounded-full object-cover" />
        ) : (
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-sky-100 text-ui font-medium text-sky-800" aria-hidden>
            {prospectInitials(item.name)}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 text-ui font-semibold text-slate-900">
            {item.personUrl ? (
              <a href={item.personUrl} target="_blank" rel="noreferrer" className="truncate hover:underline">
                {item.name}
              </a>
            ) : (
              <span className="truncate">{item.name}</span>
            )}
            {vip ? <Star className="h-3.5 w-3.5 shrink-0 fill-amber-400 text-amber-500" aria-label="VIP" /> : null}
          </p>
          <p className="truncate text-caption text-slate-500">{[ago(item.postedAt), item.headline].filter(Boolean).join(", ")}</p>
          <p className={`mt-2.5 max-w-[68ch] whitespace-pre-line break-words text-ui text-slate-800 ${more ? "" : "line-clamp-6"}`}>{item.text}</p>
          <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-2">
            <button
              type="button"
              onClick={() => void run("like")}
              disabled={liked || locked || busy !== null}
              aria-pressed={liked}
              className={`inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-caption font-medium disabled:cursor-not-allowed ${
                liked ? "border-sky-600 bg-sky-600 text-white" : "border-slate-300 bg-white text-slate-700 hover:border-slate-400 disabled:opacity-50"
              }`}
            >
              <ThumbsUp className="h-3.5 w-3.5" aria-hidden />
              {liked ? "Liked" : busy === "like" ? "Liking..." : "Like"}
            </button>
            {long ? (
              <button type="button" onClick={() => setMore((m) => !m)} className="text-caption font-medium text-[#0c5290] hover:underline">
                {more ? "Show less" : "Read it all"}
              </button>
            ) : null}
            {item.postUrl ? (
              <a href={item.postUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-caption font-medium text-[#0c5290] hover:underline">
                Open on LinkedIn
                <ExternalLink className="h-3 w-3" aria-hidden />
              </a>
            ) : null}
          </div>
        </div>
      </article>

      {sent ? (
        <div className="flex items-center gap-2 self-start rounded-lg bg-sky-50 px-4 py-3 text-ui text-sky-950">
          <Check className="h-4 w-4 shrink-0 text-sky-700" aria-hidden />
          Your comment is on LinkedIn.
        </div>
      ) : (
        <div className="min-w-0 self-start rounded-lg bg-slate-50 p-3.5">
          <label htmlFor={`owner-comment-${item.id}`} className="flex items-center gap-2 text-caption font-medium text-slate-700">
            <AvaHalo size={18} />
            {writing ? "Ava is writing a comment..." : "Ava's comment"}
          </label>
          <textarea
            id={`owner-comment-${item.id}`}
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={4}
            placeholder={writing ? "" : "Pick up one point from their post and add something of your own."}
            className={`mt-2 block w-full resize-y rounded-md border border-slate-200 bg-white px-3 py-2 text-ui text-slate-900 [field-sizing:content] placeholder:text-slate-500 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-100 ${
              writing && !text ? "animate-pulse motion-reduce:animate-none" : ""
            }`}
          />
          {error ? <p className="mt-2 text-caption text-rose-700">{error}</p> : null}
          <div className="mt-2.5 flex items-center justify-end gap-2">
            <button type="button" onClick={onHide} className={buttonClass("quiet", "small")}>
              Skip
            </button>
            <button type="button" onClick={() => void run("send")} disabled={locked || !text.trim() || busy !== null} className={buttonClass("main", "small")}>
              <Send className="h-3.5 w-3.5" aria-hidden />
              {busy === "send" ? "Sending..." : "Send comment"}
            </button>
          </div>
        </div>
      )}
    </li>
  );
}
