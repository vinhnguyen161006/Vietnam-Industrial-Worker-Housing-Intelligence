# VIWHI: Vietnam Industrial Worker Housing Intelligence

A GIS-based market screening tool for foreign investors who look at worker housing locations in Vietnam. It shows the 34 provincial-level units of the 2025 administrative structure on an interactive map, compares population and population density, and ranks provinces with a preliminary, population-based screening score.

The score is a market screening indicator. It is not an investment feasibility assessment. Population-only data cannot show industrial zones, housing supply, worker demand or accessibility. The Decision Support page lists these as planned indicators.

Pages:

- **Overview**: national KPIs and charts from `/dashboard/overview`.
- **Map**: province boundaries and a population density layer.
- **Population Analytics**: metrics and comparison of selected provinces.
- **Data Explorer**: searchable, filterable, sortable table with pagination.
- **Decision Support**: min-max scores with adjustable weights and comparison.
- **Province detail**: one province with its data sources and planned sections.

The Map page is a workspace: the map sits beside a province profile (or a ranking of all provinces when none is selected). The design tokens are in `frontend/src/index.css`, and the product context is in `PRODUCT.md`.

Screenshots (1440 × 900 desktop and 390 × 844 mobile) are in `docs/screenshots/`:

| Page | Desktop | Mobile |
|------|---------|--------|
| Overview | `overview-desktop.png` | `overview-mobile.png` |
| Map | `map-desktop.png` | `map-mobile.png` |
| Map with a province selected | `map-province-desktop.png` | `map-province-mobile.png` |
| Map, density layer | `map-density-desktop.png` | `map-density-mobile.png` |
| Population Analytics | `population-desktop.png` | `population-mobile.png` |
| Data Explorer | `explorer-desktop.png` | `explorer-mobile.png` |
| Decision Support | `decision-desktop.png` | `decision-mobile.png` |
| Province detail | `province-desktop.png` | `province-mobile.png` |
| Not found | `notfound-desktop.png` | `notfound-mobile.png` |

## Requirements

Versions used during development are in brackets.

- Docker Desktop, with Docker Compose [Docker 29]
- Python 3.11 [3.11.9]
- Node.js with npm [Node 24, npm 11]
- Git

Commands below use Windows paths, as in the development environment. On macOS or Linux, replace `.venv/Scripts/python` with `.venv/bin/python`, and `copy` with `cp`.

## Setup

Run each step from the repository root unless a step says otherwise.

1. Clone the repository and enter it:

   ```
   git clone https://github.com/vinhnguyen161006/Vietnam-Industrial-Worker-Housing-Intelligence.git
   cd Vietnam-Industrial-Worker-Housing-Intelligence
   ```

2. Start PostgreSQL 17 with PostGIS 3.5. It listens on host port **5433**, so it does not clash with a local PostgreSQL on 5432:

   ```
   docker compose up -d
   ```

3. Prepare the backend:

   ```
   cd backend
   python -m venv .venv
   .venv/Scripts/python -m pip install -r requirements.txt
   copy .env.example .env
   .venv/Scripts/python -m alembic upgrade head
   ```

4. Load the data. This downloads the pinned boundary dataset and the NSO Statistical Yearbook 2025 PDF, so it needs internet access. It then transforms, validates and imports them. See `data/README.md`:

   ```
   .venv/Scripts/python -m app.etl all
   ```

5. Start the API on port **8000**. Keep this terminal open. Swagger UI is at http://localhost:8000/docs:

   ```
   .venv/Scripts/python -m uvicorn app.main:app --reload --port 8000
   ```

6. In a second terminal, prepare and start the frontend on port **5173**:

   ```
   cd frontend
   npm install
   copy .env.example .env
   npm run dev
   ```

7. Open http://localhost:5173.

## Tests

Backend, from `backend/` with the virtual environment active:

```
.venv/Scripts/python -m pytest
```

Tests that need no database run without the container. Tests that query the database skip their database checks when PostgreSQL is not reachable. A full run is meaningful only after steps 2 and 4.

End-to-end tests, from `frontend/`. They use Playwright, start the Vite dev server themselves, and need the API from step 5 running:

```
npx playwright install chromium
npm run test:e2e
```

The first command is needed once per machine.

Production build check, from `frontend/`:

```
npm run build
```

## Ports and environment

| Service | Address | Configured by |
|---|---|---|
| PostgreSQL / PostGIS | localhost:5433 | `docker-compose.yml`, `backend/.env` (`DATABASE_URL`) |
| FastAPI | http://localhost:8000, prefix `/api/v1` | `backend/.env` (`CORS_ORIGINS` must include the frontend origin) |
| Vite dev server | http://localhost:5173 | `frontend/.env` (`VITE_API_BASE_URL`) |

Configuration comes only from environment variables. Real `.env` files are git-ignored. Only `.env.example` is committed.

## Troubleshooting

- **`/api/v1/health` reports `degraded`.** The database container is not running or not reachable. Run `docker compose ps`, then `docker compose up -d`.
- **Port 5433 is already in use.** Stop the process that uses it, or change the left side of the port mapping in `docker-compose.yml` and the port in `DATABASE_URL`.
- **The map or tables show an error panel.** Check that the API is running on port 8000 and that `frontend/.env` points to it.
- **`app.etl` fails while downloading.** The boundary dataset and the NSO PDF are fetched from the internet. Re-run `download` when the network is available. `data/README.md` lists each step.
- **Browser errors in Playwright on first run.** Run `npx playwright install chromium` again.

## Limits of this MVP

- Population statistics only. The screening score uses population and population density and nothing else.
- Province-level data only. Communes, industrial parks, enterprises, housing projects and wages are not in the database yet.
- Seven province areas differ from the statistical areas by more than 2%. They are listed in `docs/data_sources.md`. The cause is not verified.
- No authentication and no write endpoints in the API.

## Documentation

- `docs/architecture.md`: data flow, layers, conventions and extension points.
- `docs/api.md`: endpoints, parameters, errors and curl examples.
- `docs/database.md`: schema, constraints, and query rules.
- `docs/data_sources.md`: each dataset with source, year, unit, limitations and checksums.
- `data/README.md`: ETL steps and validation.
- `CLAUDE.md` and `worklog.md`: project rules and task history.
