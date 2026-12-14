import io
import json
import urllib.error
from pathlib import Path

import pandas as pd
import pytest

from app.etl import road_calibration
from app.etl.road_calibration import calibrate, fetch_road_metres, load_road_calibration, route_url, valid_ratio

ORIGIN = (21.18, 106.07)
DESTINATION = (21.10, 106.00)


class FakeResponse(io.BytesIO):
    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False


def route_payload(distance: float) -> bytes:
    return json.dumps({"paths": [{"distance": distance}]}).encode()


def test_valid_ratio_keeps_ratios_between_one_and_three() -> None:
    assert valid_ratio(1500, 1000) == pytest.approx(1.5)
    assert valid_ratio(900, 1000) is None
    assert valid_ratio(4000, 1000) is None
    assert valid_ratio(1000, 0) is None


def test_route_url_sends_lat_lng_pairs_and_key() -> None:
    url = route_url(ORIGIN, DESTINATION, "token-value")
    assert "point=21.18%2C106.07" in url
    assert "point=21.1%2C106.0" in url
    assert "key=token-value" in url
    assert "profile=car" in url


def test_calibrate_reports_median_quartiles_and_count_per_province() -> None:
    ratios = pd.DataFrame(
        {
            "commune_code": ["1", "2", "3", "4", "5", "6"],
            "province_code": ["24", "24", "24", "24", "01", "01"],
            "ratio": [1.2, 1.4, 1.6, 2.0, 1.1, None],
        }
    )
    result = calibrate(ratios).set_index("province_code")
    assert list(result.index) == ["01", "24"]
    assert result.loc["24", "k_median"] == pytest.approx(1.5)
    assert result.loc["24", "k_p25"] == pytest.approx(1.35)
    assert result.loc["24", "k_p75"] == pytest.approx(1.7)
    assert result.loc["24", "sample_size"] == 4
    assert result.loc["01", "sample_size"] == 1


def test_calibrate_returns_empty_frame_without_valid_ratios() -> None:
    assert calibrate(pd.DataFrame({"commune_code": [], "province_code": [], "ratio": []})).empty


def test_load_road_calibration_keeps_known_provinces(tmp_path: Path) -> None:
    path = tmp_path / "road_calibration.csv"
    pd.DataFrame(
        {"province_code": ["01", "24", "99"], "k_median": [1.2, 1.5, 1.1], "k_p25": [1.1, 1.3, 1.0], "k_p75": [1.3, 1.7, 1.2], "sample_size": [5, 9, 2]}
    ).to_csv(path, index=False)
    loaded = load_road_calibration(path, {"01", "24"})
    assert list(loaded["province_code"]) == ["01", "24"]
    assert load_road_calibration(tmp_path / "missing.csv", {"01"}).empty


def test_fetch_road_metres_caches_the_distance_without_the_key(tmp_path: Path, monkeypatch) -> None:
    calls = []

    def fake_urlopen(url, timeout):
        calls.append(url)
        return FakeResponse(route_payload(14883.2))

    monkeypatch.setattr(road_calibration.urllib.request, "urlopen", fake_urlopen)
    monkeypatch.setattr(road_calibration.time, "sleep", lambda seconds: None)
    assert fetch_road_metres(ORIGIN, DESTINATION, "secret-token", tmp_path) == pytest.approx(14883.2)
    assert fetch_road_metres(ORIGIN, DESTINATION, "secret-token", tmp_path) == pytest.approx(14883.2)
    assert len(calls) == 1
    cached = [path.read_text(encoding="utf-8") for path in tmp_path.glob("*.json")]
    assert cached == ['{"road_m": 14883.2}']


def test_fetch_road_metres_retries_rate_limit_then_succeeds(tmp_path: Path, monkeypatch) -> None:
    responses = [urllib.error.HTTPError("url", 429, "Too Many Requests", None, None), FakeResponse(route_payload(900.0))]
    sleeps = []

    def fake_urlopen(url, timeout):
        outcome = responses.pop(0)
        if isinstance(outcome, Exception):
            raise outcome
        return outcome

    monkeypatch.setattr(road_calibration.urllib.request, "urlopen", fake_urlopen)
    monkeypatch.setattr(road_calibration.time, "sleep", lambda seconds: sleeps.append(seconds))
    assert fetch_road_metres(ORIGIN, DESTINATION, "token", tmp_path) == pytest.approx(900.0)
    assert sleeps[0] == 1


def test_fetch_road_metres_caches_no_route_for_bad_request(tmp_path: Path, monkeypatch) -> None:
    def fake_urlopen(url, timeout):
        raise urllib.error.HTTPError("url", 400, "Bad Request", None, None)

    monkeypatch.setattr(road_calibration.urllib.request, "urlopen", fake_urlopen)
    monkeypatch.setattr(road_calibration.time, "sleep", lambda seconds: None)
    assert fetch_road_metres(ORIGIN, DESTINATION, "token", tmp_path) is None
    assert [path.read_text(encoding="utf-8") for path in tmp_path.glob("*.json")] == ['{"road_m": null}']


def test_fetch_road_metres_stops_on_refused_token(tmp_path: Path, monkeypatch) -> None:
    def fake_urlopen(url, timeout):
        raise urllib.error.HTTPError("url", 403, "Forbidden", None, None)

    monkeypatch.setattr(road_calibration.urllib.request, "urlopen", fake_urlopen)
    with pytest.raises(PermissionError, match="WEMAP_ACCESS_TOKEN"):
        fetch_road_metres(ORIGIN, DESTINATION, "token", tmp_path)
