import pandas as pd
from shapely.geometry import Point, box, mapping

from app.etl.geocode import area_ha, fill_table, park_queries, park_query, pick
from app.etl.parks import PARK_COLUMNS

PROVINCE = box(106.0, 21.0, 106.2, 21.2)
PARK_POLYGON = box(106.05, 21.05, 106.07, 21.07)
OUTSIDE_POLYGON = box(107.05, 21.05, 107.07, 21.07)


def result(place_id: int, geometry, category: str = "landuse", kind: str = "industrial", name: str = "Khu công nghiệp Quế Võ") -> dict:
    point = geometry.representative_point()
    return {"place_id": place_id, "name": name, "category": category, "type": kind, "lat": str(point.y), "lon": str(point.x), "geojson": mapping(geometry)}


def park_frame(**values: str) -> pd.DataFrame:
    row = {column: "" for column in PARK_COLUMNS}
    row.update({"park_code": "24-01", "province_code": "24", "name": "Quế Võ", "status": "operating"}, **values)
    return pd.DataFrame([row], columns=PARK_COLUMNS)


def test_pick_prefers_industrial_result_inside_the_province() -> None:
    results = [result(1, OUTSIDE_POLYGON), result(2, PARK_POLYGON, "highway", "motorway_junction"), result(3, PARK_POLYGON)]
    assert pick(results, PROVINCE, industrial_only=True)["place_id"] == 3
    assert pick(results, PROVINCE, industrial_only=False)["place_id"] == 2
    assert pick([result(1, OUTSIDE_POLYGON)], PROVINCE, industrial_only=True) is None


def test_pick_requires_the_result_name_to_contain_the_park_name() -> None:
    cluster = result(1, PARK_POLYGON, name="Khu công nghiệp Nhơn Trạch")
    second = result(2, PARK_POLYGON, name="Khu công nghiệp Nhơn Trạch 2")
    assert pick([cluster], PROVINCE, True, "Khu công nghiệp Nhơn Trạch 1") is None
    assert pick([cluster, second], PROVINCE, True, "Khu công nghiệp Nhơn Trạch II")["place_id"] == 2
    assert pick([result(3, PARK_POLYGON, name="Khu công nghiệp Bắc Đồng Phú Khu B")], PROVINCE, True, "Khu công nghiệp Tân Phú") is None


def test_area_of_a_two_by_two_kilometre_square_is_about_400_hectares() -> None:
    square = box(106.0, 21.0, 106.0 + 2000 / 103900, 21.0 + 2000 / 110700)
    assert 380 < area_ha(square) < 420


def test_park_query_adds_the_park_prefix_once() -> None:
    assert park_query("Quế Võ") == "Khu công nghiệp Quế Võ"
    assert park_query("Khu công nghiệp Quế Võ") == "Khu công nghiệp Quế Võ"


def test_fill_table_sets_point_area_and_note_and_skips_misses() -> None:
    queries = []

    def searcher(query, bounds):
        queries.append(query)
        return [result(7, PARK_POLYGON)] if "Quế Võ" in query else []

    frame = pd.concat([park_frame(), park_frame(park_code="24-02", name="Không Có")], ignore_index=True)
    filled, skipped = fill_table(frame, {"24": PROVINCE}, park_queries, True, True, searcher)
    assert filled.loc[0, "latitude"] != "" and filled.loc[0, "longitude"] != ""
    assert PARK_POLYGON.contains(Point(float(filled.loc[0, "longitude"]), float(filled.loc[0, "latitude"])))
    assert float(filled.loc[0, "area_ha"]) > 0
    assert "place_id 7" in filled.loc[0, "row_notes"]
    assert filled.loc[1, "latitude"] == ""
    assert skipped == ["Không Có: no match inside province 24"]
    assert queries == ["Khu công nghiệp Quế Võ", "Khu công nghiệp Không Có"]


def test_park_queries_try_arabic_numerals_and_the_head_of_a_compound_name() -> None:
    assert park_queries("Biên Hòa II") == ["Khu công nghiệp Biên Hòa II", "Khu công nghiệp Biên Hòa 2"]
    assert park_queries("Nhơn Trạch II - Lộc Khang") == [
        "Khu công nghiệp Nhơn Trạch II - Lộc Khang",
        "Khu công nghiệp Nhơn Trạch 2 - Lộc Khang",
        "Khu công nghiệp Nhơn Trạch II",
        "Khu công nghiệp Nhơn Trạch 2",
    ]


def test_fill_table_keeps_existing_coordinates_and_area() -> None:
    frame = park_frame(latitude="21.1", longitude="106.1", area_ha="100")
    filled, skipped = fill_table(frame, {"24": PROVINCE}, park_queries, True, True, lambda query, bounds: [result(7, PARK_POLYGON)])
    assert filled.loc[0, ["latitude", "longitude", "area_ha"]].tolist() == ["21.1", "106.1", "100"]
    assert skipped == []
