-- Area scores (16 Dec): each area gets a 0–10 score and a weight (its share
-- of the wheel, in %), like Stryv's Life Score. Null weight = equal shares.
-- Additive only.

alter table public.roadmap_areas
  add column if not exists score smallint check (score between 0 and 10),
  add column if not exists weight numeric(4, 1) check (weight > 0 and weight <= 100),
  add column if not exists score_updated_at timestamptz;
