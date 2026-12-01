"use client";

/**
 * Outils → Suivi Swap TV6 : les Swap TV6 déclarés depuis l'Accueil (date, conseiller, ID),
 * avec une case « vérifié ». Même page côté conseiller et manager (/manager/outils/swap-tv6).
 */
import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { listerSwapsTv6, marquerSwapVerifie, type SwapTv6 } from "@/services/swapTv6Service";
import IconeTelecommande from "@/components/ui/IconeTelecommande";

type Periode = "mois" | "precedent" | "tout";
const PERIODES: { id: Periode; label: string }[] = [
    { id: "mois", label: "Ce mois" },
    { id: "precedent", label: "Mois dernier" },
    { id: "tout", label: "Tout" },
];
type Filtre = "tous" | "a_verifier" | "verifies";

function bornes(p: Periode): { debut: Date | null; fin: Date | null } {
    const n = new Date();
    if (p === "mois") return { debut: new Date(n.getFullYear(), n.getMonth(), 1), fin: null };
    if (p === "precedent") return { debut: new Date(n.getFullYear(), n.getMonth() - 1, 1), fin: new Date(n.getFullYear(), n.getMonth(), 1) };
    return { debut: null, fin: null };
}

const fmtDate = (iso: string) =>
    new Date(iso).toLocaleString("fr-FR", { weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

function Contenu() {
    const sp = useSearchParams();
    const manager = usePathname().startsWith("/manager");
    const qs = sp.get("id") ? `?id=${encodeURIComponent(sp.get("id")!)}&nom=${encodeURIComponent(sp.get("nom") ?? "")}` : "";
    const [periode, setPeriode] = useState<Periode>("mois");
    const [filtre, setFiltre] = useState<Filtre>("tous");
    const [conseiller, setConseiller] = useState<string>("");
    const [swaps, setSwaps] = useState<SwapTv6[] | null | undefined>(undefined);
    const [noms, setNoms] = useState<Record<string, string>>({});
    const [erreur, setErreur] = useState<string | null>(null);

    useEffect(() => {
        supabase.from("conseillers").select("id, nom").then(({ data }) => {
            setNoms(Object.fromEntries((data ?? []).map((c: { id: string; nom: string }) => [c.id, c.nom])));
        });
    }, []);

    useEffect(() => {
        let actif = true;
        const { debut, fin } = bornes(periode);
        listerSwapsTv6(debut).then((l) => {
            if (!actif) return;
            setSwaps(l === null ? null : l.filter((s) => !fin || new Date(s.created_at) < fin));
        });
        return () => { actif = false; };
    }, [periode]);

    const visibles = useMemo(() => (swaps ?? []).filter((s) =>
        (filtre === "tous" || (filtre === "verifies" ? s.verifie : !s.verifie)) && (!conseiller || s.conseiller_id === conseiller)), [swaps, filtre, conseiller]);
    const nbAVerifier = (swaps ?? []).filter((s) => !s.verifie).length;
    const conseillersPresents = useMemo(() => [...new Set((swaps ?? []).map((s) => s.conseiller_id))]
        .map((id) => ({ id, nom: noms[id] ?? "—" })).sort((a, b) => a.nom.localeCompare(b.nom)), [swaps, noms]);

    async function basculer(s: SwapTv6) {
        const suivant = !s.verifie;
        setErreur(null);
        setSwaps((l) => l?.map((x) => (x.id === s.id ? { ...x, verifie: suivant, verifie_le: suivant ? new Date().toISOString() : null } : x)));
        try {
            await marquerSwapVerifie(s.id, suivant);
        } catch (e) {
            setSwaps((l) => l?.map((x) => (x.id === s.id ? s : x)));
            setErreur(e instanceof Error ? e.message : "Mise à jour impossible");
        }
    }

    return (
        <div className="space-y-6 pb-10">
            <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <Link href={manager ? "/manager/outils" : `/dashboard/outils${qs}`} className="text-[11px] font-black uppercase tracking-[0.25em] text-violet-500 hover:underline">Outils</Link>
                    <h1 className="flex items-center gap-2 text-3xl font-black text-slate-900"><IconeTelecommande taille={34} /> Suivi Swap TV6</h1>
                    <p className="mt-1 text-sm text-slate-500">Les Swap TV6 déclarés depuis l&apos;Accueil, avec leur ID. Coche « Vérifié » une fois contrôlé.</p>
                </div>
                <div className="flex gap-1 rounded-2xl bg-white p-1.5 shadow-[0_4px_16px_rgba(15,23,42,.06)]">
                    {PERIODES.map((p) => (
                        <button key={p.id} onClick={() => { if (p.id !== periode) { setSwaps(undefined); setPeriode(p.id); } }}
                            className={`rounded-xl px-4 py-2 text-sm font-black transition-all ${periode === p.id ? "bg-slate-900 text-white shadow" : "text-slate-500 hover:bg-slate-100"}`}>
                            {p.label}
                        </button>
                    ))}
                </div>
            </div>

            {swaps === undefined ? (
                <div className="flex h-48 items-center justify-center"><div className="h-8 w-8 animate-spin rounded-full border-4 border-violet-600 border-t-transparent" /></div>
            ) : swaps === null ? (
                <div className="rounded-[24px] bg-amber-50 p-6 text-sm font-semibold text-amber-800 ring-1 ring-amber-200">
                    Le suivi n&apos;est pas encore activé : la table <code>swap_tv6</code> doit être créée dans Supabase (script <code>sql/swap_tv6.sql</code>).
                </div>
            ) : (
                <>
                    <div className="flex flex-wrap items-center gap-2">
                        {([["tous", `Tous (${swaps.length})`], ["a_verifier", `À vérifier (${nbAVerifier})`], ["verifies", `Vérifiés (${swaps.length - nbAVerifier})`]] as const).map(([id, l]) => (
                            <button key={id} onClick={() => setFiltre(id)}
                                className={`rounded-full px-4 py-2 text-sm font-black transition-all ${filtre === id ? "bg-slate-900 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"}`}>
                                {l}
                            </button>
                        ))}
                        {conseillersPresents.length > 1 && (
                            <select value={conseiller} onChange={(e) => setConseiller(e.target.value)}
                                className="ml-auto rounded-full bg-white px-4 py-2 text-sm font-bold text-slate-700 ring-1 ring-slate-200 outline-none">
                                <option value="">Tous les conseillers</option>
                                {conseillersPresents.map((c) => <option key={c.id} value={c.id}>{c.nom}</option>)}
                            </select>
                        )}
                    </div>

                    {erreur && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm font-bold text-red-600">{erreur}</p>}

                    <div className="carte-accueil overflow-hidden rounded-[24px] border-2 border-slate-900 bg-white">
                        {visibles.length === 0 ? (
                            <p className="py-12 text-center text-sm font-semibold text-slate-400">Aucun Swap TV6 sur cette période.</p>
                        ) : (
                            <table className="w-full text-left text-sm">
                                <thead className="bg-slate-50 text-[11px] font-black uppercase tracking-wider text-slate-400">
                                    <tr>
                                        <th className="px-4 py-3">Date</th>
                                        <th className="px-4 py-3">Conseiller</th>
                                        <th className="px-4 py-3">ID</th>
                                        <th className="px-4 py-3 text-center">Vérifié</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {visibles.map((s) => (
                                        <tr key={s.id} className={`border-t border-slate-100 ${s.verifie ? "bg-emerald-50/40" : ""}`}>
                                            <td className="whitespace-nowrap px-4 py-3 font-semibold tabular-nums text-slate-600">{fmtDate(s.created_at)}</td>
                                            <td className="px-4 py-3 font-black text-slate-900">{noms[s.conseiller_id] ?? "—"}</td>
                                            <td className="px-4 py-3 font-mono text-[13px] font-bold text-slate-800 break-all">{s.id_swap}</td>
                                            <td className="px-4 py-3 text-center">
                                                <label className="inline-flex cursor-pointer items-center gap-2">
                                                    <input type="checkbox" checked={s.verifie} onChange={() => basculer(s)}
                                                        className="h-6 w-6 cursor-pointer accent-emerald-600" aria-label={`Swap ${s.id_swap} vérifié`} />
                                                    {s.verifie && s.verifie_le && (
                                                        <span className="hidden text-[11px] font-semibold text-emerald-700 sm:inline">
                                                            le {new Date(s.verifie_le).toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit" })}
                                                        </span>
                                                    )}
                                                </label>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        )}
                    </div>
                </>
            )}
        </div>
    );
}

export default function SuiviSwapTv6Page() {
    return <Suspense><Contenu /></Suspense>;
}
