interface Props {
  /** Short line above the title. */
  eyebrow: string;
  title: string;
  sub?: string;
  /** Sits beside the title on desktop and below it on phones. */
  children?: React.ReactNode;
}

/**
 * The page masthead: a ruled mono label, a big title, and an amber period. A
 * title that already ends in punctuation gets that mark in amber instead.
 */
export default function PageHead({ eyebrow, title, sub, children }: Props) {
  const own = title.match(/[?!.]$/)?.[0];
  return (
    <div className="masthead">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h1 className="page-title">
          {own ? title.slice(0, -1) : title}
          {own ? <span>{own}</span> : <span aria-hidden="true">.</span>}
        </h1>
        {sub && <p className="page-sub">{sub}</p>}
      </div>
      {children}
    </div>
  );
}
