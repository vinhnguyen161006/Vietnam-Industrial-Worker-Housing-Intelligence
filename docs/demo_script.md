# Demo script

About 10 minutes. The interface is in Vietnamese; page and button names are quoted as they appear on screen.

Before the demo: database running, `alembic upgrade head`, `python -m app.etl all`, `worldpop`, `osmlayers`, `companylists`, then `python -m app.etl import`. Start the API on port 8010 and the frontend on port 5173. Every page is public; only "Quản lý dữ liệu" needs Google sign-in with an email listed in `ADMIN_EMAILS`.

Say once at the start what is real and what is estimated: the province and commune boundaries and the company lists are real; commune population (WorldPop) is modelled; roads and points of interest come from OpenStreetMap and are incomplete in rural communes; company points from the official lists sit at their industrial park, not at the factory. Sources and dates are on "Nguồn dữ liệu".

## Flow 1: understand a commune

1. "Tổng quan". Read the KPI cards and click "Dân số" to open its page. Come back and read the insights.
2. "Bản đồ". Type "bien hoa" without accents in the search box and pick Biên Hòa. The details panel shows tabs Tổng quan, Dân số, Điểm quan tâm and Doanh nghiệp.
3. Switch the population layer between population and density. Tick "Đường phố, ngõ hẻm" and zoom past level 14: alleys appear. Click a road for its class, length and source.
4. Tick a point of interest group such as "Giáo dục", zoom until clusters split, click a point: name, group, commune, source and update date.

## Flow 2: compare areas

5. "So sánh khu vực". Pick two to four communes. Read the indicator table and the computed insights, then press the CSV export.

## Flow 3: find where a service is missing

6. "Phân tích không gian", the buffer tool. Pick an industrial park and a radius of 3 km. Read the points inside and the population: say it is an area-weighted estimate marked "≈".
7. "Khoảng trống thị trường". Choose a target subtype and move the weights; the ranking changes and the weights stay at 100%. Say it is a screening score, not a revenue forecast.

## Flow 4: trust the data

8. "Nguồn dữ liệu". Open a dataset: source, update date, completeness, coordinate validity, geographic coverage, duplicate rate and verification rate, with the formulas. Show the import history.
9. "Quản lý dữ liệu" (administrator). Upload a CSV with a bad coordinate: the preview lists the row and the field, and the commit button stays disabled. Fix the file, preview again, commit, then verify one record in the table.

Close with the limits: one population year, industries are keyword classes, company points sit at their park, no tax code or address in the sources.

If a step fails live: the API health is at `/api/v1/health`. `degraded` means the database container is down (`docker compose up -d`).
