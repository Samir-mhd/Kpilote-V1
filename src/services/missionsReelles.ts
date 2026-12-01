import { getObjectifsMensuels } from "@/services/objectifs";
import { getVentesDuJour, getVentesDuMois, getVentesDepuisLundi } from "@/services/stats";
import { getJoursTravail, getJoursTravailPlage, jourStr } from "@/services/planningService";
import { getObjectifsSemaineFiges } from "@/services/objectifsSemaineFiges";
import { getCoeffRecapCommercial } from "@/services/recapCommercialConfig";
import { getCoeffAvisGoogle } from "@/services/avisGoogleConfig";
import { getRealiseVentesComboMoisCourant, getRealiseVentesCombo, RealiseVentesCombo } from "@/services/variableConseiller";
import { calculerObjectifs, EtatObjectif } from "@/engine/objectifEngine";
import { periodeSemaineEffective } from "@/utils/periodes";
import { PRODUITS_ORDRE, type ProduitCode } from "@/utils/produits";
import { supabase } from "@/lib/supabase";

/** McAfee Mobile, Assurance essentielle, Canal+ : pas de ligne dans `ventes` (déclarés via les
 *  questions de rebond des ventes combo, pas comme un acte "produit" classique) — leur réalisé
 *  vient de getRealiseVentesComboMoisCourant() à la place. Visibles uniquement sur la vue
 *  Objectifs (getMissionsCompletes), jamais sur l'Accueil (getMissionsReelles et le Cerebro
 *  Check du matin les excluent tous les deux — aucune correction manuelle possible pour ces
 *  3 items, leur réalisé ne vient pas de la table `ventes`). */
export const CODES_VENTES_COMBO = ["mcafee_mobile", "assurance_essentielle", "canal_plus"] as const;

/** Nom affiché → code produit. Priorité au mapping canonique (le nom affiché peut diverger
 *  du code réel en base, ex. "Récap Co" affiché mais code resté "recap_commercial"). */
export function codeDepuisNom(nom: string): string {
    const connu = PRODUITS_ORDRE.find((p) => p.label === nom)?.code;
    if (connu) return connu;
    return nom.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\+/g, " plus").replace(/ /g, "_");
}

type ProduitLie = { nom: string; code: string };
type ObjectifSupabase = { objectif: number; produits: ProduitLie | ProduitLie[] | null };
type VenteSupabase = { quantite: number; produits: ProduitLie | ProduitLie[] | null };

function getProduit(produits: ProduitLie | ProduitLie[] | null) {
    if (!produits) return null;
    return Array.isArray(produits) ? produits[0] : produits;
}

export function couleurProduit(produit: string): string {
    if (produit === "Box")                   return "bg-green-500";
    if (produit === "Forfaits")              return "bg-blue-500";
    if (produit === "Téléphones")            return "bg-purple-500";
    if (produit === "McAfee")                return "bg-orange-500";
    if (produit === "Avis Google")           return "bg-yellow-500";
    if (produit === "Récap Co")              return "bg-teal-500";
    if (produit === "Spiderhome")            return "bg-sky-500";
    if (produit === "McAfee Mobile")         return "bg-amber-500";
    if (produit === "Assurance Essentielle") return "bg-rose-500";
    if (produit === "Canal+")                return "bg-indigo-500";
    return "bg-red-500";
}

export function couleurGradientProduit(produit: string): string {
    if (produit === "Box")                   return "from-green-500 to-emerald-400";
    if (produit === "Forfaits")              return "from-blue-500 to-cyan-400";
    if (produit === "Téléphones")            return "from-purple-500 to-violet-400";
    if (produit === "McAfee")                return "from-orange-500 to-amber-400";
    if (produit === "Avis Google")           return "from-yellow-500 to-amber-400";
    if (produit === "Récap Co")              return "from-teal-500 to-emerald-400";
    if (produit === "Spiderhome")            return "from-sky-500 to-cyan-400";
    if (produit === "McAfee Mobile")         return "from-amber-500 to-orange-400";
    if (produit === "Assurance Essentielle") return "from-rose-500 to-red-400";
    if (produit === "Canal+")                return "from-indigo-500 to-violet-400";
    return "from-red-500 to-rose-400";
}

// ─── Type complet avec toutes les données du moteur ──────────────────────────

export type MissionComplete = {
    produit: string;
    objectifMensuel: number;
    objectifJour: number;
    realise: number;
    resteAFaire: number;
    progression: number;
    projectionFinMois: number;
    etat: EtatObjectif;
    couleur: string;
    couleurGradient: string;
    message: string;
};

// ─── Calcul brut partagé ─────────────────────────────────────────────────────

type VentesGetter = (id: string) => Promise<VenteSupabase[]>;

