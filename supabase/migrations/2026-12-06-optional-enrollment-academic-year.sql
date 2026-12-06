-- =====================================================================
--  1. Enrollment becomes optional (re-admitted / new students).
--  2. Results remember their section and academic year.
--  3. Duplicate protection is per academic year, so next year's exams for
--     the same student are no longer rejected as duplicates.
--
--  Safe to run more than once. Run in the Supabase SQL Editor.
-- =====================================================================

alter table public.results alter column enrollment drop not null;
alter table public.results add column if not exists section text;
alter table public.results add column if not exists academic_year int;

-- Backfill the year from the certificate ID (UTT-2025-...), falling back to
-- the Indian academic year of the creation date (July starts a new year).
update public.results
set academic_year = coalesce(
  (substring(certificate_id from '^UTT-(\d{4})-'))::int,
  extract(year from (created_at at time zone 'Asia/Kolkata') - interval '6 months')::int
)
where academic_year is null;

alter table public.results alter column academic_year set not null;

-- Replace the old, year-less uniqueness rules.
drop index if exists public.results_unique_run;
drop index if exists public.results_unique_run_no_enrollment;

-- Students WITH an enrollment: one certificate per enrollment + class + exam + year.
create unique index if not exists results_unique_enrollment_year
  on public.results (enrollment, class, exam_type, academic_year)
  where enrollment is not null;

-- Students WITHOUT one: one per name + class + section + exam + year.
create unique index if not exists results_unique_name_year
  on public.results (
    lower(regexp_replace(name, '\s+', ' ', 'g')),
    lower(regexp_replace(class, '\s+', '', 'g')),
    lower(coalesce(section, '')),
    exam_type,
    academic_year
  )
  where enrollment is null;
