import { Send } from "lucide-react";
import { useState, type ReactNode } from "react";
import cover from "../assets/founder.webp";
import { useI18n } from "../lib/i18n";
import type { SkillName } from "../lib/types";
import "../styles/classes.css";

export const TELEGRAM_URL = "https://t.me/Iambaharii";
/* Bahar's line icons: skill, viewBox, drawing. Lines take the text colour; v violet, c coral, dot filled. */
const SKILLS: [SkillName, string, ReactNode][] = [
  ["speaking", "622 604 240 240", <>
    <path d="M655 738C610 700 625 625 707 628 770 630 800 675 786 705 775 745 725 760 681 749 670 760 660 766 646 769 653 760 657 750 655 738Z" />
    <path d="M788 684C735 680 697 710 702 750 710 790 755 812 803 804 812 814 824 820 838 823 832 812 829 803 830 792 880 750 860 700 808 688" />
    <path d="M793 620 789 638M815 665 833 660M670 790 688 786M714 813 710 831" />
    <path className="v" d="M684 718C690 696 704 680 726 673M744 668h.1" />
    <path className="c" d="M802 720C796 742 782 758 760 764M742 769h.1M824 630 806 648M697 803 679 821" />
  </>],
  ["writing", "162 604 240 240", <>
    <path d="M338 611C295 640 265 675 241 711L278 743C320 715 350 680 374 637M255 694 293 727" />
    <path d="M241 711C228 727 212 736 195 741 190 770 182 795 171 812 169 818 172 820 177 818 200 806 225 798 248 791 253 772 262 757 272 744M176 814 224 764" />
    <circle className="dot" cx="224" cy="764" r="9" />
    <path className="v" d="M172 836C220 841 270 830 310 808 345 790 360 765 345 757 325 752 295 790 303 815 312 835 345 834 371 822M386 814 392 811" />
  </>],
  ["reading", "617 137 250 250", <>
    <path d="M648 190H638Q628 190 628 200V334Q628 344 638 344H720Q724 358 742 358T764 344H846Q856 344 856 334V200Q856 190 846 190H836" />
    <path d="M742 192C715 172 690 167 648 169V320C688 318 716 324 742 342 768 324 796 318 836 320V169C794 167 769 172 742 192ZV218M742 296V342" />
    <path d="M676 258C712 208 772 208 808 258 772 306 712 306 676 258Z" />
    <path className="v" d="M752 230A25 25 0 1 1 718 246C730 254 744 244 739 230" />
    <path className="c" d="M780 172V216L795 205 810 216V172" />
  </>],
  ["listening", "166 144 240 240", <>
    <circle className="dot" cx="206" cy="264" r="12" />
    <path d="M230 237A33 33 0 0 1 230 290M250 215A61 61 0 0 1 250 312M271 194A88 88 0 0 1 271 333M314 151A148 148 0 0 1 314 376" />
    <path className="v" d="M292 172A119 119 0 0 1 292 355" />
  </>],
];

/** Online classes with Bahar: pick a skill, and Telegram opens with that message already written.
 *  The details slide open on hover or focus; `open` keeps them open. */
export function OnlineClasses({ open = false }: { open?: boolean }) {
  const { t } = useI18n();
  const [skill, setSkill] = useState<SkillName>("speaking");
  const draft = t("classes.draft", { skill: t(`sim.skill.${skill}`) });
  return (
    <section className={`oc${open ? " is-open" : ""}`} aria-labelledby="classes-h">
      <div className="oc-cover"><img src={cover} alt="" width={640} height={396} loading="lazy" /></div>
      <div className="oc-body">
        <p className="oc-meta"><span className="oc-dot" aria-hidden="true" />{t("classes.kind")}</p>
        <h2 id="classes-h">{t("classes.title")}</h2>
        <div className="oc-more"><p>{t("classes.text")}</p></div>
        <div className="oc-skills" role="group" aria-label={t("classes.pick")}>
          {SKILLS.map(([s, box, art]) => (
            <button key={s} type="button" aria-pressed={s === skill} onClick={() => setSkill(s)}>
              <svg viewBox={box} aria-hidden="true">{art}</svg>{t(`sim.skill.${s}`)}
            </button>
          ))}
        </div>
      </div>
      <div className="oc-foot">
        <span className="oc-id" dir="ltr">@Iambaharii</span>
        <a className="btn btn-primary" href={`${TELEGRAM_URL}?text=${encodeURIComponent(draft)}`} target="_blank" rel="noopener noreferrer"><Send aria-hidden="true" />{t("classes.cta")}</a>
      </div>
    </section>
  );
}
