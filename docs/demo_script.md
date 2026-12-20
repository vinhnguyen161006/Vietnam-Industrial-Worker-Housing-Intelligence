# Demo script

About 8 minutes. The interface is in Vietnamese; tab and button names are quoted as they appear on screen.

Before the demo: database running, `alembic upgrade head`, `python -m app.etl all`, `worldpop`, the input CSV files in `data/raw/`, `geocode`, `osmparks`, `osmlayers`, `companylists`, then `python -m app.etl import`. Start the API on port 8010 and the frontend on port 5173. Sign in with Google: a signed-out visitor sees only the bare map.

Say once at the start what is real and what is estimated: the province and commune boundaries, the parks and the company lists are real entities; commune population (WorldPop), workers per park, park areas from OpenStreetMap and rent per room are estimates, shown with "≈". Roads and points of interest come from OpenStreetMap and are incomplete in rural communes. Sources are in `docs/data_sources.md`, not on screen.

1. "Bản đồ". The map opens on Đồng Nai with the 95 communes and wards. Say the six layers: province boundary, communes, streets and alleys, points of interest, population, companies. The panel on the right shows the province totals.
2. Population. Switch between "Dân số" and "Mật độ dân số" in the layer panel; the legend follows. Type "bien hoa" without accents in the search box: Biên Hòa appears; press Enter to open it and read its market profile in the panel.
3. Streets and alleys. Tick "Đường phố, ngõ hẻm" and zoom into Biên Hòa past zoom 14: alleys appear. Say the tiles are built by PostGIS.
4. Points of interest. Tick "Điểm quan tâm", then one category such as "Giáo dục". Zoom in until clusters split; click a point for its name and type.
5. Companies and parks. Tick "Công ty" and "Khu công nghiệp". Say the company points sit at their park (popup: "Theo khu công nghiệp") except those matched to OpenStreetMap. Click a park: area, occupancy, ≈ workers and housing gap.
6. "Phân tích". Read the KPI cards and "Điểm nổi bật", then supply against gap per park, top communes by gap, points of interest by category and road length by class. Press "Xem bảng" on one chart to show the numbers behind it.
7. "Chấm điểm". Read the three cards under "Xã nên ưu tiên" and their one-line reasons. Choose the preset "Ưu tiên giá thuê": the ranking changes and the total stays 100%. Press "Đặt lại". Open "Giả định" and move the share of workers who rent: say these sliders are assumptions, not data.
8. Click the top commune. Show the radar, the "strong because, weak because" sentence and the sensitivity chart. Press "Xem trên bản đồ" to jump back to the map.
9. Close with the limits: the footer line says this is a preliminary screening score, not an investment assessment. Seven official parks are not located, only two housing projects are entered, commune population is modelled, the starting weights are the team's choice.

If a step fails live: the API health is at `/api/v1/health`. `degraded` means the database container is down (`docker compose up -d`).
