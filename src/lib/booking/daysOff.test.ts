import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DEFAULT_DAYS_OFF,
  dayOffLabel,
  isDayOff,
  parseDaysOff,
} from "@/lib/booking/daysOff";
import { computeBookingSlots, DEFAULT_BOOKING_SETTINGS } from "@/lib/booking/computeBookingSlots";
import { nextCampaignSendAt } from "@/lib/unipile/campaignSendWindow";

describe("days off", () => {
  it("defaults to Christmas and New Year when unset", () => {
    assert.deepEqual(parseDaysOff(undefined), DEFAULT_DAYS_OFF);
    assert.deepEqual(parseDaysOff([]), []);
  });

  it("keeps yearly and one-off dates, drops junk, sorts by month", () => {
    assert.deepEqual(
      parseDaysOff(["12-25", "2027-03-03", "bad", "13-01", "01-01", "12-25"]),
      ["01-01", "2027-03-03", "12-25"]
    );
  });

  it("matches yearly and one-off dates", () => {
    assert.equal(isDayOff("2027-12-25", ["12-25"]), true);
    assert.equal(isDayOff("2027-03-03", ["2027-03-03"]), true);
    assert.equal(isDayOff("2028-03-03", ["2027-03-03"]), false);
    assert.equal(dayOffLabel("12-24"), "24 Dec");
    assert.equal(dayOffLabel("2027-03-03"), "3 Mar 2027");
  });

  it("sending waits until after the days off", () => {
    // Thu 24 Dec 2026, 10:00 London. Mon–Fri rules; 24, 25 off → Mon 28 Dec 07:00.
    const at = nextCampaignSendAt({
      now: new Date("2026-12-24T10:00:00Z"),
      timezone: "Europe/London",
      rules: undefined,
      daysOff: DEFAULT_DAYS_OFF,
    });
    assert.equal(at.toISOString(), "2026-12-28T07:00:00.000Z");
    // Without days off it sends now.
    const now = nextCampaignSendAt({
      now: new Date("2026-12-24T10:00:00Z"),
      timezone: "Europe/London",
      rules: undefined,
    });
    assert.equal(now.toISOString(), "2026-12-24T10:00:00.000Z");
  });

  it("no booking slots on days off", () => {
    const slots = computeBookingSlots({
      settings: { ...DEFAULT_BOOKING_SETTINGS, min_notice_hours: 0, booking_window_days: 3 },
      rules: [1, 2, 3, 4, 5].map((weekday) => ({ weekday, start_time: "09:00", end_time: "10:00" })),
      existing: [],
      now: new Date("2026-12-23T06:00:00Z"),
      daysOff: DEFAULT_DAYS_OFF,
    });
    const days = [...new Set(slots.map((s) => s.startsAt.slice(0, 10)))];
    assert.deepEqual(days, ["2026-12-23", "2026-12-28", "2026-12-29"]);
  });
});
