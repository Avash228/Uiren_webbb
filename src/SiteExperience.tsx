import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { SiteContent } from "./siteContent";

const INTRO_KEY = "uiren:intro:v2";
const TOUR_KEY = "uiren:tour:v2";
const useBrowserLayoutEffect =
  typeof window === "undefined" ? useEffect : useLayoutEffect;
function getStored(key: string, session = false) {
  try {
    return (session ? sessionStorage : localStorage).getItem(key);
  } catch {
    return null;
  }
}
function store(key: string, session = false) {
  try {
    (session ? sessionStorage : localStorage).setItem(key, "done");
  } catch {
    /* Storage can be disabled. */
  }
}
export function useEntrance(onComplete: () => void) {
  const [intro, setIntro] = useState(false);
  const animations = useRef<Animation[]>([]);
  const completionTimer = useRef<number | undefined>();
  const callback = useRef(onComplete);
  callback.current = onComplete;
  const complete = () => {
    window.clearTimeout(completionTimer.current);
    animations.current.forEach((animation) => animation.cancel());
    animations.current = [];
    store(INTRO_KEY, true);
    setIntro(false);
    callback.current();
  };
  useBrowserLayoutEffect(() => {
    const reduce = window.matchMedia?.(
      "(prefers-reduced-motion: reduce)",
    )?.matches;
    if (getStored(INTRO_KEY, true) || reduce || !Element.prototype.animate) {
      const timer = window.setTimeout(() => callback.current(), 350);
      return () => window.clearTimeout(timer);
    }
    setIntro(true);
    const elements = document.querySelectorAll<HTMLElement>("[data-entrance]");
    elements.forEach((element, index) => {
      const rect = element.getBoundingClientRect();
      const kind = element.dataset.entrance;
      const finalTransform =
        window.getComputedStyle(element).transform === "none"
          ? "translate(0, 0)"
          : window.getComputedStyle(element).transform;
      const centerX = window.innerWidth / 2;
      const centerY = Math.min(window.innerHeight * 0.42, 340);
      const x = centerX - rect.left - rect.width / 2;
      const y = centerY - rect.top - rect.height / 2;
      const logo = kind === "logo";
      const angle = logo ? 0 : index % 2 === 0 ? -5 : 5;
      const start = `translate(${x}px, ${y + (logo ? -40 : index * 25)}px) scale(${logo ? 1.9 : 0.75}) rotate(${angle}deg)`;
      animations.current.push(
        element.animate(
          [
            { transform: start, opacity: 0, offset: 0 },
            { transform: start, opacity: 1, offset: 0.23 },
            { transform: start, opacity: 1, offset: logo ? 0.43 : 0.48 },
            { transform: finalTransform, opacity: 1, offset: 1 },
          ],
          {
            duration: 700,
            delay: logo ? 0 : Math.min(index * 70, 260),
            easing: "cubic-bezier(.22,.68,.12,1)",
            fill: "both",
          },
        ),
      );
    });
    completionTimer.current = window.setTimeout(() => {
      animations.current.forEach((animation) => animation.cancel());
      animations.current = [];
      store(INTRO_KEY, true);
      setIntro(false);
      callback.current();
    }, 1050);
    return () => {
      window.clearTimeout(completionTimer.current);
      animations.current.forEach((animation) => animation.cancel());
    };
  }, []);
  return { intro, skipIntro: complete };
}

export function useReveals(language: string) {
  useEffect(() => {
    const elements = document.querySelectorAll<HTMLElement>("[data-reveal]");
    if (
      !("IntersectionObserver" in window) ||
      window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches
    )
      return;
    const observer = new IntersectionObserver(
      (entries) =>
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        }),
      { threshold: 0.08 },
    );
    elements.forEach((element) => {
      element.classList.add("will-reveal");
      observer.observe(element);
    });
    return () => observer.disconnect();
  }, [language]);
}

