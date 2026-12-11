-- Each project's department (11 Dec): Acquisition, Product, Client Success or
-- Personal. Personal is Zander's own: the admin API hides those projects and
-- their jobs from every other admin. Null means "guess from the name", as before.
-- Additive only.

alter table public.roadmap_projects
  add column if not exists department text;

alter table public.roadmap_projects drop constraint if exists roadmap_projects_department_check;
alter table public.roadmap_projects
  add constraint roadmap_projects_department_check
  check (department is null or department in ('Acquisition', 'Product', 'Client Success', 'Personal'));

-- Today's guesses, written down so they can be changed one project at a time.
update public.roadmap_projects set department = 'Acquisition'
  where department is null and name = 'BCA website and funnel';
update public.roadmap_projects set department = 'Client Success'
  where department is null and name in ('Paul Swift website', 'John McCarthy website');
update public.roadmap_projects set department = 'Product'
  where department is null;
