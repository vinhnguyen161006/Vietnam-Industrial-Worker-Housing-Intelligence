import hashlib
import http.client
import json
import time
import urllib.request
from pathlib import Path

from app.etl.paths import BOUNDARY_RAW_DIR, NSO_PDF_PATH, UNITS_JSON_PATH, WARD_RAW_DIR

BOUNDARY_COMMIT = "8b78ba5118715e1fa81769286724db79346abf52"
BOUNDARY_BASE_URL = f"https://raw.githubusercontent.com/thanglequoc/vietnamese-provinces-database/{BOUNDARY_COMMIT}"
UNITS_URL = f"{BOUNDARY_BASE_URL}/json/full_json_generated_data_vn_units.json"
NSO_PDF_URL = "https://nso.gov.vn/wp-content/uploads/2026/07/NG-TOAN-QUOC-2025_WM.pdf"
NSO_PDF_SHA256 = "f2d3905fa309fd72038fabd698d22ee8c7b2f02407373390a4c3a57e50888d56"
MANIFEST_PATH = BOUNDARY_RAW_DIR / "manifest.json"


def sha256_of(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def fetch(url: str, destination: Path) -> None:
    destination.parent.mkdir(parents=True, exist_ok=True)
    with urllib.request.urlopen(url, timeout=300) as response:
        destination.write_bytes(response.read())


def fetch_with_retry(url: str, destination: Path, attempts: int = 5) -> None:
    for attempt in range(1, attempts + 1):
        try:
            fetch(url, destination)
            return
        except (OSError, http.client.HTTPException):
            if attempt == attempts:
                raise
            time.sleep(2 * attempt)


def download_boundaries() -> list[dict[str, str]]:
    fetch(UNITS_URL, UNITS_JSON_PATH)
    units = json.loads(UNITS_JSON_PATH.read_text(encoding="utf-8"))
    manifest = [
        {"file": UNITS_JSON_PATH.name, "url": UNITS_URL, "sha256": sha256_of(UNITS_JSON_PATH)}
    ]
    for unit in units:
        folder = f"{unit['Code']}_{unit['CodeName']}"
        filename = f"{folder}.geojson"
        url = f"{BOUNDARY_BASE_URL}/json/geojson/{folder}/{filename}"
        destination = BOUNDARY_RAW_DIR / filename
        fetch(url, destination)
        manifest.append({"file": filename, "url": url, "sha256": sha256_of(destination)})
    for unit in units:
        folder = f"{unit['Code']}_{unit['CodeName']}"
        for ward in unit["Wards"]:
            filename = f"{ward['Code']}_{ward['CodeName']}.geojson"
            url = f"{BOUNDARY_BASE_URL}/json/geojson/{folder}/wards/{filename}"
            destination = WARD_RAW_DIR / unit["Code"] / filename
            if not destination.exists():
                fetch_with_retry(url, destination)
            manifest.append({"file": f"wards/{unit['Code']}/{filename}", "url": url, "sha256": sha256_of(destination)})
    MANIFEST_PATH.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    return manifest


def download_nso_pdf() -> None:
    if NSO_PDF_PATH.exists() and sha256_of(NSO_PDF_PATH) == NSO_PDF_SHA256:
        return
    fetch(NSO_PDF_URL, NSO_PDF_PATH)
    actual = sha256_of(NSO_PDF_PATH)
    if actual != NSO_PDF_SHA256:
        NSO_PDF_PATH.unlink()
        raise ValueError(f"NSO PDF checksum mismatch: expected {NSO_PDF_SHA256}, got {actual}")


def run() -> None:
    download_nso_pdf()
    manifest = download_boundaries()
    print(f"downloaded {len(manifest)} boundary files and NSO yearbook")
