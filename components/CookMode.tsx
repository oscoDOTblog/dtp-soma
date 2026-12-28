"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Markdown from "./Markdown";
import { Ingredient, Recipe, formatQuantity } from "@/lib/recipes";
import { StepTimer, findTimers, parseSteps, splitBody } from "@/lib/recipe-body";

interface RunningTimer {
  id: number;
  label: string;
  step: number;
  endsAt: number;
}

interface Props {
  recipe: Recipe;
  ingredients: Ingredient[];
  servings: number;
  checked: Set<number>;
  onToggleIngredient: (index: number) => void;
  onCooked: () => void;
  onClose: () => void;
}

/** Ask the device not to dim while cooking. The lock drops when the tab is hidden, so take it again. */
function useScreenAwake(): boolean {
  const [awake, setAwake] = useState(false);
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    let stopped = false;
    async function request(): Promise<void> {
      if (!("wakeLock" in navigator) || document.visibilityState !== "visible") return;
      try {
        const next = await navigator.wakeLock.request("screen");
        if (stopped) return void next.release();
        lock = next;
        setAwake(true);
        next.addEventListener("release", () => setAwake(false));
      } catch {
        // Low battery or not allowed. Cooking still works.
      }
    }
    const onVisible = () => void request();
    void request();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopped = true;
      document.removeEventListener("visibilitychange", onVisible);
      void lock?.release();
    };
  }, []);
  return awake;
}

