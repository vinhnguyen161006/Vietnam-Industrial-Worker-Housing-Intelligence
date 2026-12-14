import hashlib
import json
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

import pandas as pd
from sqlalchemy import text

from app.core.config import get_settings
from app.database.session import SessionLocal
from app.etl.paths import ROAD_CALIBRATION_PATH, ROAD_RATIOS_PATH, ROUTE_CACHE_DIR

ROUTE_URL = "https://apis.wemap.asia/v2/route-api/route"
USER_AGENT = "viwhi-etl/0.1"
PROFILE = "car"
MAX_STRAIGHT_M = 40000.0
RATIO_RANGE = (1.0, 3.0)
REQUEST_PAUSE_SECONDS = 0.2
ATTEMPTS = 4
RETRY_STATUSES = {429, 500, 502, 503, 504}
AUTH_STATUSES = {401, 403}
PROGRESS_EVERY = 250
RATIO_COLUMNS = ["commune_code", "province_code", "park_code", "straight_m", "road_m", "ratio"]
CALIBRATION_COLUMNS = ["province_code", "k_median", "k_p25", "k_p75", "sample_size"]
NEAREST_PARK_SQL = text(
    "SELECT DISTINCT ON (c.commune_code) c.commune_code, c.province_code, p.park_code, a.metres AS straight_m, "
    "ST_Y(ST_PointOnSurface(c.geometry)) AS commune_lat, ST_X(ST_PointOnSurface(c.geometry)) AS commune_lng, "
    "ST_Y(p.location) AS park_lat, ST_X(p.location) AS park_lng "
    "FROM commune_access a JOIN communes c ON c.commune_code = a.commune_code "
    "JOIN industrial_parks p ON p.park_code = a.park_code "
    "WHERE a.metres <= :max_metres ORDER BY c.commune_code, a.metres"
)


def valid_ratio(road_m: float, straight_m: float) -> float | None:
    if straight_m <= 0:
        return None
    ratio = road_m / straight_m
    return ratio if RATIO_RANGE[0] <= ratio <= RATIO_RANGE[1] else None


def route_url(origin: tuple[float, float], destination: tuple[float, float], token: str) -> str:
    params = [("profile", PROFILE), ("instructions", "false"), ("points_encoded", "false"), ("key", token)]
    params += [("point", f"{lat},{lng}") for lat, lng in (origin, destination)]
    return f"{ROUTE_URL}?{urllib.parse.urlencode(params)}"


def fetch_road_metres(
    origin: tuple[float, float], destination: tuple[float, float], token: str, cache_dir: Path = ROUTE_CACHE_DIR
) -> float | None:
    key = hashlib.sha1(f"{origin}|{destination}".encode()).hexdigest()
    cache_path = cache_dir / f"{key}.json"
    if cache_path.exists():
        return json.loads(cache_path.read_text(encoding="utf-8"))["road_m"]
    for attempt in range(ATTEMPTS):
        try:
            request = urllib.request.Request(route_url(origin, destination, token), headers={"User-Agent": USER_AGENT})
            with urllib.request.urlopen(request, timeout=60) as response:
                payload = json.load(response)
        except urllib.error.HTTPError as error:
            if error.code in AUTH_STATUSES:
                raise PermissionError(f"WeMap route API refused the request (HTTP {error.code}); check WEMAP_ACCESS_TOKEN") from error
            if error.code in RETRY_STATUSES and attempt < ATTEMPTS - 1:
                time.sleep(2**attempt)
                continue
            if error.code == 400:
                return _cache_route(cache_dir, cache_path, None)
            return None
        except OSError:
            if attempt < ATTEMPTS - 1:
                time.sleep(2**attempt)
                continue
            return None
        paths = payload.get("paths") or []
        time.sleep(REQUEST_PAUSE_SECONDS)
        return _cache_route(cache_dir, cache_path, float(paths[0]["distance"]) if paths else None)
    return None


def _cache_route(cache_dir: Path, cache_path: Path, road_m: float | None) -> float | None:
    cache_dir.mkdir(parents=True, exist_ok=True)
    cache_path.write_text(json.dumps({"road_m": road_m}), encoding="utf-8")
    return road_m


def build_ratios(rows: list[dict], token: str, cache_dir: Path = ROUTE_CACHE_DIR) -> pd.DataFrame:
    records = []
    for index, row in enumerate(rows, start=1):
        origin = (float(row["commune_lat"]), float(row["commune_lng"]))
        destination = (float(row["park_lat"]), float(row["park_lng"]))
        straight = float(row["straight_m"])
        road = fetch_road_metres(origin, destination, token, cache_dir)
        ratio = valid_ratio(road, straight) if road is not None else None
        records.append(
            {
                "commune_code": row["commune_code"],
                "province_code": row["province_code"],
                "park_code": row["park_code"],
                "straight_m": round(straight, 1),
                "road_m": None if road is None else round(road, 1),
                "ratio": None if ratio is None else round(ratio, 4),
            }
        )
        if index % PROGRESS_EVERY == 0:
            print(f"routed {index} of {len(rows)} communes")
    return pd.DataFrame(records, columns=RATIO_COLUMNS)


def calibrate(ratios: pd.DataFrame) -> pd.DataFrame:
    valid = ratios.dropna(subset=["ratio"])
    if valid.empty:
        return pd.DataFrame(columns=CALIBRATION_COLUMNS)
    grouped = valid.groupby("province_code")["ratio"]
    result = pd.DataFrame(
        {
            "k_median": grouped.median(),
            "k_p25": grouped.quantile(0.25),
            "k_p75": grouped.quantile(0.75),
            "sample_size": grouped.count(),
        }
    ).reset_index()
    result[["k_median", "k_p25", "k_p75"]] = result[["k_median", "k_p25", "k_p75"]].round(3)
    result["sample_size"] = result["sample_size"].astype(int)
    return result[CALIBRATION_COLUMNS]


def load_road_calibration(path: Path, provinces: set[str]) -> pd.DataFrame:
    if not path.exists():
        return pd.DataFrame(columns=CALIBRATION_COLUMNS)
    frame = pd.read_csv(path, dtype={"province_code": str})
    return frame[frame["province_code"].isin(provinces)].reset_index(drop=True)


def run() -> None:
    token = get_settings().wemap_access_token
    if not token:
        raise ValueError("WEMAP_ACCESS_TOKEN is not set in backend/.env")
    with SessionLocal() as session:
        rows = [dict(row._mapping) for row in session.execute(NEAREST_PARK_SQL, {"max_metres": MAX_STRAIGHT_M})]
    print(f"routing {len(rows)} communes to their nearest park within {MAX_STRAIGHT_M / 1000:.0f} km")
    ratios = build_ratios(rows, token)
    valid = int(ratios["ratio"].notna().sum())
    ROAD_RATIOS_PATH.parent.mkdir(parents=True, exist_ok=True)
    ratios.to_csv(ROAD_RATIOS_PATH, index=False, encoding="utf-8")
    calibration = calibrate(ratios)
    calibration.to_csv(ROAD_CALIBRATION_PATH, index=False, encoding="utf-8")
    print(f"valid road ratios: {valid} of {len(ratios)}; provinces calibrated: {len(calibration)}")
    print(f"wrote {ROAD_RATIOS_PATH.name} and {ROAD_CALIBRATION_PATH.name}")
