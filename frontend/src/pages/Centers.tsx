import { Clock, Globe, Info, Mail, MapPin, Phone, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { SiteFooter } from "../components/SiteFooter";
import { SiteNav } from "../components/SiteNav";
import { CENTERS_CHECKED, CITIES, type City } from "../lib/centers";
import { useDocumentTitle } from "../lib/hooks";
import { useI18n } from "../lib/i18n";
import { usePrefs } from "../lib/prefs";
import "../styles/centers.css";

const KEYS = Object.keys(CITIES) as City[];

/** A clay map of Iran: a tap on a city's pin shows the IELTS centres there. */
export default function Centers() {
  const { t, lang } = useI18n();
  const { theme } = usePrefs();
  const [city, setCity] = useState<City>("tehran");
  const L = lang === "fa" ? "fa" : "en";
  const digits = (s: string) => (L === "fa" ? s.replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]) : s);
  const checked = new Date(CENTERS_CHECKED).toLocaleDateString(L === "fa" ? "fa-IR" : "en-GB", { day: "numeric", month: "long", year: "numeric" });
  useDocumentTitle(t("centers.title"));
  const cur = CITIES[city];

  return (
    <div className="landing">
      <a className="skip-link" href="#main">{t("nav.skip")}</a>
      <SiteNav />
      <main id="main" className="ctr">
        <div className="ctr-grid">
          <header className="ctr-head">
            <h1>{t("centers.title")}</h1>
            <p>{t("centers.sub")}</p>
          </header>
          <div className="ctr-map" dir="ltr">
            <img src={theme === "dark" ? "/centers-map-night.webp?v=3" : "/centers-map.webp?v=4"} alt={t("centers.mapAlt")} width={2304} height={1728} fetchPriority="high" />
            {KEYS.map((k) => (
              <button key={k} type="button" className={CITIES[k].left ? "ctr-pin left" : "ctr-pin"} lang={L} aria-pressed={k === city} aria-controls="ctr-info"
                style={{ left: `${CITIES[k].x}%`, top: `${CITIES[k].y}%` }} onClick={() => setCity(k)}>
                <span>{CITIES[k].name[L]}</span>
              </button>
            ))}
          </div>
          <div className="ctr-side">
            <p className="ctr-stop"><TriangleAlert aria-hidden="true" /><span><strong>{t("centers.stopTitle")}</strong> {t("centers.stopText")}</span></p>
            <section id="ctr-info" aria-live="polite" key={city} className="ctr-info">
              <h2>{t("centers.in", { city: cur.name[L] })}</h2>
              <ul>
                {cur.centers.map((c) => (
                  <li key={c.name.en} className="ctr-card">
                    <h3>{c.name[L]}</h3>
                    <p><MapPin aria-hidden="true" /><span>{c.address[L]}</span></p>
                    {c.hours && <p><Clock aria-hidden="true" /><span>{c.hours[L]}</span></p>}
                    {c.note && <p className="ctr-note"><Info aria-hidden="true" /><span>{c.note[L]}</span></p>}
                    <div className="ctr-links">
                      <a href={`tel:${c.phone}`}><Phone aria-hidden="true" /><bdi dir="ltr">{digits(c.phone)}</bdi></a>
                      {c.site && <a href={c.site} target="_blank" rel="noopener noreferrer"><Globe aria-hidden="true" />{t("centers.site")}</a>}
                      {c.email && <a href={`mailto:${c.email}`}><Mail aria-hidden="true" />{t("centers.email")}</a>}
                      <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${cur.name.fa}، ${c.address.fa}`)}`} target="_blank" rel="noopener noreferrer"><MapPin aria-hidden="true" />{t("centers.map")}</a>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
            <p className="ctr-checked">{t("centers.checked", { date: checked })}</p>
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