function clock(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = String(total % 60).padStart(2, "0");
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, "0")}:${seconds}` : `${minutes}:${seconds}`;
}

const RING_FOR_MS = 60_000;

export default function CookMode({
  recipe,
  ingredients,
  servings,
  checked,
  onToggleIngredient,
  onCooked,
  onClose,
}: Props) {
  const steps = useMemo(() => parseSteps(recipe.bodyMarkdown), [recipe.bodyMarkdown]);
  const { intro, notes } = useMemo(() => splitBody(recipe.bodyMarkdown), [recipe.bodyMarkdown]);
  // Screen 0 gathers ingredients, then one screen per step, then the finish.
  const last = steps.length + 1;
  const [screen, setScreen] = useState(0);
  const [timers, setTimers] = useState<RunningTimer[]>([]);
  const [now, setNow] = useState(() => Date.now());
  const audio = useRef<AudioContext | null>(null);
  const nextId = useRef(1);
  const content = useRef<HTMLDivElement>(null);
  const awake = useScreenAwake();

  const ringing = timers.some((t) => now >= t.endsAt && now < t.endsAt + RING_FOR_MS);

  const go = useCallback((to: number) => setScreen(Math.min(last, Math.max(0, to))), [last]);

  const close = useCallback(() => {
    const running = timers.filter((t) => t.endsAt > Date.now()).length;
    if (running > 0 && !window.confirm("Leaving cook mode stops your timers. Leave?")) return;
    onClose();
  }, [timers, onClose]);

  useEffect(() => {
    if (timers.length === 0) return;
    const tick = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(tick);
  }, [timers.length]);

  useEffect(() => {
    if (!ringing) return;
    function ring(): void {
      navigator.vibrate?.([200, 100, 200]);
      const ctx = audio.current;
      if (!ctx) return;
      void ctx.resume();
      [0, 0.25].forEach((offset) => {
        const tone = ctx.createOscillator();
        const volume = ctx.createGain();
        tone.frequency.value = 880;
        volume.gain.setValueAtTime(0.25, ctx.currentTime + offset);
        volume.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + offset + 0.2);
        tone.connect(volume).connect(ctx.destination);
        tone.start(ctx.currentTime + offset);
        tone.stop(ctx.currentTime + offset + 0.2);
      });
    }
    ring();
    const repeat = window.setInterval(ring, 1500);
    return () => window.clearInterval(repeat);
  }, [ringing]);

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
      void audio.current?.close();
    };
  }, []);

  useEffect(() => {
    content.current?.focus();
    content.current?.parentElement?.scrollTo(0, 0);
  }, [screen]);

  // On the window, because dismissing a timer removes the focused button.
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent): void {
      if (event.key === "Escape") close();
      else if (event.key === "ArrowRight") go(screen + 1);
      else if (event.key === "ArrowLeft") go(screen - 1);
      else return;
      event.preventDefault();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [close, go, screen]);

  function startTimer(timer: StepTimer): void {
    // Browsers only allow sound that starts from a tap, so set it up here.
    try {
      audio.current ??= new AudioContext();
      void audio.current.resume();
    } catch {
      // No sound available. The timer still shows and vibrates.
    }
    const started = Date.now();
    setNow(started);
    setTimers((current) => [
      ...current,
      { id: nextId.current++, label: timer.label, step: screen, endsAt: started + timer.seconds * 1000 },
    ]);
  }

  const step = screen >= 1 && screen <= steps.length ? steps[screen - 1] : null;
  const stepTimers = step ? findTimers(step.markdown) : [];

  const ingredientList = (
    <ul className="checklist">
      {ingredients.map((ing, index) => (
        <li key={`${ing.canonical}-${index}`}>
          <label>
            <input type="checkbox" checked={checked.has(index)} onChange={() => onToggleIngredient(index)} />
            <span className={checked.has(index) ? "done" : undefined}>
              {ing.quantity !== null && <b>{formatQuantity(ing.quantity)} </b>}
              {ing.unit && <span>{ing.unit} </span>}
              {ing.name}
              {ing.note && <span className="cookmode-soft"> ({ing.note})</span>}
            </span>
          </label>
        </li>
      ))}
    </ul>
  );

  return (
    <div
      className="cookmode"
      data-theme="dark"
      role="dialog"
      aria-modal="true"
      aria-label={`Cooking ${recipe.title}`}
    >
      <header className="cookmode-top">
        <button type="button" className="btn btn-small" onClick={close}>
          Close
        </button>
        <span className="cookmode-title">{recipe.title}</span>
        {awake && <span className="cookmode-soft cookmode-awake">Screen stays on</span>}
        <progress max={last} value={screen} aria-label="Progress through the recipe" />
      </header>

      {timers.length > 0 && (
        <ul className="timer-bar" aria-label="Timers">
          {timers.map((timer) => {
            const done = now >= timer.endsAt;
            return (
              <li key={timer.id} data-done={done}>
                <button type="button" className="timer-step" onClick={() => go(timer.step)}>
                  Step {timer.step}
                </button>
                <b role={done ? "alert" : undefined}>{done ? "Time’s up" : clock(timer.endsAt - now)}</b>
                <button
                  type="button"
                  className="btn btn-small"
                  aria-label={`${done ? "Dismiss" : "Cancel"} the ${timer.label} timer`}
                  onClick={() => setTimers((current) => current.filter((t) => t.id !== timer.id))}
                >
                  {done ? "Dismiss" : "Cancel"}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <div className="cookmode-scroll">
        <div className="cookmode-inner" ref={content} tabIndex={-1}>
          {screen === 0 && (
            <>
              <h2>Gather your ingredients</h2>
              <p className="cookmode-soft">For {formatQuantity(servings)} {servings === 1 ? "serving" : "servings"}</p>
              {ingredients.length > 0 ? ingredientList : <p>This recipe has no ingredient list.</p>}
              {intro && <Markdown source={intro} />}
            </>
          )}
          {step && (
            <>
              <p className="cookmode-soft">
                Step {screen} of {steps.length}
                {step.section && `, ${step.section}`}
              </p>
              <div className="cookmode-stepbody">
                <Markdown source={step.markdown} />
              </div>
              {stepTimers.length > 0 && (
                <div className="toolbar-row">
                  {stepTimers.map((timer) => (
                    <button key={timer.label} type="button" className="btn timer-start" onClick={() => startTimer(timer)}>
                      Start {clock(timer.seconds * 1000)} timer
                    </button>
                  ))}
                </div>
              )}
              {ingredients.length > 0 && (
                <details className="cookmode-ingredients">
                  <summary>Ingredients</summary>
                  {ingredientList}
                </details>
              )}
            </>
          )}
          {screen === last && (
            <>
              <h2>Ready to eat</h2>
              {notes && <Markdown source={notes} />}
              <button type="button" className="btn btn-primary" onClick={onCooked}>
                Record this cook
              </button>
            </>
          )}
        </div>
      </div>

      <footer className="cookmode-nav">
        <button type="button" className="btn" disabled={screen === 0} onClick={() => go(screen - 1)}>
          Back
        </button>
        {screen < last ? (
          <button type="button" className="btn btn-primary" onClick={() => go(screen + 1)}>
            {screen === 0 ? "Start cooking" : screen === steps.length ? "Finish" : "Next step"}
          </button>
        ) : (
          <button type="button" className="btn" onClick={close}>
            Done
          </button>
        )}
      </footer>
    </div>
  );
}
