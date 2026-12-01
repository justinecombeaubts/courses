-- À coller dans Supabase > SQL Editor > New query, puis « Run ».
-- Une ligne = une liste partagée, identifiée par son code (ex. POMME-4821).
create table if not exists public.listes (
  code text primary key,
  articles jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

-- Sécurité : aucune règle publique. Seule la fonction Vercel (clé service_role, côté serveur) lit et écrit.
alter table public.listes enable row level security;

-- Les nouveaux projets Supabase n'ouvrent plus automatiquement les tables à l'API :
-- on donne explicitement l'accès au rôle serveur (celui de la clé secrète).
grant select, insert, update, delete on table public.listes to service_role;
