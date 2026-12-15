-- =====================================================================
-- CRM Corentin Cron (espace pro) · schéma Supabase
-- Projet Supabase : Novalemo (fbmzlfrwxrzflfkazvmn, Paris) · tables préfixées cc_
-- Sécurité : RLS partout. Accès = membre de cc_membres ET session vérifiée par code (aal2).
-- Le site public ne peut QUE déposer une demande dans cc_leads (insert anonyme contrôlé).
-- Trace : appliqué en production par migration. Idempotent autant que possible.
-- =====================================================================

-- ---------- utilitaires ----------
create or replace function public.cc_tel_norm(t text) returns text
language sql immutable as $$
  select case when t is null or btrim(t) = '' then null else (
    select case
      when x like '0033%' and length(x) = 13 then '0' || substr(x, 5)
      when x like '33%' and length(x) = 11 then '0' || substr(x, 3)
      else x end
    from (select regexp_replace(t, '\D', '', 'g') as x) d) end
$$;

create or replace function public.cc_touch() returns trigger
language plpgsql as $$ begin new.updated_at := now(); return new; end $$;

-- ---------- membres et accès ----------
create table if not exists public.cc_membres (
  user_id uuid primary key references auth.users(id) on delete cascade,
  nom text not null,
  role text not null default 'conseiller' check (role in ('conseiller','admin')),
  created_at timestamptz not null default now()
);

create or replace function public.cc_ok() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select auth.jwt() ->> 'aal'), 'aal1') = 'aal2'
     and exists (select 1 from public.cc_membres m where m.user_id = (select auth.uid()));
$$;

create or replace function public.cc_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select public.cc_ok() and exists (select 1 from public.cc_membres m where m.user_id = (select auth.uid()) and m.role = 'admin');
$$;

create table if not exists public.cc_invitations (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  nom text not null,
  role text not null default 'conseiller' check (role in ('conseiller','admin')),
  code_hash text not null,
  expires_at timestamptz not null default now() + interval '7 days',
  used_at timestamptz,
  tentatives int not null default 0,
  created_at timestamptz not null default now()
);

