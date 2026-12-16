import type { VerdictKind } from '../data/types';

const P = { fill: 'none', stroke: 'currentColor', strokeWidth: 2.5, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

export function VerdictGlyph({ kind }: { kind: VerdictKind }) {
  return (
    <svg width="40" height="40" viewBox="0 0 40 40" aria-hidden="true" focusable="false" {...P}>
      {kind === 'provider' && (<><rect x="9" y="22" width="22" height="9" rx="3" /><path d="M14 22V13M26 22V13" /></>)}
      {kind === 'mobile' && (<><rect x="14" y="9" width="12" height="22" rx="3" /><path d="M18 27h4" /></>)}
      {kind === 'site' && (<><circle cx="20" cy="20" r="10" /><path d="M13 27L27 13" /></>)}
      {kind === 'ip' && <path d="M17 11l-3 18M26 11l-3 18M11 17h18M11 24h18" />}
      {kind === 'cert' && (<><rect x="11" y="19" width="18" height="12" rx="2" /><path d="M15 19v-5h10v5" /></>)}
      {kind === 'service' && (<><rect x="10" y="10" width="20" height="8" rx="2" /><rect x="10" y="22" width="20" height="8" rx="2" /></>)}
      {kind === 'unknown' && (
        <text x="20" y="29" textAnchor="middle" fontFamily="Tektur, sans-serif" fontWeight="700" fontSize="28" fill="currentColor" stroke="none">?</text>
      )}
      {kind === 'ok' && <path d="M11 21l7 7 12-15" />}
      {kind === 'local' && (<><rect x="10" y="11" width="20" height="14" rx="2" /><path d="M7 30h26" /></>)}
    </svg>
  );
}

export function StateGlyph({ state }: { state: 'pending' | 'running' | 'done' | 'failed' | 'skipped' }) {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true" focusable="false" fill="none" strokeLinecap="round" strokeLinejoin="round">
      {state === 'pending' && <circle cx="10" cy="10" r="9" stroke="currentColor" strokeWidth="2" />}
      {state === 'skipped' && <circle cx="10" cy="10" r="9" stroke="currentColor" strokeWidth="2" strokeDasharray="3 3" />}
      {state === 'running' && (<><circle cx="10" cy="10" r="9" stroke="currentColor" strokeWidth="2" /><circle cx="10" cy="10" r="4" fill="currentColor" /></>)}
      {state === 'done' && (<><circle cx="10" cy="10" r="10" fill="currentColor" /><path d="M5.5 10.5l3 3 6-7" stroke="var(--text-on-accent)" strokeWidth="2.5" /></>)}
      {state === 'failed' && (<><circle cx="10" cy="10" r="10" fill="currentColor" /><path d="M7 7l6 6M13 7l-6 6" stroke="var(--text-on-accent)" strokeWidth="2.5" /></>)}
    </svg>
  );
}
