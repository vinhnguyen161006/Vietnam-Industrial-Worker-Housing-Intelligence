# Demo script

About 8 minutes. The interface is in Vietnamese; tab and button names are quoted as they appear on screen.

Before the demo: database running, `alembic upgrade head`, `python -m app.etl all`, `python -m app.etl worldpop`, the input CSV files in `data/raw/`, `python -m app.etl geocode`, then `python -m app.etl import`. Start the API on port 8010 and the frontend on port 5173. Do not load the MOCK DATA set for the demo.

Say once at the start what is real and what is estimated: boundaries, province population (NSO 2025) and the 71 parks are real; commune population (WorldPop), workers per park, park areas from OpenStreetMap and rent per room are estimates, shown with "≈". Sources are in `docs/data_sources.md`, not on screen.

1. "Bản đồ", national view. Type "kinh bac" without accents in the search box: Kinh Bắc (Bắc Ninh) appears; press Enter to open it, then press "Bắc Ninh" in the panel to go back to the province. Density layer, legend, the panel on the right with the population total and the top 5. Hover a province, then click it: the panel shows its figures and its share of the national population.
2. Bắc Ninh. Choose Bắc Ninh in "Khu vực". The 99 communes and wards appear. Tick "Khu công nghiệp" and "Nhà ở công nhân". Click a park: area, occupancy, ≈ workers and housing gap. The panel shows the "Nhà ở công nhân" section: demand, supply and gap for the locality.
3. Housing gap layer. Switch to "Thiếu hụt nhà ở". Say how the gap is spread: nearer communes get more, none beyond the distance threshold.
4. Investment score layer. Switch to "Điểm đầu tư" and click the darkest commune: its score, rank and the six-criteria radar under "Vì sao có điểm này".
5. "Phân tích". Walk through the five charts: population treemap, population and density scatter, commune density box plot, supply against gap per park, top communes by gap. Press "Xem bảng" on one chart to show the numbers behind it.
6. "Chấm điểm". Read the three cards under "Xã nên ưu tiên" and their one-line reasons. Choose the preset "Ưu tiên giá thuê": the ranking changes and the total stays 100%. Press "Đặt lại".
7. Open "Giả định". Move the share of workers who rent: demand and the ranking move. Say these sliders are assumptions, not data.
8. Click the top commune. Show the radar, the "strong because, weak because" sentence and the sensitivity chart: which weight moves the score most and whether the commune stays in the top 10. Press "Xem trên bản đồ" to jump back to the map.
9. Close with the limits: the footer line says this is a preliminary screening score, not an investment assessment. Park lists for Bắc Ninh and Hải Phòng come from OpenStreetMap and are incomplete, only six housing projects are entered, the starting weights are the team's choice.

If a step fails live: the API health is at `/api/v1/health`. `degraded` means the database container is down (`docker compose up -d`).
