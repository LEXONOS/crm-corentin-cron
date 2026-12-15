# Espace pro · Corentin Cron (Laforêt Saumur)

CRM privé de Corentin Cron, relié à son site [vendre-maison-saumur.fr](https://vendre-maison-saumur.fr).
Adresse : **https://crm.vendre-maison-saumur.fr** (non indexé, accès sur invitation).

## Ce que fait l'espace
- **Aujourd'hui** : les demandes du site à rappeler en premier (rappel, estimation, visite, recherche), les relances du jour et en retard, l'agenda, et l'assistant qui suggère quoi faire (acquéreurs à qui proposer un bien, mandat de recherche à faire signer, projets à compléter, documents manquants, mandats qui expirent, vendeurs à tenir informés, avis Google à demander, estimations sans suite).
- **Contacts** : fiche complète, demandes du site, projet d'achat noté (questions à poser), biens compatibles avec score et raisons, propositions et visites, historique (appels, messages, notes).
- **Acquéreurs** : projets triés par chaleur (financement, mandat de recherche), qualité du projet, biens à proposer.
- **Biens et mandats** : mandats, biens du groupe et des confrères, ventes. Fiche avec acquéreurs compatibles, suivi des visites, checklist des documents du vendeur (demande groupée en un message), point au vendeur, mandat et échéance.
- **Relances et agenda** : relances classées par urgence, report en un geste, issue d'appel qui programme la suite, rendez-vous exportables vers l'agenda du téléphone (.ics).
- **Estimations** : de la demande au mandat, avec repères de prix tirés des ventes de Corentin ; « Mandat signé » crée le bien et sa checklist.
- **Avis Google** : demande préparée à chaque vente, lien direct vers le formulaire d'avis, relance, suivi.
- **Réglages** : mot de passe, sécurité, fiche Google, messages types, équipe et codes d'accès, export CSV.

Les messages partent du téléphone de Corentin (WhatsApp, SMS, e-mail) avec des modèles modifiables ; chaque envoi est noté et peut programmer sa relance.

## Connexion
- Identifiant court (« corentin » = corentin@vendre-maison-saumur.fr) ou adresse e-mail.
- Première connexion : on tape le **code d'accès reçu à la place du mot de passe**, puis on choisit son identifiant et son mot de passe, puis on ajoute le code de sécurité (bouton « Ajouter dans mon application » sur téléphone, QR code sur ordinateur).
- Mot de passe oublié ou téléphone perdu : l'administrateur crée un nouveau code (Réglages, Équipe), la personne refait la première connexion.
- Chacun change son identifiant et son mot de passe dans Réglages, Mon compte (mot de passe actuel exigé ; les autres appareils sont déconnectés).

## Sécurité
- Connexion en deux étapes obligatoire : mot de passe + code TOTP (Google Authenticator, app Mots de passe de l'iPhone).
- Accès aux données uniquement pour les membres actifs **et** avec la double authentification validée (`aal2`), contrôlé par la base (RLS) via `cc_ok()`.
- Le site public (clé publishable) ne peut que **déposer** une demande dans `cc_leads` : aucune lecture, aucune modification. Limites anti-abus (4 demandes / 10 min par numéro, 20 / min au total) et champ piège côté site.
- Comptes créés uniquement par code d'invitation (`cc_inviter`, administrateurs) : valable 7 jours, 5 essais, stocké chiffré (bcrypt). Un nouveau code réinitialise mot de passe et double authentification (téléphone perdu). Un administrateur peut aussi retirer un accès ou réinitialiser la double authentification depuis Réglages.
- En-têtes : CSP stricte, `frame-ancestors 'none'`, HSTS, `noindex`.

## Technique
- Application statique (HTML, CSS, JavaScript natif en modules), sans étape de build. `vendor/supabase.js` = supabase-js 2.120 (UMD).
- Base : projet Supabase « Novalemo » (Paris), tables préfixées `cc_`. Traces SQL : `supabase/schema.sql`, `supabase/seed.sql`, `supabase/2026-12-14_securite_equipe.sql`.
- Automatismes en base : une demande du site crée ou retrouve le contact (par numéro), prépare l'estimation ou le projet d'achat, la proposition de visite, et la relance prioritaire ; un mandat crée sa checklist de documents ; « Estimation faite » programme J+3, J+10, J+30 ; « Vendu » prépare la demande d'avis ; « Compromis » prépare l'acte.
- Temps réel : nouvelle demande signalée à l'écran, par un son et une notification.

## Tester en local
```
python3 -m http.server 8765
# puis http://localhost:8765/?demo  (données fictives, aucune écriture)
```

## Déploiement
Vercel, projet `crm-corentin-cron`. Les déploiements déclenchés par un commit signé « Studio Novalem » sont bloqués par Vercel (auteur hors équipe) : on déploie par l'API Vercel depuis la branche `main`.

## Prochaines étapes prévues
1. Estimation par IA appuyée sur les ventes DVF du secteur.
2. Synchronisation des mandats AC3 / Laforêt et relances automatiques (notifications).
