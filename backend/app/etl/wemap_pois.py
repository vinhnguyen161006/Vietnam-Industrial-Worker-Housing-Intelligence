from concurrent.futures import ThreadPoolExecutor, as_completed
import hashlib
import json
import math
import threading
import time
from pathlib import Path

import geopandas as gpd
import pandas as pd
import requests
from geoalchemy2.shape import from_shape
from shapely.geometry import Point
from shapely.geometry.base import BaseGeometry
from sqlalchemy import delete, insert, text
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.database.session import SessionLocal
from app.etl.import_data import upsert_source
from app.etl.osm_layers import assign_nearest_commune, province_polygon
from app.etl.paths import WEMAP_CACHE_DIR, WEMAP_COMPARE_PATH, WEMAP_POIS_PATH
from app.models import WemapPoi

SEARCH_URL = "https://apis.wemap.asia/geocode-1/search"
PAGE_LIMIT = 40
RADIUS_KM = 5.0
SPACING_KM = 6.0
MAX_SPLIT_DEPTH = 2
SPLIT_RADIUS_RATIO = 0.75
REQUEST_PAUSE_SECONDS = 0.05
MAX_WORKERS = 16
MAX_ATTEMPTS = 6
RETRY_STATUS = (429, 500, 502, 503, 504)
MATCH_METRES = 50
DEGREES_PER_METRE = 1 / 85000
METRIC_CRS = 3405
KM_PER_DEGREE_LAT = 111.0
INSERT_CHUNK = 5000
NAME_LIMIT = 255
PROGRESS_EVERY = 100
KEYWORDS = {
    "education": ("trường học", "trường mầm non", "trường tiểu học", "trường trung học", "đại học", "trung tâm đào tạo", "trường thpt", "trường thcs", "thư viện"),
    "healthcare": ("bệnh viện", "phòng khám", "nhà thuốc", "trạm y tế", "nha khoa", "quầy thuốc"),
    "financial": ("ngân hàng", "cây ATM", "agribank", "bảo hiểm"),
    "food": ("nhà hàng", "quán cà phê", "quán ăn", "quán cơm", "phở", "bún", "trà sữa", "cafe"),
    "commercial": ("siêu thị", "cửa hàng tiện lợi", "chợ", "trung tâm thương mại", "cửa hàng", "tạp hóa", "điện máy", "quần áo", "nội thất", "đại lý", "salon tóc", "gara"),
    "accommodation": ("khách sạn", "nhà nghỉ", "nhà trọ"),
    "public_services": ("ủy ban nhân dân", "công an", "bưu điện", "kho bạc", "nhà văn hóa"),
    "religion": ("chùa", "nhà thờ", "đình", "đền", "miếu"),
    "transportation": ("bến xe", "cây xăng", "nhà ga", "trạm xăng"),
    "industrial": ("nhà máy", "khu công nghiệp", "xưởng", "kho"),
}
WEMAP_SOURCE = {
    "source_name": "WeMap geocode-1 search (venues), comparison only",
    "publisher": "WeMap (apis.wemap.asia); venue records carry OpenStreetMap source ids",
    "source_url": SEARCH_URL,
    "data_description": "Venues returned by keyword searches over overlapping circles covering the focus province; kept apart from the OpenStreetMap points of interest for comparison",
    "statistical_year": 2026,
    "administrative_version": "2025-07-01",
    "license": "Unverified WeMap terms; underlying records ODbL (OSM)",
    "file_format": "JSON, CSV",
    "data_status": "derived",
    "confidence_level": "C",
    "notes": "Search returns at most 40 results per request; saturated circles are split into quarters up to two levels. Category comes from the keyword that found the venue",
}