async function calcul(
    conseillerId: string,
    annee: number,
    mois: number,
    ventesGetter: VentesGetter = getVentesDuMois,
    excludeCodes: readonly string[] = []
) {
    const exclude = new Set(excludeCodes);
    const [objectifsBruts, ventes, joursTravail, coeffRecap, coeffAvisGoogle, realiseCombo] = await Promise.all([
        getObjectifsMensuels(conseillerId) as Promise<ObjectifSupabase[]>,
        ventesGetter(conseillerId) as Promise<VenteSupabase[]>,
        getJoursTravail(conseillerId, annee, mois),
        getCoeffRecapCommercial(),
        getCoeffAvisGoogle(),
        getRealiseVentesComboMoisCourant(conseillerId),
    ]);
    const objectifs = objectifsBruts.filter((o) => !exclude.has(getProduit(o.produits)?.code ?? ""));

    const { travailles: joursTravailles, restants: joursRestants } = joursTravail;

    const inputs = objectifs.map((objectif) => {
        const produitObjectif = getProduit(objectif.produits);
        const produitNom = produitObjectif?.nom ?? "Produit";
        const produitCode = produitObjectif?.code ?? "";

        const realise = (CODES_VENTES_COMBO as readonly string[]).includes(produitCode)
            ? (realiseCombo[produitCode as keyof RealiseVentesCombo] ?? 0)
            : ventes
                .filter((v) => getProduit(v.produits)?.code === produitCode)
                .reduce((t, v) => t + v.quantite, 0);

        // Spiderhome, Récap commercial et Avis Google : objectif mensuel auto = coeff × total jours planifiés du mois
        const objectifMensuel =
            produitCode === "spiderhome" ? 25 * (joursTravailles + joursRestants)
            : produitCode === "recap_commercial" ? coeffRecap * (joursTravailles + joursRestants)
            : produitCode === "avis_google" ? Math.round(coeffAvisGoogle * (joursTravailles + joursRestants))
            : objectif.objectif;

        return { produit: produitNom, objectifMensuel, realise, joursTravailles, joursRestants };
    });

    // Produit sans objectif ce mois-ci (ex. pas de profil Téléphone) et rien de vendu : il ne
    // concerne pas ce conseiller → ni carte, ni objectif. Réapparaît s'il en vend quand même.
    return calculerObjectifs(inputs.filter((i) => i.objectifMensuel > 0 || i.realise > 0));
}

// ─── API publique ─────────────────────────────────────────────────────────────

/**
 * Vue simplifiée (dashboard principal) :
 * - objectif = objectif du jour, dynamique, recalé sur l'objectif SEMAINE figé (jamais sur le
 *   mois) : (objectif semaine − réalisé de la semaine avant aujourd'hui) ÷ jours planifiés
 *   restants de la semaine. Spiderhome garde son propre calcul auto (hors de cette cascade).
 * - realise = ventes d'AUJOURD'HUI uniquement → repart à 0 chaque matin
 */
/** avecCombos : ajoute McAfee Mobile et Assurance essentielle (marqués sansCarte) pour qu'ils
 *  comptent dans les totaux "actes du jour" de l'Accueil, sans avoir de carte. */
/** avecCanal (Accueil uniquement) : ajoute aussi Canal+ (sansCarte + horsTotal : affiché dans les
 *  objectifs du jour, jamais compté dans les actes du jour). */
