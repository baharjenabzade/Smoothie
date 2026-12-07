import { Check, Layers, Plus, RotateCcw, Trash2, Volume2, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { api } from "../lib/api";
import { usePrefersReducedMotion } from "../lib/hooks";
import { useI18n, type Key } from "../lib/i18n";
import { speak, stopSpeaking, ttsSupported } from "../lib/speech";
import { CEFR_LEVELS, type CefrLevel, type Deck, type VocabItem } from "../lib/types";
import { LevelMeter } from "./LevelMeter";
import { ConfirmDialog, Field, Modal, Skeleton, useToast } from "./ui";

/*
 * Flashcards and quizzes built from the learner's own saved vocabulary.
 * - Deck shelf: each deck is drawn as a small stack of cards (name, size, level spread, how much is learned).
 * - Builder: filter by topic and level, search, then pick words (or select everything shown).
 * - Study: a real two-sided card that flips in 3D; "Got it" / "Still learning" sends it off the stack.
 * - Quiz: four-option questions in both directions (meaning -> word, word -> meaning).
 * Both modes report results to the server, which moves each term's mastery (0-5) up or down.
 */

function shuffle<T>(xs: T[]): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/* ---------------- deck builder ---------------- */

function DeckBuilder({ all, onCreated, onCancel }: { all: VocabItem[]; onCreated: (d: Deck) => void; onCancel: () => void }) {
  const { t, fmt, errorText } = useI18n();
  const [name, setName] = useState("");
  const [topics, setTopics] = useState<string[]>([]);
  const [levels, setLevels] = useState<CefrLevel[]>([]);
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [err, setErr] = useState<{ name?: string; pick?: string; form?: unknown }>({});
  const [busy, setBusy] = useState(false);

  const allTopics = useMemo(() => [...new Set(all.map((v) => v.topic).filter(Boolean))].sort(), [all]);
  const presentLevels = useMemo(() => CEFR_LEVELS.filter((l) => all.some((v) => v.level === l)), [all]);
  const shown = useMemo(() => all.filter((v) =>
    (!topics.length || topics.includes(v.topic)) && (!levels.length || (v.level && levels.includes(v.level))) &&
    (!q.trim() || v.term.toLowerCase().includes(q.trim().toLowerCase()) || v.meaning.toLowerCase().includes(q.trim().toLowerCase()))
  ), [all, topics, levels, q]);

  const toggle = <T,>(xs: T[], x: T) => (xs.includes(x) ? xs.filter((y) => y !== x) : [...xs, x]);
  const togglePick = (id: number) => setPicked((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const suggestedName = [topics.join(", "), levels.join("–")].filter(Boolean).join(" · ");

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    const finalName = (name.trim() || suggestedName).slice(0, 80);
    const fe: typeof err = {};
    if (!finalName) fe.name = t("field.required");
    if (!picked.size) fe.pick = t("fc.b.pick");
    setErr(fe);
    if (fe.name || fe.pick) return;
    setBusy(true);
    try { onCreated(await api.createDeck({ name: finalName, item_ids: all.filter((v) => picked.has(v.id)).map((v) => v.id) })); }
    catch (x) { setErr({ form: x }); } finally { setBusy(false); }
  }

  return (
    <form className="stack fcb" onSubmit={submit} noValidate>
      <h2 id="fcb-h">{t("fc.b.title")}</h2>
      {err.form !== undefined && <div className="alert alert-error" role="alert">{errorText(err.form)}</div>}
      <Field label={t("fc.b.name")} error={err.name}>
        {({ id, describedBy, invalid }) => <input id={id} className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={80}
          placeholder={suggestedName || t("fc.b.namePlaceholder")} aria-invalid={invalid} aria-describedby={describedBy} />}
      </Field>

      {allTopics.length > 0 && (
        <fieldset className="fcb-group">
          <legend>{t("fc.b.topics")}</legend>
          <div className="fcb-chips">
            {allTopics.map((tp) => (
              <button key={tp} type="button" className="fcb-chip" aria-pressed={topics.includes(tp)} onClick={() => setTopics((xs) => toggle(xs, tp))}>{tp}</button>
            ))}
          </div>
        </fieldset>
      )}
      {presentLevels.length > 0 && (
        <fieldset className="fcb-group">
          <legend>{t("fc.b.levels")}</legend>
          <div className="fcb-chips">
            {presentLevels.map((l) => (
              <button key={l} type="button" className="fcb-chip fcb-lvl" data-band={l[0]} aria-pressed={levels.includes(l)} onClick={() => setLevels((xs) => toggle(xs, l))}>
                <b>{l}</b><span>{t(`cefr.${l}` as Key)}</span>
              </button>
            ))}
          </div>
        </fieldset>
      )}

      <div className="fcb-bar">
        <input type="search" className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("fc.b.search")} aria-label={t("fc.b.search")} />
        <button type="button" className="btn btn-secondary btn-sm" disabled={!shown.length}
          onClick={() => setPicked((s) => new Set([...s, ...shown.map((v) => v.id)]))}>{t("fc.b.selectShown", { n: fmt.num(shown.length) })}</button>
        <button type="button" className="btn btn-quiet btn-sm" disabled={!picked.size} onClick={() => setPicked(new Set())}>{t("fc.b.clear")}</button>
      </div>

      <div className="fcb-list" role="group" aria-label={t("fc.b.title")}>
        {shown.length === 0 ? <p className="muted" style={{ padding: 16 }}>{t("fc.b.none")}</p> : shown.map((v) => (
          <label key={v.id} className={`fcb-row ${picked.has(v.id) ? "is-on" : ""}`}>
            <input type="checkbox" checked={picked.has(v.id)} onChange={() => togglePick(v.id)} />
            <b className="en">{v.term}</b>
            <span className="fcb-mean" dir="auto">{v.meaning}</span>
            <LevelMeter level={v.level} compact />
          </label>
        ))}
      </div>
      {err.pick && <p className="field-error" role="alert">{err.pick}</p>}

      <div className="dialog-actions">
        <span className="subtle fcb-count" aria-live="polite">{t("fc.b.selected", { n: fmt.num(picked.size) })}</span>
        <button type="button" className="btn btn-secondary" onClick={onCancel}>{t("action.cancel")}</button>
        <button type="submit" className="btn btn-primary" disabled={busy}>{busy && <span className="spinner" aria-hidden="true" />}{t("fc.b.create")}</button>
      </div>
    </form>
  );
}

/* ---------------- study (flip cards) ---------------- */

function StudySession({ deck, cards, onClose, onReviewed }: {
  deck: Deck; cards: VocabItem[]; onClose: () => void; onReviewed: (m: { id: number; mastery: number }[]) => void;
}) {
  const { t, fmt } = useI18n();
  const reduced = usePrefersReducedMotion();
  const [queue, setQueue] = useState(() => shuffle(cards));
  const [i, setI] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [leaving, setLeaving] = useState<"known" | "again" | null>(null);
  const [instant, setInstant] = useState(false);       // reset the flip without animating it
  const results = useRef(new Map<number, boolean>());
  const [done, setDone] = useState(false);
  const flipRef = useRef<HTMLButtonElement>(null);
  const card = queue[i];
  useEffect(() => { if (!done) flipRef.current?.focus(); }, [i, done]);

  const finish = useCallback(async () => {
    setDone(true);
    const list = [...results.current].map(([id, known]) => ({ id, known }));
    if (list.length) { try { onReviewed((await api.reviewVocab({ deck_id: deck.id, results: list })).items); } catch { /* offline: keep the round anyway */ } }
  }, [deck.id, onReviewed]);

  const answer = useCallback((known: boolean) => {
    if (!card || leaving) return;
    results.current.set(card.id, known);
    setLeaving(known ? "known" : "again");
    window.setTimeout(() => {
      setInstant(true); setFlipped(false); setLeaving(null);
      if (i + 1 >= queue.length) finish(); else setI(i + 1);
      requestAnimationFrame(() => requestAnimationFrame(() => setInstant(false)));
    }, reduced ? 0 : 340);
  }, [card, leaving, i, queue.length, finish, reduced]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (done || (e.target as HTMLElement).closest("input,textarea,select")) return;
      const rtl = document.documentElement.dir === "rtl";
      if (e.key === " " || e.key === "Enter") { if ((e.target as HTMLElement).closest("button")) return; e.preventDefault(); setFlipped((f) => !f); }
      else if (e.key === (rtl ? "ArrowLeft" : "ArrowRight")) answer(true);
      else if (e.key === (rtl ? "ArrowRight" : "ArrowLeft")) answer(false);
    };
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("keydown", onKey); stopSpeaking(); };
  }, [answer, done]);

  if (done) {
    const known = [...results.current.values()].filter(Boolean).length;
    const again = queue.filter((c) => results.current.get(c.id) === false);
    return (
      <div className="study-done">
        <span className="study-done-art" aria-hidden="true"><Layers /></span>
        <h2>{t("fc.s.doneTitle")}</h2>
        <p className="muted">{t("fc.s.doneBody", { k: fmt.num(known), l: fmt.num(again.length) })}</p>
        <div className="dialog-actions" style={{ justifyContent: "center" }}>
          {again.length > 0 && (
            <button type="button" className="btn btn-secondary" onClick={() => { results.current = new Map(); setQueue(shuffle(again)); setI(0); setDone(false); }}>
              <RotateCcw />{t("fc.s.repeat", { n: fmt.num(again.length) })}
            </button>
          )}
          <button type="button" className="btn btn-primary" onClick={onClose}>{t("fc.s.finish")}</button>
        </div>
      </div>
    );
  }

  const left = queue.length - i;
  return (
    <div className="study">
      <div className="study-top">
        <h2 className="study-deck">{deck.name}</h2>
        <span className="subtle" aria-live="polite">{t("fc.s.progress", { i: fmt.num(i + 1), n: fmt.num(queue.length) })}</span>
      </div>
      <div className="study-bar" aria-hidden="true"><span style={{ transform: `scaleX(${i / queue.length})` }} /></div>

      <div className="fc-stage">
        {left > 2 && <div className="fc-ghost g2" aria-hidden="true" />}
        {left > 1 && <div className="fc-ghost g1" aria-hidden="true" />}
        <div key={card.id} className={`fc ${flipped ? "is-flipped" : ""} ${leaving ? `is-${leaving}` : ""} ${instant ? "is-instant" : ""}`}
          onClick={(e) => { if (!(e.target as HTMLElement).closest("button")) setFlipped((f) => !f); }}>
          <div className="fc-inner">
            <section className="fc-face fc-front" aria-hidden={flipped} aria-label={t("fc.s.front")}>
              <span className="fc-corner" aria-hidden="true">{card.level || "·"}</span>
              <span className="fc-corner fc-corner-end" aria-hidden="true">{card.level || "·"}</span>
              <div className="fc-meta">
                <LevelMeter level={card.level} compact />
                <span className="chip">{t(`vocab.type.${card.type}` as Key)}</span>
              </div>
              <p className="fc-term en">{card.term}</p>
              {card.topic && <span className="fc-topic subtle">{card.topic}</span>}
              {ttsSupported() && (
                <button type="button" className="btn btn-quiet btn-sm fc-say" tabIndex={flipped ? -1 : 0} onClick={() => speak(card.term)}>
                  <Volume2 />{t("fc.s.listen")}
                </button>
              )}
            </section>
            <section className="fc-face fc-back" aria-hidden={!flipped} aria-label={t("fc.s.back")}>
              <b className="fc-back-term en">{card.term}</b>
              <p className="fc-meaning" dir="auto">{card.meaning || t("fc.s.noMeaning")}</p>
              {card.example && <p className="fc-ex en">“{card.example}”</p>}
              {card.synonyms.length > 0 && <p className="fc-syn en">{card.synonyms.slice(0, 4).join(" · ")}</p>}
            </section>
          </div>
        </div>
      </div>

      <p className="study-hint subtle">{t("fc.s.hint")}</p>
      <div className="study-actions">
        <button type="button" className="btn btn-secondary study-again" onClick={() => answer(false)}><X />{t("fc.s.again")}</button>
        <button ref={flipRef} type="button" className="btn btn-quiet" onClick={() => setFlipped((f) => !f)} aria-pressed={flipped}><RotateCcw />{t("fc.s.flip")}</button>
        <button type="button" className="btn btn-primary study-got" onClick={() => answer(true)}><Check />{t("fc.s.got")}</button>
      </div>
    </div>
  );
}