SURNAMES = (
    "nguyễn", "trần", "lê", "phạm", "huỳnh", "hoàng", "phan", "vũ", "võ", "đặng", "bùi", "đỗ", "hồ", "ngô", "dương", "lý",
    "đoàn", "trương", "lâm", "đinh", "mai", "tô", "tạ", "cao", "lương", "hà", "thái", "tăng", "quách", "liễu", "châu", "vương",
    "diệp", "chu", "kiều", "giang", "thạch", "phùng", "lưu", "triệu", "từ", "bành", "đào", "hứa", "âu", "trịnh", "nông", "lò",
)
PERSON_NAME_PATTERN = "^(" + "|".join(SURNAMES) + r")( \S+){1,3}$"
NAME_RULES = (
    ("healthcare", ("bệnh viện", "phòng khám", "nhà thuốc", "quầy thuốc", "tiệm thuốc", "hiệu thuốc", "trạm y tế", "trung tâm y tế", "nha khoa", "răng hàm mặt", "đông y", "y học cổ truyền", "bác sĩ", "chẩn đoán", "thẩm mỹ viện", "spa", "phòng mạch", "bệnh xá")),
    ("education", ("^trường", "mầm non", "mẫu giáo", "nhà trẻ", "tiểu học", "trung học", "thcs", "thpt", "đại học", "cao đẳng", "trung tâm đào tạo", "ngoại ngữ", "anh ngữ", "dạy nghề", "giáo dục", "thư viện", "học viện", "trung tâm gdnn")),
    ("financial", ("ngân hàng", "atm", "quỹ tín dụng", "tín dụng", "bảo hiểm", "vietcombank", "agribank", "bidv", "vietinbank", "techcombank", "sacombank", "vpbank", "tpbank", "hdbank", "eximbank", "phòng giao dịch")),
    ("religion", ("chùa", "nhà thờ", "đền", "miếu", "thánh thất", "tịnh xá", "tịnh thất", "thiền viện", "giáo xứ", "tu viện", "hội thánh", "^đình")),
    ("accommodation", ("khách sạn", "nhà nghỉ", "motel", "hotel", "resort", "homestay", "nhà trọ", "phòng trọ", "căn hộ", "biệt thự")),
    ("public_services", ("ủy ban nhân dân", "ubnd", "công an", "cảnh sát", "bưu điện", "kho bạc", "tòa án", "viện kiểm sát", "chi cục", "trung tâm hành chính", "văn phòng đăng ký", "điện lực", "trạm điện", "nhà văn hóa", "trung tâm văn hóa", "bảo hiểm xã hội")),
    ("transportation", ("bến xe", "cây xăng", "trạm xăng", "nhà ga", "xăng dầu", "petrolimex", "bãi đỗ xe", "bãi xe", "trạm thu phí", "trạm dừng", "vận tải", "taxi", "xe buýt", "bến phà", "cảng")),
    ("industrial", ("nhà máy", "khu công nghiệp", "cụm công nghiệp", "kcn", "xí nghiệp", "xưởng", "nhà xưởng", "cơ sở sản xuất", "chế biến", "sản xuất", "kho")),
    ("food", ("nhà hàng", "quán", "cơm", "phở", "bún", "bánh mì", "bánh canh", "bánh", "hủ tiếu", "hu tieu", "lẩu", "nướng", "trà sữa", "cà phê", "cafe", "coffee", "sinh tố", "chè", "cháo", "mì quảng", "pizza", "buffet", "nhậu", "ăn vặt", "bakery")),
    ("commercial", ("siêu thị", "cửa hàng", "tạp hóa", "chợ", "trung tâm thương mại", "mini mart", "minimart", "coopmart", "bách hóa", "circle k", "bách hoá", "shop", "mart", "store", "điện máy", "điện thoại", "điện lạnh", "điện tử", "nội thất", "vật liệu xây dựng", "vlxd", "tiệm", "đại lý", "salon", "quần áo", "thời trang", "giày", "mỹ phẩm", "nông sản", "vật tư", "gas", "xe máy", "xe đạp", "sửa xe", "tạp hoá", "gara", "garage", "tóc")),
)
WEMAP_POI_SOURCE = {
    "source_name": "WeMap venues added to points of interest",
    "publisher": "WeMap (apis.wemap.asia); venue records carry OpenStreetMap source ids",
    "source_url": SEARCH_URL,
    "data_description": "WeMap venues inside the focus province that are not the same OpenStreetMap object as an existing point, with a name that contains a venue word (school, clinic, shop, cafe and so on); unnamed venues, names shaped like a person name and names without a venue word are left out",
    "statistical_year": 2026,
    "administrative_version": "2025-07-01",
    "license": "Unverified WeMap terms; underlying records ODbL (OSM)",
    "file_format": "JSON, CSV",
    "data_status": "derived",
    "confidence_level": "C",
    "notes": "OpenStreetMap ids are not stored; match to wemap_pois by location. Category and subtype come from the first matching venue word in the name (rules in NAME_RULES, specific groups first), so a misleading name gives a wrong group. The person-name filter is a heuristic and some wrong names remain",
}
WEMAP_POI_SOURCE_LIKE = "WeMap venues added%"
def name_pattern(tokens: tuple[str, ...]) -> str:
    return "(^|[^[:alpha:]])(" + "|".join(tokens) + ")([^[:alpha:]]|$)"


