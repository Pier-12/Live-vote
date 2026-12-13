export type Results = {
  total: number;
  counts?: number[];
  words?: { word: string; count: number }[];
  answers?: string[];
};

type Props = {
  type: string;
  options: string[];
  results: Results | null;
};

// Tout est rendu par React (échappé) : les réponses des participants ne sont jamais interprétées comme du HTML.
export default function ResultsView({ type, options, results }: Props) {
  const total = results?.total ?? 0;

  if (type === "qcm" || type === "poll") {
    return (
      <ul className="space-y-3">
        {options.map((label, i) => {
          const count = results?.counts?.[i] ?? 0;
          const pct = total ? Math.round((count / total) * 100) : 0;
          return (
            <li key={i}>
              <div className="flex justify-between text-sm">
                <span className="font-medium">{label}</span>
                <span className="text-slate-500">
                  {count} · {pct} %
                </span>
              </div>
              <div className="mt-1 h-3 overflow-hidden rounded-full bg-slate-100">
                <div className="h-full rounded-full bg-indigo-500 transition-all duration-500" style={{ width: `${pct}%` }} />
              </div>
            </li>
          );
        })}
      </ul>
    );
  }

  if (type === "wordcloud") {
    const words = results?.words ?? [];
    const max = Math.max(1, ...words.map((w) => w.count));
    if (words.length === 0) return <p className="text-sm text-slate-500">Aucun mot pour l&apos;instant.</p>;
    return (
      <div className="flex flex-wrap items-baseline justify-center gap-x-5 gap-y-2 py-2">
        {words.map((w) => (
          <span
            key={w.word}
            className="font-semibold text-indigo-600 transition-all"
            style={{ fontSize: `${16 + Math.round(40 * (w.count / max))}px` }}
          >
            {w.word}
          </span>
        ))}
      </div>
    );
  }

  const answers = results?.answers ?? [];
  if (answers.length === 0) return <p className="text-sm text-slate-500">Aucune réponse pour l&apos;instant.</p>;
  return (
    <ul className="space-y-2">
      {answers.map((a, i) => (
        <li key={i} className="break-words rounded-md bg-slate-100 px-3 py-2 text-sm">
          {a}
        </li>
      ))}
    </ul>
  );
}
