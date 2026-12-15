-- Appliquée après schema.sql (projet Supabase « Novalemo », région Paris).
-- Le site public ne peut plus que déposer une demande ; accès des membres activable ; outils d'administration de l'équipe.

do $$ declare t text; begin
  foreach t in array array['cc_membres','cc_invitations','cc_reglages','cc_contacts','cc_leads','cc_biens','cc_documents','cc_acquereurs','cc_estimations','cc_taches','cc_interactions','cc_propositions','cc_avis'] loop
    execute format('revoke all on table public.%I from anon', t);
  end loop;
end $$;
grant insert on table public.cc_leads to anon;

alter table public.cc_membres add column if not exists actif boolean not null default true;

create or replace function public.cc_ok() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select auth.jwt() ->> 'aal'), 'aal1') = 'aal2'
     and exists (select 1 from public.cc_membres m where m.user_id = (select auth.uid()) and m.actif);
$$;

-- Un nouveau code réinitialise le mot de passe et la double authentification des comptes créés par le CRM
-- (les comptes existants ailleurs, ex. compte Novalem, gardent leur mot de passe).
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
    update auth.users set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf')), updated_at = now() where id = uid;
    update auth.mfa_factors set status = 'unverified', updated_at = now() where user_id = uid and status = 'verified';
  end if;
  insert into public.cc_membres (user_id, nom, role, actif) values (uid, inv.nom, inv.role, true)
  on conflict (user_id) do update set nom = excluded.nom, role = excluded.role, actif = true;
  update public.cc_invitations set used_at = now() where id = inv.id;
  return json_build_object('ok', true, 'compte_existant', v_existant);
end $$;

create or replace function public.cc_equipe()
returns table (user_id uuid, nom text, role text, actif boolean, email text, derniere_connexion timestamptz, double_auth boolean, cree_le timestamptz)
language sql stable security definer set search_path = public as $$
  select m.user_id, m.nom, m.role, m.actif, u.email::text, u.last_sign_in_at,
         exists (select 1 from auth.mfa_factors f where f.user_id = m.user_id and f.status = 'verified'), m.created_at
  from public.cc_membres m join auth.users u on u.id = m.user_id
  where public.cc_admin() order by m.created_at;
$$;

create or replace function public.cc_invitations_en_cours()
returns table (email text, nom text, role text, expire_le timestamptz, cree_le timestamptz)
language sql stable security definer set search_path = public as $$
  select i.email, i.nom, i.role, i.expires_at, i.created_at from public.cc_invitations i
  where public.cc_admin() and i.used_at is null and i.expires_at > now() order by i.created_at desc;
$$;

create or replace function public.cc_acces(p_user uuid, p_actif boolean) returns json
language plpgsql security definer set search_path = public as $$
begin
  if not public.cc_admin() then raise exception 'acces refuse'; end if;
  if p_user = (select auth.uid()) and not p_actif then return json_build_object('ok', false, 'erreur', 'Vous ne pouvez pas retirer votre propre accès.'); end if;
  update public.cc_membres set actif = p_actif where user_id = p_user;
  if not p_actif then update auth.sessions set not_after = now() where user_id = p_user and (not_after is null or not_after > now()); end if;
  return json_build_object('ok', true);
end $$;

create or replace function public.cc_reset_2fa(p_user uuid) returns json
language plpgsql security definer set search_path = public as $$
begin
  if not public.cc_admin() then raise exception 'acces refuse'; end if;
  if not exists (select 1 from public.cc_membres where user_id = p_user) then return json_build_object('ok', false, 'erreur', 'Membre introuvable.'); end if;
  update auth.mfa_factors set status = 'unverified', updated_at = now() where user_id = p_user and status = 'verified';
  return json_build_object('ok', true);
end $$;

revoke execute on function public.cc_inviter(text, text, text) from public, anon;
revoke execute on function public.cc_ok() from public, anon;
revoke execute on function public.cc_admin() from public, anon;
revoke execute on function public.cc_equipe() from public, anon;
revoke execute on function public.cc_invitations_en_cours() from public, anon;
revoke execute on function public.cc_acces(uuid, boolean) from public, anon;
revoke execute on function public.cc_reset_2fa(uuid) from public, anon;
grant execute on function public.cc_inviter(text, text, text) to authenticated;
grant execute on function public.cc_ok() to authenticated;
grant execute on function public.cc_admin() to authenticated;
grant execute on function public.cc_equipe() to authenticated;
grant execute on function public.cc_invitations_en_cours() to authenticated;
grant execute on function public.cc_acces(uuid, boolean) to authenticated;
grant execute on function public.cc_reset_2fa(uuid) to authenticated;
grant execute on function public.cc_activer(text, text, text) to anon, authenticated;

-- Durcissement : fonctions de déclencheur non appelables par l'API, chemin de recherche figé
revoke execute on function public.cc_bien_auto() from public, anon, authenticated;
revoke execute on function public.cc_estim_auto() from public, anon, authenticated;
revoke execute on function public.cc_lead_avant() from public, anon, authenticated;
revoke execute on function public.cc_lead_traiter() from public, anon, authenticated;
revoke execute on function public.cc_touch() from public, anon, authenticated;
revoke execute on function public.cc_tel_trig() from public, anon, authenticated;
alter function public.cc_tel_norm(text) set search_path = public;
alter function public.cc_touch() set search_path = public;
alter function public.cc_tel_trig() set search_path = public;
alter function public.cc_docs_defaut(text) set search_path = public;

-- Connexion par code dans le champ mot de passe, choix de l'identifiant, changement d'identifiant et de mot de passe
-- (voir migrations cc_crm_corentin_identifiant_mdp et cc_crm_corentin_connexion_par_code appliquées le 15/12/2026)
-- cc_norm_code(text)                       : code tolérant (minuscules, tiret, O/I/L pour 0/1)
-- cc_code_valide(email, code)              : vérifie un code sans le consommer (anon)
-- cc_activer_compte(email, code, mdp, ident): crée ou réinitialise le compte avec l'identifiant choisi (anon)
-- cc_changer_mdp(actuel, nouveau)          : membre connecté, mot de passe actuel exigé, autres sessions fermées
-- cc_changer_identifiant(nouveau, mdp)     : membre connecté, mot de passe exigé, identifiant unique
-- cc_annuler_invitation(email)             : administrateur
