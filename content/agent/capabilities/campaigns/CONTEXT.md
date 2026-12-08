---
id: campaigns
title: Campaigns
summary: See, create and set up campaigns, change volume and priority, turn them on or off.
tools: [list_campaigns, get_campaign, list_campaign_templates, create_campaign, update_campaign_settings, set_campaign_status, get_sending_limits]
references: [agent/references/campaign-types.md]
modes: [admin, coach]
---

# Campaigns

## What this is
Campaigns are sequences of steps that run on the people added to them. Steps can be LinkedIn, email, WhatsApp, Instagram or Messenger, and one campaign can mix them. You can create LinkedIn, email and WhatsApp campaigns; Instagram and Messenger steps are added on the campaign page. Every coach runs four: **Connect**, **VIP**, **Referral** and **Interested**, plus a light monthly re-contact. See `campaign-types.md`.

## Inputs
- Reads: their campaigns (`list_campaigns`, `get_campaign`), the published templates (`list_campaign_templates`) and the account's sending limits (`get_sending_limits`).
- References: `campaign-types.md`.
- From the coach: which campaign, or which kind when creating one.

## The process
- Overview: `list_campaigns`. Show name, kind or channel, on or off, people and progress. Group: running first, then paused and drafts.
- Detail: `get_campaign` for the steps, settings and where people are.
- **Create**: ask which kind if it is not clear ("a connector campaign" means Connection). Call `list_campaign_templates` and use the published template for that kind when there is one, otherwise create a blank draft. Name it after the audience ("Connection · UK electricians"). New campaigns are drafts. Nothing sends.
- **Volume**: "turn it up", "go bigger", "slow it down". Connection requests are set on the LinkedIn account, shared by all their campaigns: 100 a week under SSI 70, 200 from 70, with a warm-up in the first weeks. A campaign has no invite limit of its own. On the campaign you can change **priority** (low, medium, high: its share of those invites) and the **daily message limit**. Call `get_sending_limits` for their real numbers. The account's weekly number is changed on the Campaigns page under account sending.
- **On or off**: `set_campaign_status`. Turning on needs steps, people, and a connected LinkedIn account on the coach (it is attached to the campaign automatically). Before turning on, read the steps with `get_campaign`: point out anything broken (a cut-off note, messages written for a different audience), then call `set_campaign_status` if they still want it on. The tool says what is missing if it cannot.

## Confirmation
Turning a campaign on, and changing volume on a running campaign, ask for confirmation. Pausing does not.

## What NOT to do
- Do not turn a campaign on as part of a bigger job. Set everything up, then ask them.
- Do not delete campaigns. Pausing is enough; deleting is on the Campaigns page.
