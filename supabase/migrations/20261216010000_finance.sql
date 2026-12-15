-- Finance: expenses, budgets and stored exchange rates.
--
-- Rates are kept per user (a copy of what the rate service returned, or what the user typed),
-- so every table stays user-owned with Row Level Security and a manual rate cannot leak.

create table app.expense (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (length(title) between 1 and 200),
  category text not null default 'other'
    check (category in ('application_fee', 'test', 'documents', 'deposit', 'tuition', 'visa_fee',
                        'blocked_account', 'insurance', 'housing', 'flight', 'living', 'books', 'other')),
  stage text not null default 'application'
    check (stage in ('application', 'admission', 'visa', 'relocation', 'study')),
  -- Null means the cost is not known yet. It is flagged, never counted as zero.
  amount numeric(14, 2) check (amount >= 0),
  currency text not null default 'USD' check (currency in ('INR', 'USD', 'EUR')),
  expense_date date not null default current_date,
  status text not null default 'estimated' check (status in ('estimated', 'planned', 'due', 'paid')),
  notes text,
  recurrence text not null default 'none' check (recurrence in ('none', 'monthly', 'quarterly', 'yearly')),
  recurrence_until date,
  country text check (country in ('us', 'de')),
  university_id uuid,
  application_id uuid,
  -- Rates fixed when the expense was paid: {"INR": {"rate": "84.62", "date": "2026-12-12", "source": "frankfurter"}}.
  locked_rates jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (university_id, user_id) references app.university (id, user_id)
    on delete set null (university_id),
  foreign key (application_id, user_id) references app.application (id, user_id)
    on delete set null (application_id)
);
create index expense_date_idx on app.expense (user_id, expense_date);

create table app.budget (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  scope text not null check (scope in ('overall', 'stage', 'country', 'university')),
  -- The stage, country code or university id; empty for the overall budget.
  scope_key text not null default '',
  amount numeric(14, 2) not null check (amount >= 0),
  currency text not null default 'INR' check (currency in ('INR', 'USD', 'EUR')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, scope, scope_key)
);

create table app.exchange_rate (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  rate_date date not null,
  base text not null check (base in ('INR', 'USD', 'EUR')),
  quote text not null check (quote in ('INR', 'USD', 'EUR')),
  rate numeric(18, 8) not null check (rate > 0),
  source text not null check (source in ('frankfurter', 'manual')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (base <> quote),
  unique (user_id, rate_date, base, quote)
);

do $$
declare
  name text;
begin
  foreach name in array array['expense', 'budget', 'exchange_rate'] loop
    execute format(
      'create trigger touch before update on app.%I for each row execute function app.touch_updated_at()',
      name);
    execute format('alter table app.%I enable row level security', name);
    execute format(
      'create policy own_rows on app.%I for all to authenticated '
      'using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))',
      name);
    execute format('grant select, insert, update, delete on app.%I to authenticated', name);
  end loop;
end $$;
