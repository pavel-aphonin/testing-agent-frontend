import { track, useView } from "@/observability/product";
import { useEffect, useRef, useState, type MouseEvent } from "react";
import { BrandMark } from "@/components/BrandMark";
import { useAuthStore } from "@/store/auth";
import { useThemeStore } from "@/store/theme";
import { Copyright } from "./landing/Copyright";
import { resolveAppConsoleHref, withPreferences } from "@/utils/domainRouting";
import { Access } from "./landing/Access";
import { asset, type Asset } from "./landing/art";
import { reportIds, sampleReports } from "./landing/reports";
import { content } from "./landing/content";
import { PromoFilm } from "./landing/PromoFilm";
import { Stars } from "./landing/Stars";
import { Transfer } from "./landing/Transfer";
import { useKeyboardViewport } from "./landing/useKeyboardViewport";
import "./landing/landing.css";

type Panel = "menu" | "report" | "setup" | "access" | "film";
const anchors = ["demo", "how", "infra", "mac"] as const;
const stepIcons = ["Box", "Network", "Doc"] as const;
const download = "/downloads/MarkovAgent-macos-arm64.zip";

interface LandingProps {
  currentLang: "en" | "ru";
  toggleLanguage: () => void;
  branding: {
    productName: string;
    shortName: string;
    logoUrl: string | null;
    logoBackUrl: string | null;
  };
}

