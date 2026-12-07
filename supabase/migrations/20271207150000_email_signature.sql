-- SUP-0754: a coach's From name and email signature (Settings → Profile). Null until they save one.
-- Shape: EmailSignature in src/lib/email/emailSignature.ts.
alter table public.profiles add column if not exists email_signature jsonb;