def classify_sql(rules: tuple[tuple[str, tuple[str, ...]], ...] = NAME_RULES) -> tuple[str, dict]:
    parameters = {}
    category_cases = []
    keyword_cases = []
    for index, (category, tokens) in enumerate(rules):
        parameters[f"r{index}"] = name_pattern(tokens)
        parameters[f"c{index}"] = category
        category_cases.append(f"WHEN n ~ :r{index} THEN :c{index}")
        keyword_cases.append(f"WHEN n ~ :r{index} THEN (regexp_match(n, :r{index}))[2]")
    sql = (
        "WITH named AS (SELECT w.wemap_id, w.name, w.geometry, lower(btrim(w.name)) AS n FROM wemap_pois w WHERE btrim(coalesce(w.name, '')) <> ''), "
        "classified AS (SELECT wemap_id, name, geometry, n, "
        f"CASE {' '.join(category_cases)} END AS category, "
        f"CASE {' '.join(keyword_cases)} END AS keyword FROM named) "
        "INSERT INTO pois (name, category, subtype, geometry, source_id, confidence_level) "
        "SELECT c.name, c.category, c.keyword, c.geometry, :source_id, 'C' FROM classified c "
        "WHERE c.category IS NOT NULL AND c.n !~ :person "
        "AND NOT EXISTS (SELECT 1 FROM pois p WHERE p.osm_type = split_part(split_part(c.wemap_id, ':', 3), '/', 1) "
        "AND p.osm_id = NULLIF(split_part(split_part(c.wemap_id, ':', 3), '/', 2), '')::bigint)"
    )
    parameters["person"] = PERSON_NAME_PATTERN
    return sql, parameters


def add_missing_pois(session: Session) -> int:
    session.execute(text("DELETE FROM pois WHERE source_id IN (SELECT id FROM data_sources WHERE source_name LIKE :pattern)"), {"pattern": WEMAP_POI_SOURCE_LIKE})
    session.execute(text("DELETE FROM data_sources WHERE source_name LIKE :pattern"), {"pattern": WEMAP_POI_SOURCE_LIKE})
    source_id = upsert_source(session, WEMAP_POI_SOURCE)
    sql, parameters = classify_sql()
    parameters["source_id"] = source_id
    inserted = session.execute(text(sql), parameters).rowcount
    session.execute(
        text(
            "UPDATE pois p SET commune_code = c.commune_code FROM communes c "
            "WHERE p.source_id = :source_id AND c.province_code = :province AND ST_Contains(c.geometry, p.geometry)"
        ),
        {"source_id": source_id, "province": get_settings().focus_province},
    )
    assign_nearest_commune(session, "pois", "t.geometry")
    outside = session.execute(text("DELETE FROM pois WHERE source_id = :source_id AND commune_code IS NULL"), {"source_id": source_id}).rowcount
    return inserted - outside


def keyword_jobs() -> list[tuple[str, str]]:
    return [(category, keyword) for category, keywords in KEYWORDS.items() for keyword in keywords]


def grid_centers(polygon: BaseGeometry) -> list[tuple[float, float]]:
    metric = gpd.GeoSeries([polygon], crs=4326).to_crs(METRIC_CRS).iloc[0]
    minx, miny, maxx, maxy = metric.bounds
    step = SPACING_KM * 1000
    radius = RADIUS_KM * 1000
    columns = math.ceil((maxx - minx) / step) + 1
    rows = math.ceil((maxy - miny) / step) + 1
    points = [Point(minx + i * step, miny + j * step) for i in range(columns) for j in range(rows)]
    inside = [point for point in points if point.distance(metric) <= radius]
    centers = gpd.GeoSeries(inside, crs=METRIC_CRS).to_crs(4326)
    return [(point.y, point.x) for point in centers]


def split(lat: float, lon: float, radius: float, depth: int) -> list[tuple[float, float, float, int]]:
    offset = radius / 2
    dlat = offset / KM_PER_DEGREE_LAT
    dlon = offset / (KM_PER_DEGREE_LAT * math.cos(math.radians(lat)))
    child_radius = radius * SPLIT_RADIUS_RATIO
    return [(lat + sy * dlat, lon + sx * dlon, child_radius, depth) for sx in (-1, 1) for sy in (-1, 1)]


def cache_path(cache_dir: Path, keyword: str, lat: float, lon: float, radius: float) -> Path:
    key = json.dumps([keyword, round(lat, 6), round(lon, 6), radius], ensure_ascii=False)
    return cache_dir / f"{hashlib.sha1(key.encode()).hexdigest()}.json"


_thread_local = threading.local()


