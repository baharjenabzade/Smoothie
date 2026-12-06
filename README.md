## Preview

| Landing Page | Speaking Parts | Practice Features |
| :---: | :---: | :---: |
| <img src="assets/hero.png" width="300" alt="Landing Page"> | <img src="assets/speaking-parts.png" width="300" alt="Speaking Parts"> | <img src="assets/practice-features.png" width="300" alt="Practice Features"> |


# Smoothie — IELTS Speaking practice

Practise IELTS Speaking Parts 1–3, get structured AI feedback (Gemini), track recurring mistakes, build a vocabulary notebook, group related topics and reuse personal stories. English and Persian (RTL), light and dark themes.

## Stack

| Layer | Choice | Why |
|---|---|---|
| Backend | FastAPI, SQLAlchemy 2, Alembic, Pydantic | Matches the product spec; typed, fast, easy to test |
| Database | SQLite by default, PostgreSQL via `docker-compose.yml` | Zero setup locally, Postgres for production |
| AI | Google Gemini behind a provider interface (`app/ai/provider.py`) | Key stays on the server; structured, validated JSON output |
| Auth | Argon2 password hashing, JWT in an HTTP-only cookie | No tokens in `localStorage` |
| Frontend | React 19 + TypeScript + Vite, plain CSS design tokens | Small, fast, code-split per page |
| Fonts | Young Serif, Onest, Vazirmatn (self-hosted) | No third-party font requests |

## First-time setup (Windows, PowerShell)

Backend:

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\pip install -r requirements.txt
Copy-Item .env.example .env   # then edit .env: set JWT_SECRET and GEMINI_API_KEY
.\.venv\Scripts\alembic upgrade head
.\.venv\Scripts\python -m app.seed.seed
```

Frontend:

```powershell
cd frontend
npm install
```

Get a free Gemini key at https://aistudio.google.com/app/apikey and put it in `backend/.env` as `GEMINI_API_KEY=...`. Without it the site works, but evaluations, story adaptation and vocabulary generation show a clear "AI isn't set up" message (no fake results).

## Run in development

Two terminals:

```powershell
cd backend; .\.venv\Scripts\alembic upgrade head; .\.venv\Scripts\python -m app.seed.seed; .\.venv\Scripts\python -m uvicorn app.main:app --reload --port 8010
```

```powershell
cd frontend; npm run dev
```

Open http://localhost:5173. Vite proxies `/api` to the backend on port 8010 (override with the `SMOOTHIE_API` env var).

## Run as one server (production-style)

```powershell
cd frontend; npm run build
cd ..\backend; .\.venv\Scripts\python -m uvicorn app.main:app --port 8010
```

FastAPI serves the built frontend from `frontend/dist` on the same origin. For production set `ENVIRONMENT=production`, a strong `JWT_SECRET`, `COOKIE_SECURE=true`, and serve over HTTPS.

## Deploy (Render, free beta)

The repo ships a `Dockerfile` (builds the frontend, then serves everything from FastAPI) and a `render.yaml` Blueprint set up for Render's free plan.

1. Push the repo to GitHub.
2. On render.com: **New → Blueprint**, pick the repo and branch. It creates the `smoothie` web service and a free Postgres, both in Frankfurt. When asked, paste your `GEMINI_API_KEY` and put your own email in `ADMIN_EMAILS`. `JWT_SECRET` is generated for you.
3. Every start runs `alembic upgrade head` and the seed (questions, library, sample answers), so there is nothing to run by hand.
4. Register on the live site with the `ADMIN_EMAILS` address straight away: that account gets the Studio.

Free-plan limits: the service sleeps after ~15 minutes idle (first visit then takes about a minute), club voice notes are lost on restart (no disk), and the free Postgres is deleted after 30 days. `OPEN_BETA=true` unlocks every feature for everyone; set it to `false` to bring back Free/Premium limits.

### Payments (Zarinpal)

Premium is sold in Toman through Zarinpal. Set `PAYMENTS_PROVIDER=zarinpal`, your `ZARINPAL_MERCHANT_ID` and `PUBLIC_BASE_URL`. Keep `ZARINPAL_SANDBOX=true` until Zarinpal approves the merchant account, then set it to `false`. A payment only grants Premium after the server verifies it with Zarinpal for the exact amount; the callback is `/api/billing/zarinpal/callback`.

Production refuses to start without a strong `JWT_SECRET` (32+ characters) and `COOKIE_SECURE=true`. Run a single instance: rate limits and live chat are kept in memory.

## Tests

```powershell
cd backend; .\.venv\Scripts\python -m pytest -q
```

```powershell
cd frontend; npm test
```

## Project map

```
backend/
  app/main.py            app, error format, security headers, SPA serving
  app/core/              settings, security (hashing/JWT), auth deps, rate limiter
  app/models/            SQLAlchemy models (questions shared, everything else user-owned)
  app/schemas/           request/response schemas
  app/api/routes/        auth, account, content, practice, groups, stories, vocabulary
  app/services/          evaluation (band validation), insights (weaknesses, recommendations)
  app/ai/                provider interface + Gemini, versioned prompts, output schemas
  app/seed/              original IELTS-style question bank (107 questions, 25 topics)
  alembic/               migrations
