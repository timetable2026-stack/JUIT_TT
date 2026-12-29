// Decide before paint so hydration and React Strict Mode cannot restart the intro.
const INTRO = `(() => {
  try {
    const seenKey = "juit_intro_seen";
    if (sessionStorage.getItem(seenKey)) return;
    sessionStorage.setItem(seenKey, "1");
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const root = document.documentElement;
    root.setAttribute("data-juit-intro", "");
    // Measure the actual header after responsive layout, before the flight.
    const align = () => {
      const target = document.querySelector(".brand-crest");
      const stage = document.querySelector(".juit-intro");
      const logo = document.querySelector(".juit-emblem");
      if (!target || !stage || !logo || !logo.offsetWidth) return;
      const box = target.getBoundingClientRect();
      const x = box.left + box.width / 2 - stage.clientWidth / 2;
      const y = box.top + box.height / 2 - stage.clientHeight / 2;
      root.style.setProperty("--crest-end", "translate(" + x + "px," + y + "px) scale(" + box.width / logo.offsetWidth + ")");
    };
    const measure = setTimeout(align, 1950);
    window.addEventListener("resize", align);
    const finish = () => {
      clearTimeout(measure);
      clearTimeout(fallback);
      document.removeEventListener("animationstart", started);
      document.removeEventListener("animationend", landed);
      window.removeEventListener("resize", align);
      root.style.removeProperty("--crest-end");
      root.removeAttribute("data-juit-intro");
      for (const event of events) window.removeEventListener(event, finish, true);
    };
    const events = ["pointerdown", "keydown", "wheel", "pagehide"];
    for (const event of events) window.addEventListener(event, finish, true);
    const landed = (event) => {
      if (event.animationName === "crest-handoff" && event.target.matches(".crest-flight")) finish();
    };
    // The page can stream in before CSS starts. Count the safety timeout
    // from the first visible animation so it cannot interrupt the handoff.
    let fallback = setTimeout(finish, 2980);
    const started = (event) => {
      if (event.animationName !== "crest-settle") return;
      clearTimeout(fallback);
      fallback = setTimeout(finish, 2980);
      align();
    };
    document.addEventListener("animationstart", started);
    document.addEventListener("animationend", landed);
  } catch {}
})();`;

export function SplashScreen() {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: INTRO }} />
      <div className="juit-intro" aria-hidden="true">
        <div className="crest-flight"><div className="juit-emblem">
          <div className="crest-shadow" />
          {Array.from({ length: 9 }, (_, i) => (
            <div className="crest-edge" key={i} style={{ transform: `translateZ(${i - 9}px)` }} />
          ))}
          <div className="crest-face" />
          {["seal", "globe", "torch", "motto"].map(part => (
            <div key={part} className={`crest-part crest-${part}`} />
          ))}
          <div className="crest-sheen" />
        </div></div>
      </div>
    </>
  );
}