/* ---------------- quiz ---------------- */

type Question = { item: VocabItem; dir: "meaning" | "term"; options: VocabItem[] };

function buildQuiz(deckCards: VocabItem[], pool: VocabItem[]): Question[] {
  const usable = deckCards.filter((v) => v.meaning.trim());
  const others = pool.filter((v) => v.meaning.trim());
  return shuffle(usable).slice(0, 10).map((item, n) => {
    const distract = shuffle(others.filter((o) => o.id !== item.id && o.meaning !== item.meaning)).slice(0, 3);
    return { item, dir: n % 2 ? "term" : "meaning", options: shuffle([item, ...distract]) };
  });
}

function QuizSession({ deck, cards, pool, onClose, onReviewed }: {
  deck: Deck; cards: VocabItem[]; pool: VocabItem[]; onClose: () => void; onReviewed: (m: { id: number; mastery: number }[]) => void;
}) {
  const { t, fmt } = useI18n();
  const [qs, setQs] = useState(() => buildQuiz(cards, pool));
  const [n, setN] = useState(0);
  const [chosen, setChosen] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [done, setDone] = useState(false);
  const results = useRef<{ id: number; known: boolean }[]>([]);
  const nextRef = useRef<HTMLButtonElement>(null);
  const enough = qs.length > 0 && qs.every((q) => q.options.length === 4);

  useEffect(() => { if (chosen !== null) nextRef.current?.focus(); }, [chosen]);

  if (!enough) return <div className="study-done"><p className="muted">{t("fc.q.need")}</p><button type="button" className="btn btn-primary" onClick={onClose}>{t("action.close")}</button></div>;

  async function next() {
    if (n + 1 < qs.length) { setN(n + 1); setChosen(null); return; }
    setDone(true);
    try { onReviewed((await api.reviewVocab({ deck_id: deck.id, results: results.current })).items); } catch { /* ignore */ }
  }

  if (done) {
    const pct = score / qs.length;
    return (
      <div className="study-done">
        <svg className="quiz-ring" viewBox="0 0 120 120" aria-hidden="true">
          <circle cx="60" cy="60" r="50" className="qr-track" />
          <circle cx="60" cy="60" r="50" className="qr-fill" pathLength={1} style={{ strokeDashoffset: 1 - pct }} />
          <text x="60" y="68" textAnchor="middle">{fmt.num(score)}/{fmt.num(qs.length)}</text>
        </svg>
        <h2>{t("fc.q.score", { s: fmt.num(score), n: fmt.num(qs.length) })}</h2>
        <div className="dialog-actions" style={{ justifyContent: "center" }}>
          <button type="button" className="btn btn-secondary" onClick={() => { setQs(buildQuiz(cards, pool)); setN(0); setChosen(null); setScore(0); setDone(false); results.current = []; }}>
            <RotateCcw />{t("fc.q.retry")}
          </button>
          <button type="button" className="btn btn-primary" onClick={onClose}>{t("fc.s.finish")}</button>
        </div>
      </div>
    );
  }

  const q = qs[n];
  const pick = (o: VocabItem) => {
    if (chosen !== null) return;
    setChosen(o.id);
    const ok = o.id === q.item.id;
    if (ok) setScore((s) => s + 1);
    results.current.push({ id: q.item.id, known: ok });
  };
  return (
    <div className="study quiz">
      <div className="study-top">
        <h2 className="study-deck">{deck.name}</h2>
        <span className="subtle">{t("fc.q.progress", { i: fmt.num(n + 1), n: fmt.num(qs.length) })}</span>
      </div>
      <div className="study-bar" aria-hidden="true"><span style={{ transform: `scaleX(${n / qs.length})` }} /></div>
      <div key={n} className="quiz-q">
        <span className="quiz-k">{q.dir === "meaning" ? t("fc.q.whichWord") : t("fc.q.whatMeans")}</span>
        {q.dir === "meaning" ? <p className="quiz-prompt" dir="auto">{q.item.meaning}</p> : <p className="quiz-prompt quiz-term en">{q.item.term}</p>}
        <div className="quiz-opts" role="group" aria-label={q.dir === "meaning" ? t("fc.q.whichWord") : t("fc.q.whatMeans")}>
          {q.options.map((o, k) => {
            const state = chosen === null ? "" : o.id === q.item.id ? "is-right" : o.id === chosen ? "is-wrong" : "is-dim";
            return (
              <button key={o.id} type="button" className={`quiz-opt ${state}`} style={{ ["--i" as string]: k }} onClick={() => pick(o)} aria-disabled={chosen !== null}>
                <span className="quiz-letter" aria-hidden="true">{"ABCD"[k]}</span>
                <span className={q.dir === "meaning" ? "en" : ""} dir="auto">{q.dir === "meaning" ? o.term : o.meaning}</span>
                {state === "is-right" && <Check className="quiz-mark" aria-hidden="true" />}
                {state === "is-wrong" && <X className="quiz-mark" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
        <div className="quiz-foot" aria-live="polite">
          {chosen !== null && (
            <>
              <span className={chosen === q.item.id ? "quiz-ok" : "quiz-no"}>{chosen === q.item.id ? t("fc.q.correct") : t("fc.q.wrong")}</span>
              <button ref={nextRef} type="button" className="btn btn-primary" onClick={next}>{n + 1 < qs.length ? t("fc.q.next") : t("fc.q.see")}</button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/* ---------------- shelf ---------------- */

export function FlashcardsPanel({ refreshKey, onMastery }: { refreshKey: number; onMastery: (m: { id: number; mastery: number }[]) => void }) {
  const { t, fmt } = useI18n();
  const toast = useToast();
  const [decks, setDecks] = useState<Deck[] | null>(null);
  const [all, setAll] = useState<VocabItem[]>([]);
  const [mode, setMode] = useState<{ kind: "build" } | { kind: "study" | "quiz"; deck: Deck } | null>(null);
  const [deleting, setDeleting] = useState<Deck | null>(null);

  useEffect(() => {
    let live = true;
    Promise.all([api.decks(), api.vocabulary({ limit: 200 })]).then(([d, v]) => { if (live) { setDecks(d); setAll(v.items); } })
      .catch(() => { if (live) setDecks([]); });
    return () => { live = false; };
  }, [refreshKey]);

  // arriving from today's plan (/app/vocabulary#flashcards): bring the decks into view once they've loaded
  useEffect(() => {
    if (decks && window.location.hash === "#flashcards") document.getElementById("flashcards")?.scrollIntoView({ block: "start" });
  }, [decks !== null]); // eslint-disable-line react-hooks/exhaustive-deps

  const byId = useMemo(() => new Map(all.map((v) => [v.id, v])), [all]);
  const cardsOf = (d: Deck) => d.item_ids.map((id) => byId.get(id)).filter((v): v is VocabItem => !!v);
  const reviewed = (m: { id: number; mastery: number }[]) => {
    const map = new Map(m.map((x) => [x.id, x.mastery]));
    setAll((xs) => xs.map((v) => (map.has(v.id) ? { ...v, mastery: map.get(v.id)! } : v)));
    if (mode && mode.kind !== "build") setDecks((ds) => ds && ds.map((d) => (d.id === mode.deck.id ? { ...d, last_studied: new Date().toISOString() } : d)));
    onMastery(m);
  };

  async function confirmDelete() {
    if (!deleting) return;
    try { await api.deleteDeck(deleting.id); setDecks((ds) => ds && ds.filter((d) => d.id !== deleting.id)); toast(t("fc.deleted")); }
    catch { toast(t("error.generic")); }
    setDeleting(null);
  }

  return (
    <section className="fc-panel" id="flashcards" aria-labelledby="fc-h" style={{ scrollMarginTop: 80 }}>
      <div className="fc-panel-head">
        <div>
          <h2 id="fc-h">{t("fc.title")}</h2>
          <p className="muted">{t("fc.sub")}</p>
        </div>
        <button type="button" className="btn btn-primary" disabled={!all.length} onClick={() => setMode({ kind: "build" })}><Plus />{t("fc.new")}</button>
      </div>

      {decks === null ? (
        <div className="deck-shelf"><Skeleton h={190} r={16} /><Skeleton h={190} r={16} /></div>
      ) : decks.length === 0 ? (
        <p className="muted fc-empty">{all.length ? t("fc.empty") : t("fc.needWords")}</p>
      ) : (
        <ul className="deck-shelf">
          {decks.map((d, k) => {
            const cards = cardsOf(d);
            const learned = cards.length ? Math.round((cards.reduce((s, c) => s + c.mastery, 0) / (cards.length * 5)) * 100) : 0;
            const lv = CEFR_LEVELS.filter((l) => cards.some((c) => c.level === l));
            return (
              <li key={d.id} className="deck" style={{ ["--i" as string]: k }}>
                <div className="deck-card">
                  <div className="deck-top">
                    <span className="deck-count">{t("fc.cards", { n: fmt.num(cards.length) })}</span>
                    <button type="button" className="btn btn-quiet btn-icon btn-sm" aria-label={`${t("action.remove")}: ${d.name}`} onClick={() => setDeleting(d)}><Trash2 /></button>
                  </div>
                  <h3 className="deck-name" dir="auto">{d.name}</h3>
                  {lv.length > 0 && <div className="deck-levels">{lv.map((l) => <span key={l} data-band={l[0]}>{l}</span>)}</div>}
                  <div className="deck-progress">
                    <span className="deck-meter" aria-hidden="true"><i style={{ transform: `scaleX(${learned / 100})` }} /></span>
                    <span className="subtle">{t("fc.learned", { n: fmt.num(learned) })} · {d.last_studied ? t("fc.studied", { date: fmt.dateShort(d.last_studied) }) : t("fc.neverStudied")}</span>
                  </div>
                  <div className="deck-actions">
                    <button type="button" className="btn btn-primary btn-sm" disabled={!cards.length} onClick={() => setMode({ kind: "study", deck: d })}><Layers />{t("fc.study")}</button>
                    <button type="button" className="btn btn-secondary btn-sm" disabled={!cards.length} onClick={() => setMode({ kind: "quiz", deck: d })}>{t("fc.quiz")}</button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <Modal open={!!mode} onClose={() => setMode(null)} wide labelledBy={mode?.kind === "build" ? "fcb-h" : undefined}>
        {mode?.kind === "build" && (
          <DeckBuilder all={all} onCancel={() => setMode(null)}
            onCreated={(d) => { setDecks((ds) => [d, ...(ds ?? [])]); setMode(null); toast(t("fc.b.created")); }} />
        )}
        {mode?.kind === "study" && <StudySession deck={mode.deck} cards={cardsOf(mode.deck)} onClose={() => setMode(null)} onReviewed={reviewed} />}
        {mode?.kind === "quiz" && <QuizSession deck={mode.deck} cards={cardsOf(mode.deck)} pool={all} onClose={() => setMode(null)} onReviewed={reviewed} />}
      </Modal>
      <ConfirmDialog open={!!deleting} title={t("fc.deleteTitle", { name: deleting?.name ?? "" })} body={t("fc.deleteBody")}
        confirmLabel={t("action.remove")} onCancel={() => setDeleting(null)} onConfirm={confirmDelete} />
    </section>
  );
}
