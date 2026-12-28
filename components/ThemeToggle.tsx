"use client";
import { useEffect, useRef, useState } from "react";

type Mode = "system" | "light" | "dark";
const KEY = "tt_theme";

/** Applies the chosen theme to <html> and <meta name="color-scheme">. "system" follows prefers-color-scheme. */
export function applyTheme(mode: Mode) {
  const root = document.documentElement;
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (mode === "system") {
    root.removeAttribute("data-theme");
    if (meta) meta.setAttribute("content", "light dark");
  } else {
    root.setAttribute("data-theme", mode);
    if (meta) meta.setAttribute("content", mode);
  }
}

const Sun = () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>;
const Moon = () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" /></svg>;
const Auto = () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor" stroke="none" /></svg>;

/**
 * Always-accessible theme control rendered in the top bar (or floating when requested).
 * Supports Auto (system), Light, and Dark with cross-tab storage synchronization.
 */
export function ThemeToggle({ variant = "topbar" }: { variant?: "topbar" | "fab" } = {}) {
  const [mode, setMode] = useState<Mode>("system");
  const [open, setOpen] = useState(false);
  const [dark, setDark] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try { const m = localStorage.getItem(KEY) as Mode | null; if (m === "light" || m === "dark") setMode(m); } catch {}
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const sync = () => setDark(document.documentElement.getAttribute("data-theme") === "dark" || (!document.documentElement.getAttribute("data-theme") && mq.matches));
    sync();
    mq.addEventListener("change", sync);
    const obs = new MutationObserver(sync);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

    const away = (e: PointerEvent) => { if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    const syncStorage = (e: StorageEvent) => {
      if (e.key !== KEY) return;
      const next: Mode = e.newValue === "light" || e.newValue === "dark" ? e.newValue : "system";
      setMode(next);
      applyTheme(next);
    };
    window.addEventListener("pointerdown", away);
    window.addEventListener("keydown", onKey);
    window.addEventListener("storage", syncStorage);
    return () => {
      window.removeEventListener("pointerdown", away);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("storage", syncStorage);
      mq.removeEventListener("change", sync);
      obs.disconnect();
    };
  }, []);

  const pick = (m: Mode) => {
    setMode(m);
    applyTheme(m);
    try { m === "system" ? localStorage.removeItem(KEY) : localStorage.setItem(KEY, m); } catch {}
    setOpen(false);
  };

  const shortLabel = mode === "system" ? "Auto" : mode === "light" ? "Light" : "Dark";
  const label = mode === "system" ? "Theme: automatic" : mode === "light" ? "Theme: light" : "Theme: dark";
  const icon = mode === "system" ? <Auto /> : dark ? <Moon /> : <Sun />;

  if (variant === "fab") {
    return (
      <div ref={wrap} className={`theme-fab ${open ? "open" : ""}`}>
        {open && (
          <div className="theme-menu" role="group" aria-label="Colour theme">
            {([["system", "Auto", <Auto key="a" />], ["light", "Light", <Sun key="l" />], ["dark", "Dark", <Moon key="d" />]] as [Mode, string, React.ReactNode][]).map(([m, text, ic]) => (
              <button key={m} type="button" aria-pressed={mode === m} onClick={() => pick(m)}>{ic}<span>{text}</span></button>
            ))}
          </div>
        )}
        <button type="button" className="theme-fab-btn" aria-label={label} aria-expanded={open} title={label} onClick={() => setOpen((o) => !o)}>{icon}</button>
      </div>
    );
  }

  return (
    <div ref={wrap} className="theme-control">
      <button type="button" className="btn sm theme-btn" aria-label={label} aria-expanded={open} title={label} onClick={() => setOpen((o) => !o)}>
        {icon}<span className="hide-sm">{shortLabel}</span>
      </button>
      {open && (
        <div className="theme-menu theme-menu-down" role="group" aria-label="Colour theme">
          {([["system", "Auto", <Auto key="a" />], ["light", "Light", <Sun key="l" />], ["dark", "Dark", <Moon key="d" />]] as [Mode, string, React.ReactNode][]).map(([m, text, ic]) => (
            <button key={m} type="button" aria-pressed={mode === m} onClick={() => pick(m)}>{ic}<span>{text}</span></button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Inline script for <head>: sets data-theme and meta[name="color-scheme"] before first paint so there is no flash. */
export const THEME_BOOT_SCRIPT = `(function(){try{var m=localStorage.getItem("${KEY}");if(m==="light"||m==="dark"){document.documentElement.setAttribute("data-theme",m);var meta=document.querySelector('meta[name="color-scheme"]');if(meta)meta.setAttribute("content",m);}}catch(e){}})();`;
