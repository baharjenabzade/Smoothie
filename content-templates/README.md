# Content templates

Templates for the Content studio (sign in as an admin, then open **Content studio** in the sidebar).

| File | Studio tab | Notes |
|---|---|---|
| `questions.csv` / `questions.json` | Questions | `part` 1–3. Topics are slugs or names, separated by `;` (new topics are created). Part 2 needs `cue_points`, separated by `|`. |
| `dictionary.csv` | Dictionary | `level` A1–C2 or empty; `type` word, collocation, idiom, phrasal_verb or expression. Lists separated by `|`. Re-importing a word updates it. |
| `library.json` | Library | `kind` story, audiobook, podcast or reader; `level` A1–C2. In `body`, a blank line starts a paragraph, `## Title` starts a chapter, podcasts use `Speaker: line`. `expressions` are `phrase = meaning` lines. Use `external_url` (and no body) for links to outside resources. |
| `reference-notes.md` | References | Paste or upload any notes, sample answers or band descriptions. The AI consults the most relevant passages when it gives feedback. |

Always preview (dry run) first. Only import content you wrote or have permission to use, and record its source.
