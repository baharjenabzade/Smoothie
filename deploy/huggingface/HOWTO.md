# Hugging Face Space (free beta)

Live: https://baharjbz-smoothie.hf.space (Space: BaharJBZ/smoothie, Gradio SDK on free ZeroGPU hardware).

The Space repo is a flat snapshot, not this repo: `app.py`, `requirements.txt` and `README.md` from this folder at
the root, plus `backend/` (without tests) and the built `frontend/dist`. Images go through Git LFS.

Redeploy (PowerShell or Git Bash, from the repo root):

1. `cd frontend; npm run build; cd ..`
2. Make an empty folder, copy in the git-tracked files of `backend/` (`git ls-files backend`, minus `backend/tests`),
   `frontend/dist` and the three files here. Tracked files only: `backend/content/` holds licensed Cambridge material
   that must never reach the public Space, and `.env` / `*.db` stay local too.
3. In that folder: `git init -b main`, `git lfs install --local`,
   `git lfs track "*.png" "*.webp" "*.jpg" "*.ico" "*.woff" "*.woff2" "*.ttf" "*.mp3" "*.pdf"`, commit,
   then `git push --force https://huggingface.co/spaces/BaharJBZ/smoothie main` (password = a Write token).

Space secrets: GEMINI_API_KEY, JWT_SECRET, ADMIN_EMAILS, OPEN_BETA=true, and for sign-in extras GOOGLE_CLIENT_ID,
MAIL_RELAY_URL, MAIL_RELAY_SECRET, PUBLIC_BASE_URL=https://baharjbz-smoothie.hf.space (see ../mail-relay/README.md).
DATABASE_URL is a secret holding the Neon Postgres connection string (direct, not pooled). Without it, data falls
back to a SQLite file inside the Space that is reset whenever the Space restarts or rebuilds.

Cambridge tests are licensed and never go in this public Space. They live in the private dataset
`BaharJBZ/smoothie-cambridge` (the built JSON, MP3 and chart files from `backend/content/cambridge`). On every start,
`app.py` downloads them into `backend/content/cambridge`. It needs a variable `CAMBRIDGE_DATASET=BaharJBZ/smoothie-cambridge`
and a secret `HF_TOKEN` holding a fine-grained token with read access to that dataset only. Without them, the site
starts normally and the Cambridge books show as coming soon. After building new tests, upload them to the dataset
again and restart the Space.
