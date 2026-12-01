-- À coller dans Supabase > SQL Editor > New query, puis « Run ».
-- Une ligne = une liste partagée, identifiée par son code (ex. POMME-4821).
create table if not exists public.listes (
  code text primary key,
  articles jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

-- Sécurité : aucune règle publique. Seule la fonction Vercel (clé service_role, côté serveur) lit et écrit.
alter table public.listes enable row level security;
