-- ═══════════════════════════════════════════════════════════════════════════
-- Courts — Supabase setup  (safe to run multiple times)
--
-- Run this in your Supabase project:
--   Supabase dashboard → SQL Editor → New query → paste all of this → Run.
--
-- Creates `bookings`, `orders`, and `reviews` tables + Row-Level Security so:
--   • A logged-in user sees/edits only THEIR OWN bookings & orders.
--   • The ADMIN (identified by email) sees and manages ALL of them.
--
-- 👉 If you change NEXT_PUBLIC_ADMIN_EMAIL, update the email in is_admin() below.
-- ═══════════════════════════════════════════════════════════════════════════

-- ── Helper: is the current user the admin? ──────────────────────────────────
create or replace function public.is_admin()
returns boolean
language sql
stable
as $$
  select coalesce(
    (auth.jwt() ->> 'email') = 'applicationdevelopmentincloud@gmail.com', -- 👈 admin email
    false
  );
$$;

-- ── Table: bookings ─────────────────────────────────────────────────────────
create table if not exists public.bookings (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references auth.users(id) on delete cascade,
  customer_name  text not null,
  customer_email text not null,
  court_id       text not null,
  court_name     text not null,
  sport          text not null,
  slot_label     text not null,
  booking_date   date not null,
  start_time     timestamptz not null,
  reference      text not null,
  total          integer not null,
  deposit        integer not null,
  balance        integer not null,
  promo_code     text,
  status         text not null default 'CONFIRMED',
  created_at     timestamptz not null default now()
);

-- New columns for the two-option payment + refund model.
-- (Safe to re-run — "if not exists" guards each one.)
alter table public.bookings
  add column if not exists payment_type     text        not null default 'DEPOSIT',
  add column if not exists amount_paid       integer     not null default 0,
  add column if not exists balance_deadline  timestamptz,
  add column if not exists refund_status     text        not null default 'NONE',
  add column if not exists refund_amount     integer     not null default 0;

-- Prevent double-booking: only ONE active booking per court+date+slot.
create unique index if not exists bookings_unique_active_slot
  on public.bookings (court_id, booking_date, slot_label)
  where (status <> 'CANCELLED');

create index if not exists bookings_user_idx on public.bookings (user_id);
create index if not exists bookings_date_idx on public.bookings (booking_date);

alter table public.bookings enable row level security;

drop policy if exists bookings_select on public.bookings;
create policy bookings_select on public.bookings
  for select using (auth.uid() = user_id or public.is_admin());

drop policy if exists bookings_insert on public.bookings;
create policy bookings_insert on public.bookings
  for insert with check (auth.uid() = user_id);

drop policy if exists bookings_update on public.bookings;
create policy bookings_update on public.bookings
  for update using (auth.uid() = user_id or public.is_admin());

drop policy if exists bookings_delete on public.bookings;
create policy bookings_delete on public.bookings
  for delete using (public.is_admin());

-- ── Table: orders (equipment purchases) ─────────────────────────────────────
create table if not exists public.orders (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references auth.users(id) on delete cascade,
  customer_name  text not null,
  customer_email text not null,
  reference      text not null,
  items          jsonb not null default '[]',
  total          integer not null,
  status         text not null default 'PAID',
  refund_status  text not null default 'NONE',
  refund_amount  integer not null default 0,
  created_at     timestamptz not null default now()
);

create index if not exists orders_user_idx on public.orders (user_id);

alter table public.orders enable row level security;

drop policy if exists orders_select on public.orders;
create policy orders_select on public.orders
  for select using (auth.uid() = user_id or public.is_admin());

drop policy if exists orders_insert on public.orders;
create policy orders_insert on public.orders
  for insert with check (auth.uid() = user_id);

drop policy if exists orders_update on public.orders;
create policy orders_update on public.orders
  for update using (auth.uid() = user_id or public.is_admin());

drop policy if exists orders_delete on public.orders;
create policy orders_delete on public.orders
  for delete using (public.is_admin());

-- ── Table: reviews ──────────────────────────────────────────────────────────
create table if not exists public.reviews (
  id         uuid primary key default gen_random_uuid(),
  court_id   text not null,
  user_id    uuid not null references auth.users(id) on delete cascade,
  user_name  text not null,
  rating     integer not null check (rating between 1 and 5),
  comment    text not null,
  created_at timestamptz not null default now()
);

create index if not exists reviews_court_idx on public.reviews (court_id);

alter table public.reviews enable row level security;

drop policy if exists reviews_select on public.reviews;
create policy reviews_select on public.reviews
  for select using (true);

drop policy if exists reviews_insert on public.reviews;
create policy reviews_insert on public.reviews
  for insert with check (auth.uid() = user_id);

-- ═══════════════════════════════════════════════════════════════════════════
-- Done! To FREE STORAGE / wipe demo data later, run any of:
--   truncate table public.bookings;
--   truncate table public.bookings, public.orders, public.reviews;
-- (Or use the admin "Clear all bookings" button in the app.)
-- ═══════════════════════════════════════════════════════════════════════════
