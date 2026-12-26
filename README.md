# Smoothie — IELTS preparation

Practise IELTS Speaking with instant AI feedback, get Writing Task 1 and Task 2 marked on the four official criteria, and sit complete Listening, Reading and Writing tests on a screen laid out like the computer-delivered exam. One dashboard turns every answer, essay and test into an overall band and a band per skill. English and Persian (RTL), light and dark themes.

Live beta: https://baharjbz-smoothie.hf.space

## Preview

![A tour of Smoothie: the landing page, the skill dashboard, speaking practice, writing feedback, insights with the AI coach, the exam simulator catalogue, a test page and the exam screen](assets/smoothie-tour.gif)

| Landing Page | Speaking Parts | Practice Features |
| :---: | :---: | :---: |
| <img src="assets/hero.png" width="300" alt="Landing Page"> | <img src="assets/speaking-parts.png" width="300" alt="Speaking Parts"> | <img src="assets/practice-features.png" width="300" alt="Practice Features"> |

## What it does

| Area | What the learner gets |
|---|---|
| Speaking | Parts 1–3 typed or recorded, a band per criterion, corrected sentences, a model answer, live mock tests booked with the teacher (paid, with a downloadable evaluation), shadowing and a fix-it drill built from their own mistakes |
| Writing | Task 1 (charts drawn like the printed paper) and Task 2 in practice or timed mode; a band per criterion, notes on every paragraph, corrections and a band 8 model answer to highlight |
| Exam simulator | Cambridge IELTS 1–21 (four tests per book, used under licence) plus an original Smoothie test. Take the full test (Listening → Reading → Writing) or one skill in practice mode (no timer, check each part) or exam mode (timed, audio once). One test is free; the rest need Premium |
| Dashboard | Overall band and one band per skill (Speaking, Writing, Reading, Listening) with trends, plus recent work across all skills |
| Insights | Recurring grammar mistakes from both speaking and writing, accuracy by Reading/Listening question type, writing criteria averages, and a weekly AI coach report naming the three things that cost the most |

## Stack

| Layer | Choice | Why |
|---|---|---|
| Backend | FastAPI, SQLAlchemy 2, Alembic, Pydantic | Matches the product spec; typed, fast, easy to test |
| Database | SQLite by default, PostgreSQL via `docker-compose.yml` | Zero setup locally, Postgres for production |
| AI | Google Gemini behind a provider interface (`app/ai/provider.py`) | Key stays on the server; structured, validated JSON output |
| Auth | Argon2 password hashing, JWT in an HTTP-only cookie | No tokens in `localStorage` |
| Frontend | React 19 + TypeScript + Vite, plain CSS design tokens | Small, fast, code-split per page |
| Fonts | Young Serif, Onest, Baloo Bhaijaan 2, Estedad (self-hosted) | No third-party font requests |

## First-time setup (Windows, PowerShell)

Backend:

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\pip install -r requirements.txt
Copy-Item .env.example .env   # then edit .env: set JWT_SECRET and GEMINI_API_KEY
.\.venv\Scripts\alembic upgrade head
.\.venv\Scripts\python -m app.seed.seed
.\.venv\Scripts\python -m app.seed.demo   # optional: demo learners for trying every page (--remove deletes them)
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

## Deploy

The live beta runs on a free Hugging Face Space. Redeploy steps and the Space secrets are in `deploy/huggingface/HOWTO.md`. Every start runs the migrations and the seed. The Space's SQLite file resets whenever the Space rebuilds.

### Render (alternative)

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
  app/api/routes/        auth, account, content, practice, groups, stories, vocabulary, writing, simulator
  app/services/          evaluation (band validation), insights (skill bands, mistakes, question types, coach data)
  app/ai/                provider interface + Gemini, versioned prompts, output schemas
  app/seed/              original question bank, writing tasks, simulator tests, papers.py (test catalogue + licensed content loader)
  content/cambridge/     licensed Cambridge IELTS files (JSON, audio, chart images): gitignored, never committed
  alembic/               migrations
frontend/src/
  pages/                 landing (hero animation), auth, privacy
  app/                   dashboard, practice, writing, simulator (catalogue, test page, exam screen), insights, library, stories, vocabulary, history, account
  components/            UI kit, hero animation, band chart, results view
  i18n/                  en.ts, fa.ts (type-checked to have the same keys)
  styles/                tokens.css (palette, light/dark), components, pages