export async function getMissionsReelles(conseillerId: string, avecCombos = false, avecCanal = false) {
    const now   = new Date();
    const annee = now.getFullYear();
    const mois  = now.getMonth() + 1;
    // Semaine tronquée aux bornes du mois : ne chevauche jamais un changement de mois.
    const { debut, fin } = periodeSemaineEffective(now);

    const aujourdhuiStr = jourStr(now);
    const debutSemaineStr = jourStr(debut);
    const [resultats, ventesJour, objSemaineParConseiller, ventesSemaine, joursRestantsSemaine, planifieAujourdhui, comboJour, comboSemaine] = await Promise.all([
        // Ventes combo : jamais de carte sur l'Accueil. Avec avecCombos, McAfee Mobile et Assurance
        // essentielle sont calculés (pour les totaux) ; Canal+ reste toujours exclu.
        calcul(conseillerId, annee, mois, getVentesDuMois, avecCombos ? (avecCanal ? [] : ["canal_plus"]) : CODES_VENTES_COMBO),
        getVentesDuJour(conseillerId),
        getObjectifsSemaineFiges([conseillerId], debut, fin),
        getVentesDepuisLundi(conseillerId, debut),
        getJoursTravailPlage(conseillerId, now, fin), // jours planifiés restants de la semaine, aujourd'hui inclus
        getJoursTravailPlage(conseillerId, now, now), // 0 si off / formation / congés aujourd'hui
        avecCombos ? getRealiseVentesCombo(conseillerId, aujourdhuiStr, aujourdhuiStr).catch(() => null) : Promise.resolve(null),
        avecCombos ? getRealiseVentesCombo(conseillerId, debutSemaineStr, aujourdhuiStr).catch(() => null) : Promise.resolve(null),
    ]);
    // Pas planifié aujourd'hui : aucun objectif du jour, le reste se répartit sur les prochains jours planifiés.
    const travailleAujourdhui = planifieAujourdhui > 0;

    // Index des ventes d'aujourd'hui par code produit
    const realiseJour: Record<string, number> = {};
    (ventesJour as any[]).forEach((v) => {
        const p = Array.isArray(v.produits) ? v.produits[0] : v.produits;
        if (p?.code) realiseJour[p.code] = (realiseJour[p.code] ?? 0) + (v.quantite ?? 1);
    });

    // Index des ventes depuis lundi par code produit (inclut aujourd'hui)
    const realiseSemaine: Record<string, number> = {};
    (ventesSemaine as any[]).forEach((v) => {
        const p = Array.isArray(v.produits) ? v.produits[0] : v.produits;
        if (p?.code) realiseSemaine[p.code] = (realiseSemaine[p.code] ?? 0) + (v.quantite ?? 1);
    });

    // Ventes combo : réalisé lu dans variable_actes_jour (pas de ligne dans la table ventes).
    if (comboJour) CODES_VENTES_COMBO.forEach((c) => { realiseJour[c] = comboJour[c] ?? 0; });
    if (comboSemaine) CODES_VENTES_COMBO.forEach((c) => { realiseSemaine[c] = comboSemaine[c] ?? 0; });

    const objSemaine = objSemaineParConseiller[conseillerId] ?? {};

    return resultats.map((m) => {
        const code = codeDepuisNom(m.produit);
        const realiseAujourdhui = realiseJour[code] ?? 0;

        if (code === "spiderhome" || code === "recap_commercial") {
            return {
                produit:  m.produit,
                objectif: travailleAujourdhui ? m.objectifJour : 0, // Hors cascade semaine, calcul auto mensuel (coeff × jours) inchangé
                realise:  realiseAujourdhui,
                couleur:  couleurProduit(m.produit),
                message:  m.message,
                dernierJourSemaine: false,
            };
        }

        const objectifSemaineFixe   = objSemaine[code as ProduitCode] ?? 0;
        const realiseAvantAujourdhui = Math.max((realiseSemaine[code] ?? 0) - realiseAujourdhui, 0);
        const resteSemaine          = Math.max(objectifSemaineFixe - realiseAvantAujourdhui, 0);
        const objectifJour          = joursRestantsSemaine > 0 ? Math.ceil(resteSemaine / joursRestantsSemaine) : resteSemaine;

        return {
            produit:  m.produit,
            objectif: travailleAujourdhui ? objectifJour : 0,
            realise:  realiseAujourdhui, // ventes d'aujourd'hui = 0 au début de chaque journée
            couleur:  couleurProduit(m.produit),
            message:  m.message,
            // Reste de la semaine figée entièrement compressé sur aujourd'hui — le jour suivant
            // appartient à une autre semaine figée (recalcul indépendant), pas de lissage possible.
            dernierJourSemaine: joursRestantsSemaine === 1,
            sansCarte: (CODES_VENTES_COMBO as readonly string[]).includes(code),
            // Canal+ compte dans les actes du jour depuis le 01/12/2026 (plus aucun produit hors total ici).
            horsTotal: false,
        };
    });
}

/** Vue complète (page Résultats : projections, état, historique) — ventes du MOIS entier.
 *  excludeCodes : utilisé par le Cerebro Check du matin pour retirer McAfee Mobile/Assurance
 *  essentielle/Canal+ (pas de correction manuelle possible, leur réalisé ne vient pas de `ventes`). */
export async function getMissionsCompletes(conseillerId: string, excludeCodes: readonly string[] = []): Promise<MissionComplete[]> {
    const now = new Date();
    const resultats = await calcul(conseillerId, now.getFullYear(), now.getMonth() + 1, getVentesDuMois, excludeCodes);

    return resultats.map((m) => ({
        produit: m.produit,
        objectifMensuel: m.objectifMensuel,
        objectifJour: m.objectifJour,
        realise: m.realise,
        resteAFaire: m.resteAFaire,
        progression: m.progression,
        projectionFinMois: m.projectionFinMois,
        etat: m.etat,
        couleur: couleurProduit(m.produit),
        couleurGradient: couleurGradientProduit(m.produit),
        message: m.message,
    }));
}

