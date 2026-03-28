# Premier League Dashboard

A **local-first Premier League analytics and match-prediction UI** built with **SvelteKit 5**, TypeScript, and optional live data from [football-data.org](https://www.football-data.org/). The project also includes a **Python data pipeline** (`updater/`) for richer historical processing and exports.

This repository is maintained independently and has diverged from the original inspiration in **layout, styling, and feature focus**—the default experience is the **Lite** dashboard (dark theme, prediction panels, form visuals, radar/histogram/heatmap, top scorers with optional player imagery).

**Repository:** [github.com/SumitYesade22/PremierLeague_Dashboard](https://github.com/SumitYesade22/PremierLeague_Dashboard)

---

## What you get

- **`/` → `/lite`** — Single entry point for quick local use (no MongoDB required for the Lite route).
- **Next-match focus** — Pick a club; see the next scheduled fixture involving that team.
- **Model** — Poisson-style outcome probabilities, expected goals, and likely scorelines from recent attack/defence form.
- **Visuals** — Outcome pie, attack/defence comparison, mini league table, recent form strip, GF/GA sparkline, radar profile, goal histograms, GF vs GA heatmaps.
- **Extras** — Team crests and top-scorer rows with photos when APIs allow (TheSportsDB / Wikipedia fallbacks).
- **Resilience** — Cached API responses and sensible fallback sample data when the token is missing, the network fails, or the API rate-limits you.

---

## Quick start (Lite)

1. Clone the repo and open a terminal in the `dashboard` folder.

2. Install dependencies:

   ```bash
   npm install
   ```

3. (Recommended) Create `dashboard/.env` for **live** Premier League fixtures and stats:

   ```bash
   FOOTBALL_DATA_API_TOKEN=your_token_here
   ```

   Optional:

   ```bash
   THESPORTSDB_API_KEY=your_key_or_public_tier
   ```

   Request a token at [football-data.org](https://www.football-data.org/).  
   **Do not commit `.env`** — it is listed in `dashboard/.gitignore`.

4. Run the dev server:

   ```bash
   npm run dev
   ```

5. Open **http://localhost:5173** (redirects to `/lite`) or **http://localhost:5173/lite** directly.

Without a token, the app still runs using **fallback sample data** and explains that in the UI.

---

## Repo layout

| Path | Role |
|------|------|
| `dashboard/` | SvelteKit app (Vite, TypeScript). Main UI: `src/routes/lite/`. |
| `updater/` | Python package for data extraction, predictions, and optimisation scripts. |

---

## Production build (dashboard)

From `dashboard/`:

```bash
npm run build
npm run preview
```

Note: a full `npm run build` may require other routes’ dependencies (e.g. MongoDB-backed pages) to be configured; the **Lite** route is intended for straightforward local/demo use.

---

## Tech stack (high level)

- **Frontend:** SvelteKit 5, TypeScript, Vite  
- **Data:** football-data.org API v4 (Premier League competition), optional TheSportsDB / Wikipedia for imagery  
- **Pipeline:** Python, Pandas (see `updater/`)

---

## License / attribution

Project structure and ideas build on an earlier open Premier League dashboard concept; this fork’s **UI, Lite implementation, and documentation** are specific to this repository.
