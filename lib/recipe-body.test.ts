import { describe, expect, it } from "vitest";
import { buildBody, findTimers, parseAmount, parseSteps, splitBody } from "./recipe-body";

const FULL = `# Stew

My aunt's version.

## Equipment

- Dutch oven

## Instructions

1. Brown the beef.
2. Simmer for 2 hours.

## Storage

Keeps 3 days.

## Notes

- Better tomorrow.

## Wine

Something red.
`;

describe("splitBody and buildBody", () => {
  it("gives back exactly what went in", () => {
    expect(buildBody("Stew", splitBody(FULL))).toBe(FULL);
  });

  it("puts text above the instructions in the intro", () => {
    const { intro, instructions, notes } = splitBody(FULL);
    expect(intro).toContain("My aunt's version.");
    expect(intro).toContain("- Dutch oven");
    expect(instructions).toContain("Keeps 3 days.");
    expect(notes).toContain("Something red.");
  });

  it("keeps notes that come before the instructions, without doubling them", () => {
    const body = "# A\n\n## Notes\n\n- First\n\n## Instructions\n\n1. Go\n";
    expect(buildBody("A", splitBody(body))).toBe(body);
  });

  it("treats a body without headings as instructions", () => {
    expect(splitBody("# A\n\nJust fry it.\n")).toEqual({ intro: "", instructions: "Just fry it.", notes: "" });
    expect(splitBody("")).toEqual({ intro: "", instructions: "", notes: "" });
  });
});

describe("parseSteps", () => {
  it("splits numbered steps and keeps their extra lines and section", () => {
    const steps = parseSteps(
      "## Instructions\n\n### For the sauce\n\n1. Melt butter.\n\n   Do not brown it.\n   - Low heat\n2. Whisk.\n\n### To finish\n\n1. Serve.\n\n## Notes\n\n1. Not a step.\n",
    );
    expect(steps.map((s) => s.section)).toEqual(["For the sauce", "For the sauce", "To finish"]);
    expect(steps[0].markdown).toBe("Melt butter.\n\nDo not brown it.\n- Low heat");
    expect(steps[1].markdown).toBe("Whisk.");
  });

  it("falls back to bullets, then paragraphs", () => {
    expect(parseSteps("## Method\n\n- Chop\n- Fry\n").map((s) => s.markdown)).toEqual(["Chop", "Fry"]);
    expect(parseSteps("Chop it.\n\nFry it.\nStir.\n").map((s) => s.markdown)).toEqual(["Chop it.", "Fry it.\nStir."]);
  });
});

describe("findTimers", () => {
  it.each([
    ["Simmer for 10 minutes.", 600],
    ["Fry 5-7 min per side", 300],
    ["Bake 1 hour 30 minutes", 5400],
    ["Bake 1 hour and 15 minutes", 4500],
    ["Roast for 1 1/2 hours", 5400],
    ["Roast for 1½ hours", 5400],
    ["Blanch 30 seconds", 30],
    ["Rest for 2 to 3 hours", 7200],
    ["A 20-minute simmer", 1200],
    ["Cook 2.5 minutes", 150],
  ])("%s", (text, seconds) => {
    expect(findTimers(text).map((t) => t.seconds)).toEqual([seconds]);
  });

  it("finds several and ignores everything else", () => {
    expect(findTimers("Boil 8 minutes, then rest 2 minutes.").map((t) => t.seconds)).toEqual([480, 120]);
    expect(findTimers("Heat oven to 200 degrees. Add 2 cups milk and 3 minced cloves.")).toEqual([]);
  });
});

describe("parseAmount", () => {
  it("reads decimals and fractions", () => {
    expect(["2", "1.5", "1/2", "1 1/2", "½", "1½"].map(parseAmount)).toEqual([2, 1.5, 0.5, 1.5, 0.5, 1.5]);
    expect(["lots", "", "1/0", "2 3", "1-2"].map(parseAmount)).toEqual([null, null, null, null, null]);
  });
});