/** Produits exclus de l'historique mensuel : historisation (Spiderhome) ou suivis sans prime,
 *  pas de vrais actes commerciaux (Récap Co, Avis Google). */
const CODES_HORS_HISTORIQUE = new Set(["spiderhome", "recap_commercial", "avis_google"]);

const LABELS_VENTES_COMBO: Record<(typeof CODES_VENTES_COMBO)[number], string> = {
    mcafee_mobile: "McAfee Mobile",
    assurance_essentielle: "Assurance Essentielle",
    canal_plus: "Canal+",
};

/** Ventes d'un mois précis par produit (historique).
 *  Filtre par created_at si la colonne existe, sinon retourne vide pour les mois passés. */
export async function getVentesParMois(
    conseillerId: string,
    annee: number,
    mois: number
): Promise<Record<string, number>> {
    const dernierJour = new Date(annee, mois, 0).getDate();
    const jourDebut = `${annee}-${String(mois).padStart(2, "0")}-01`;
    const jourFin = `${annee}-${String(mois).padStart(2, "0")}-${String(dernierJour).padStart(2, "0")}`;

    const [{ data, error }, combo] = await Promise.all([
        supabase
            .from("ventes")
            .select("quantite, produits(nom, code)")
            .eq("conseiller_id", conseillerId)
            .gte("created_at", `${jourDebut}T00:00:00.000Z`)
            .lte("created_at", `${jourFin}T23:59:59.999Z`),
        getRealiseVentesCombo(conseillerId, jourDebut, jourFin).catch(() => null),
    ]);

    // Colonne created_at absente → retour vide (pas d'historique possible)
    if (error) return {};

    const result: Record<string, number> = {};
    (data ?? []).forEach((row: any) => {
        const produit = Array.isArray(row.produits) ? row.produits[0] : row.produits;
        if (produit?.code && CODES_HORS_HISTORIQUE.has(produit.code)) return;
        if (produit?.nom) result[produit.nom] = (result[produit.nom] ?? 0) + row.quantite;
    });

    if (combo) {
        CODES_VENTES_COMBO.forEach((code) => {
            const n = combo[code];
            if (n > 0) result[LABELS_VENTES_COMBO[code]] = n;
        });
    }

    return result;
}

/** Classement de tous les conseillers.
 *  Filtre par created_at si disponible, sinon classement sur toutes les ventes. */
export async function getClassementMois(annee: number, mois: number) {
    const dernierJour = new Date(annee, mois, 0).getDate();
    const debut = `${annee}-${String(mois).padStart(2, "0")}-01T00:00:00.000Z`;
    const fin = `${annee}-${String(mois).padStart(2, "0")}-${String(dernierJour).padStart(2, "0")}T23:59:59.999Z`;

    const { data: conseillers } = await supabase.from("conseillers").select("id, nom");

    // Tentative avec filtre date (inclut le code produit pour exclure Spiderhome)
    let { data: ventes, error } = await supabase
        .from("ventes")
        .select("conseiller_id, quantite, produits(code)")
        .gte("created_at", debut)
        .lte("created_at", fin);

    // Fallback sans filtre si created_at absent
    if (error && error.message?.includes("created_at")) {
        const fallback = await supabase.from("ventes").select("conseiller_id, quantite, produits(code)");
        ventes = fallback.data;
    }

    const totaux: Record<string, { id: string; nom: string; ventes: number }> = {};
    (conseillers ?? []).forEach((c: any) => { totaux[c.id] = { id: c.id, nom: c.nom, ventes: 0 }; });
    (ventes ?? []).forEach((v: any) => {
        const code = (Array.isArray(v.produits) ? v.produits[0] : v.produits)?.code;
        if (code === "spiderhome") return; // historisation, pas un acte commercial
        if (totaux[v.conseiller_id]) totaux[v.conseiller_id].ventes += v.quantite;
    });

    return Object.values(totaux).sort((a, b) => b.ventes - a.ventes);
}

/** Ventes d'aujourd'hui (pour notifications/coach).
 *  Retourne le total toutes ventes si created_at absent. */
export async function getVentesAujourdhui(conseillerId: string): Promise<number> {
    const now = new Date();
    const debut = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
    const fin = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59).toISOString();

    const { data, error } = await supabase
        .from("ventes")
        .select("quantite")
        .eq("conseiller_id", conseillerId)
        .gte("created_at", debut)
        .lte("created_at", fin);

    if (error && error.message?.includes("created_at")) {
        // Fallback : total général
        const { data: all } = await supabase.from("ventes").select("quantite").eq("conseiller_id", conseillerId);
        return (all ?? []).reduce((t: number, v: any) => t + v.quantite, 0);
    }

    return (data ?? []).reduce((t: number, v: any) => t + v.quantite, 0);
}
