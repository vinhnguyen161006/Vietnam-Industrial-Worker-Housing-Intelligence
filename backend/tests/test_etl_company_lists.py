from app.etl.company_lists import PARK_ALIASES, domestic_companies, foreign_companies, truncate


def test_truncate_keeps_short_text_and_marks_cut():
    assert truncate("Dệt may", 20) == "Dệt may"
    cut = truncate("a" * 300, 50)
    assert len(cut) == 50 and cut.endswith("…")


def test_foreign_companies_skip_headers_and_blank_names():
    rows = [
        ["MÃ KCN", "TÊN KCN", "MÃ SỐ THUẾ", "TÊN DOANH NGHIỆP"],
        ["", "TRỤ SỞ CHÍNH", "MÃ SỐ THUẾ", "TÊN CÔNG TY"],
        ["KCN1", "Amata", "3600246811", "Công ty TNHH Kao Việt Nam ", "2", "", "", "", "", "", "", "Sản xuất hóa chất"],
        ["KCN1", "Amata", "", "  ", "3"],
        ["KCN01", "", "", ""],
    ]
    result = foreign_companies(rows)
    assert result == [{"name": "Công ty TNHH Kao Việt Nam", "park_name": "Amata", "industry": "Sản xuất hóa chất"}]


def test_domestic_companies_use_project_name_when_company_blank_and_map_park_code():
    codes = {"KCN1": "Amata"}
    rows = [
        ["MAKCN", "STT", "SGP", "NGAY", "SDKL", "NGAY", "TEN DU AN", "TEN DOANH NGHIEP"],
        ["KCN1", "1", "", "", "", "", " Cty CP A ", "", "100", "1", "Xây dựng"],
        ["KCN1", "2", "", "", "", "", "Dự án B", "Công ty B", "100", "1", "Chế biến"],
        ["KCN9", "3", "", "", "", "", "Unknown park", "", "1", "1", "x"],
    ]
    assert domestic_companies(rows, codes) == [
        {"name": "Cty CP A", "park_name": "Amata", "industry": "Xây dựng"},
        {"name": "Công ty B", "park_name": "Amata", "industry": "Chế biến"},
    ]


def test_aliases_point_to_existing_park_names():
    assert PARK_ALIASES["KCN cao Long Thành"] == "Công Nghệ Cao Long Thành"
