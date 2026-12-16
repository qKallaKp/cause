import { KIND_TONE, type Scenario } from '../data/types';
import { fill } from '../data/scenarios';
import { VerdictGlyph } from './icons';
import { ConfidenceMeter, Ticks } from './ui';

export function VerdictCard({ s, site }: { s: Scenario; site: string }) {
  const tone = KIND_TONE[s.kind];
  return (
    <article className={`verdict tone-${tone}${s.kind === 'unknown' ? ' is-dashed' : ''}`} aria-labelledby="verdict-title">
      <Ticks />
      <div className="verdict-inner">
        <div className="verdict-head">
          <span className="verdict-glyph"><VerdictGlyph kind={s.kind} /></span>
          <div className="verdict-titles">
            <h1 id="verdict-title" className="t-verdict">{fill(s.title, site)}</h1>
            <p className="t-owner">{fill(s.owner, site)}</p>
            <ConfidenceMeter level={s.confidence} />
          </div>
        </div>
        <p className="t-body">{fill(s.why, site)}</p>
        <hr className="verdict-rule" />
        <p className="t-mono muted">Что делать</p>
        <p className="t-body">{fill(s.todo, site)}</p>
      </div>
    </article>
  );
}
