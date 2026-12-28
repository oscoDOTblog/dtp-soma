import { describeSource } from "@/lib/recipes";

/** "From seriouseats.com", linked when the source is a web address. */
export default function SourceLink({ source }: { source: string | null }) {
  const described = describeSource(source);
  if (!described) return null;
  return (
    <span className="source-line">
      From{" "}
      {described.href ? (
        <a href={described.href} target="_blank" rel="noopener noreferrer">
          {described.label}
        </a>
      ) : (
        described.label
      )}
    </span>
  );
}
