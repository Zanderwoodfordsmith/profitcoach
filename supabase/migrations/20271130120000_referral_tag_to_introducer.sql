-- The Referral smart list becomes Introducers (30 Nov): friends and contacts
-- who could introduce the coach. "Referral" is no longer a default tag, so
-- people already tagged Referral move to Introducer, and the saved
-- ready-made lists get the new name and rule. Client source "Referral"
-- (client roster) is a different thing and is not touched.

update public.coach_lead_list_items
set tags = array_replace(tags, 'Referral', 'Introducer')
where 'Referral' = any(tags);

update public.contacts
set prospect_tags = array_replace(prospect_tags, 'Referral', 'Introducer')
where 'Referral' = any(prospect_tags);

update public.prospect_table_views
set
  name = case when name = 'Referral' then 'Introducers' else name end,
  settings = jsonb_set(
    settings,
    '{smartRules}',
    replace((settings->'smartRules')::text, '"Referral"', '"Introducer"')::jsonb
  )
where surface = 'pool'
  and settings->>'smartTemplate' = 'referral'
  and settings ? 'smartRules'
  and jsonb_typeof(settings->'smartRules') = 'object';