export function shouldOfferTour() {
  return !getStored(TOUR_KEY);
}
const selectors = [
  "#hero-heading",
  "#subjects-heading",
  "#process-heading",
  "#student-apply",
  "#volunteer-heading",
  "#contacts-heading",
];
export function GuidedTour({
  text,
  onClose,
}: {
  text: SiteContent;
  onClose: () => void;
}) {
  const [step, setStep] = useState(0);
  const [rect, setRect] = useState({ top: 0, left: 0, width: 0, height: 0 });
  const [panelPosition, setPanelPosition] = useState({ top: 100, left: 16 });
  const panel = useRef<HTMLDivElement>(null);
  const origin = useRef<HTMLElement | null>(null);
  const close = () => {
    store(TOUR_KEY);
    onClose();
  };
  useEffect(() => {
    origin.current = document.activeElement as HTMLElement;
    const site = document.getElementById("site-content");
    site?.setAttribute("inert", "");
    return () => {
      site?.removeAttribute("inert");
      origin.current?.focus?.();
    };
  }, []);
  useEffect(() => {
    const target = document.querySelector(selectors[step]);
    const reduce = window.matchMedia?.(
      "(prefers-reduced-motion: reduce)",
    )?.matches;
    target?.scrollIntoView?.({
      behavior: reduce ? "auto" : "smooth",
      block: "center",
    });
    const update = () => {
      if (!target) return;
      const r = target.getBoundingClientRect();
      const padding = 10;
      const left = Math.max(8, r.left - padding);
      const top = Math.max(8, r.top - padding);
      const width = Math.min(
        window.innerWidth - left - 8,
        r.width + padding * 2,
      );
      const height = Math.min(
        window.innerHeight - top - 8,
        r.height + padding * 2,
      );
      setRect({
        left,
        top,
        width: Math.max(0, width),
        height: Math.max(0, height),
      });
      const panelHeight = panel.current?.offsetHeight || 285;
      const panelWidth = Math.min(400, window.innerWidth - 32);
      const nextTop =
        r.bottom + 28 + panelHeight < window.innerHeight
          ? r.bottom + 28
          : Math.max(16, r.top - panelHeight - 28);
      setPanelPosition({
        top:
          window.innerWidth < 640
            ? Math.max(16, window.innerHeight - panelHeight - 16)
            : nextTop,
        left: Math.max(
          16,
          Math.min(r.left, window.innerWidth - panelWidth - 16),
        ),
      });
    };
    update();
    const frame = window.setInterval(update, 100);
    window.addEventListener("resize", update);
    panel.current?.focus();
    return () => {
      window.clearInterval(frame);
      window.removeEventListener("resize", update);
    };
  }, [step]);
  return (
    <div
      className="tour-shell"
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          close();
        }
        if (event.key === "Tab") {
          const focusables = panel.current?.querySelectorAll<HTMLButtonElement>(
            "button:not(:disabled)",
          );
          if (!focusables?.length) return;
          const first = focusables[0],
            last = focusables[focusables.length - 1];
          if (
            event.shiftKey &&
            (document.activeElement === first ||
              document.activeElement === panel.current)
          ) {
            event.preventDefault();
            last.focus();
          } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first.focus();
          }
        }
      }}
    >
      <div className="tour-highlight" style={rect} aria-hidden="true" />
      <div
        className="tour-panel"
        style={panelPosition}
        ref={panel}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-title"
        aria-describedby="tour-description"
      >
        <div className="tour-top">
          <span>
            {text.tourCounter} {step + 1} / 6
          </span>
          <button onClick={close} aria-label={text.close}>
            ×
          </button>
        </div>
        <div className="tour-progress" aria-hidden="true">
          {selectors.map((_, i) => (
            <i key={i} className={i <= step ? "complete" : ""} />
          ))}
        </div>
        <h2 id="tour-title">{text.tourTitles[step]}</h2>
        <p id="tour-description">{text.tourTexts[step]}</p>
        <div className="tour-controls">
          <button className="text-button" onClick={close}>
            {text.skip}
          </button>
          <div>
            <button
              className="tour-back"
              disabled={step === 0}
              onClick={() => setStep(step - 1)}
            >
              {text.back}
            </button>
            <button
              className="btn primary compact"
              onClick={() => (step === 5 ? close() : setStep(step + 1))}
            >
              {step === 5 ? text.finish : text.next}
              <span aria-hidden="true">↗</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
