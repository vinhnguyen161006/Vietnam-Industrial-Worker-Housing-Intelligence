from app.etl.osm_parks import fold

KEYWORD_RULES = (
    ("industrial_infrastructure", ("ha tang kcn", "ha tang khu cong nghiep", "kinh doanh ha tang", "dau tu ha tang", "dau tu xay dung ha tang")),
    ("real_estate", ("bat dong san", "cho thue nha xuong", "kinh doanh nha xuong", "cho thue van phong")),
    ("it", ("phan mem", "cong nghe thong tin", "lap trinh", "du lieu so")),
    (
        "food_beverage",
        (
            "thuc pham",
            "do uong",
            "nuoc giai khat",
            "che bien nong san",
            "che bien thuy san",
            "che bien thit",
            "che bien hat dieu",
            "thuc an chan nuoi",
            " bia ",
            "ca phe",
            "banh keo",
        ),
    ),
    (
        "manufacturing",
        (
            "san xuat",
            "gia cong",
            "che tao",
            "lap rap",
            "noi that",
            "linh kien",
            "co khi",
            "dien tu",
            "may mac",
            " det ",
            " giay ",
            "nhua",
            "thep",
            "kim loai",
            "bao bi",
            " in an ",
            "luyen kim",
            "xi ma",
            " son ",
        ),
    ),
    ("logistics", ("logistics", "kho bai", "kho van", "van tai", "van chuyen", "giao nhan", " cang ", "cho thue kho", "kinh doanh kho")),
    ("construction", ("xay dung", "xay lap", "thi cong")),
    ("retail", ("ban le", "ban buon", "thuong mai", "phan phoi", "xuat nhap khau", "cua hang", "dai ly")),
    ("other_services", ("dich vu", "tu van", "dao tao", "giao duc", "y te", "nha hang", "khach san", "sua chua", "bao tri", "kiem dinh")),
)
OSM_OFFICE_INDUSTRY = {"logistics": "logistics", "it": "it"}
OSM_TAG_INDUSTRY = {"works": "manufacturing"}


def classify_industry(text: object) -> str:
    if not isinstance(text, str) or not text.strip():
        return "unknown"
    folded = f" {fold(text)} "
    for code, keywords in KEYWORD_RULES:
        if any(keyword in folded for keyword in keywords):
            return code
    return "unknown"


def classify_osm_company(tags: dict[str, str], name: object) -> str:
    office = OSM_OFFICE_INDUSTRY.get(tags.get("office", ""))
    if office:
        return office
    if tags.get("man_made") in OSM_TAG_INDUSTRY:
        return OSM_TAG_INDUSTRY[tags["man_made"]]
    if tags.get("craft"):
        return "manufacturing"
    return classify_industry(name)
