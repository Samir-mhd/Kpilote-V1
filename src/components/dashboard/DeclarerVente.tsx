"use client";

import { useEffect, useState } from "react";
import IconeTelecommande from "@/components/ui/IconeTelecommande";

export type ChoixVente = { produit: string; nom: string; emoji: string; multiple: boolean };
export type GroupeChoix = { titre: string; grand?: boolean; choix: ChoixVente[] };

/**
 * Accueil conseiller : bouton « Déclarer une vente » (sombre, néon violet) qui ouvre la fenêtre
 * « Qu'as-tu vendu ? ». Un ou plusieurs produits ; à partir de 2 articles combinables = vente combo.
 * La sélection et la validation restent gérées par la page (même parcours de vente qu'avant).
 */
export default function DeclarerVente({
    groupes, choisis, quantite, onBasculer, onQuantite, onVider, onValider, libelleValider, combo, onSwapTv6,
}: {
    groupes: GroupeChoix[];
    choisis: string[];
    quantite: (produit: string) => number;
    onBasculer: (produit: string) => void;
    onQuantite: (produit: string, n: number) => void;
    onVider: () => void;
    onValider: () => void;
    libelleValider: string;
    combo: boolean;
    /** Swap TV6 : pas dans la vente, ouvre directement la saisie de l'ID. */
    onSwapTv6?: () => void;
}) {
    const [ouvert, setOuvert] = useState(false);

    useEffect(() => {
        if (!ouvert) return;
        const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") fermer(); };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    });

    function fermer() { setOuvert(false); onVider(); }

    const apercu = groupes.flatMap((g) => g.choix).slice(0, 5);

    return (
        <>
            <button
                type="button"
                onClick={() => setOuvert(true)}
                className="declarer-neon group relative w-full overflow-hidden rounded-[26px] bg-gradient-to-br from-slate-900 via-slate-900 to-[#1e1240] px-5 py-5 text-left text-white transition-transform active:scale-[.99] sm:px-6"
            >
                <span className="pointer-events-none absolute -left-12 -top-16 h-44 w-44 rounded-full bg-violet-600/40 blur-3xl" />
                <span className="pointer-events-none absolute -bottom-24 right-20 h-44 w-44 rounded-full bg-fuchsia-600/20 blur-3xl" />
                <span className="pointer-events-none absolute inset-0 rounded-[26px] ring-1 ring-inset ring-white/10" />
                <span className="relative flex items-center gap-4 sm:gap-5">
                    <span className="declarer-plus flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500 to-violet-700 text-4xl font-black leading-none text-white sm:h-16 sm:w-16 sm:text-5xl">+</span>
                    <span className="min-w-0 flex-1">
                        <span className="declarer-texte block text-2xl font-black leading-none tracking-tight sm:text-3xl">Déclarer une vente</span>
                        <span className="mt-1.5 block text-sm font-semibold text-white/55">
                            Un ou plusieurs produits · <span className="font-black text-violet-300">combo dès 2 🎁</span>
                        </span>
                    </span>
                    <span className="hidden shrink-0 items-center -space-x-2 md:flex" aria-hidden="true">
                        {apercu.map((c) => (
                            <span key={c.produit} className="flex h-11 w-11 items-center justify-center rounded-full bg-slate-800 text-xl ring-2 ring-slate-900">{c.emoji}</span>
                        ))}
                    </span>
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-violet-600 text-xl font-black shadow-[0_6px_16px_rgba(124,58,237,.5)] transition-transform group-hover:translate-x-1" aria-hidden="true">→</span>
                </span>
            </button>

            {ouvert && (
                <div className="fixed inset-0 z-[70] flex items-end justify-center bg-slate-950/55 backdrop-blur-sm" onClick={fermer}>
                    <div
                        role="dialog"
                        aria-label="Qu'as-tu vendu ?"
                        className="declarer-feuille max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-t-[32px] bg-white p-5 pb-6 shadow-2xl sm:p-6"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="mx-auto mb-4 h-1.5 w-14 rounded-full bg-slate-200" />
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-2xl font-black text-slate-900">Qu&apos;as-tu vendu ?</p>
                            <span className="text-sm font-bold text-slate-400">Touche un ou plusieurs produits</span>
                        </div>

                        {groupes.filter((g) => g.choix.length > 0 || (g.titre === "Suivis" && onSwapTv6)).map((g) => (
                            <div key={g.titre}>
                                <p className="mb-2 mt-4 text-[11px] font-black uppercase tracking-[0.22em] text-slate-400">{g.titre}</p>
                                <div className={`grid gap-3 ${g.grand ? "grid-cols-3" : g.titre === "Upsell" ? "grid-cols-2" : "grid-cols-2 sm:grid-cols-3"}`}>
                                    {g.choix.map((c) => {
                                        const on = choisis.includes(c.produit);
                                        const n = quantite(c.produit);
                                        return (
                                            <div
                                                key={c.produit}
                                                role="button"
                                                tabIndex={0}
                                                aria-pressed={on}
                                                onClick={() => onBasculer(c.produit)}
                                                onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onBasculer(c.produit); } }}
                                                className={`relative flex cursor-pointer select-none items-center justify-center rounded-[22px] font-black transition-all active:scale-[.98] ${
                                                    g.grand ? "flex-col px-2 py-6" : "gap-3 px-4 py-4"
                                                } ${on ? "bg-violet-50 text-violet-900 ring-[3px] ring-violet-600" : "bg-white text-slate-800 ring-2 ring-slate-200 hover:ring-slate-300"}`}
                                            >
                                                {on && <span className="absolute right-3 top-3 flex h-7 w-7 items-center justify-center rounded-full bg-violet-600 text-sm text-white">✓</span>}
                                                <span className={g.grand ? "text-5xl" : "text-3xl"}>{c.emoji}</span>
                                                <span className={g.grand ? "mt-2 text-xl sm:text-2xl" : "text-lg"}>{c.nom}</span>
                                                {on && c.multiple && (
                                                    <span className="mt-2 inline-flex items-center gap-2 rounded-full bg-white px-1.5 py-1 text-lg text-slate-900 ring-1 ring-violet-200" onClick={(e) => e.stopPropagation()}>
                                                        <button type="button" aria-label={`Un ${c.nom} de moins`} disabled={n <= 1} onClick={() => onQuantite(c.produit, n - 1)} className="flex h-9 w-9 items-center justify-center rounded-full bg-violet-100 text-violet-700 disabled:opacity-30">−</button>
                                                        <span className="w-5 text-center tabular-nums">{n}</span>
                                                        <button type="button" aria-label={`Un ${c.nom} de plus`} onClick={() => onQuantite(c.produit, n + 1)} className="flex h-9 w-9 items-center justify-center rounded-full bg-violet-100 text-violet-700">+</button>
                                                    </span>
                                                )}
                                            </div>
                                        );
                                    })}
                                    {g.titre === "Suivis" && onSwapTv6 && (
                                        <button
                                            type="button"
                                            onClick={() => { setOuvert(false); onVider(); onSwapTv6(); }}
                                            className="flex items-center justify-center gap-3 rounded-[22px] bg-white px-4 py-4 text-lg font-black text-slate-800 ring-2 ring-slate-200 hover:ring-slate-300"
                                        >
                                            <IconeTelecommande taille={34} />Swap TV6
                                        </button>
                                    )}
                                </div>
                            </div>
                        ))}

                        <div className="mt-5 flex items-center gap-3">
                            <button type="button" onClick={fermer} className="rounded-2xl px-6 py-4 text-base font-bold text-slate-500 ring-2 ring-slate-200 hover:bg-slate-50">
                                Annuler
                            </button>
                            <button
                                type="button"
                                disabled={choisis.length === 0}
                                onClick={() => { setOuvert(false); onValider(); }}
                                className="flex-1 rounded-2xl bg-violet-600 py-4 text-lg font-black text-white shadow-lg transition-all hover:bg-violet-700 disabled:opacity-40 sm:text-xl"
                            >
                                {choisis.length === 0 ? "Choisis un produit" : `${libelleValider}${combo ? " 🎁" : ""}`}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            <style>{`
                @keyframes declarerNeon {
                    0%,100% { box-shadow: 0 0 0 2px #a78bfa, 0 0 14px 2px rgba(167,139,250,.55), 0 0 38px 6px rgba(124,58,237,.35), 0 16px 36px rgba(15,23,42,.3); }
                    50%     { box-shadow: 0 0 0 2px #c4b5fd, 0 0 22px 4px rgba(196,181,253,.7), 0 0 56px 12px rgba(139,92,246,.45), 0 16px 36px rgba(15,23,42,.3); }
                }
                .declarer-neon { animation: declarerNeon 2.6s ease-in-out infinite; }
                .declarer-texte { text-shadow: 0 0 10px rgba(196,181,253,.55), 0 0 24px rgba(139,92,246,.45); }
                .declarer-plus { box-shadow: 0 0 0 1px rgba(255,255,255,.25), 0 0 16px rgba(167,139,250,.9), 0 0 32px rgba(124,58,237,.6); animation: declarerRespire 2.4s ease-in-out infinite; }
                @keyframes declarerRespire { 0%,100% { transform: scale(1); } 50% { transform: scale(1.05); } }
                @keyframes declarerMonte { from { transform: translateY(40px); opacity: 0; } to { transform: none; opacity: 1; } }
                .declarer-feuille { animation: declarerMonte .35s cubic-bezier(.34,1.56,.64,1) both; }
                @media (prefers-reduced-motion: reduce) { .declarer-neon, .declarer-plus, .declarer-feuille { animation: none; } }
            `}</style>
        </>
    );
}
