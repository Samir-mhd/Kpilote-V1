/**
 * Swap TV6 (table swap_tv6, sql/swap_tv6.sql) : déclaré depuis l'Accueil conseiller avec l'ID
 * saisi, suivi dans Outils → Suivi Swap TV6 (case « vérifié »).
 * Pas un acte commercial : n'entre dans aucun total, classement ni variable.
 */
import { supabase } from "@/lib/supabase";

export type SwapTv6 = {
    id: string;
    conseiller_id: string;
    id_swap: string;
    verifie: boolean;
    verifie_le: string | null;
    created_at: string;
};

export async function enregistrerSwapTv6(conseillerId: string, idSwap: string): Promise<void> {
    const { error } = await supabase.from("swap_tv6").insert({ conseiller_id: conseillerId, id_swap: idSwap.trim() });
    if (error) throw new Error(error.message);
}

/** Nombre de Swap TV6 déclarés aujourd'hui par le conseiller (0 si la table n'existe pas encore). */
export async function compterSwapsDuJour(conseillerId: string): Promise<number> {
    const debut = new Date();
    debut.setHours(0, 0, 0, 0);
    const { count, error } = await supabase
        .from("swap_tv6")
        .select("id", { count: "exact", head: true })
        .eq("conseiller_id", conseillerId)
        .gte("created_at", debut.toISOString());
    return error ? 0 : count ?? 0;
}

/** Swaps depuis `depuis` (null = tout), du plus récent au plus ancien. `null` si la table n'existe pas. */
export async function listerSwapsTv6(depuis: Date | null): Promise<SwapTv6[] | null> {
    let q = supabase.from("swap_tv6").select("*").order("created_at", { ascending: false }).limit(2000);
    if (depuis) q = q.gte("created_at", depuis.toISOString());
    const { data, error } = await q;
    if (error) return null;
    return (data ?? []) as SwapTv6[];
}

export async function marquerSwapVerifie(id: string, verifie: boolean): Promise<void> {
    const { error } = await supabase
        .from("swap_tv6")
        .update({ verifie, verifie_le: verifie ? new Date().toISOString() : null })
        .eq("id", id);
    if (error) throw new Error(error.message);
}
