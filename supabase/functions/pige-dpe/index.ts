// pige-dpe : importe les DPE récents du secteur (open data ADEME) comme pistes de vendeurs.
// Un DPE récent sans annonce en ligne signale souvent une vente en préparation.
// Entrée JSON : { jours?: number (défaut 45) }
// Sortie : { scannes, ajoutees }
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });

const URL_SB = Deno.env.get("SUPABASE_URL")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const DS = "https://data.ademe.fr/data-fair/api/v1/datasets/dpe03existant/lines";
const CHAMPS = [
  "numero_dpe", "date_etablissement_dpe", "code_postal_ban", "code_insee_ban",
  "nom_commune_ban", "type_batiment", "surface_habitable_logement", "etiquette_dpe",
  "adresse_ban", "_geopoint",
].join(",");

async function membre(req: Request): Promise<boolean> {
  const auth = req.headers.get("Authorization") || "";
  if (!auth) return false;
  const sb = createClient(URL_SB, ANON, { global: { headers: { Authorization: auth } } });
  const { data, error } = await sb.rpc("cc_ok");
  return !error && data === true;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    if (!(await membre(req))) return json({ erreur: "Accès réservé" }, 401);
    const b = await req.json().catch(() => ({}));
    const jours = Math.min(120, Math.max(7, Number(b.jours) || 45));
    const depuis = new Date(Date.now() - jours * 864e5).toISOString().slice(0, 10);

    const admin = createClient(URL_SB, SERVICE);
    const { data: cfg } = await admin.from("cc_pige_config").select("communes").eq("id", 1).maybeSingle();
    const communes: { nom?: string; cp?: string }[] = (cfg?.communes as []) || [];
    const cps = [...new Set(communes.map((c) => c.cp).filter(Boolean))];
    if (!cps.length) return json({ erreur: "Aucune commune configurée", scannes: 0, ajoutees: 0 });

    let scannes = 0;
    const lignes: Record<string, unknown>[] = [];
    for (const cp of cps) {
      const qs = encodeURIComponent(`code_postal_ban:"${cp}" AND date_etablissement_dpe:[${depuis} TO *] AND (type_batiment:"maison" OR type_batiment:"appartement")`);
      const u = `${DS}?size=100&select=${encodeURIComponent(CHAMPS)}&qs=${qs}`;
      const r = await fetch(u);
      if (!r.ok) continue;
      const j = await r.json();
      const res = (j.results || []) as Record<string, unknown>[];
      scannes += res.length;
      for (const x of res) lignes.push(x);
    }

    const rows = lignes
      .filter((x) => x.numero_dpe && x.surface_habitable_logement)
      .map((x) => {
        const gp = String(x._geopoint || "").split(",");
        return {
          source: "dpe",
          ref_src: "dpe:" + x.numero_dpe,
          type: String(x.type_batiment || "").toLowerCase() === "appartement" ? "Appartement" : "Maison",
          adresse: x.adresse_ban || null,
          commune: x.nom_commune_ban || null,
          cp: x.code_postal_ban ? String(x.code_postal_ban) : null,
          insee: x.code_insee_ban ? String(x.code_insee_ban) : null,
          surface: Number(x.surface_habitable_logement) || null,
          dpe: x.etiquette_dpe || null,
          lat: gp[0] ? Number(gp[0]) : null,
          lng: gp[1] ? Number(gp[1]) : null,
          statut: "nouveau",
          resume: `DPE ${x.etiquette_dpe || "?"} établi le ${x.date_etablissement_dpe} · ${x.adresse_ban || x.nom_commune_ban}`,
          data: { date_dpe: x.date_etablissement_dpe },
        };
      });

    let ajoutees = 0;
    for (let i = 0; i < rows.length; i += 200) {
      const lot = rows.slice(i, i + 200);
      const { data, error } = await admin
        .from("cc_pistes")
        .upsert(lot, { onConflict: "ref_src", ignoreDuplicates: true })
        .select("id");
      if (!error && data) ajoutees += data.length;
    }
    return json({ scannes, ajoutees });
  } catch (e) {
    return json({ erreur: String(e) }, 500);
  }
});
