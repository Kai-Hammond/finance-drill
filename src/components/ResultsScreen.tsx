import { useEffect, useMemo } from 'react';
import type { AnswerRecord, SessionRecord } from '../state/history';
import { HistoryChart } from './HistoryChart';
import { RichText } from './Tex';

interface Props {
  session: SessionRecord | null;
  answers: AnswerRecord[];
  history: SessionRecord[];
  onAgain: () => void;
  onMenu: () => void;
}

const pct = (v: number) => `${Math.round(v * 100)}%`;
const day = (t: number) => new Date(t).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

export function ResultsScreen({ session, answers, history, onAgain, onMenu }: Props) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === 'Enter' && (e.target as HTMLElement).tagName !== 'BUTTON') {
        e.preventDefault();
        onAgain();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        onMenu();
      }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onAgain, onMenu]);

  const byTag = useMemo(() => {
    const m = new Map<string, { n: number; ok: number }>();
    answers.forEach((a) =>
      a.tags.forEach((t) => {
        const cur = m.get(t) ?? { n: 0, ok: 0 };
        cur.n++;
        if (a.correct) cur.ok++;
        m.set(t, cur);
      }),
    );
    return [...m.entries()].sort((a, b) => a[1].ok / a[1].n - b[1].ok / b[1].n);
  }, [answers]);

  const recent = history.slice(-30);
  const misses = answers.filter((a) => !a.correct).slice(0, 6);

  return (
    <main className="results">
      {session ? (
        <section className="stats">
          <div className="stat">
            <div className="label">accuracy</div>
            <div className="value">{pct(session.accuracy)}</div>
          </div>
          <div className="stat">
            <div className="label">correct / min</div>
            <div className="value">{session.cpm.toFixed(1)}</div>
          </div>
          <div className="stat minor">
            <div className="label">answered</div>
            <div className="value">
              {session.correct}/{session.total}
            </div>
          </div>
          <div className="stat minor">
            <div className="label">avg time</div>
            <div className="value">{(session.avgMs / 1000).toFixed(1)}s</div>
          </div>
          <div className="stat minor">
            <div className="label">best streak</div>
            <div className="value">{session.bestStreak}</div>
          </div>
        </section>
      ) : (
        <div className="empty-note">no answers this round.</div>
      )}

      {byTag.length > 0 && (
        <section>
          <div className="section-label">by topic (weakest first)</div>
          <div className="breakdown">
            {byTag.map(([tag, s]) => (
              <div className="row" key={tag}>
                <span>{tag.toLowerCase()}</span>
                <b>
                  {s.ok}/{s.n}
                </b>
              </div>
            ))}
          </div>
        </section>
      )}

      {misses.length > 0 && (
        <section>
          <div className="section-label">missed</div>
          <div className="misses">
            {misses.map((m, i) => (
              <div key={i}>
                <span className="q">
                  <RichText text={m.prompt.length > 110 ? m.prompt.slice(0, 107) + '…' : m.prompt} />
                </span>{' '}
                → <RichText text={m.expected} />
              </div>
            ))}
          </div>
        </section>
      )}

      {recent.length > 1 ? (
        <section className="charts">
          <HistoryChart title="accuracy · last sessions" points={recent.map((s) => ({ label: day(s.at), value: s.accuracy }))} format={pct} domain={[0, 1]} />
          <HistoryChart title="correct per minute · last sessions" points={recent.map((s) => ({ label: day(s.at), value: s.cpm }))} format={(v) => v.toFixed(1)} />
        </section>
      ) : (
        <div className="empty-note">history charts appear after your second session.</div>
      )}

      <div className="go">
        <button className="btn" onClick={onAgain}>
          again
        </button>
        <button className="btn ghost" onClick={onMenu}>
          menu
        </button>
        <span className="desk-only">
          <kbd>enter</kbd> again · <kbd>esc</kbd> menu
        </span>
      </div>
    </main>
  );
}
