import { useI18n, type Key } from "../lib/i18n";

/** The questions with these numbers, as an open-and-close list. The homepage and "How it works" each show five. */
export function Faq({ ids }: { ids: number[] }) {
  const { t } = useI18n();
  return (
    <section id="faq" className="section wrap faq-sec" data-station>
      <h2 className="section-title">{t("landing.faq.title")}</h2>
      <p className="muted faq-sub">{t("landing.faq.sub")}</p>
      <div className="faq">
        {ids.map((n) => (
          <details key={n}>
            <summary>{t(`landing.faq.q${n}` as Key)}</summary>
            <p className="muted">{t(`landing.faq.a${n}` as Key)}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
