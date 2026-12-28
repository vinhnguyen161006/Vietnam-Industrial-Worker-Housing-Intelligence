import re
import sys
import zipfile
import xml.etree.ElementTree as ET
from datetime import date
from pathlib import Path

import pandas as pd

from app.etl.companies import COMPANY_COLUMNS
from app.etl.paths import COMPANIES_PATH, RAW_DIR

LIST_DIR = RAW_DIR / "dnieza"
FOREIGN_PATH = LIST_DIR / "QLDN-25-NN.xlsx"
DOMESTIC_PATH = LIST_DIR / "QLDN-25-VN.xlsx"
BASE_URL = "https://dnieza.dongnai.gov.vn/Shared%20Documents/"
INDUSTRY_LIMIT = 250
SPREADSHEET = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
PARK_ALIASES = {
    "KCN cao Long Thành": "Công Nghệ Cao Long Thành",
    "Nhơn Trạch III - giai đoạn 2": "Nhơn Trạch III",
    "KCN Minh Hưng - Sikiko": "Minh Hưng Sikico",
    "KCN Becamex - Bình Phước": "Becamex Bình Phước",
    "KCN Bắc Đồng Phú": "Bắc Đồng Phú",
    "KCN Nam Đồng Phú": "Nam Đồng Phú",
    "Nhơn Trạch III - giai đoạn 1": "Nhơn Trạch III",
    "Nhơn Trạch III - Giai đoạn 2": "Nhơn Trạch III",
    "Nhơn Trạch III-giai đoạn 2": "Nhơn Trạch III",
    "Hố Nai - giai đoạn 2": "Hố Nai",
    "Bào Xéo": "Bàu Xéo",
}
PARK_CODE = re.compile(r"^KCN\s*\d+$")


def column_index(reference: str) -> int:
    index = 0
    for letter in re.match(r"[A-Z]+", reference).group():
        index = index * 26 + ord(letter) - 64
    return index - 1


def read_rows(path: Path) -> list[list[str]]:
    archive = zipfile.ZipFile(path)
    shared = []
    if "xl/sharedStrings.xml" in archive.namelist():
        for item in ET.fromstring(archive.read("xl/sharedStrings.xml")).findall(f"{{{SPREADSHEET}}}si"):
            shared.append("".join(node.text or "" for node in item.iter(f"{{{SPREADSHEET}}}t")))
    sheets = sorted(name for name in archive.namelist() if name.startswith("xl/worksheets/sheet"))
    rows: list[list[str]] = []
    for name in sheets:
        for row in ET.fromstring(archive.read(name)).iter(f"{{{SPREADSHEET}}}row"):
            cells: dict[int, str] = {}
            for cell in row.findall(f"{{{SPREADSHEET}}}c"):
                value = cell.find(f"{{{SPREADSHEET}}}v")
                if cell.get("t") == "inlineStr":
                    cells[column_index(cell.get("r"))] = "".join(node.text or "" for node in cell.iter(f"{{{SPREADSHEET}}}t"))
                elif value is not None:
                    cells[column_index(cell.get("r"))] = shared[int(value.text)] if cell.get("t") == "s" else value.text
            if cells:
                rows.append([cells.get(index, "") for index in range(max(cells) + 1)])
    return rows


def truncate(text: str, limit: int) -> str:
    text = re.sub(r"\s+", " ", text).strip()
    return text if len(text) <= limit else text[: limit - 1].rstrip() + "…"


def cell(row: list[str], index: int) -> str:
    return row[index].strip() if len(row) > index else ""


def park_label(name: str) -> str:
    return PARK_ALIASES.get(name.strip(), name.strip())


def foreign_companies(rows: list[list[str]]) -> list[dict]:
    result = []
    for row in rows:
        if not PARK_CODE.match(cell(row, 0)) or not cell(row, 3):
            continue
        result.append({"name": cell(row, 3), "park_name": park_label(cell(row, 1)), "industry": truncate(cell(row, 11), INDUSTRY_LIMIT)})
    return result


def park_codes(rows: list[list[str]]) -> dict[str, str]:
    return {re.sub(r"\s+", "", cell(row, 0)): cell(row, 1) for row in rows if PARK_CODE.match(cell(row, 0)) and cell(row, 1)}


def domestic_companies(rows: list[list[str]], codes: dict[str, str]) -> list[dict]:
    result = []
    for row in rows:
        code = re.sub(r"\s+", "", cell(row, 0))
        name = cell(row, 7) or cell(row, 6)
        if not PARK_CODE.match(code) or code not in codes or not name:
            continue
        result.append({"name": name, "park_name": park_label(codes[code]), "industry": truncate(cell(row, 10), INDUSTRY_LIMIT)})
    return result


def build_table(access_date: date) -> pd.DataFrame:
    foreign_rows = read_rows(FOREIGN_PATH)
    codes = {re.sub(r"\s+", "", key): value for key, value in park_codes(foreign_rows).items()}
    entries = [
        *({**item, "source_url": BASE_URL + FOREIGN_PATH.name} for item in foreign_companies(foreign_rows)),
        *({**item, "source_url": BASE_URL + DOMESTIC_PATH.name} for item in domestic_companies(read_rows(DOMESTIC_PATH), codes)),
    ]
    table = pd.DataFrame(entries)
    table["key"] = table["name"].str.lower() + "|" + table["park_name"].str.lower()
    table = table.drop_duplicates("key").drop(columns="key")
    table["address"] = ""
    table["latitude"] = ""
    table["longitude"] = ""
    table["location_precision"] = ""
    table["access_date"] = access_date.isoformat()
    return table[COMPANY_COLUMNS].reset_index(drop=True)


def run() -> None:
    for path in (FOREIGN_PATH, DOMESTIC_PATH):
        if not path.exists():
            print(f"missing {path}; download {BASE_URL + path.name} first", file=sys.stderr)
            return
    existing = pd.read_csv(COMPANIES_PATH, dtype=str, keep_default_na=False) if COMPANIES_PATH.exists() else None
    table = build_table(date.today())
    if existing is not None and not existing.empty:
        located = existing[existing["latitude"] != ""].set_index(["name", "park_name"])
        for index, row in table.iterrows():
            key = (row["name"], row["park_name"])
            if key in located.index:
                table.loc[index, ["latitude", "longitude", "location_precision"]] = located.loc[key, ["latitude", "longitude", "location_precision"]].tolist()
    table.to_csv(COMPANIES_PATH, index=False, encoding="utf-8")
    print(f"wrote {len(table)} companies to {COMPANIES_PATH}: {table['park_name'].nunique()} parks")
