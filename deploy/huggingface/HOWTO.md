# Hugging Face Space (free beta)

Live: https://baharjbz-smoothie.hf.space (Space: BaharJBZ/smoothie, Gradio SDK on free ZeroGPU hardware).

The Space repo is a flat snapshot, not this repo: `app.py`, `requirements.txt` and `README.md` from this folder at
the root, plus `backend/` (without tests) and the built `frontend/dist`. Images go through Git LFS.

Redeploy (PowerShell or Git Bash, from the repo root):

1. `cd frontend; npm run build; cd ..`
2. Make an empty folder, copy in `backend/` (minus `backend/tests`), `frontend/dist` and the three files here.
3. In that folder: `git init -b main`, `git lfs install --local`,
   `git lfs track "*.png" "*.webp" "*.jpg" "*.ico" "*.woff" "*.woff2" "*.ttf" "*.mp3" "*.pdf"`, commit,
   then `git push --force https://huggingface.co/spaces/BaharJBZ/smoothie main` (password = a Write token).

Space secrets: GEMINI_API_KEY, JWT_SECRET, ADMIN_EMAILS, OPEN_BETA=true, and for sign-in extras GOOGLE_CLIENT_ID,
MAIL_RELAY_URL, MAIL_RELAY_SECRET, PUBLIC_BASE_URL=https://baharjbz-smoothie.hf.space (see ../mail-relay/README.md).
Data is a SQLite file inside the Space and is reset whenever the Space restarts or rebuilds.
