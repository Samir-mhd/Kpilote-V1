/** Télécommande (Swap TV6) — il n'existe pas d'émoji télécommande, d'où ce petit dessin. */
export default function IconeTelecommande({ taille = 28, className = "" }: { taille?: number; className?: string }) {
    return (
        <svg width={taille} height={taille} viewBox="0 0 32 32" className={className} role="img" aria-label="Télécommande">
            <rect x="9" y="2" width="14" height="28" rx="6" fill="#334155" />
            <rect x="9" y="2" width="14" height="28" rx="6" fill="none" stroke="#0f172a" strokeWidth="1.2" />
            <circle cx="16" cy="8" r="2.4" fill="#ef4444" />
            <circle cx="16" cy="15" r="3.6" fill="#64748b" />
            <circle cx="16" cy="15" r="1.5" fill="#cbd5e1" />
            <circle cx="13" cy="21.5" r="1.3" fill="#cbd5e1" />
            <circle cx="19" cy="21.5" r="1.3" fill="#cbd5e1" />
            <circle cx="13" cy="25.5" r="1.3" fill="#cbd5e1" />
            <circle cx="19" cy="25.5" r="1.3" fill="#cbd5e1" />
        </svg>
    );
}
