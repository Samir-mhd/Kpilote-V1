"use client";

import { useEffect, useRef, useState } from "react";
import { compterSwapsDuJour, enregistrerSwapTv6 } from "@/services/swapTv6Service";

/**
 * Tuile Swap TV6 de l'Accueil (même look que les tuiles objectifs) : pas d'objectif,
 * le « +1 » ouvre une case pour saisir l'ID, puis enregistre le swap.
 */
export default function SwapTv6Tuile({ conseillerId, onEnregistre }: { conseillerId: string; onEnregistre?: (msg: string) => void }) {
    const [nb, setNb] = useState(0);
    const [ouvert, setOuvert] = useState(false);
    const [idSwap, setIdSwap] = useState("");
    const [enCours, setEnCours] = useState(false);
    const [erreur, setErreur] = useState<string | null>(null);
    const champ = useRef<HTMLInputElement>(null);

    useEffect(() => {
        if (!conseillerId) return;
        compterSwapsDuJour(conseillerId).then(setNb);
    }, [conseillerId]);

    useEffect(() => { if (ouvert) setTimeout(() => champ.current?.focus(), 50); }, [ouvert]);

    async function valider() {
        if (!idSwap.trim() || enCours) return;
        setEnCours(true);
        setErreur(null);
        try {
            await enregistrerSwapTv6(conseillerId, idSwap);
            setNb((n) => n + 1);
            setOuvert(false);
            setIdSwap("");
            onEnregistre?.("📺 Swap TV6 enregistré");
        } catch (e) {
            setErreur(e instanceof Error ? e.message : "Enregistrement impossible");
        } finally {
            setEnCours(false);
        }
    }

    const C = 2 * Math.PI * 34;
    return (
        <>
            <div className="tuile-objectif relative flex flex-col overflow-hidden rounded-[22px] bg-slate-900 p-3.5 text-left" style={{ boxShadow: "0 12px 28px rgba(15,23,42,.18)" }}>
                <div className="pointer-events-none absolute -right-8 -top-10 h-28 w-28 rounded-full blur-2xl" style={{ background: "#d946ef55" }} />
                <div className="relative flex items-center gap-3">
                    <div className="relative h-[72px] w-[72px] shrink-0">
                        <svg viewBox="0 0 84 84" className="h-full w-full -rotate-90">
                            <circle cx="42" cy="42" r="34" fill="none" strokeWidth="8" stroke="rgba(255,255,255,.14)" />
                            {nb > 0 && <circle cx="42" cy="42" r="34" fill="none" strokeWidth="8" stroke="#d946ef" strokeDasharray={C} strokeDashoffset={0} />}
                        </svg>
                        <span className="absolute inset-0 flex flex-col items-center justify-center">
                            <span className="text-xl leading-none">📺</span>
                            <span className="mt-0.5 text-sm font-black tabular-nums text-white">{nb}</span>
                        </span>
                    </div>
                    <div className="min-w-0">
                        <p className="text-sm font-black leading-tight text-white">Swap TV6</p>
                        <p className="mt-0.5 text-[11px] font-bold text-white/50">{nb > 0 ? `${nb} aujourd’hui` : "Pas d’objectif"}</p>
                    </div>
                </div>
                <button
                    type="button"
                    onClick={() => { setErreur(null); setOuvert(true); }}
                    className="relative mt-3 w-full rounded-xl bg-gradient-to-r from-fuchsia-500 to-pink-400 py-3 text-sm font-black text-white transition-all active:scale-[0.96]"
                    style={{ boxShadow: "0 4px 16px rgba(217,70,239,.35)" }}
                >
                    +1 Swap TV6
                </button>
            </div>

            {ouvert && (
                <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/60 px-4 backdrop-blur-sm" onClick={() => !enCours && setOuvert(false)}>
                    <div className="w-full max-w-sm rounded-[24px] bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
                        <p className="text-3xl">📺</p>
                        <p className="mt-2 text-lg font-black text-slate-900">Swap TV6</p>
                        <p className="text-sm text-slate-500">Saisis l&apos;ID pour le suivi.</p>
                        <input
                            ref={champ}
                            value={idSwap}
                            onChange={(e) => setIdSwap(e.target.value)}
                            onKeyDown={(e) => { if (e.key === "Enter") valider(); }}
                            placeholder="ID"
                            maxLength={120}
                            className="mt-4 w-full rounded-xl border-2 border-slate-200 px-4 py-3 text-base font-bold text-slate-900 outline-none focus:border-fuchsia-400 focus:ring-4 focus:ring-fuchsia-100"
                        />
                        {erreur && <p className="mt-2 text-xs font-bold text-red-600">{erreur}</p>}
                        <div className="mt-5 flex gap-3">
                            <button type="button" onClick={() => setOuvert(false)} disabled={enCours} className="flex-1 rounded-xl border-2 border-slate-200 py-3 text-sm font-bold text-slate-500 hover:bg-slate-50 disabled:opacity-40">
                                Annuler
                            </button>
                            <button type="button" onClick={valider} disabled={!idSwap.trim() || enCours} className="flex-1 rounded-xl bg-gradient-to-r from-fuchsia-500 to-pink-500 py-3 text-sm font-black text-white shadow-md disabled:opacity-40">
                                {enCours ? "…" : "Valider"}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </>
    );
}
