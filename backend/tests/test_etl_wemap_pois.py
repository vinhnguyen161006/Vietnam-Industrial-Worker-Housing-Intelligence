from pathlib import Path

from shapely.geometry import Point, box

from app.etl import wemap_pois
from app.etl.wemap_pois import RADIUS_KM, SPLIT_RADIUS_RATIO, build_frame, grid_centers, split, sweep, to_row

PROVINCE = box(106.8, 10.8, 107.0, 11.0)


def feature(gid: str, layer: str = "venue", lon: float = 106.9, lat: float = 10.9) -> dict:
    return {"geometry": {"type": "Point", "coordinates": [lon, lat]}, "properties": {"gid": gid, "layer": layer, "name": "Trường Học", "label": "Trường Học, Dong Nai"}}


def test_grid_centers_cover_the_province_within_the_search_radius() -> None:
    centers = grid_centers(PROVINCE)
    assert centers
    for lat, lon in centers:
        assert PROVINCE.distance(Point(lon, lat)) < RADIUS_KM / 100


def test_split_returns_four_smaller_circles_around_the_parent() -> None:
    children = split(10.9, 106.9, 5.0, 1)
    assert len(children) == 4
    assert {depth for *_, depth in children} == {1}
    assert {round(radius, 3) for _, _, radius, _ in children} == {round(5.0 * SPLIT_RADIUS_RATIO, 3)}
    assert len({(round(lat, 6), round(lon, 6)) for lat, lon, _, _ in children}) == 4


def test_to_row_keeps_venues_inside_the_province_only() -> None:
    assert to_row(feature("node/1"), "education", "trường học", PROVINCE)["wemap_id"] == "node/1"
    assert to_row(feature("node/2", layer="county"), "education", "trường học", PROVINCE) is None
    assert to_row(feature("node/3", lon=107.5), "education", "trường học", PROVINCE) is None
    assert to_row({**feature("node/4"), "properties": {"layer": "venue"}}, "education", "trường học", PROVINCE) is None


def test_name_rules_use_known_categories_and_lowercase_tokens() -> None:
    categories = {category for category, _ in wemap_pois.NAME_RULES}
    assert categories == set(wemap_pois.KEYWORDS)
    for _, tokens in wemap_pois.NAME_RULES:
        assert all(token == token.lower() for token in tokens)
    sql, parameters = wemap_pois.classify_sql((("education", ("^trường", "mầm non")),))
    assert parameters["c0"] == "education"
    assert parameters["person"] == wemap_pois.PERSON_NAME_PATTERN
    assert "THEN :c0" in sql
    assert "!~ :person" in sql


def test_name_pattern_matches_venue_words_by_the_python_equivalent() -> None:
    import re

    def convert(pattern: str) -> str:
        return pattern.replace("[:alpha:]", "A-Za-zÀ-ỹ")

    cases = [
        ("education", "trường mầm non hoa mai", "trường"),
        ("education", "lâm trường đội 1", None),
        ("food", "cơm tấm bông", "cơm"),
        ("food", "nhà hàng khách sạn x", "nhà hàng"),
        ("religion", "miếu bà phước dinh", "miếu"),
        ("religion", "đình thần long thành", "đình"),
        ("religion", "nguyễn đình văn", None),
        ("healthcare", "quầy thuốc số 80", "quầy thuốc"),
    ]
    rules = dict(wemap_pois.NAME_RULES)
    for category, name, expected in cases:
        match = re.search(convert(wemap_pois.name_pattern(rules[category])), name)
        assert (match.group(2) if match else None) == expected, (category, name)


def test_person_name_pattern_matches_names_with_a_surname_and_one_to_three_words() -> None:
    import re

    pattern = re.compile(wemap_pois.PERSON_NAME_PATTERN)
    assert pattern.search("nguyễn công phượng")
    assert pattern.search("lê trường sơn")
    assert pattern.search("lâm trường đội 1")
    assert not pattern.search("nguyễn")
    assert not pattern.search("siêu thị coopmart long khánh vĩnh hưng xuân")
    assert not pattern.search("trung tâm lâm tặc")


def test_source_fields_fit_their_database_columns() -> None:
    assert len(wemap_pois.WEMAP_SOURCE["license"]) <= 64
    assert len(wemap_pois.WEMAP_SOURCE["file_format"]) <= 32
    assert len(wemap_pois.WEMAP_POI_SOURCE["license"]) <= 64
    assert len(wemap_pois.WEMAP_POI_SOURCE["file_format"]) <= 32
    assert len(wemap_pois.WEMAP_POI_SOURCE["source_name"]) <= 255


def test_build_frame_drops_duplicate_ids_keeping_the_first_category() -> None:
    first = to_row(feature("node/1"), "education", "trường học", PROVINCE)
    second = to_row(feature("node/1"), "food", "nhà hàng", PROVINCE)
    frame = build_frame([first, second])
    assert len(frame) == 1
    assert frame.loc[0, "category"] == "education"


def test_sweep_caches_concurrently_and_preserves_job_order(tmp_path: Path, monkeypatch) -> None:
    monkeypatch.setattr(wemap_pois, "province_polygon", lambda _province: PROVINCE)
    monkeypatch.setattr(wemap_pois, "grid_centers", lambda _poly: [(10.9, 106.9)])
    monkeypatch.setattr(wemap_pois, "keyword_jobs", lambda: [("education", "trường học"), ("food", "nhà hàng")])
    monkeypatch.setattr(wemap_pois, "REQUEST_PAUSE_SECONDS", 0.0)
    calls: list[str] = []

    def fake_request(params: dict) -> list[dict]:
        calls.append(params["text"])
        if params["text"] == "trường học":
            return [feature("node/1"), feature("node/2")]
        return [feature("node/1"), feature("node/3")]

    monkeypatch.setattr(wemap_pois, "request_features", fake_request)
    frame, saturated = sweep("75", "token", cache_dir=tmp_path, max_workers=2)
    assert saturated == 0
    assert len(calls) == 2
    assert list(frame["wemap_id"]) == ["node/1", "node/2", "node/3"]
    assert frame.loc[frame["wemap_id"] == "node/1", "category"].iloc[0] == "education"
    assert not list(tmp_path.glob("*.tmp"))
    assert len(list(tmp_path.glob("*.json"))) == 2

    frame_cached, _ = sweep("75", "token", cache_dir=tmp_path, max_workers=2)
    assert len(calls) == 2
    assert len(frame_cached) == 3