```

## Features added in v2

- **Dictionary** (Vocabulary page, or double-click any word in Practice/feedback/reader): meanings, IPA, synonyms, antonyms and recorded pronunciation from the Free Dictionary API, falling back to Datamuse when that service is unreachable (it sits behind a Cloudflare challenge on some networks). CEFR level, word type and collocations are Gemini estimates. Results are cached in `dictionary_entries`.
- **Examiner voice + spoken answers**: "Play question" uses the browser's speech synthesis. Recorded answers are converted to 16 kHz WAV in the browser, sent to Gemini, scored on all four criteria (pronunciation included) and *not stored*; only the transcript and feedback are saved.
- **Listen & read** (Stories page): 15 original graded pieces (A1–C2) across stories, audiobooks, podcasts and readers, narrated with the device voice, plus 3 attributed external links (BBC Learning English, VOA). Edit `backend/app/seed/library.py` and re-run the seed to add more.
- **Plans**: Free (daily AI quotas, set in `.env`: `FREE_*_PER_DAY`) and Premium. Prices are placeholders: set `PRICE_MONTHLY`, `PRICE_3_MONTHS`, `PRICE_6_MONTHS`, `PRICE_9_MONTHS`, `PRICE_YEARLY` (each is the price of the whole package), `PRICE_CURRENCY`. No payment provider is connected (`PAYMENTS_PROVIDER=none`); grant Premium manually:

  ```powershell
  cd backend; .\.venv\Scripts\python -m app.admin grant-premium learner@example.com 30
  ```

- **Missions & points**: daily/weekly/milestone missions verified against real activity, an append-only points ledger (no double claims), invite links (`/register?ref=CODE`; the inviter gets 100 pts after the friend's first evaluated answer, the friend gets 50), and points-to-discount codes (10/20/30%, 90 days, single use) applied at checkout.
- **Clubs & partners**: official and user-created clubs, club feeds (optionally sharing an answer), opt-in partner discovery by band, partner requests, speaking sessions with real-time chat (WebSocket) and voice notes, blocking and reporting (`python -m app.admin reports`). Other learners only ever see first name + last initial, bio and target band (estimated band only if opted in).
- **Brand loader** and homepage motion: the cup loader, the scroll-drawn "smoother path", and one-time in-view moments. All respect reduced-motion settings.

Microphone access needs a real browser (Chrome, Edge, Firefox, Safari) on `localhost` or HTTPS. The in-app preview pane blocks it.

## Writing, exam simulator and AI coach

- **Writing**: `POST /api/writing/evaluate` marks one task with Gemini (prompt version `writing-1.1`). Bands are validated and rounded on the server: Task 2 counts twice as much as Task 1. Grammar mistakes found in essays are stored with the speaking ones, so Insights and the fix-it drill use both. Free accounts get `FREE_WRITING_EVALUATIONS_PER_DAY` marked answers (default 2, one full Writing test).
- **Exam simulator**: tests are `test -> parts -> groups -> questions` (see `app/seed/simulator.py`). The answer key never leaves the server before grading. Reading and Listening raw scores convert to bands with the practice tables in the same file. Listening uses the original recording when a test has one, otherwise the browser's voice.
- **Cambridge IELTS 1–21**: each test is one file, `backend/content/cambridge/<book>-<test>.json`, next to its audio and chart images (format in `app/seed/papers.py`). A test without a file shows as "Coming soon". `CAMBRIDGE_FREE_TEST` (default `cambridge-1-1`) is free and the rest need Premium. Audio and images are served only through `/api/simulator/papers/{id}/assets/{name}` to learners who may open the test. The content is licensed: keep it out of git and out of any public deploy (the GitHub repo and the Space are public). Deploy it from a private store instead.
- **AI coach**: `POST /api/insights/coach` sends the learner's aggregated mistakes and scores (no name or email) to Gemini and stores a three-point report. One report a week per learner, and only once there is enough history.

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
- The speaking question bank, writing tasks and the Smoothie practice test are original, written for Smoothie. Cambridge IELTS tests are used under licence and are not stored in this repository.
- Not built yet: live voice calls (WebRTC).