def _http_session() -> requests.Session:
    session = getattr(_thread_local, "session", None)
    if session is None:
        session = requests.Session()
        _thread_local.session = session
    return session


def request_features(params: dict, session: requests.Session | None = None) -> list[dict]:
    client = session or _http_session()
    for attempt in range(MAX_ATTEMPTS):
        try:
            response = client.get(SEARCH_URL, params=params, timeout=60)
        except requests.RequestException:
            if attempt == MAX_ATTEMPTS - 1:
                raise
            time.sleep(2**attempt)
            continue
        if response.status_code == 200:
            body = response.json()
            if "features" not in body:
                raise RuntimeError(f"WeMap response without features: {body.get('Message')}")
            return body["features"]
        if response.status_code not in RETRY_STATUS or attempt == MAX_ATTEMPTS - 1:
            raise RuntimeError(f"WeMap returned HTTP {response.status_code} for keyword {params['text']!r}")
        time.sleep(2**attempt)
    raise RuntimeError("unreachable")


def fetch_features(keyword: str, lat: float, lon: float, radius: float, token: str, cache_dir: Path) -> list[dict]:
    path = cache_path(cache_dir, keyword, lat, lon, radius)
    if path.exists():
        return json.loads(path.read_text(encoding="utf-8"))
    params = {
        "text": keyword,
        "size": PAGE_LIMIT,
        "boundary.circle.lat": lat,
        "boundary.circle.lon": lon,
        "boundary.circle.radius": radius,
        "key": token,
    }
    features = request_features(params)
    cache_dir.mkdir(parents=True, exist_ok=True)
    tmp_path = path.with_name(f"{path.name}.{threading.get_ident()}.tmp")
    tmp_path.write_text(json.dumps(features, ensure_ascii=False), encoding="utf-8")
    tmp_path.replace(path)
    time.sleep(REQUEST_PAUSE_SECONDS)
    return features


def to_row(feature: dict, category: str, keyword: str, polygon: BaseGeometry) -> dict | None:
    properties = feature.get("properties", {})
    wemap_id = properties.get("gid")
    if properties.get("layer") != "venue" or not wemap_id:
        return None
    lon, lat = feature["geometry"]["coordinates"]
    if not polygon.contains(Point(lon, lat)):
        return None
    return {
        "wemap_id": wemap_id,
        "name": properties.get("name"),
        "label": properties.get("label"),
        "category": category,
        "keyword": keyword,
        "lon": lon,
        "lat": lat,
    }


def build_frame(rows: list[dict]) -> pd.DataFrame:
    frame = pd.DataFrame(rows, columns=["wemap_id", "name", "label", "category", "keyword", "lon", "lat"])
    return frame.drop_duplicates(subset="wemap_id", keep="first").reset_index(drop=True)


def _sweep_cell(
    category: str,
    keyword: str,
    lat: float,
    lon: float,
    polygon: BaseGeometry,
    token: str,
    cache_dir: Path,
) -> tuple[list[dict], int]:
    cell_rows: list[dict] = []
    cell_saturated = 0
    stack = [(lat, lon, RADIUS_KM, 0)]
    while stack:
        cell_lat, cell_lon, radius, depth = stack.pop()
        features = fetch_features(keyword, cell_lat, cell_lon, radius, token, cache_dir)
        if len(features) >= PAGE_LIMIT and depth < MAX_SPLIT_DEPTH:
            stack.extend(split(cell_lat, cell_lon, radius, depth + 1))
            continue
        if len(features) >= PAGE_LIMIT:
            cell_saturated += 1
        for feature in features:
            row = to_row(feature, category, keyword, polygon)
            if row:
                cell_rows.append(row)
    return cell_rows, cell_saturated


def sweep(province: str, token: str, cache_dir: Path = WEMAP_CACHE_DIR, max_workers: int = MAX_WORKERS) -> tuple[pd.DataFrame, int]:
    polygon = province_polygon(province)
    centers = grid_centers(polygon)
    jobs = keyword_jobs()
    tasks = [(category, keyword, lat, lon) for category, keyword in jobs for lat, lon in centers]
    total = len(tasks)
    cache_dir.mkdir(parents=True, exist_ok=True)
    results: list[tuple[list[dict], int] | None] = [None] * total
    done = 0
    total_rows = 0
    with ThreadPoolExecutor(max_workers=max_workers) as executor:
        future_to_index = {
            executor.submit(_sweep_cell, category, keyword, lat, lon, polygon, token, cache_dir): index
            for index, (category, keyword, lat, lon) in enumerate(tasks)
        }
        for future in as_completed(future_to_index):
            index = future_to_index[future]
            cell_rows, cell_saturated = future.result()
            results[index] = (cell_rows, cell_saturated)
            done += 1
            total_rows += len(cell_rows)
            if done % PROGRESS_EVERY == 0 or done == total:
                print(f"wemap sweep {done}/{total} searches, {total_rows} venue rows so far")
    rows: list[dict] = []
    saturated = 0
    for cell_rows, cell_saturated in results:
        rows.extend(cell_rows)
        saturated += cell_saturated
    return build_frame(rows), saturated


