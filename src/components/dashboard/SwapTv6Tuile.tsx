"use client";

import { useEffect, useRef, useState } from "react";
import { enregistrerSwapTv6 } from "@/services/swapTv6Service";
import IconeTelecommande from "@/components/ui/IconeTelecommande";

/** Tuile Swap TV6 de l'Accueil : simple recensement (pas d'objectif, pas d'anneau). */
export default function SwapTv6Tuile({ nb }: { nb: number }) {
    return (
        <div className="tuile-objectif relative flex items-center gap-3 overflow-hidden rounded-2xl bg-slate-900 px-3 py-2.5" style={{ boxShadow: "0 12px 28px rgba(15,23,42,.18)" }}>
            <div className="pointer-events-none absolute -right-6 -top-8 h-20 w-20 rounded-full blur-2xl" style={{ background: "#d946ef33" }} />
            <span className="relative flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-xl bg-white/10"><IconeTelecommande taille={30} /></span>
            <div className="relative min-w-0 flex-1">
                <p className="truncate text-sm font-black text-white">Swap TV6</p>
                <p className="text-[11px] font-bold text-white/45">Recensement</p>
            </div>
            <p className="relative text-2xl font-black tabular-nums text-white">{nb}</p>
        </div>
    );
}

/** Fenêtre de saisie de l'ID d'un Swap TV6 (ouverte depuis « Déclarer une vente »). */
export function SwapTv6Modal({ conseillerId, onFermer, onEnregistre }: { conseillerId: string; onFermer: () => void; onEnregistre: () => void }) {
    const [idSwap, setIdSwap] = useState("");
    const [enCours, setEnCours] = useState(false);
    const [erreur, setErreur] = useState<string | null>(null);
    const champ = useRef<HTMLInputElement>(null);

    useEffect(() => { const t = setTimeout(() => champ.current?.focus(), 50); return () => clearTimeout(t); }, []);

    async function valider() {
        if (!idSwap.trim() || enCours) return;
        setEnCours(true);
        setErreur(null);
        try {
            await enregistrerSwapTv6(conseillerId, idSwap);
            onEnregistre();
            onFermer();
        } catch (e) {
            setErreur(e instanceof Error ? e.message : "Enregistrement impossible");
        } finally {
            setEnCours(false);
        }
    }

    return (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/60 px-4 backdrop-blur-sm" onClick={() => !enCours && onFermer()}>
            <div className="w-full max-w-sm rounded-[24px] bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
                <IconeTelecommande taille={40} />
                <p className="mt-2 text-lg font-black text-slate-900">Swap TV6</p>
                <p className="text-sm text-slate-500">Saisis l&apos;ID pour le suivi.</p>
                <input
                    ref={champ}
                    value={idSwap}
                    onChange={(e) => setIdSwap(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter") valider(); }}
                    placeholder="ID"
                    maxLength={120}
                    className="mt-4 w-full rounded-xl border-2 border-slate-200 px-4 py-3 text-base font-bold text-slate-900 outline-none focus:border-violet-400 focus:ring-4 focus:ring-violet-100"
                />
                {erreur && <p className="mt-2 text-xs font-bold text-red-600">{erreur}</p>}
                <div className="mt-5 flex gap-3">
                    <button type="button" onClick={onFermer} disabled={enCours} className="flex-1 rounded-xl border-2 border-slate-200 py-3 text-sm font-bold text-slate-500 hover:bg-slate-50 disabled:opacity-40">
                        Annuler
                    </button>
                    <button type="button" onClick={valider} disabled={!idSwap.trim() || enCours} className="flex-1 rounded-xl bg-violet-600 py-3 text-sm font-black text-white shadow-md disabled:opacity-40">
                        {enCours ? "…" : "Valider"}
                    </button>
                </div>
            </div>
        </div>
    );
}
