-- Front Door Outreach: every person or business the bank can reach, how we
-- reached them, who vouched for them, and what relief went out.
-- All access is server-side with the secret key. RLS is on with no policies,
-- so the publishable key can read nothing.

create table people (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('individual', 'business')),
  full_name text not null,
  business_name text,
  phone text,
  parish text not null,
  community text,
  lat double precision,
  lng double precision,
  -- registry: public record. referral: named by a neighbour on a call.
  -- frontdoor: walked in through the web Financing finder.
  source text not null check (source in ('registry', 'referral', 'frontdoor')),
  did text unique,
  wallet_address text,
  -- frontdoor.profile.v1 answers: sector, damage[], team, sales, need, bank, trn, id
  profile jsonb not null default '{}',
  synthetic boolean not null default false,
  created_at timestamptz not null default now()
);

create table kyc_checks (
  person_id uuid not null references people on delete cascade,
  kind text not null check (kind in ('phone', 'liveness', 'national_id', 'passport',
    'drivers_licence', 'utility_bill', 'bank_statement')),
  provider_ref text,
  created_at timestamptz not null default now(),
  primary key (person_id, kind)
);

create table outreach_attempts (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references people on delete cascade,
  channel text not null check (channel in ('call', 'whatsapp', 'web')),
  status text not null check (status in ('in_progress', 'completed', 'no_answer', 'sent', 'failed')),
  conversation_id text unique,
  summary text,
  transcript jsonb,
  created_at timestamptz not null default now()
);
create index on outreach_attempts (person_id, created_at desc);

-- A vouch: one person tells us another needs help.
create table referrals (
  id uuid primary key default gen_random_uuid(),
  from_person uuid not null references people on delete cascade,
  to_person uuid not null references people on delete cascade,
  described_need text,
  attempt_id uuid references outreach_attempts on delete set null,
  created_at timestamptz not null default now(),
  unique (from_person, to_person),
  check (from_person <> to_person)
);
create index on referrals (to_person);

create table payouts (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references people on delete cascade,
  amount_jmd integer not null check (amount_jmd > 0),
  rail text not null check (rail in ('stablecoin', 'bank')),
  status text not null default 'simulated' check (status in ('simulated', 'sent', 'failed')),
  created_at timestamptz not null default now()
);

alter table people enable row level security;
alter table kyc_checks enable row level security;
alter table outreach_attempts enable row level security;
alter table referrals enable row level security;
alter table payouts enable row level security;

grant all on people, kyc_checks, outreach_attempts, referrals, payouts to service_role;
