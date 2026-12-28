import type { CookEntry } from "@/lib/recipes";

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

export default function CookHistory({ log, onRemove }: { log: CookEntry[]; onRemove: (entry: CookEntry) => void }) {
  if (log.length === 0) return null;
  const rated = log.filter((entry) => entry.rating !== null);
  const average = rated.reduce((sum, entry) => sum + (entry.rating ?? 0), 0) / rated.length;
  return (
    <section className="panel" aria-labelledby="history-heading">
      <h2 id="history-heading">Cook history</h2>
      <p className="card-meta">
        Cooked {log.length === 1 ? "once" : `${log.length} times`}
        {rated.length > 0 && `, rated ${Math.round(average * 10) / 10} out of 5`}
      </p>
      <ul className="history">
        {log.map((entry) => (
          <li key={entry.id}>
            <div className="history-line">
              <time dateTime={entry.cookedAt} suppressHydrationWarning>
                {formatDate(entry.cookedAt)}
              </time>
              {entry.rating !== null && (
                <span className="stars" role="img" aria-label={`${entry.rating} out of 5`}>
                  {"★".repeat(entry.rating)}
                  <span className="stars-off">{"★".repeat(5 - entry.rating)}</span>
                </span>
              )}
              <button
                type="button"
                className="btn btn-small btn-quiet"
                aria-label={`Remove the cook from ${formatDate(entry.cookedAt)}`}
                onClick={() => onRemove(entry)}
              >
                Remove
              </button>
            </div>
            {entry.note && <p>{entry.note}</p>}
          </li>
        ))}
      </ul>
    </section>
  );
}
