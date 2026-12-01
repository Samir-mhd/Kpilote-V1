-- Swap TV6 : un acte déclaré depuis l'Accueil conseiller, avec l'ID saisi par le conseiller.
-- Suivi dans Outils → Suivi Swap TV6 (case « vérifié »).
create table if not exists swap_tv6 (
    id uuid primary key default gen_random_uuid(),
    conseiller_id uuid not null references conseillers (id) on delete cascade,
    id_swap text not null,
    verifie boolean not null default false,
    verifie_le timestamptz,
    created_at timestamptz not null default now()
);

create index if not exists swap_tv6_created_idx on swap_tv6 (created_at desc);
create index if not exists swap_tv6_conseiller_idx on swap_tv6 (conseiller_id, created_at desc);

-- Même accès que les autres tables de l'appli (clé publique).
alter table swap_tv6 disable row level security;