frontend/src/
  pages/                 landing (hero animation), auth, privacy
  app/                   dashboard, practice, library, stories, vocabulary, insights, history, account
  components/            UI kit, hero animation, band chart, results view
  i18n/                  en.ts, fa.ts (type-checked to have the same keys)
  styles/                tokens.css (palette, light/dark), components, pages
```

## Features added in v2

- **Dictionary** (Vocabulary page, or double-click any word in Practice/feedback/reader): meanings, IPA, synonyms, antonyms and recorded pronunciation from the Free Dictionary API, falling back to Datamuse when that service is unreachable (it sits behind a Cloudflare challenge on some networks). CEFR level, word type and collocations are Gemini estimates. Results are cached in `dictionary_entries`.
- **Examiner voice + spoken answers**: "Play question" uses the browser's speech synthesis. Recorded answers are converted to 16 kHz WAV in the browser, sent to Gemini, scored on all four criteria (pronunciation included) and *not stored*; only the transcript and feedback are saved.
- **Listen & read** (Stories page): 15 original graded pieces (A1–C2) across stories, audiobooks, podcasts and readers, narrated with the device voice, plus 3 attributed external links (BBC Learning English, VOA). Edit `backend/app/seed/library.py` and re-run the seed to add more.
- **Plans**: Free (daily AI quotas, set in `.env`: `FREE_*_PER_DAY`) and Premium. Prices are placeholders: set `PRICE_MONTHLY`, `PRICE_YEARLY`, `PRICE_CURRENCY`. No payment provider is connected (`PAYMENTS_PROVIDER=none`); grant Premium manually:

  ```powershell
  cd backend; .\.venv\Scripts\python -m app.admin grant-premium learner@example.com 30
  ```

- **Missions & points**: daily/weekly/milestone missions verified against real activity, an append-only points ledger (no double claims), invite links (`/register?ref=CODE`; the inviter gets 100 pts after the friend's first evaluated answer, the friend gets 50), and points-to-discount codes (10/20/30%, 90 days, single use) applied at checkout.
- **Clubs & partners**: official and user-created clubs, club feeds (optionally sharing an answer), opt-in partner discovery by band, partner requests, speaking sessions with real-time chat (WebSocket) and voice notes, blocking and reporting (`python -m app.admin reports`). Other learners only ever see first name + last initial, bio and target band (estimated band only if opted in).
- **Brand loader** and homepage motion: the cup loader, the scroll-drawn "smoother path", and one-time in-view moments. All respect reduced-motion settings.

Microphone access needs a real browser (Chrome, Edge, Firefox, Safari) on `localhost` or HTTPS. The in-app preview pane blocks it.

## Content studio (admins)

Make your account an admin, then open **Content studio** in the sidebar:

```powershell
cd backend; .\.venv\Scripts\python -m app.admin make-admin you@example.com
```

| Tab | What it does |
|---|---|
| Questions | Add, edit, hide or delete practice questions; import CSV/JSON with a dry-run preview and per-row errors. Each question records its `source` (e.g. a book or app name). Questions learners have answered are hidden, not deleted. |
| Dictionary | Hand-made entries (level, Persian meaning, examples, collocations, synonyms/antonyms). They appear first in every lookup. Re-importing a word updates it. |
| Library | Graded stories, audiobooks, podcasts and readers (A1–C2), or links to external resources. |
| References | Reference material for the AI (sample answers, band notes, tips). Documents are split into passages and searched with BM25 each time the AI evaluates an answer or builds a vocabulary list; the top passages are passed in as reference data and the feedback lists which documents informed it. "Test what the AI would see" previews retrieval for any question. |

Templates for every import are in `content-templates/` (also downloadable inside the studio). Only import content you wrote or have permission to use; material from books or apps (for example a published IELTS book or another app's question bank) needs the publisher's permission.

## Notes

- Band scores are AI estimates, computed server-side from the criteria: three for typed answers (pronunciation is never scored from text), four for spoken answers.
- Evaluation prompts are versioned (`app/ai/prompts.py`) and stored with every answer.
- The question bank is original, written for Smoothie, not copied from official papers.
- Not built yet: flashcards/spaced repetition, live voice calls (WebRTC), real payment checkout.
