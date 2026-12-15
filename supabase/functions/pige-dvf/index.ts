// pige-dvf : comparables de prix d'une commune à partir des ventes réelles (DVF, open data Etalab).
// Entrée JSON : { cp?, commune?, insee?, dep?, type? }  -> type = "Maison" | "Appartement"
// Sortie : { n, median_m2, p25, p75, prix_median, ventes:[{date, voie, prix, surface, m2}] }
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

async function membre(req: Request): Promise<boolean> {
  const auth = req.headers.get("Authorization") || "";
  if (!auth) return false;
  const sb = createClient(URL_SB, ANON, { global: { headers: { Authorization: auth } } });
  const { data, error } = await sb.rpc("cc_ok");
  return !error && data === true;
}

async function resoudre(cp?: string, commune?: string, insee?: string, dep?: string) {
  if (insee && dep) return { insee, dep };
  const q = insee
    ? `code=${insee}`
    : cp
    ? `codePostal=${encodeURIComponent(cp)}` + (commune ? `&nom=${encodeURIComponent(commune)}` : "")
    : `nom=${encodeURIComponent(commune || "")}`;
  const r = await fetch(`https://geo.api.gouv.fr/communes?${q}&fields=code,codeDepartement&limit=5`);
  const l = r.ok ? await r.json() : [];
  const c = Array.isArray(l) && l[0];
  return c ? { insee: c.code, dep: c.codeDepartement } : { insee: insee || "", dep: dep || "" };
}

function parseCsv(txt: string, type: string) {
  const lignes = txt.split("\n");
  if (lignes.length < 2) return [];
  const head = lignes[0].split(",");
  const I = (n: string) => head.indexOf(n);
  const iMut = I("id_mutation"), iDate = I("date_mutation"), iNat = I("nature_mutation"),
    iVal = I("valeur_fonciere"), iVoie = I("adresse_nom_voie"), iNum = I("adresse_numero"),
    iTl = I("type_local"), iSurf = I("surface_reelle_bati");
  const mut = new Map<string, { date: string; prix: number; voie: string; surface: number }>();
  for (let k = 1; k < lignes.length; k++) {
    const c = lignes[k].split(",");
    if (c.length <= iSurf) continue;
    if (c[iNat] !== "Vente") continue;
    if ((c[iTl] || "").trim() !== type) continue;
    const prix = parseFloat(c[iVal]); const surf = parseFloat(c[iSurf]);
    if (!(prix > 0) || !(surf > 0)) continue;
    const id = c[iMut];
    const e = mut.get(id);
    if (e) { e.surface += surf; }
    else mut.set(id, { date: c[iDate], prix, voie: [c[iNum], c[iVoie]].filter(Boolean).join(" ").trim(), surface: surf });
  }
  const out = [];
  for (const m of mut.values()) {
    const m2 = Math.round(m.prix / m.surface);
    if (m2 < 300 || m2 > 15000) continue;
    out.push({ date: m.date, voie: m.voie, prix: Math.round(m.prix), surface: Math.round(m.surface), m2 });
  }
  return out;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    if (!(await membre(req))) return json({ erreur: "Accès réservé" }, 401);
    const b = await req.json().catch(() => ({}));
    const type = b.type === "Appartement" ? "Appartement" : "Maison";
    const { insee, dep } = await resoudre(b.cp, b.commune, b.insee, b.dep);
    if (!insee || !dep) return json({ erreur: "Commune introuvable" }, 400);

    const annee = new Date().getFullYear();
    let ventes: ReturnType<typeof parseCsv> = [];
    for (const an of [annee, annee - 1, annee - 2]) {
      const u = `https://files.data.gouv.fr/geo-dvf/latest/csv/${an}/communes/${dep}/${insee}.csv`;
      const r = await fetch(u);
      if (!r.ok) continue;
      ventes = ventes.concat(parseCsv(await r.text(), type));
      if (ventes.length > 40) break;
    }
    ventes.sort((a, b2) => (a.date < b2.date ? 1 : -1));
    const m2 = ventes.map((v) => v.m2).sort((a, c) => a - c);
    const q = (p: number) => (m2.length ? m2[Math.min(m2.length - 1, Math.floor(p * m2.length))] : null);
    const prix = ventes.map((v) => v.prix).sort((a, c) => a - c);
    return json({
      insee, dep, type, n: ventes.length,
      median_m2: q(0.5), p25: q(0.25), p75: q(0.75),
      prix_median: prix.length ? prix[Math.floor(prix.length / 2)] : null,
      ventes: ventes.slice(0, 12),
    });
  } catch (e) {
    return json({ erreur: String(e) }, 500);
  }
});
