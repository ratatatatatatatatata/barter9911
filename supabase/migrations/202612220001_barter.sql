begin;
create schema b9911;
revoke all on schema b9911 from public, anon, authenticated;
create table b9911.people(
 id uuid primary key, name text not null, email text, phone text, "facebookUrl" text,
 role text not null default 'user' check(role in ('admin','user')),
 flag text, "createdAt" float8 not null
);
create table b9911.posts(
 id uuid primary key, owner uuid not null references b9911.people,
 item jsonb not null, auction jsonb, status text not null check(status in ('pending','active','rejected','sold','exchanged','removed')),
 reason text, note text, created float8 not null, updated float8 not null
);
create index on b9911.posts(status,created desc);
create index on b9911.posts(owner,created desc);
create table b9911.events(id bigint generated always as identity primary key, post uuid references b9911.posts, actor uuid, action text, reason text, at timestamptz default now());
create table b9911.bids(id uuid primary key default gen_random_uuid(),"auctionId" uuid references b9911.posts, "userId" uuid references b9911.people,"userName" text,amount float8,"createdAt" float8);
create index on b9911.bids("auctionId","createdAt" desc);
create table b9911.offers(id uuid primary key default gen_random_uuid(),"listingId" uuid references b9911.posts,"listingTitle" text,"fromUserId" uuid references b9911.people,"fromUserName" text,"fromUserPhone" text,"toUserId" uuid references b9911.people,message text,"offeredItem" text,status text default 'pending',"createdAt" float8);
create table b9911.categories(id uuid primary key default gen_random_uuid(), name text unique,icon text,"createdAt" float8);
revoke all on all tables in schema b9911 from public,anon,authenticated;
alter table b9911.people enable row level security;
alter table b9911.posts enable row level security;
alter table b9911.events enable row level security;
alter table b9911.bids enable row level security;
alter table b9911.offers enable row level security;
alter table b9911.categories enable row level security;
commit;
