"use client";

import { useEffect, useState } from "react";

/**
 * The line that runs while Sportykit checks the session.
 *
 * It replaced a static "Restoring your session…" with a crimson dot. Nothing
 * was loading that needed a progress bar — the wait is a session lookup — so the
 * honest thing is a mark that types the product's motto and keeps typing it
 * until the app is ready. It writes, holds, clears, writes again: a loading
 * state that says what the product is instead of what the browser is doing.
 *
 * Reduced motion gets the finished line, no caret, no loop.
 */
const MOTTO = "Predict · Win · Enjoy";

export function TypingMotto({ text = MOTTO }: { text?: string }) {
  const [typed, setTyped] = useState(0);
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(query.matches);
    const watch = (event: MediaQueryListEvent) => setReduced(event.matches);
    query.addEventListener("change", watch);
    return () => query.removeEventListener("change", watch);
  }, []);

  useEffect(() => {
    if (reduced) return;
    let index = 0;
    let hold: ReturnType<typeof setTimeout> | undefined;
    const tick = () => {
      index += 1;
      setTyped(index);
      if (index <= text.length) {
        timer = setTimeout(tick, index === text.length ? 1900 : 62);
        if (index === text.length) {
          // Written. Clear it after a beat and start again.
          hold = setTimeout(() => {
            index = 0;
            setTyped(0);
            timer = setTimeout(tick, 420);
          }, 1900);
        }
      }
    };
    let timer: ReturnType<typeof setTimeout> = setTimeout(tick, 260);
    return () => {
      clearTimeout(timer);
      if (hold) clearTimeout(hold);
    };
  }, [text, reduced]);

  if (reduced) {
    return <span className="sf-typing-line">{text}</span>;
  }

  return (
    <span className="sf-typing-line" role="status" aria-live="polite">
      <span aria-hidden="true">{text.slice(0, typed)}</span>
      <span className="sf-typing-caret" aria-hidden="true" />
      <span className="sr-only">{text}</span>
    </span>
  );
}
