from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[3]
DATA_DIR = REPO_ROOT / "data"
RAW_DIR = DATA_DIR / "raw"
BOUNDARY_RAW_DIR = RAW_DIR / "boundaries"
PROCESSED_DIR = DATA_DIR / "processed"
GEOJSON_DIR = DATA_DIR / "geojson"

NSO_PDF_PATH = RAW_DIR / "nso_statistical_yearbook_2025.pdf"
NSO_CSV_PATH = RAW_DIR / "nso_population_2025_by_former_province.csv"
MAPPING_PATH = PROCESSED_DIR / "province_mapping_2025.csv"
POPULATION_OUTPUT_PATH = PROCESSED_DIR / "population_2025.csv"
BOUNDARY_OUTPUT_PATH = PROCESSED_DIR / "provinces_2025.geojson"
BOUNDARY_WEB_OUTPUT_PATH = GEOJSON_DIR / "provinces_2025.geojson"
UNITS_JSON_PATH = BOUNDARY_RAW_DIR / "full_json_generated_data_vn_units.json"
WARD_RAW_DIR = BOUNDARY_RAW_DIR / "wards"
COMMUNE_OUTPUT_PATH = PROCESSED_DIR / "communes_2025.geojson"
COMMUNE_POPULATION_PATH = RAW_DIR / "commune_population" / "commune_population.csv"
