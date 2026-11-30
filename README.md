# Villamer's Pizzeria POS

React + Vite + Tailwind + Supabase. Installable as a PWA on tablets.
Needs Node 22.12 or newer.

## Run it

1. `npm install`
2. Copy `.env.example` to `.env` and fill in the two values from
   Supabase dashboard > Project Settings > API Keys (project URL and publishable key).
3. `npm run dev`, then open the address it prints.
4. Sign in with the owner account you created in Supabase.

## Database

`supabase/migrations/` holds the schema and backend, in order. `supabase/seed.sql` is the menu.
For a brand-new Supabase project, paste `supabase/setup_all.sql` into the SQL Editor once
(edit the owner email first, see "EDIT THIS LINE").

## Handoff to the owner

- Same project transferred to the owner's organization: keep `.env` as is, then swap the owner
  email in `owner_emails` (cleanup steps are at the bottom of the backend migration).
- New project on the owner's account: run `setup_all.sql` there and change the two values in `.env`.

## Status

Done: login, owner-only access check, menu loading, PWA setup.
Next: order entry, kitchen screen, receipt printing.