def clipped(value: object) -> str | None:
    if not isinstance(value, str):
        return None
    return value[:NAME_LIMIT]


def load_wemap_pois(session: Session, frame: pd.DataFrame) -> int:
    source_id = upsert_source(session, WEMAP_SOURCE)
    longer = int(frame["name"].fillna("").str.len().gt(NAME_LIMIT).sum() + frame["label"].fillna("").str.len().gt(NAME_LIMIT).sum())
    if longer:
        print(f"WARNING load: {longer} name or label values longer than {NAME_LIMIT} characters were cut")
    session.execute(delete(WemapPoi))
    rows = [
        {
            "wemap_id": row.wemap_id,
            "name": clipped(row.name),
            "label": clipped(row.label),
            "category": row.category,
            "keyword": row.keyword,
            "geometry": from_shape(Point(row.lon, row.lat), srid=4326),
            "source_id": source_id,
            "confidence_level": "C",
        }
        for row in frame.itertuples()
    ]
    for start in range(0, len(rows), INSERT_CHUNK):
        session.execute(insert(WemapPoi), rows[start : start + INSERT_CHUNK])
    return len(rows)


COMPARE_WEMAP_SQL = text(
    "SELECT w.category, count(*) AS wemap_total, "
    "count(*) FILTER (WHERE EXISTS (SELECT 1 FROM pois p WHERE ST_DWithin(p.geometry, w.geometry, :degrees) "
    "AND ST_DWithin(p.geometry::geography, w.geometry::geography, :metres))) AS wemap_matched "
    "FROM wemap_pois w GROUP BY w.category"
)
COMPARE_OSM_SQL = text(
    "SELECT p.category, count(*) AS osm_total, "
    "count(*) FILTER (WHERE EXISTS (SELECT 1 FROM wemap_pois w WHERE ST_DWithin(w.geometry, p.geometry, :degrees) "
    "AND ST_DWithin(w.geometry::geography, p.geometry::geography, :metres))) AS osm_matched "
    "FROM pois p GROUP BY p.category"
)


def compare(session: Session) -> pd.DataFrame:
    parameters = {"degrees": MATCH_METRES * DEGREES_PER_METRE, "metres": MATCH_METRES}
    wemap = pd.DataFrame(session.execute(COMPARE_WEMAP_SQL, parameters).mappings().all(), columns=["category", "wemap_total", "wemap_matched"])
    osm = pd.DataFrame(session.execute(COMPARE_OSM_SQL, parameters).mappings().all(), columns=["category", "osm_total", "osm_matched"])
    table = wemap.merge(osm, on="category", how="outer").fillna(0)
    for column in ("wemap_total", "wemap_matched", "osm_total", "osm_matched"):
        table[column] = table[column].astype(int)
    return table.sort_values("category").reset_index(drop=True)


def run() -> None:
    settings = get_settings()
    if not settings.wemap_access_token:
        raise RuntimeError("WEMAP_ACCESS_TOKEN is not set in backend/.env")
    frame, saturated = sweep(settings.focus_province, settings.wemap_access_token)
    WEMAP_POIS_PATH.parent.mkdir(parents=True, exist_ok=True)
    frame.to_csv(WEMAP_POIS_PATH, index=False, encoding="utf-8")
    print(f"wrote {len(frame)} WeMap venues to {WEMAP_POIS_PATH}; {saturated} circles still saturated at the split limit")
    with SessionLocal() as session:
        loaded = load_wemap_pois(session, frame)
        added = add_missing_pois(session)
        session.commit()
    print(f"loaded {loaded} WeMap venues into wemap_pois")
    print(f"added {added} WeMap venues to points of interest")


def run_compare() -> None:
    with SessionLocal() as session:
        table = compare(session)
    table.to_csv(WEMAP_COMPARE_PATH, index=False, encoding="utf-8")
    print(table.to_string(index=False))
    print(f"wrote comparison to {WEMAP_COMPARE_PATH}")
