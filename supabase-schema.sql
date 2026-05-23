-- Wall of Memories Supabase setup
-- Run this in Supabase Dashboard > SQL Editor.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  display_name text not null,
  app_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.walls (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  backdrop jsonb not null default '{}'::jsonb,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.memories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  wall_id uuid not null references public.walls(id) on delete cascade,
  media_path text not null,
  media_type text not null,
  caption text,
  memory_date timestamptz not null default now(),
  note text,
  frame_style text not null default 'polaroid',
  frame_color text not null default '#fffaf2',
  x numeric not null default 12,
  y numeric not null default 10,
  tilt numeric not null default 0,
  locked boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
alter table public.walls enable row level security;
alter table public.memories enable row level security;

create policy "Profiles are private"
on public.profiles for all
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

create policy "Walls are private"
on public.walls for all
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

create policy "Memories are private"
on public.memories for all
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

insert into storage.buckets (id, name, public)
values ('memory-media', 'memory-media', true)
on conflict (id) do nothing;

create policy "Users upload their own memory media"
on storage.objects for insert
with check (
  bucket_id = 'memory-media'
  and auth.uid()::text = (storage.foldername(name))[1]
);

create policy "Users update their own memory media"
on storage.objects for update
using (
  bucket_id = 'memory-media'
  and auth.uid()::text = (storage.foldername(name))[1]
);

create policy "Users delete their own memory media"
on storage.objects for delete
using (
  bucket_id = 'memory-media'
  and auth.uid()::text = (storage.foldername(name))[1]
);

create policy "Memory media can be viewed with URL"
on storage.objects for select
using (bucket_id = 'memory-media');
