-- Module Prospection (pige) · Corentin Cron
-- Détecte des pistes de vendeurs (DPE récents ADEME, ventes DVF, saisie manuelle),
-- les note, suit le consentement et les relances. Données ouvertes, aucune dépendance payante.
-- Additif : ne touche à aucune table existante.

-- ---------- réglages de la pige (une seule ligne) ----------
create table if not exists public.cc_pige_config (
  id int primary key default 1 check (id = 1),
  communes jsonb not null default '[]',          -- [{nom, cp, insee, dep}]
  rayon_km int not null default 15,
  seuil_courrier int not null default 50,
  seuil_visite int not null default 70,
  jours_annonce_ancienne int not null default 60,
  poids jsonb not null default '{
    "annonce_ancienne": 25, "baisse": 20, "baisses_multiples": 10,
    "prix_eleve": 15, "mandat_expire": 20, "dpe_recent": 15,
    "bien_rapport": 10, "coeur_secteur": 10
  }',
  updated_at timestamptz not null default now()
);
insert into public.cc_pige_config (id) values (1) on conflict (id) do nothing;

-- ---------- pistes ----------
create table if not exists public.cc_pistes (
  id uuid primary key default gen_random_uuid(),
  source text not null default 'manuel'
    check (source in ('manuel','dpe','dvf','particulier','baisse','mandat_expire')),
  ref_src text,                                  -- clé de déduplication (ex. dpe:<numero>)
  type text not null default 'Maison',
  adresse text, commune text, cp text, insee text,
  prix int, surface numeric, prix_m2 numeric, prix_m2_marche numeric,
  jours_en_ligne int,
  baisses int not null default 0,
  dpe text,
  lien text,
  lat numeric, lng numeric,
  score int not null default 0,
  score_detail jsonb not null default '[]',
  resume text,
  statut text not null default 'nouveau'
    check (statut in ('nouveau','a_contacter','contacte','relance1','relance2','ok_appel','rdv','mandat','archive','ecarte')),
  canal_contact text check (canal_contact in ('courrier','message','visite','autre')),
  premier_contact_le timestamptz,
  consentement_le timestamptz,
  consentement_canal text,
  consentement_preuve text,
  contact_id uuid references public.cc_contacts(id) on delete set null,
  note text,
  data jsonb not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists cc_pistes_ref_idx on public.cc_pistes (ref_src) where ref_src is not null;
create index if not exists cc_pistes_statut_idx on public.cc_pistes (statut);
create index if not exists cc_pistes_score_idx on public.cc_pistes (score desc);

-- ---------- notation automatique ----------
create or replace function public.cc_pige_note() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  cfg public.cc_pige_config;
  w jsonb;
  s int := 0;
  d jsonb := '[]'::jsonb;
  seuil_vieux int;
  secteur_cp text[];
begin
  select * into cfg from public.cc_pige_config where id = 1;
  w := coalesce(cfg.poids, '{}'::jsonb);
  seuil_vieux := coalesce(cfg.jours_annonce_ancienne, 60);
  select array_agg(c->>'cp') into secteur_cp
    from jsonb_array_elements(coalesce(cfg.communes, '[]'::jsonb)) c;

  if coalesce(new.jours_en_ligne, 0) > seuil_vieux then
    s := s + coalesce((w->>'annonce_ancienne')::int, 25);
    d := d || jsonb_build_object('label', 'En ligne depuis ' || new.jours_en_ligne || ' jours', 'pts', coalesce((w->>'annonce_ancienne')::int, 25));
  end if;
  if coalesce(new.baisses, 0) >= 1 then
    s := s + coalesce((w->>'baisse')::int, 20);
    d := d || jsonb_build_object('label', 'Prix baissé', 'pts', coalesce((w->>'baisse')::int, 20));
    if new.baisses >= 2 then
      s := s + coalesce((w->>'baisses_multiples')::int, 10);
      d := d || jsonb_build_object('label', 'Plusieurs baisses', 'pts', coalesce((w->>'baisses_multiples')::int, 10));
    end if;
  end if;
  if new.prix_m2 is not null and new.prix_m2_marche is not null and new.prix_m2_marche > 0
     and new.prix_m2 > new.prix_m2_marche * 1.10 then
    s := s + coalesce((w->>'prix_eleve')::int, 15);
    d := d || jsonb_build_object('label', 'Prix au m² au-dessus du marché', 'pts', coalesce((w->>'prix_eleve')::int, 15));
  end if;
  if new.source = 'mandat_expire' then
    s := s + coalesce((w->>'mandat_expire')::int, 20);
    d := d || jsonb_build_object('label', 'Mandat d''agence expiré', 'pts', coalesce((w->>'mandat_expire')::int, 20));
  end if;
  if new.source = 'dpe' then
    s := s + coalesce((w->>'dpe_recent')::int, 15);
    d := d || jsonb_build_object('label', 'DPE récent sans annonce', 'pts', coalesce((w->>'dpe_recent')::int, 15));
  end if;
  if new.type ilike '%immeuble%' or (new.data->>'rapport') = 'true' then
    s := s + coalesce((w->>'bien_rapport')::int, 10);
    d := d || jsonb_build_object('label', 'Bien de rapport / immeuble', 'pts', coalesce((w->>'bien_rapport')::int, 10));
  end if;
  if secteur_cp is not null and new.cp = any(secteur_cp) then
    s := s + coalesce((w->>'coeur_secteur')::int, 10);
    d := d || jsonb_build_object('label', 'Cœur de secteur', 'pts', coalesce((w->>'coeur_secteur')::int, 10));
  end if;

  new.score := s;
  new.score_detail := d;
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists cc_pistes_note on public.cc_pistes;
create trigger cc_pistes_note before insert or update of
  source, type, cp, jours_en_ligne, baisses, prix_m2, prix_m2_marche, data
  on public.cc_pistes for each row execute function public.cc_pige_note();

-- quand une piste devient un contact signé en mandat, on garde la trace (pas d'auto-création ici : on reste simple)

-- ---------- sécurité (RLS, même modèle que le reste) ----------
do $$ declare t text; begin
  foreach t in array array['cc_pige_config','cc_pistes'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon', t);
    execute format('drop policy if exists %I on public.%I', t || '_membre', t);
    execute format('create policy %I on public.%I for all to authenticated using ((select public.cc_ok())) with check ((select public.cc_ok()))', t || '_membre', t);
  end loop;
end $$;

-- temps réel : une piste détectée apparaît sans recharger
do $$ begin
  begin alter publication supabase_realtime add table public.cc_pistes; exception when duplicate_object then null; end;
end $$;
