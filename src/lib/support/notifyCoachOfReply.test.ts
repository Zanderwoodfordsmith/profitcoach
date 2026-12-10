import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildSupportReplyEmailHtml,
  supportReplyEmailSubject,
} from "./notifyCoachOfReply";

describe("supportReplyEmailSubject", () => {
  it("includes the ticket number so a reply can be matched", () => {
    assert.equal(
      supportReplyEmailSubject("Incompetence, confusion & ineptitude", 510),
      "RE: Incompetence, confusion & ineptitude (SUP-0510)"
    );
  });

  it("does not stack Re: or a second ticket tag", () => {
    assert.equal(
      supportReplyEmailSubject("RE: Calendar (SUP-0445)", 445),
      "RE: Calendar (SUP-0445)"
    );
  });
});

describe("buildSupportReplyEmailHtml", () => {
  it("uses the staff reply as the email body with a name signature", () => {
    const html = buildSupportReplyEmailHtml({
      replyBody:
        "Hi Andy, Sorry for the delay in replying. We are still using the same link https://businesscoachacademy.com/calls",
      signatureName: "Zander",
      supportUrl: "https://app.profitcoach.com/coach/support",
    });

    assert.match(html, /Hi Andy, Sorry for the delay in replying/);
    assert.match(html, />Zander</);
    assert.match(
      html,
      /You can reply to this email or <a href="https:\/\/app\.profitcoach\.com\/coach\/support"/
    );
    assert.match(html, /open Support in the app/);
    assert.doesNotMatch(html, /Book a support call/);
    assert.doesNotMatch(html, /replied to your request/);
    assert.doesNotMatch(html, /Business Coach Academy Support/);
    assert.doesNotMatch(html, /<blockquote/);
  });

  it("escapes HTML in the reply and falls back when there is no signature", () => {
    const html = buildSupportReplyEmailHtml({
      replyBody: 'See <script>alert("x")</script>',
      signatureName: null,
      supportUrl: "https://example.com/coach/support",
    });

    assert.match(html, /See &lt;script&gt;alert\(&quot;x&quot;\)&lt;\/script&gt;/);
    assert.match(html, />Business Coach Academy Support</);
    assert.doesNotMatch(html, /<script>/);
  });

  it("renders bold and markdown links instead of the raw markers", () => {
    const html = buildSupportReplyEmailHtml({
      replyBody:
        "Hi Alastair,\n\n**Email access** is restored.\n\nBook here: [Book a support call](https://theprofitcoach.com/support-call-pam).",
      signatureName: "Zander",
      supportUrl: "https://www.theprofitcoach.com/coach/support",
    });
    assert.match(html, /<strong>Email access<\/strong>/);
    assert.doesNotMatch(html, /\*\*/);
    assert.match(
      html,
      /<a href="https:\/\/theprofitcoach\.com\/support-call-pam"/
    );
    assert.match(html, />Book a support call</);
    assert.doesNotMatch(html, /\[Book a support call\]/);
  });

  it("links a video thumbnail to the video instead of attaching it", () => {
    const html = buildSupportReplyEmailHtml({
      replyBody: "Here's how to do it",
      signatureName: "Zander",
      supportUrl: "https://example.com/coach/support",
      videos: [
        {
          url: "https://x.supabase.co/storage/v1/object/public/community-posts/u/a.mp4",
          kind: "video",
          poster: "https://x.supabase.co/storage/v1/object/public/community-posts/u/p.jpg",
        },
        { url: "https://x.supabase.co/storage/v1/object/public/community-posts/u/b.webm", kind: "video" },
      ],
    });
    assert.match(html, /<a href="[^"]+\/a\.mp4"><img src="[^"]+\/p\.jpg" alt="Play the video"/);
    assert.match(html, /<a href="[^"]+\/b\.webm"[^>]*>Watch the video<\/a>/);
  });
});