export function LandingPage({ currentLang, toggleLanguage, branding }: LandingProps) {
  const en = currentLang === "en";
  const t = content[currentLang];
  const reports = sampleReports(currentLang);
  const [example, setExample] = useState(() => Math.max(0, reportIds.indexOf(location.hash.split("-")[1])));
  const sample = reports[example];
  function chooseExample(index: number, section: "demo" | "showcase") {
    const next = (index + reports.length) % reports.length;
    setExample(next);
    const hash = "#" + section + "-" + reportIds[next];
    history.replaceState(history.state, "", hash);
  }
  const theme = useThemeStore(s => s.resolved);
  const setMode = useThemeStore(s => s.setMode);
  const dark = theme === "dark";
  const authed = useAuthStore(s => !!s.token);
  const brand = branding.productName && !["Марков", "Markov"].includes(branding.productName)
    ? branding.productName : t.name;
  const mode = useThemeStore(s => s.mode);
  const login = withPreferences(resolveAppConsoleHref(authed ? "/dashboard" : "/login"), currentLang, mode);
  const [panel, setPanel] = useState<Panel | null>(() => location.hash === "#access" ? "access" : null);
  useView("landing_viewed");
  useView("access_opened", panel === "access");
  const dialog = useRef<HTMLDialogElement>(null);
  const animation = useRef(0);
  const toggleTheme = () => setMode(dark ? "light" : "dark");
  const busy = () => !!dialog.current?.querySelector('form[aria-busy="true"]');
  const close = () => { if (!busy()) dialog.current?.close(); };
  const access = () => setPanel("access");
  const icon = (name: Asset, width = 19) => <img alt="" width={width} height={width} src={asset(theme, name)} />;
  const logo = (size: number) => (
    <BrandMark isEn={en} logoAlt={brand} brandMarkLabel={brand} size={size}
      logoUrl={branding.logoUrl} logoBackUrl={branding.logoBackUrl} />
  );
  const switchLabel = dark ? (en ? "Light theme" : "Светлая тема") : (en ? "Dark theme" : "Тёмная тема");
  const loginLabel = authed ? (en ? "Open app" : "Открыть") : t.login;

  useEffect(() => {
    document.documentElement.lang = currentLang;
    // BrandingSync and useBranding also set the tab title on a language change.
    // Keep their "page — brand" convention after those effects finish.
    const frame = requestAnimationFrame(() => {
      document.title = t.platform + " — " + brand;
    });
    return () => {
      cancelAnimationFrame(frame);
      document.title = branding.shortName;
    };
  }, [brand, branding.shortName, t.platform, currentLang]);

  useEffect(() => {
    if (!panel) return;
    const el = dialog.current!;
    // Safari can pause the entrance animation at zero opacity in a background tab.
    el.toggleAttribute("data-instant", document.hidden);
    if (!el.open) el.showModal();
    el.scrollTop = 0;
    (el.querySelector("input") ?? el.querySelector("button"))?.focus();
    const overflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    return () => { document.documentElement.style.overflow = overflow; };
  }, [panel]);

  useKeyboardViewport(dialog, panel === "access");

  useEffect(() => {
    const initial = { capabilities: "how", architecture: "infra", deployment: "infra", macos: "mac" } as Record<string, string>;
    const hash = location.hash.slice(1);
    if (hash === "access") history.replaceState(history.state, "", location.pathname + location.search);
    const syncExample = () => {
      const id = location.hash.slice(1);
      if (/^(demo|showcase)-/.test(id)) {
        const [section, key] = id.split("-");
        setExample(Math.max(0, reportIds.indexOf(key)));
        document.getElementById(section)?.scrollIntoView();
      }
    };
    if (/^(demo|showcase)-/.test(hash)) syncExample();
    else if (hash) document.getElementById(initial[hash] ?? hash)?.scrollIntoView();
    window.addEventListener("hashchange", syncExample);
    const stop = () => cancelAnimationFrame(animation.current);
    window.addEventListener("wheel", stop);
    window.addEventListener("touchstart", stop);
    return () => {
      window.removeEventListener("hashchange", syncExample);
      stop();
      window.removeEventListener("wheel", stop);
      window.removeEventListener("touchstart", stop);
    };
  }, []);

  useEffect(() => {
    if (panel !== "menu") return;
    const wide = matchMedia("(min-width:740px)");
    const resize = () => { if (wide.matches) dialog.current?.close(); };
    wide.addEventListener("change", resize);
    return () => wide.removeEventListener("change", resize);
  }, [panel]);

  function jump(event: MouseEvent<HTMLAnchorElement>) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const hash = event.currentTarget.hash;

    const target = document.getElementById(hash.slice(1));
    if (!target) return;
    event.preventDefault();
    close();
    cancelAnimationFrame(animation.current);
    const destination = hash === "#demo" ? hash + "-" + reportIds[example] : hash;
    if (location.hash !== destination) history.pushState(history.state, "", destination);
    if (document.hidden || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      target.scrollIntoView({ behavior: "instant" });
      target.focus({ preventScroll: true });
      return;
    }
    const from = window.scrollY;
    const offset = target.getBoundingClientRect().top;
    const start = performance.now();
    const frame = (now: number) => {
      const p = Math.min(1, Math.max(0, (now - start) / 270));
      window.scrollTo(0, from + offset * (1 - Math.pow(1 - p, 3)));
      if (p < 1) animation.current = requestAnimationFrame(frame);
      else target.focus({ preventScroll: true });
    };
    animation.current = requestAnimationFrame(frame);
  }

  const picker = (section: "demo" | "showcase") => (
      <div className="lp-selector" role="group" aria-label={en ? "Sample reports" : "Примеры отчётов"}>
        <button aria-label={en ? "Previous example" : "Предыдущий пример"} onClick={() => chooseExample(example - 1, section)}>
          <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M12 4l-6 6 6 6" /></svg>
        </button>
        <label>
          <span aria-hidden="true">{sample.category}</span>
          <svg width="16" height="16" viewBox="0 0 20 20" aria-hidden="true"><path d="M4 7l6 6 6-6" /></svg>
          <select aria-label={en ? "Industry" : "Сфера"} value={example} onChange={e => chooseExample(Number(e.target.value), section)}>
            {reports.map((r, i) => <option key={i} value={i}>{r.category}</option>)}
          </select>
        </label>
        <button aria-label={en ? "Next example" : "Следующий пример"} onClick={() => chooseExample(example + 1, section)}>
          <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M8 4l6 6-6 6" /></svg>
        </button>
      </div>
  );
  const nav = (menu = false) => anchors.map((id, i) => <a key={id} href={"#" + id} onClick={jump}>
    <span className="full-label">{t.nav[i]}</span><span className="compact-label">{t.compact[i]}</span>{menu && icon("MenuArrow")}
  </a>);
  const preferences = <>
    <button onClick={toggleLanguage}>{en ? "Русский" : "English"}</button>
    <button onClick={toggleTheme}>{switchLabel}{icon("Switch")}</button>
  </>;
  const signIn = <a className="pill sign-in" href={login} onClick={() => { if (!authed) track("login_clicked"); }}>{loginLabel}{icon("Diag", 17)}</a>;
  return <main className={"landing " + theme} lang={currentLang}>
    <section id="top" tabIndex={-1} className="lp-hero">
      {dark && <Stars />}
      <header className="lp-width">
        <a className="lp-brand" aria-label={brand} href="#top" onClick={jump}>{logo(36)}{brand}</a>
        <nav aria-label={en ? "Sections" : "Разделы"}>{nav()}</nav>
        <div className="lp-tools">
          <button onClick={toggleLanguage} aria-label={en ? "Русский" : "English"}>{en ? "RU" : "EN"}</button>
          <button aria-label={switchLabel} title={switchLabel} onClick={toggleTheme}>{icon("Switch", 20)}</button>
        </div>
        {signIn}
        <button className="lp-menu" aria-label={en ? "Menu" : "Меню"} aria-expanded={panel === "menu"} onClick={() => setPanel("menu")}>{icon("Menu", 24)}</button>
      </header>
      <div className="lp-intro">
        <p className="lp-kicker">{t.platform}</p>
        <h1>{t.headline[0]} <span>{t.headline[1]}</span></h1>
        <p className="lp-lead">{t.lead}</p>
        <div className="lp-actions">
          <button type="button" className="pill primary" aria-haspopup="dialog" onClick={() => setPanel("film")}>
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
              <path fill="currentColor" d="M3 2.6a1 1 0 0 1 1.5-.87l9.3 5.4a1 1 0 0 1 0 1.74l-9.3 5.4A1 1 0 0 1 3 13.4Z" />
            </svg>
            {t.watch}<span className="lp-duration">2:36</span>
          </button>
          <button className="pill" onClick={access}>{t.request}</button>
        </div>
        <a className="lp-hint" href="#demo" onClick={jump}>
          <span>{t.hint}</span><span>{t.shortHint}</span>
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
            <path d="M8 2v12m-5-5 5 5 5-5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </a>
      </div>
      <div id="showcase">{picker("showcase")}</div>
      <Transfer theme={theme} en={en} id={reportIds[example]} title={sample.transfer}
        expected={sample.steps[1].value} actual={sample.steps[2].value} />
    </section>
    <section className="lp-width lp-section" id="demo" tabIndex={-1}>
      <p className="lp-kicker">{en ? "Sample reports" : "Примеры отчётов"}</p>
      <h2 aria-live="polite" aria-atomic="true">{sample.report}</h2>
      {picker("demo")}
      <p className="lp-count">{en ? "Example" : "Пример"} {example + 1} {en ? "of" : "из"} {reports.length}</p>
      <article className="lp-report">
        <div className="lp-trace">
          <h3>{sample.transfer}</h3><p>{en ? "Build" : "Сборка"} 2.8.1　 /　 {sample.device}</p>
          <ol>{sample.trace.map((step, i) => <li key={i}>
            <span className="lp-status" aria-hidden="true">{icon(i === 3 ? "Point7" : "Point6", 31)}{icon(i === 3 ? "Cross1" : "Ok3", 18)}</span>
            {step}<time>{["00:02", "00:05", "00:08", "00:11"][i]}</time>
          </li>)}</ol>
        </div>
        <div className="lp-finding">
          <span className="lp-badge">{en ? "Step 4　·　Mismatch" : "Шаг 4　·　Расхождение"}</span>
          <h3>{sample.finding}</h3>
          <dl>{sample.facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
          <button className="pill secondary" onClick={() => setPanel("report")}>{t.details}{icon("Arr1")}</button>
        </div>
      </article>
    </section>
    <section className="lp-width lp-section" id="how" tabIndex={-1}>
      <p className="lp-kicker">{t.how}</p><h2>{t.process}</h2>
      <ol className="lp-steps">{sample.steps.map((step, i) => <li key={i}>
        <div className="lp-example"><div>
          <span>{icon(stepIcons[i], 29)}</span>
          <div>{step.label}<strong>{step.value}</strong></div>
        </div></div>
        <h3>{step.title}</h3><p>{i === 2 && !en ? <>
          <span className="wide-copy">{step.body}</span>
          <span className="phone-copy">Покажите разработчику карту экранов и шаг, на котором произошла ошибка.</span>
        </> : step.body}</p>
      </li>)}</ol>
    </section>
    <section className="lp-width lp-section" id="infra" tabIndex={-1}>
      <p className="lp-kicker">{t.nav[2]}</p><h2>{t.infra}</h2>
      <div className="lp-options">
        <article><h3>{icon("Cloud", 29)}{t.cloud}</h3><p>{t.cloudText}</p>
          <a href="#mac" onClick={jump}>{t.requirements}{icon("Arr2", 17)}</a>
        </article>
        <article><h3>{icon("Lock", 29)}{t.local}</h3><p>{t.localText}</p>
          <button onClick={access}>{t.request}{icon("Arr2", 17)}</button>
        </article>
      </div>
    </section>
    <section id="mac" tabIndex={-1} className="lp-width">
      <div className="lp-mac-copy"><p className="lp-kicker">{t.mac}</p><h2>{t.which}</h2><p>{t.macBody}</p></div>
      <dl>{t.modes.map(([ram, mode, description]) => <div key={mode}>
        <dt>{ram}</dt><dd><strong>{mode}</strong>{description}</dd>
      </div>)}</dl>
      <div className="lp-download">
        <a href={download} download onClick={() => track("agent_download_clicked")} className="pill">{t.download}{icon("Down")}</a>
        <button onClick={() => setPanel("setup")}>{t.setup}{icon("Diag1")}</button>
        <small>Apple Silicon　·　ZIP　·　{en ? __MAC_DOWNLOAD__.sizeMB + " MB" : __MAC_DOWNLOAD__.sizeMB.replace(".", ",") + " МБ"}
          {__MAC_DOWNLOAD__.version && "　·　v" + __MAC_DOWNLOAD__.version}</small>
      </div>
    </section>
    <footer className="lp-width">
      <div className="lp-banner">
        <div className="lp-orbits" aria-hidden="true">{(["Light3","Point8","Point9","Point10"] as const).map(k => <img key={k} alt="" src={asset(theme, k)} />)}</div>
        <div><h2>{t.next}</h2><p>{t.cta}</p></div>
        <button className="pill" onClick={access}>{t.request}{icon("Arr3")}</button>
      </div>
      <div className="lp-bottom"><a href="#top" onClick={jump} className="lp-brand" aria-label={brand}>{logo(28)}{brand}</a>
        {signIn}<a href="#top" onClick={jump}>{t.top}</a>
      </div>
      <Copyright en={en} />
      <div className="lp-preferences">{preferences}</div>
    </footer>
    <dialog ref={dialog} className={panel === "film" ? "lp-film-dialog" : undefined}
      aria-labelledby="lp-title" onClose={() => setPanel(null)}
      onCancel={event => { if (busy()) event.preventDefault(); }}
      onClick={event => { if (event.target === dialog.current) close(); }}>
      <div className={"lp-panel " + panel} key={panel}>
        <button className="lp-close" aria-label={en ? "Close" : "Закрыть"} onClick={close}>{icon("Close", 18)}</button>
        {panel === "film" && <PromoFilm key={currentLang} lang={currentLang} />}
        {panel === "menu" && <>
          <div className="lp-brand" id="lp-title"><span aria-hidden="true">{logo(30)}</span>{brand}</div>
          <nav>{nav(true)}</nav>
          <div className="menu-tools">{preferences}</div>
          <button className="pill primary" onClick={access}>{t.request}{icon("Arr")}</button>
        </>}
        {panel === "report" && <>
          <span className="lp-badge">{en ? "Example　/　Step 4" : "Пример　/　Шаг 4"}</span>
          <h2 id="lp-title">{sample.instructions.title}</h2><p>{sample.instructions.intro}</p>
          <ol>{sample.instructions.steps.map((step, i) => <li key={i}><b>{i+1}</b>{step}</li>)}</ol>
          <strong>{sample.instructions.result}</strong>
          <div className="lp-actions"><button className="pill" onClick={close}>{sample.instructions.back}</button>
          <button className="pill primary" onClick={access}>{t.request}</button></div>
        </>}
        {panel === "access" && <Access theme={theme} copy={t} en={en} close={close} />}
        {panel === "setup" && <>
          {icon("Screen", 28)}
          <h2 id="lp-title">{t.guide.title}</h2>
          {t.guide.items.map(([name, body]) => <div key={name}><h3>{name}</h3><p>{body}</p></div>)}
          <button className="pill" onClick={close}>{t.guide.done}</button>
        </>}
      </div>
    </dialog>
  </main>;
}
