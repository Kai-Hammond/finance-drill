import { useEffect, useMemo, useState } from "react";
import type { Question, QuestionType } from "../data/schema";
import type { SessionConfig } from "../state/history";

interface Props {
  topics: { topic: string; questions: Question[] }[];
  config: SessionConfig;
  setConfig: (c: SessionConfig) => void;
  poolSize: number;
  onStart: () => void;
}

const TIMES = [60, 120, 300];
const COUNTS = [10, 20, 40];
const TYPES: { id: QuestionType; label: string }[] = [
  { id: "numeric", label: "numeric" },
  { id: "sheet", label: "spreadsheet" },
  { id: "latex", label: "formula" },
  { id: "short", label: "term" },
  { id: "written", label: "written · ai" },
];
const DIFFS = ["any", "easy", "medium", "hard"];

function Check({
  on,
  label,
  count,
  onToggle,
}: {
  on: boolean;
  label: string;
  count?: number;
  onToggle: () => void;
}) {
  return (
    <label className={`check ${on ? "on" : ""}`}>
      <input type="checkbox" checked={on} onChange={onToggle} />
      <span className="box" />
      {label}
      {count !== undefined && <span className="count">{count}</span>}
    </label>
  );
}

/** Which topic groups are expanded: a per-browser convenience, so storage failures are ignored. */
const OPEN_KEY = "finance-drill.open-topics.v1";
function loadOpen(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(OPEN_KEY) ?? "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}
function saveOpen(v: string[]) {
  try {
    localStorage.setItem(OPEN_KEY, JSON.stringify(v));
  } catch {
    /* ignore */
  }
}

export function StartScreen({
  topics,
  config,
  setConfig,
  poolSize,
  onStart,
}: Props) {
  const tagsByTopic = useMemo(
    () =>
      topics.map((t) => {
        const counts = new Map<string, number>();
        t.questions.forEach((q) =>
          q.tags.forEach((tag) => counts.set(tag, (counts.get(tag) ?? 0) + 1)),
        );
        return {
          topic: t.topic,
          questions: t.questions.length,
          tags: [...counts.entries()].sort((a, b) => b[1] - a[1]),
        };
      }),
    [topics],
  );
  const allTags = useMemo(
    () => [...new Set(tagsByTopic.flatMap((t) => t.tags.map(([tag]) => tag)))],
    [tagsByTopic],
  );

  const toggle = <T,>(list: T[], v: T) =>
    list.includes(v) ? list.filter((x) => x !== v) : [...list, v];

  const [open, setOpenState] = useState<string[]>(loadOpen);
  const setOpen = (v: string[]) => {
    setOpenState(v);
    saveOpen(v);
  };
  const allOpen = tagsByTopic.every((t) => open.includes(t.topic));

  /** Select every tag in a group, or clear them all if every one is already selected. */
  const toggleGroup = (tags: string[]) => {
    const all = tags.every((t) => config.tags.includes(t));
    setConfig({
      ...config,
      tags: all
        ? config.tags.filter((t) => !tags.includes(t))
        : [...new Set([...config.tags, ...tags])],
    });
  };

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const tgt = e.target as HTMLElement;
      if (e.key === "Enter" && tgt.tagName !== "BUTTON" && poolSize > 0) {
        e.preventDefault();
        onStart();
      }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onStart, poolSize]);

  return (
    <main className="start">
      <section>
        <div className="section-label">
          topics
          <button onClick={() => setConfig({ ...config, tags: allTags })}>
            all
          </button>
          <button onClick={() => setConfig({ ...config, tags: [] })}>
            none
          </button>
          <button
            onClick={() =>
              setOpen(allOpen ? [] : tagsByTopic.map((t) => t.topic))
            }
          >
            {allOpen ? "collapse" : "expand"}
          </button>
        </div>
        {tagsByTopic.map((t) => {
          const names = t.tags.map(([tag]) => tag);
          const on = names.filter((tag) => config.tags.includes(tag)).length;
          const state =
            on === 0 ? "none" : on === names.length ? "all" : "some";
          const isOpen = open.includes(t.topic);
          return (
            <div
              key={t.topic}
              className={`topic-group ${isOpen ? "open" : ""}`}
            >
              <div className="topic-head">
                <button
                  className="expander"
                  aria-expanded={isOpen}
                  aria-label={`${isOpen ? "Collapse" : "Expand"} ${t.topic}`}
                  onClick={() => setOpen(toggle(open, t.topic))}
                >
                  {isOpen ? "−" : "+"}
                </button>
                <label className={`check group-check ${state}`}>
                  <input
                    type="checkbox"
                    checked={state === "all"}
                    ref={(el) => {
                      if (el) el.indeterminate = state === "some";
                    }}
                    onChange={() => toggleGroup(names)}
                    aria-label={`Select all of ${t.topic}`}
                  />
                  <span className="box" />
                </label>
                <button
                  className="topic-title"
                  onClick={() => setOpen(toggle(open, t.topic))}
                >
                  {t.topic.toLowerCase()}
                </button>
                <span className="count">
                  {on}/{names.length} · {t.questions}q
                </span>
              </div>
              {isOpen && (
                <div className="tags">
                  {t.tags.map(([tag, n]) => (
                    <Check
                      key={tag}
                      on={config.tags.includes(tag)}
                      label={tag.toLowerCase()}
                      count={n}
                      onToggle={() =>
                        setConfig({ ...config, tags: toggle(config.tags, tag) })
                      }
                    />
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </section>

      <section className="options">
        <div>
          <div className="section-label">mode</div>
          <div className="seg">
            <button
              className={config.mode === "time" ? "on" : ""}
              onClick={() =>
                setConfig({ ...config, mode: "time", amount: 120 })
              }
            >
              timed
            </button>
            <button
              className={config.mode === "count" ? "on" : ""}
              onClick={() =>
                setConfig({ ...config, mode: "count", amount: 20 })
              }
            >
              questions
            </button>
          </div>
        </div>
        <div>
          <div className="section-label">
            {config.mode === "time" ? "seconds" : "count"}
          </div>
          <div className="seg">
            {(config.mode === "time" ? TIMES : COUNTS).map((n) => (
              <button
                key={n}
                className={config.amount === n ? "on" : ""}
                onClick={() => setConfig({ ...config, amount: n })}
              >
                {n}
              </button>
            ))}
          </div>
        </div>
        <div>
          <div className="section-label">difficulty</div>
          <div className="seg">
            {DIFFS.map((d, i) => (
              <button
                key={d}
                className={config.difficulty === i ? "on" : ""}
                onClick={() =>
                  setConfig({
                    ...config,
                    difficulty: i as SessionConfig["difficulty"],
                  })
                }
              >
                {d}
              </button>
            ))}
          </div>
        </div>
        <div>
          <div className="section-label">answer types</div>
          <div className="tags">
            {TYPES.map((t) => (
              <Check
                key={t.id}
                on={config.types.includes(t.id)}
                label={t.label}
                onToggle={() =>
                  setConfig({ ...config, types: toggle(config.types, t.id) })
                }
              />
            ))}
          </div>
        </div>
      </section>

      <div className="go">
        <button className="btn" disabled={poolSize === 0} onClick={onStart}>
          start
        </button>
        <span>
          {poolSize > 0 ? (
            <>
              <span className="desk-only">
                <kbd>enter</kbd> ·{" "}
              </span>
              {poolSize} question templates
            </>
          ) : (
            "nothing matches – pick a topic or loosen the filters"
          )}
        </span>
      </div>
    </main>
  );
}