-- ---------- réglages (une seule ligne) ----------
create table if not exists public.cc_reglages (
  id int primary key default 1 check (id = 1),
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- ---------- contacts ----------
create table if not exists public.cc_contacts (
  id uuid primary key default gen_random_uuid(),
  prenom text, nom text,
  tel text, tel_norm text,
  email text, adresse text, commune text,
  roles text[] not null default '{}',
  statut text not null default 'nouveau' check (statut in ('nouveau','a_rappeler','en_cours','chaud','froid','client','perdu')),
  source text, notes text,
  tags text[] not null default '{}',
  dernier_contact timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists cc_contacts_tel_idx on public.cc_contacts (tel_norm);

-- ---------- demandes venues du site ----------
create table if not exists public.cc_leads (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  kind text not null check (kind in ('rappel','estimation','visite','recherche')),
  tel text not null check (char_length(tel) between 6 and 25 and tel ~ '^[0-9 +().-]+$'),
  tel_norm text,
  prenom text check (prenom is null or char_length(prenom) <= 80),
  email text check (email is null or char_length(email) <= 120),
  message text check (message is null or char_length(message) <= 1200),
  data jsonb not null default '{}'::jsonb check (pg_column_size(data) < 8000),
  page text check (page is null or char_length(page) <= 300),
  statut text not null default 'nouveau' check (statut in ('nouveau','traite','spam')),
  contact_id uuid references public.cc_contacts(id) on delete set null
);

-- ---------- biens et mandats ----------
create table if not exists public.cc_biens (
  id uuid primary key default gen_random_uuid(),
  ref text,
  origine text not null default 'mandat' check (origine in ('mandat','groupe','autre_agence')),
  agence text,
  statut text not null default 'mandat' check (statut in ('estimation','mandat','sous_offre','compromis','vendu','retire','disponible')),
  type text not null default 'Maison',
  titre text, adresse text, commune text, cp text,
  prix int, prix_estime_bas int, prix_estime_haut int,
  honoraires text,
  surface numeric, pieces int, chambres int, terrain int,
  dpe text, ges text, annee int, etat text,
  atouts text[] not null default '{}',
  description text,
  photos text[] not null default '{}',
  url text,
  vendeur_id uuid references public.cc_contacts(id) on delete set null,
  mandat_numero text, mandat_type text, mandat_date date, mandat_fin date,
  date_compromis date, date_acte date, prix_vente int, jours_vente int,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists cc_biens_ref_idx on public.cc_biens (ref) where ref is not null;

create table if not exists public.cc_documents (
  id uuid primary key default gen_random_uuid(),
  bien_id uuid not null references public.cc_biens(id) on delete cascade,
  kind text not null,
  statut text not null default 'a_demander' check (statut in ('a_demander','demande','recu','non_concerne')),
  demande_le timestamptz, recu_le timestamptz, note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (bien_id, kind)
);

-- ---------- acquéreurs (projets d'achat) ----------
create table if not exists public.cc_acquereurs (
  id uuid primary key default gen_random_uuid(),
  contact_id uuid not null references public.cc_contacts(id) on delete cascade,
  statut text not null default 'actif' check (statut in ('actif','en_pause','a_trouve','perdu')),
  types text[] not null default '{}',
  budget_min int, budget_max int,
  surface_min int, chambres_min int, pieces_min int, terrain_min int,
  communes text[] not null default '{}',
  criteres text[] not null default '{}',
  financement text not null default 'inconnu' check (financement in ('inconnu','cash','accord','en_cours','a_voir')),
  apport int, delai text,
  mandat_recherche text not null default 'non' check (mandat_recherche in ('non','propose','signe')),
  mandat_recherche_date date, mandat_recherche_fin date,
  notes text, source text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- estimations ----------
create table if not exists public.cc_estimations (
  id uuid primary key default gen_random_uuid(),
  contact_id uuid references public.cc_contacts(id) on delete cascade,
  bien_id uuid references public.cc_biens(id) on delete set null,
  statut text not null default 'a_planifier' check (statut in ('a_planifier','planifiee','faite','mandat','perdue')),
  date_rdv timestamptz,
  adresse text, commune text, type text,
  surface numeric, terrain int, pieces int, chambres int,
  etat text, atouts text[] not null default '{}',
  prix_bas int, prix_haut int, prix_conseille int,
  motivation text, delai text, concurrence text, notes text, source text,
  ia jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- relances, tâches et rendez-vous ----------
create table if not exists public.cc_taches (
  id uuid primary key default gen_random_uuid(),
  titre text not null,
  type text not null default 'relance' check (type in ('appel','relance','document','offre','visite','rdv','estimation','avis','mandat','autre')),
  echeance timestamptz not null default now(),
  heure_fixe boolean not null default false,
  duree_min int,
  fait boolean not null default false, fait_le timestamptz,
  contact_id uuid references public.cc_contacts(id) on delete cascade,
  bien_id uuid references public.cc_biens(id) on delete cascade,
  acquereur_id uuid references public.cc_acquereurs(id) on delete cascade,
  estimation_id uuid references public.cc_estimations(id) on delete cascade,
  lieu text, notes text,
  auto boolean not null default false,
  cle text unique,
  priorite int not null default 2,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists cc_taches_ech_idx on public.cc_taches (fait, echeance);

-- ---------- historique ----------
create table if not exists public.cc_interactions (
  id uuid primary key default gen_random_uuid(),
  contact_id uuid references public.cc_contacts(id) on delete cascade,
  bien_id uuid references public.cc_biens(id) on delete set null,
  kind text not null default 'note',
  resume text,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists cc_inter_contact_idx on public.cc_interactions (contact_id, created_at desc);

-- ---------- propositions bien ↔ acquéreur ----------
create table if not exists public.cc_propositions (
  id uuid primary key default gen_random_uuid(),
  bien_id uuid not null references public.cc_biens(id) on delete cascade,
  acquereur_id uuid not null references public.cc_acquereurs(id) on delete cascade,
  statut text not null default 'proposee' check (statut in ('proposee','interesse','visite','offre','refus','sans_suite')),
  score int, canal text,
  proposee_le timestamptz not null default now(),
  retour text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (bien_id, acquereur_id)
);

-- ---------- avis Google ----------
create table if not exists public.cc_avis (
  id uuid primary key default gen_random_uuid(),
  contact_id uuid references public.cc_contacts(id) on delete cascade,
  bien_id uuid references public.cc_biens(id) on delete set null,
  statut text not null default 'a_demander' check (statut in ('a_demander','demande','relance','recu','refus')),
  demande_le timestamptz, relance_le timestamptz, recu_le timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- updated_at ----------
do $$ declare t text; begin
  foreach t in array array['cc_reglages','cc_contacts','cc_biens','cc_documents','cc_acquereurs','cc_estimations','cc_taches','cc_propositions','cc_avis'] loop
    execute format('drop trigger if exists %I_touch on public.%I', t, t);
    execute format('create trigger %I_touch before update on public.%I for each row execute function public.cc_touch()', t, t);
  end loop;
end $$;

-- ---------- téléphone normalisé ----------
create or replace function public.cc_tel_trig() returns trigger
language plpgsql as $$ begin new.tel_norm := public.cc_tel_norm(new.tel); return new; end $$;
drop trigger if exists cc_contacts_tel on public.cc_contacts;
create trigger cc_contacts_tel before insert or update of tel on public.cc_contacts for each row execute function public.cc_tel_trig();

-- ---------- liste de documents par type de bien ----------
create or replace function public.cc_docs_defaut(p_type text) returns text[]
language sql immutable as $$
  select case
    when p_type = 'Appartement' then array['dpe','erp','amiante','plomb','electricite','gaz','carrez','taxe_fonciere','titre_propriete','copro_pv_ag','copro_reglement','copro_charges','plans']
    when p_type = 'Terrain' then array['erp','bornage','urbanisme','taxe_fonciere','titre_propriete','plans']
    when p_type in ('Local','Local professionnel','Immeuble') then array['dpe','erp','amiante','electricite','taxe_fonciere','titre_propriete','bail','plans']
    else array['dpe','erp','amiante','plomb','electricite','gaz','termites','assainissement','taxe_fonciere','titre_propriete','plans','factures_travaux']
  end
$$;

-- ---------- automatismes sur les biens ----------
create or replace function public.cc_bien_auto() returns trigger
language plpgsql security definer set search_path = public as $$
declare k text; v_nom text;
begin
  -- mandat signé : checklist de documents à réunir
  if new.origine = 'mandat' and new.statut in ('mandat','sous_offre','compromis') then
    foreach k in array public.cc_docs_defaut(new.type) loop
      insert into public.cc_documents (bien_id, kind) values (new.id, k) on conflict (bien_id, kind) do nothing;
    end loop;
  end if;
  -- vendu avec un vendeur connu : avis Google à demander
  if new.statut = 'vendu' and new.vendeur_id is not null
     and (tg_op = 'INSERT' or old.statut is distinct from 'vendu') then
    insert into public.cc_avis (contact_id, bien_id) values (new.vendeur_id, new.id);
    select coalesce(nullif(btrim(coalesce(prenom,'') || ' ' || coalesce(nom,'')), ''), tel) into v_nom from public.cc_contacts where id = new.vendeur_id;
    insert into public.cc_taches (titre, type, echeance, contact_id, bien_id, auto, cle, priorite)
    values ('Demander un avis Google à ' || coalesce(v_nom, 'votre vendeur'), 'avis',
            greatest(now(), coalesce(new.date_acte::timestamptz, now())) + interval '2 days',
            new.vendeur_id, new.id, true, 'avis:' || new.id, 2)
    on conflict (cle) do nothing;
  end if;
  -- compromis : préparer l'acte
  if new.statut = 'compromis' and new.date_acte is not null and (tg_op = 'INSERT' or old.date_acte is distinct from new.date_acte) then
    insert into public.cc_taches (titre, type, echeance, bien_id, contact_id, auto, cle, priorite)
    values ('Préparer la signature de l''acte · ' || coalesce(new.titre, new.commune, 'bien'), 'rdv',
            (new.date_acte - 7)::timestamptz + interval '9 hours', new.id, new.vendeur_id, true, 'acte:' || new.id || ':' || new.date_acte, 2)
    on conflict (cle) do nothing;
  end if;
  return null;
end $$;
drop trigger if exists cc_biens_auto on public.cc_biens;
create trigger cc_biens_auto after insert or update of statut, vendeur_id, date_acte, type on public.cc_biens for each row execute function public.cc_bien_auto();

-- ---------- automatismes sur les estimations ----------
create or replace function public.cc_estim_auto() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_nom text; base timestamptz;
begin
  if new.statut = 'faite' and (tg_op = 'INSERT' or old.statut is distinct from 'faite') then
    select coalesce(nullif(btrim(coalesce(prenom,'') || ' ' || coalesce(nom,'')), ''), tel) into v_nom from public.cc_contacts where id = new.contact_id;
    base := date_trunc('day', now()) + interval '10 hours';
    insert into public.cc_taches (titre, type, echeance, contact_id, estimation_id, auto, cle, priorite) values
      ('Suivi estimation · ' || coalesce(v_nom, new.commune, ''), 'relance', base + interval '3 days', new.contact_id, new.id, true, 'estim:' || new.id || ':3', 1),
      ('Relance estimation · ' || coalesce(v_nom, new.commune, ''), 'relance', base + interval '10 days', new.contact_id, new.id, true, 'estim:' || new.id || ':10', 2),
      ('Point marché · ' || coalesce(v_nom, new.commune, ''), 'relance', base + interval '30 days', new.contact_id, new.id, true, 'estim:' || new.id || ':30', 3)
    on conflict (cle) do nothing;
  end if;
  if new.statut in ('mandat','perdue') and tg_op = 'UPDATE' and old.statut is distinct from new.statut then
    update public.cc_taches set fait = true, fait_le = now() where estimation_id = new.id and auto and not fait;
  end if;
  return null;
end $$;
drop trigger if exists cc_estim_auto on public.cc_estimations;
create trigger cc_estim_auto after insert or update of statut on public.cc_estimations for each row execute function public.cc_estim_auto();

-- ---------- demandes du site : contrôle à l'entrée ----------
create or replace function public.cc_lead_avant() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.tel_norm := public.cc_tel_norm(new.tel);
  if length(coalesce(new.tel_norm,'')) < 9 then raise exception 'numero invalide'; end if;
  new.prenom := nullif(btrim(new.prenom), '');
  new.email := nullif(lower(btrim(new.email)), '');
  if (select count(*) from public.cc_leads l where l.tel_norm = new.tel_norm and l.created_at > now() - interval '10 minutes') >= 4 then
    raise exception 'trop de demandes';
  end if;
  if (select count(*) from public.cc_leads l where l.created_at > now() - interval '1 minute') >= 20 then
    raise exception 'trop de demandes';
  end if;
  return new;
end $$;
drop trigger if exists cc_leads_avant on public.cc_leads;
create trigger cc_leads_avant before insert on public.cc_leads for each row execute function public.cc_lead_avant();

-- ---------- demandes du site : transformation en contact + relance ----------
create or replace function public.cc_lead_traiter() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  c record; c_id uuid; v_role text; v_label text; v_nom text; d jsonb := coalesce(new.data, '{}'::jsonb);
  b_id uuid; b_titre text; b_prix int; b_type text; a_id uuid; v_resume text; v_communes text[];
begin
  v_role := case new.kind when 'estimation' then 'vendeur' when 'rappel' then 'prospect' else 'acquereur' end;
  v_label := case new.kind
    when 'estimation' then 'demande d''estimation'
    when 'visite' then 'demande de visite'
    when 'recherche' then 'recherche de bien'
    else 'demande de rappel' end;

  select * into c from public.cc_contacts where tel_norm = new.tel_norm order by created_at desc limit 1;
  if c.id is null then
    insert into public.cc_contacts (prenom, tel, email, roles, statut, source, dernier_contact)
    values (new.prenom, new.tel, new.email, array[v_role], 'nouveau', 'site · ' || v_label, now())
    returning id into c_id;
  else
    c_id := c.id;
    update public.cc_contacts set
      prenom = coalesce(prenom, new.prenom),
      email = coalesce(email, new.email),
      roles = case when v_role = any(roles) then roles else roles || v_role end,
      statut = case when statut in ('perdu','froid','client') then 'a_rappeler' else statut end,
      dernier_contact = now()
    where id = c_id;
  end if;
  update public.cc_leads set contact_id = c_id, statut = 'traite' where id = new.id;
  v_nom := coalesce(new.prenom, new.tel);

  if new.kind = 'estimation' then
    insert into public.cc_estimations (contact_id, adresse, commune, type, surface, terrain, pieces, chambres, etat, atouts, delai, notes, source)
    values (c_id, d->>'adresse', d->>'commune', d->>'type',
      nullif(regexp_replace(coalesce(d->>'surface',''), '[^0-9.]', '', 'g'), '')::numeric,
      nullif(regexp_replace(coalesce(d->>'terrain',''), '[^0-9]', '', 'g'), '')::int,
      nullif(regexp_replace(coalesce(d->>'pieces',''), '[^0-9]', '', 'g'), '')::int,
      nullif(regexp_replace(coalesce(d->>'chambres',''), '[^0-9]', '', 'g'), '')::int,
      d->>'etat',
      coalesce(array(select jsonb_array_elements_text(case when jsonb_typeof(d->'atouts') = 'array' then d->'atouts' else '[]'::jsonb end)), '{}'),
      d->>'delai', new.message, 'site');
    v_resume := 'Estimation demandée : ' || concat_ws(', ', d->>'type', d->>'commune', nullif(d->>'surface','') || ' m²', d->>'delai');
  elsif new.kind = 'recherche' then
    v_communes := coalesce(array(select btrim(x) from unnest(string_to_array(coalesce(d->>'secteur',''), ',')) x where btrim(x) <> ''), '{}');
    insert into public.cc_acquereurs (contact_id, types, budget_max, chambres_min, communes, notes, source)
    values (c_id,
      case when coalesce(d->>'type','') in ('','Peu importe') then '{}' else array[d->>'type'] end,
      nullif(regexp_replace(coalesce(d->>'budget',''), '[^0-9]', '', 'g'), '')::int,
      nullif(regexp_replace(coalesce(d->>'chambres',''), '[^0-9]', '', 'g'), '')::int,
      v_communes, new.message, 'site')
    returning id into a_id;
    v_resume := 'Recherche confiée : ' || concat_ws(', ', d->>'type', nullif(d->>'budget','') || ' € max', d->>'secteur', nullif(d->>'chambres','') || ' ch. min');
  elsif new.kind = 'visite' then
    select id, coalesce(titre, type || ' à ' || commune), prix, type into b_id, b_titre, b_prix, b_type
      from public.cc_biens where ref = d->>'ref' or ref = d->>'id' limit 1;
    select id into a_id from public.cc_acquereurs where contact_id = c_id and statut = 'actif' order by created_at desc limit 1;
    if a_id is null then
      insert into public.cc_acquereurs (contact_id, types, budget_max, communes, notes, source)
      values (c_id, case when b_type is null then '{}' else array[b_type] end,
              case when b_prix is null then null else round(b_prix * 1.1)::int end,
              case when d->>'commune' is null then '{}' else array[d->>'commune'] end,
              'Projet déduit de la demande de visite : à compléter au téléphone.', 'site')
      returning id into a_id;
    end if;
    if b_id is not null then
      insert into public.cc_propositions (bien_id, acquereur_id, statut, canal, retour)
      values (b_id, a_id, 'interesse', 'site', 'A demandé une visite depuis le site')
      on conflict (bien_id, acquereur_id) do update set statut = 'interesse', retour = 'A redemandé une visite depuis le site';
    end if;
    v_resume := 'Visite demandée : ' || coalesce(b_titre, d->>'titre', 'bien du site') || coalesce(' (réf. ' || (d->>'ref') || ')', '');
  else
    v_resume := 'Rappel demandé depuis le site' || coalesce(' (' || (d->>'quand') || ')', '');
  end if;

  insert into public.cc_interactions (contact_id, bien_id, kind, resume, meta)
  values (c_id, b_id, 'lead', v_resume, jsonb_build_object('lead_id', new.id, 'kind', new.kind, 'page', new.page, 'message', new.message));

  insert into public.cc_taches (titre, type, echeance, contact_id, bien_id, acquereur_id, auto, cle, priorite, notes)
  values ('Rappeler ' || v_nom || ' · ' || v_label, 'appel', now(), c_id, b_id, a_id, true, 'lead:' || new.id, 1, v_resume);
  return null;
end $$;
drop trigger if exists cc_leads_traiter on public.cc_leads;
create trigger cc_leads_traiter after insert on public.cc_leads for each row execute function public.cc_lead_traiter();

-- ---------- activation des comptes (code d'invitation) ----------
create or replace function public.cc_activer(p_email text, p_code text, p_password text) returns json
language plpgsql security definer set search_path = public, extensions as $$
declare inv record; uid uuid; e text := lower(btrim(p_email)); cree boolean; v_existant boolean;
begin
  select * into inv from public.cc_invitations where lower(email) = e and used_at is null order by created_at desc limit 1;
  if inv.id is null then return json_build_object('ok', false, 'erreur', 'Aucune invitation active pour cet identifiant.'); end if;
  if inv.expires_at < now() then return json_build_object('ok', false, 'erreur', 'Ce code a expiré. Demandez-en un nouveau.'); end if;
  if inv.tentatives >= 5 then return json_build_object('ok', false, 'erreur', 'Trop d''essais. Demandez un nouveau code.'); end if;
  if extensions.crypt(upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g')), inv.code_hash) <> inv.code_hash then
    update public.cc_invitations set tentatives = tentatives + 1 where id = inv.id;
    return json_build_object('ok', false, 'erreur', 'Code incorrect.');
  end if;

  select u.id, coalesce((u.raw_app_meta_data ->> 'cc_cree')::boolean, false) into uid, cree from auth.users u where lower(u.email) = e;
  v_existant := uid is not null and not coalesce(cree, false);
  if not v_existant and char_length(coalesce(p_password, '')) < 10 then
    return json_build_object('ok', false, 'erreur', 'Choisissez un mot de passe d''au moins 10 caractères.');
  end if;

  if uid is null then
    uid := gen_random_uuid();
    insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                            raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                            confirmation_token, email_change, email_change_token_new, recovery_token)
    values ('00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated', e,
            extensions.crypt(p_password, extensions.gen_salt('bf')), now(),
            jsonb_build_object('provider', 'email', 'providers', jsonb_build_array('email'), 'cc_cree', true),
            jsonb_build_object('nom', inv.nom), now(), now(), '', '', '', '');
    insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values (gen_random_uuid(), uid, uid::text,
            jsonb_build_object('sub', uid::text, 'email', e, 'email_verified', true, 'phone_verified', false),
            'email', now(), now(), now());
  elsif not v_existant then
    -- compte propre au CRM : nouveau mot de passe, et le code de vérification est à reconfigurer
    update auth.users set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf')), updated_at = now() where id = uid;
    delete from auth.mfa_factors where user_id = uid;
  end if;
  -- compte déjà existant ailleurs (ex. compte Novalem) : on ajoute seulement l'accès, mot de passe inchangé

  insert into public.cc_membres (user_id, nom, role) values (uid, inv.nom, inv.role)
  on conflict (user_id) do update set nom = excluded.nom, role = excluded.role;
  update public.cc_invitations set used_at = now() where id = inv.id;
  return json_build_object('ok', true, 'compte_existant', v_existant);
end $$;

-- invitation créée par un administrateur depuis le CRM (retourne le code en clair une seule fois)
create or replace function public.cc_inviter(p_email text, p_nom text, p_role text default 'conseiller') returns json
language plpgsql security definer set search_path = public, extensions as $$
declare code text; brut text;
begin
  if not public.cc_admin() then raise exception 'acces refuse'; end if;
  brut := upper(encode(extensions.gen_random_bytes(5), 'hex'));
  code := substr(brut, 1, 5) || '-' || substr(brut, 6, 5);
  update public.cc_invitations set expires_at = now() where lower(email) = lower(btrim(p_email)) and used_at is null;
  insert into public.cc_invitations (email, nom, role, code_hash)
  values (lower(btrim(p_email)), p_nom, coalesce(p_role, 'conseiller'), extensions.crypt(brut, extensions.gen_salt('bf')));
  return json_build_object('ok', true, 'code', code);
end $$;

-- ---------- sécurité : RLS ----------
do $$ declare t text; begin
  foreach t in array array['cc_membres','cc_invitations','cc_reglages','cc_contacts','cc_leads','cc_biens','cc_documents','cc_acquereurs','cc_estimations','cc_taches','cc_interactions','cc_propositions','cc_avis'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon', t);
  end loop;
  foreach t in array array['cc_reglages','cc_contacts','cc_leads','cc_biens','cc_documents','cc_acquereurs','cc_estimations','cc_taches','cc_interactions','cc_propositions','cc_avis'] loop
    execute format('drop policy if exists %I on public.%I', t || '_membre', t);
    execute format('create policy %I on public.%I for all to authenticated using ((select public.cc_ok())) with check ((select public.cc_ok()))', t || '_membre', t);
  end loop;
end $$;

drop policy if exists cc_membres_lire on public.cc_membres;
create policy cc_membres_lire on public.cc_membres for select to authenticated using (user_id = (select auth.uid()) or (select public.cc_ok()));

-- le site public peut seulement déposer une demande
grant insert on table public.cc_leads to anon;
drop policy if exists cc_leads_site on public.cc_leads;
create policy cc_leads_site on public.cc_leads for insert to anon with check (statut = 'nouveau' and contact_id is null);

revoke all on function public.cc_activer(text, text, text) from public;
grant execute on function public.cc_activer(text, text, text) to anon, authenticated;
revoke all on function public.cc_inviter(text, text, text) from public, anon;
grant execute on function public.cc_inviter(text, text, text) to authenticated;
revoke all on function public.cc_ok() from public, anon;
grant execute on function public.cc_ok() to authenticated;
revoke all on function public.cc_admin() from public, anon;
grant execute on function public.cc_admin() to authenticated;

-- temps réel (nouveaux contacts et relances visibles sans recharger)
do $$ begin
  begin alter publication supabase_realtime add table public.cc_leads; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.cc_taches; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.cc_contacts; exception when duplicate_object then null; end;
end $$;

insert into public.cc_reglages (id, data) values (1, jsonb_build_object(
  'google_place_id', 'ChIJ-ecJjBucB0gRMk3BF-VQrRQ',
  'signature', 'Corentin Cron, conseiller immobilier Laforêt',
  'site_url', 'https://vendre-maison-saumur.fr',
  'tel', '07 68 93 08 58'
)) on conflict (id) do nothing;
