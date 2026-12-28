/** Reading and rebuilding the Markdown below the frontmatter. */

const INSTRUCTIONS = /^##\s+(instructions|method|directions|steps)\s*:?\s*$/i;
const NOTES = /^##\s+notes\s*:?\s*$/i;

/** Lines of `body`, each marked when it sits inside a fenced code block. */
function readLines(body: string): { text: string; fenced: boolean }[] {
  let open = false;
  return body.split("\n").map((text) => {
    const isFence = /^\s*(```|~~~)/.test(text);
    const fenced = open || isFence;
    if (isFence) open = !open;
    return { text, fenced };
  });
}

export interface BodyParts {
  /** Everything above the instructions: an intro, equipment, and so on. */
  intro: string;
  /** From the instructions heading up to the notes, other sections included. */
  instructions: string;
  /** Everything after the notes heading. */
  notes: string;
}

/**
 * Split a recipe body for the guided editor without dropping any text. Only
 * the leading `# Title` goes, because the title has a field of its own.
 */
export function splitBody(body: string): BodyParts {
  const lines = readLines(body);
  let first = lines.findIndex((line) => line.text.trim() !== "");
  if (first < 0) return { intro: "", instructions: "", notes: "" };
  if (/^#\s+\S/.test(lines[first].text)) first += 1;

  const join = (from: number, to: number) =>
    lines.slice(from, to).map((line) => line.text).join("\n").trim();

  const start = lines.findIndex((line, i) => i >= first && !line.fenced && INSTRUCTIONS.test(line.text));
  const from = start < 0 ? first : start + 1;
  const notesAt = lines.findIndex((line, i) => i >= from && !line.fenced && NOTES.test(line.text));
  const end = notesAt < 0 ? lines.length : notesAt;
  return {
    intro: start < 0 ? "" : join(first, start),
    instructions: join(from, end),
    notes: notesAt < 0 ? "" : join(notesAt + 1, lines.length),
  };
}

export function buildBody(title: string, parts: BodyParts): string {
  const sections = [`# ${title.trim() || "Untitled"}`];
  if (parts.intro.trim()) sections.push(parts.intro.trim());
  sections.push("## Instructions", parts.instructions.trim() || "1. ");
  if (parts.notes.trim()) sections.push("## Notes", parts.notes.trim());
  return sections.join("\n\n") + "\n";
}

export interface CookStep {
  /** Sub-heading the step sits under, such as "For the sauce". */
  section: string | null;
  markdown: string;
}

/**
 * Break the instructions into single steps for cook mode. Numbered steps win,
 * then bullets, then paragraphs, so every recipe gives something to step
 * through.
 */
export function parseSteps(body: string): CookStep[] {
  const lines = readLines(splitBody(body).instructions);
  const isTop = (pattern: RegExp) => lines.some((line) => !line.fenced && pattern.test(line.text));
  const marker = isTop(/^ ?\d+[.)]\s+/) ? /^ ?\d+[.)]\s+/ : isTop(/^ ?[-*+]\s+/) ? /^ ?[-*+]\s+/ : null;

  const steps: CookStep[] = [];
  let section: string | null = null;
  let current: string[] = [];

  function flush(): void {
    const markdown = current.join("\n").trim();
    if (markdown) steps.push({ section, markdown });
    current = [];
  }

  for (const { text, fenced } of lines) {
    const heading = fenced ? null : text.match(/^#{2,6}\s+(.+?)\s*#*$/);
    if (heading) {
      flush();
      section = heading[1].replace(/[*_`]/g, "").replace(/:$/, "");
      continue;
    }
    const startsStep = !fenced && (marker ? marker.test(text) : text.trim() === "");
    if (startsStep) {
      flush();
      current.push(marker ? text.replace(marker, "") : "");
      continue;
    }
    // Continuation lines are indented to line up with the step's text.
    current.push(marker ? text.replace(/^ {1,4}/, "") : text);
  }
  flush();
  return steps;
}

export interface StepTimer {
  label: string;
  seconds: number;
}

const FRACTIONS: Record<string, number> = { "½": 0.5, "¼": 0.25, "¾": 0.75, "⅓": 1 / 3, "⅔": 2 / 3 };

/** Read "2", "1.5", "1/2", "1 1/2", "½" or "1½". Null when it is not a number. */
export function parseAmount(raw: string): number | null {
  const text = raw.trim().replace(/([½¼¾⅓⅔])/, " $1").trim();
  if (/^(\d+(\.\d+)?|\.\d+)$/.test(text)) return Number(text);
  const parts = text.split(/\s+/);
  if (parts.length > 2) return null;
  let total = 0;
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    const fraction = part.match(/^(\d+)\/(\d+)$/);
    if (fraction && Number(fraction[2]) !== 0) total += Number(fraction[1]) / Number(fraction[2]);
    else if (part in FRACTIONS) total += FRACTIONS[part];
    else if (/^\d+$/.test(part) && i === 0 && parts.length === 2) total += Number(part);
    else return null;
  }
  return Math.round(total * 1000) / 1000;
}

const NUMBER = String.raw`\d+\s+\d+\/\d+|\d+\/\d+|\d*\.?\d+\s?[½¼¾⅓⅔]?|[½¼¾⅓⅔]`;
const UNIT = String.raw`hours?|hrs?|minutes?|mins?|seconds?|secs?`;
const DURATION = new RegExp(
  String.raw`(?<![\d./])(${NUMBER})(?:\s*(?:-|–|—|to|or)\s*(${NUMBER}))?[\s-]*(${UNIT})\b` +
    String.raw`(?:\s*(?:and\s+)?(\d+)\s*(minutes?|mins?|seconds?|secs?)\b)?`,
  "gi",
);

function unitSeconds(unit: string): number {
  const first = unit[0].toLowerCase();
  return first === "h" ? 3600 : first === "m" ? 60 : 1;
}

/**
 * Durations mentioned in a step. A range such as "5–7 minutes" times the
 * shorter end, so you go and look before it overcooks.
 */
export function findTimers(step: string): StepTimer[] {
  const timers: StepTimer[] = [];
  for (const match of Array.from(step.matchAll(DURATION))) {
    const amount = parseAmount(match[1]);
    if (amount === null) continue;
    let seconds = amount * unitSeconds(match[3]);
    if (match[4] && unitSeconds(match[5]) < unitSeconds(match[3])) {
      seconds += Number(match[4]) * unitSeconds(match[5]);
    }
    seconds = Math.round(seconds);
    if (seconds < 5 || seconds > 24 * 3600) continue;
    const label = match[0].replace(/\s+/g, " ").trim();
    if (!timers.some((timer) => timer.label === label)) timers.push({ label, seconds });
  }
  return timers;
}
