import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isUnipileReactionEvent, parseUnipileMessageFlags } from "@/lib/messaging/messageReactions";
import { counterpartFromAttendees, parseUnipileAttendee } from "@/lib/unipile/chatCounterpart";
import { extractUnipileProfileFields } from "@/lib/unipile/profileVars";
import { mapUnipileSearchItem } from "@/lib/unipile/salesNavLeads";
import {
  adaptAccount,
  adaptChat,
  adaptComment,
  adaptEmail,
  adaptList,
  adaptMessage,
  adaptPost,
  adaptProfile,
  adaptRelation,
  adaptSearchPerson,
  adaptSentInvitation,
  wrapLinkedInPostId,
} from "@/lib/unipile/v2/adapt";

const NOW = Date.UTC(2026, 11, 23);
const jane = {
  id: "ACoAjane",
  display_name: "Jane Smith",
  public_identifier: "jane-smith",
  profile_url: "https://www.linkedin.com/in/jane-smith",
  public_picture_url: "https://pics/jane.jpg",
  description: "MD at Smith Ltd",
};

describe("v2 answers read by the app's own v1 parsers", () => {
  it("a renamed group chat is not a reaction", () => {
    const flags = parseUnipileMessageFlags(
      adaptMessage({ id: "m1", text: "", is_event: true, event_type: 1 }, "acc_1")
    );
    assert.equal(isUnipileReactionEvent(flags), false);
  });

  it("a v2 reaction is a reaction, tied to its message", () => {
    const flags = parseUnipileMessageFlags(
      adaptMessage({ id: "m2", is_event: true, event_type: 8, event_metadata: { message_id: "m1" } }, "acc_1")
    );
    assert.equal(isUnipileReactionEvent(flags), true);
    assert.equal(flags.parentId, "acc_1:m1");
  });

  it("a hidden message stays hidden and a plain one keeps its text", () => {
    assert.equal(parseUnipileMessageFlags(adaptMessage({ id: "m", is_hidden: true }, "acc_1")).hidden, true);
    assert.equal(parseUnipileMessageFlags(adaptMessage({ id: "m", text: "Hi" }, "acc_1")).text, "Hi");
  });

  it("a one-to-one chat names the other person", () => {
    const chat = adaptChat({ id: "c1", type: "1to1", user_id: "ACoAjane", user: jane, provider: "linkedin" }, "acc_1");
    assert.equal(chat.type, 0);
    assert.equal(chat.attendee_provider_id, "ACoAjane");
    const who = counterpartFromAttendees(
      (chat.attendees as unknown[]).map(parseUnipileAttendee).filter((a) => a != null)
    );
    assert.equal(who.name, "Jane Smith");
    assert.equal(who.providerId, "ACoAjane");
    assert.match(who.profileUrl ?? "", /jane-smith/);
  });

  it("an Instagram chat keeps the messaging id v1 gave the person", () => {
    const user = { id: "25468402", display_name: "Adam", specifics: { messaging_identifier: "107039577360232" } };
    const chat = adaptChat({ id: "107039577360232", type: "1to1", user_id: user.id, user, provider: "instagram" }, "acc_1");
    assert.equal(chat.attendee_provider_id, "107039577360232");
    assert.equal(parseUnipileAttendee((chat.attendees as unknown[])[0])?.provider_id, "107039577360232");
    assert.equal(adaptProfile(user, NOW).provider_messaging_id, "107039577360232");
  });

  it("a LinkedIn post keeps the ids v1 gave it, and goes back out as v2's", () => {
    const wrapped = "WyJhY3Rpdml0eTo3NTE4MjIwMzk1OTQ3NDA1MzE0Il0=";
    const post = adaptPost({ id: wrapped });
    assert.equal(post.id, "7518220395947405314");
    assert.equal(post.social_id, "urn:li:activity:7518220395947405314");
    assert.equal(wrapLinkedInPostId(String(post.id)), wrapped);
    assert.equal(wrapLinkedInPostId(String(post.social_id)), wrapped);
    assert.equal(adaptPost({ id: "3012_77" }).id, "3012_77");
  });

  it("a group chat is never one-to-one", () => {
    const chat = adaptChat({ id: "g", type: "group", user_id: "x" }, "acc_1");
    assert.equal(chat.type, 1);
    assert.equal(chat.attendee_provider_id, undefined);
  });

  it("the folder decides whether an email was sent or received", () => {
    const roleOf = (id: string) => ({ f1: "SENT", f2: "INBOX" })[id];
    const email = adaptEmail(
      { id: "e1", folders: ["f1"], from: [{ email: "a@b.c" }], to: [{ email: "d@e.f", display_name: "Dee" }] },
      roleOf
    );
    assert.equal(email.role, "sent");
    assert.equal(email.provider_id, "e1");
    assert.deepEqual(email.from_attendee, { identifier: "a@b.c", display_name: undefined });
    assert.equal(adaptEmail({ id: "e2", folders: ["f2"] }, roleOf).role, "inbox");
  });

  it("profile fields fill the campaign's merge fields", () => {
    const fields = extractUnipileProfileFields(
      adaptProfile(
        { ...jane, location: "Leeds, England", specifics: { network_distance: "FIRST_DEGREE", experience: [
          { job_title: "Managing Director", company: { id: "9", name: "Smith Ltd" }, started_on: "01/01/2020" },
        ] } },
        NOW
      )
    );
    assert.equal(fields.first_name, "Jane");
    assert.equal(fields.last_name, "Smith");
    assert.equal(fields.company, "Smith Ltd");
    assert.equal(fields.city, "Leeds");
  });

  it("a Sales Navigator row imports with job, company and time there", () => {
    const lead = mapUnipileSearchItem(
      adaptSearchPerson(
        { ...jane, is_premium: true, is_open_profile: true, work_experience: [
          { job_title: "MD", company: { id: "9", name: "Smith Ltd" }, started_on: "12/01/2024" },
          { job_title: "Sales Director", company: { id: "9", name: "Smith Ltd" }, started_on: "12/01/2020", ended_on: "11/30/2024" },
          { job_title: "Rep", company: { id: "5", name: "Old Co" }, started_on: "01/01/2010", ended_on: "01/01/2020" },
        ] },
        NOW
      )
    );
    assert.equal(lead?.fullName, "Jane Smith");
    assert.equal(lead?.jobTitle, "MD");
    assert.equal(lead?.company, "Smith Ltd");
    assert.equal(lead?.monthsInRole, 24);
    assert.equal(lead?.monthsAtCompany, 72);
    assert.equal(lead?.openProfile, true);
    assert.equal(lead?.premium, true);
  });

  it("invites, relations, comments and lists keep their v1 names", () => {
    const invite = adaptSentInvitation({ id: "r1", created_at: "2026-12-01T00:00:00Z", user: jane });
    assert.equal(invite.invited_user_id, "ACoAjane");
    assert.equal(invite.invited_user_public_id, "jane-smith");
    const relation = adaptRelation({ id: "x", created_at: "2026-12-01T00:00:00Z", user: jane });
    assert.equal(relation.created_at, Date.UTC(2026, 11, 1));
    assert.equal(relation.member_id, "ACoAjane");
    assert.equal(adaptComment({ id: "c", author: jane }).author, "Jane Smith");
    assert.deepEqual(adaptList({ data: [{ id: 1 }], next_cursor: "n" }, (i) => i.id), {
      items: [1],
      cursor: "n",
    });
  });

  it("only LinkedIn itself signing out stops an account", () => {
    const status = (raw: object) =>
      (adaptAccount({ id: "acc_1", provider: "linkedin", ...raw }).sources as { status: string }[])[0].status;
    assert.equal(status({ status: "running" }), "OK");
    assert.equal(status({ status: "disconnected" }), "CREDENTIALS");
    const partial = (products: object) =>
      status({ status: "partial", metadata: { products_connection_status: products } });
    assert.equal(partial({ classic: "running", sales_navigator: "disconnected" }), "OK");
    assert.equal(partial({ classic: "disconnected", sales_navigator: "running" }), "CREDENTIALS");
    assert.equal(adaptAccount({ id: "acc_2", provider: "facebook" }).type, "MESSENGER");
  });
});
