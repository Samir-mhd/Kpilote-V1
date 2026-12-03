/**
 * Récap mensuel conseiller : archive consultable depuis Profil ("Mes récaps"), un mois passé
 * à la fois. Spiderhome exclu (historisation, pas un acte commercial), comme partout ailleurs.
 */
import { supabase } from "@/lib/supabase";
import { fetchToutesLesLignes } from "@/utils/supabasePaging";
import { PRODUITS_ORDRE, PRODUITS_HORS_TOTAL_CLASSEMENT, COMBOS_DANS_TOTAL, ProduitCode } from "@/utils/produits";
import { getRealiseVentesCombo } from "@/services/variableConseiller";
import { getObjectifsMoisMatrice } from "@/services/matriceObjectifsData";

const MOIS_FR = [
    "Janvier", "Février", "Mars", "Avril", "Mai", "Juin",
    "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre",
];

export type MoisDisponible = { valeur: string; label: string };

export type RecapMensuel = {
    mois: string;
    label: string;
    totalVentes: number;
    totalObjectif: number;
    tauxGlobal: number;
    parProduit: { code: string; label: string; emoji: string; nombre: number; objectif: number; taux: number }[];
    meilleurJour: { date: string; nombre: number } | null;
    joursActifs: number;
    /** Actes commerciaux, même périmètre que le classement : hors Avis Google / Récap Co, + McAfee Mobile et Assurance essentielle. */
    totalActes: number;
    /** Avis Google + Récap Co (Quali) — jamais appelés "ventes". */
    totalQuali: number;
    combos: { mcafee_mobile: number; assurance_essentielle: number; canal_plus: number };
};

/** KPILOTE n'a pas de données pertinentes avant ce mois — jamais affiché, même si nbMois le permettrait. */
const PREMIER_MOIS_RECAP = "2026-07";

/** Les `nbMois` derniers mois révolus (mois en cours exclu), du plus récent au plus ancien, jamais avant `PREMIER_MOIS_RECAP`. */
export function getMoisDisponibles(nbMois = 12): MoisDisponible[] {
    const now = new Date();
    const result: MoisDisponible[] = [];
    for (let i = 1; i <= nbMois; i++) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const valeur = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
        if (valeur < PREMIER_MOIS_RECAP) break;
        result.push({ valeur, label: `${MOIS_FR[d.getMonth()]} ${d.getFullYear()}` });
    }
    return result;
}

export async function getRecapMensuel(conseillerId: string, mois: string): Promise<RecapMensuel> {
    const [annee, m] = mois.split("-").map(Number);
    const debut = new Date(annee, m - 1, 1);
    const fin = new Date(annee, m, 0, 23, 59, 59);

    const [rows, objectifsRows] = await Promise.all([
        fetchToutesLesLignes((from, to) =>
            supabase
                .from("ventes")
                .select("created_at, quantite, produits(code)")
                .eq("conseiller_id", conseillerId)
                .gte("created_at", debut.toISOString())
                .lte("created_at", fin.toISOString())
                .order("created_at", { ascending: true })
                .range(from, to)
        ),
        supabase.from("objectifs_mensuels").select("objectif, produits(code)").eq("conseiller_id", conseillerId),
    ]);
    const finJour = `${annee}-${String(m).padStart(2, "0")}-${String(fin.getDate()).padStart(2, "0")}`;
    const combos = await getRealiseVentesCombo(conseillerId, `${mois}-01`, finJour).catch(() => ({ mcafee_mobile: 0, assurance_essentielle: 0, canal_plus: 0 }));

    // objectifs_mensuels ne garde que l'objectif EN COURS (une ligne par produit, réécrite chaque
    // mois par la matrice). Pour un mois révolu, on recalcule depuis la matrice de ce mois-là.
    const objectifParCode: Record<string, number> = {};
    (objectifsRows.data ?? []).forEach((o: any) => {
        const code = (Array.isArray(o.produits) ? o.produits[0] : o.produits)?.code;
        if (code) objectifParCode[code] = o.objectif ?? 0;
    });
    const maintenant = new Date();
    const moisEnCours = `${maintenant.getFullYear()}-${String(maintenant.getMonth() + 1).padStart(2, "0")}`;
    if (mois !== moisEnCours) {
        const matrice = await getObjectifsMoisMatrice(conseillerId, `${mois}-01`).catch(() => null);
        if (matrice) Object.assign(objectifParCode, matrice);
    }

    const parJour: Record<string, number> = {};
    const parProduitCount: Record<string, number> = {};
    let total = 0;
    let totalQuali = 0;

    rows.forEach((v: any) => {
        const code = (Array.isArray(v.produits) ? v.produits[0] : v.produits)?.code;
        if (!code || code === "spiderhome") return;
        const q = v.quantite ?? 1;
        total += q;
        if (PRODUITS_HORS_TOTAL_CLASSEMENT.includes(code as ProduitCode)) totalQuali += q;
        parProduitCount[code] = (parProduitCount[code] ?? 0) + q;
        const d = new Date(v.created_at); // jour local (pas UTC : une vente à 0h30 reste sur le bon jour)
        const jour = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
        parJour[jour] = (parJour[jour] ?? 0) + q;
    });

    let meilleurJour: { date: string; nombre: number } | null = null;
    Object.entries(parJour).forEach(([date, nombre]) => {
        if (!meilleurJour || nombre > meilleurJour.nombre) meilleurJour = { date, nombre };
    });

    const parProduit = PRODUITS_ORDRE
        .filter((p) => p.code !== "spiderhome")
        .map((p) => {
            const nombre = parProduitCount[p.code] ?? 0;
            const objectif = objectifParCode[p.code] ?? 0;
            const taux = objectif > 0 ? Math.round((nombre / objectif) * 100) : 0;
            return { code: p.code, label: p.label, emoji: p.emoji, nombre, objectif, taux };
        });

    const totalObjectif = parProduit.reduce((t, p) => t + p.objectif, 0);
    const tauxGlobal = totalObjectif > 0 ? Math.round((total / totalObjectif) * 100) : 0;

    return {
        mois,
        label: `${MOIS_FR[m - 1]} ${annee}`,
        totalVentes: total,
        totalObjectif,
        tauxGlobal,
        parProduit,
        meilleurJour,
        joursActifs: Object.keys(parJour).length,
        totalActes: total - totalQuali + COMBOS_DANS_TOTAL.reduce((t, c) => t + (combos[c] ?? 0), 0),
        totalQuali,
        combos,
    };
}
