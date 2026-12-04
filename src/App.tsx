import { useCallback, useMemo, useState } from 'react';
import { loadBundled, type LoadedTopic } from './data/bundled';
import { cacheDriveBank, clearDriveCache, DRIVE_BANK_PATH, DRIVE_CLIENT_ID, loadFromDrive, readDriveCache } from './data/drive';
import { validateBank } from './data/validate';
import type { QuestionType } from './data/schema';
import { DrillScreen } from './components/DrillScreen';
import { ResultsScreen } from './components/ResultsScreen';
import { StartScreen } from './components/StartScreen';
import { isTouch, keepKeyboard, KEEPER_ID } from './components/inputs';
import {
  loadHistory,
  loadPrefs,
  savePrefs,
  saveSession,
  summarize,
  type AnswerRecord,
  type SessionConfig,
  type SessionRecord,
} from './state/history';

type Screen = 'start' | 'drill' | 'results';
type Source = { kind: 'bundled' } | { kind: 'drive'; at: number };

function initialBank(): { topics: LoadedTopic[]; source: Source } {
  const cached = readDriveCache();
  if (cached?.topics?.length) {
    const topics = cached.topics
      .map((t) => ({ ...t, questions: validateBank({ questions: t.questions }, t.file).questions }))
      .filter((t) => t.questions.length);
    if (topics.length) return { topics, source: { kind: 'drive', at: cached.at } };
  }
  return { topics: loadBundled(), source: { kind: 'bundled' } };
}

const ALL_TYPES: QuestionType[] = ['numeric', 'sheet', 'latex', 'short', 'written'];
const DEFAULT_CONFIG: SessionConfig = { mode: 'time', amount: 120, difficulty: 0, tags: [], types: ALL_TYPES };
/** Saved prefs remember which types existed when they were saved, so new types start switched on. */
const KNOWN_KEY = 'knownTypes';

export default function App() {
  const [{ topics, source }, setBank] = useState(initialBank);
  const [screen, setScreen] = useState<Screen>('start');
  const [config, setConfigState] = useState<SessionConfig>(() => {
    const prefs = loadPrefs(DEFAULT_CONFIG) as SessionConfig & { [KNOWN_KEY]?: QuestionType[] };
    const known = prefs[KNOWN_KEY] ?? ['numeric', 'sheet', 'latex'];
    prefs.types = [...prefs.types, ...ALL_TYPES.filter((t) => !known.includes(t) && !prefs.types.includes(t))];
    // first run: everything selected
    if (!prefs.tags.length) prefs.tags = [...new Set(topics.flatMap((t) => t.questions.flatMap((q) => q.tags)))];
    return prefs;
  });
  const [history, setHistory] = useState<SessionRecord[]>(loadHistory);
  const [last, setLast] = useState<{ session: SessionRecord | null; answers: AnswerRecord[] }>({ session: null, answers: [] });
  const [driveState, setDriveState] = useState<{ busy: boolean; msg: string }>({ busy: false, msg: '' });
  const [runId, setRunId] = useState(0);

  const setConfig = (c: SessionConfig) => {
    setConfigState(c);
    savePrefs({ ...c, [KNOWN_KEY]: ALL_TYPES });
  };

  const pool = useMemo(
    () =>
      topics
        .flatMap((t) => t.questions)
        .filter(
          (q) =>
            q.tags.some((t) => config.tags.includes(t)) &&
            config.types.includes(q.type) &&
            (config.difficulty === 0 || q.difficulty === config.difficulty),
        ),
    [topics, config],
  );

  const start = useCallback(() => {
    if (!pool.length) return;
    // on phones, open the keyboard inside this tap so the first answer box gets it
    if (isTouch()) keepKeyboard();
    setRunId((n) => n + 1);
    setScreen('drill');
  }, [pool]);

  const onFinish = useCallback(
    (answers: AnswerRecord[], durationMs: number) => {
      if (!answers.length) {
        setScreen('start');
        return;
      }
      const s = summarize(answers, durationMs, config);
      setHistory(saveSession(s));
      setLast({ session: s, answers });
      setScreen('results');
    },
    [config],
  );

  const connectDrive = async () => {
    setDriveState({ busy: true, msg: 'connecting to drive…' });
    try {
      const { topics: t, problems } = await loadFromDrive();
      cacheDriveBank(t);
      setBank({ topics: t, source: { kind: 'drive', at: Date.now() } });
      const n = t.reduce((s, x) => s + x.questions.length, 0);
      setDriveState({ busy: false, msg: `loaded ${n} questions${problems.length ? ` · ${problems.length} skipped (see console)` : ''}` });
      problems.forEach((p) => console.warn(p));
    } catch (e) {
      setDriveState({ busy: false, msg: (e as Error).message });
    }
  };

  const useBundled = () => {
    clearDriveCache();
    setBank({ topics: loadBundled(), source: { kind: 'bundled' } });
    setDriveState({ busy: false, msg: '' });
  };

  const lastSession = history[history.length - 1];

  return (
    <div className={`app screen-${screen}`}>
      <input id={KEEPER_ID} className="kb-keeper" aria-hidden="true" tabIndex={-1} inputMode="decimal" autoComplete="off" />
      <header className="topbar">
        <button className="brand" onClick={() => setScreen('start')} aria-label="Home">
          finance/drill<span className="cursor">_</span>
        </button>
        {screen === 'drill' ? (
          <span className="desk-only">
            <kbd>enter</kbd> submit · <kbd>shift</kbd>+<kbd>enter</kbd> skip · <kbd>esc</kbd> end
          </span>
        ) : (
          lastSession && (
            <span>
              last · {Math.round(lastSession.accuracy * 100)}% · {lastSession.cpm.toFixed(1)} cpm
            </span>
          )
        )}
      </header>

      {screen === 'start' && <StartScreen topics={topics} config={config} setConfig={setConfig} poolSize={pool.length} onStart={start} />}
      {screen === 'drill' && <DrillScreen key={runId} pool={pool} config={config} onFinish={onFinish} onQuit={() => setScreen('start')} />}
      {screen === 'results' && (
        <ResultsScreen session={last.session} answers={last.answers} history={history} onAgain={start} onMenu={() => setScreen('start')} />
      )}

      <footer className="footer">
        <span>
          bank: {source.kind === 'drive' ? `google drive / ${DRIVE_BANK_PATH}` : 'bundled seed'} · {topics.reduce((s, t) => s + t.questions.length, 0)} questions
          {driveState.msg && ` · ${driveState.msg}`}
        </span>
        {screen === 'start' && (
          <span style={{ display: 'flex', gap: 16 }}>
            {DRIVE_CLIENT_ID ? (
              <button onClick={connectDrive} disabled={driveState.busy}>
                {source.kind === 'drive' ? 'refresh from drive' : 'load from google drive'}
              </button>
            ) : (
              <span title="Set VITE_GOOGLE_CLIENT_ID to enable">drive not configured</span>
            )}
            {source.kind === 'drive' && <button onClick={useBundled}>use bundled</button>}
          </span>
        )}
      </footer>
    </div>
  );
}
