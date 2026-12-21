import pytest

from app.etl.industry import classify_industry, classify_osm_company
from app.taxonomy import INDUSTRY_CODES


@pytest.mark.parametrize(
    "text,expected",
    [
        ("Sản xuất cụm dây cáp điện cho thiết bị điện tử", "manufacturing"),
        ("Gia công các loại thép và hợp kim", "manufacturing"),
        ("Đầu tư hạ tầng KCN", "industrial_infrastructure"),
        ("Kinh doanh bất động sản, cho thuê nhà xưởng", "real_estate"),
        ("Phát triển phần mềm", "it"),
        ("Chế biến thực phẩm đông lạnh", "food_beverage"),
        ("Dịch vụ kho bãi và logistics", "logistics"),
        ("Thi công xây dựng công trình", "construction"),
        ("Bán buôn, phân phối hàng hóa", "retail"),
        ("Dịch vụ tư vấn", "other_services"),
        ("", "unknown"),
        (None, "unknown"),
        ("Nhà máy", "unknown"),
    ],
)
def test_classify_industry(text, expected):
    assert classify_industry(text) == expected
    assert expected in INDUSTRY_CODES


def test_osm_company_tags_take_priority_over_name():
    assert classify_osm_company({"office": "logistics"}, "Công ty ABC") == "logistics"
    assert classify_osm_company({"office": "it"}, "Công ty ABC") == "it"
    assert classify_osm_company({"man_made": "works"}, "Nhà máy ABC") == "manufacturing"
    assert classify_osm_company({"craft": "carpenter"}, "Xưởng gỗ") == "manufacturing"
    assert classify_osm_company({"office": "company"}, "Công ty vận tải ABC") == "logistics"
    assert classify_osm_company({"office": "company"}, "Công ty ABC") == "unknown"
