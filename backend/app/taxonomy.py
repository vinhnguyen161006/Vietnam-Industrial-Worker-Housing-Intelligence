POI_GROUPS = (
    ("commercial", "Thương mại", "#ea580c"),
    ("healthcare", "Y tế", "#dc2626"),
    ("education", "Giáo dục", "#7c3aed"),
    ("transportation", "Giao thông", "#2563eb"),
    ("financial", "Tài chính", "#0d9488"),
    ("food", "Ăn uống", "#d97706"),
    ("accommodation", "Lưu trú", "#c026d3"),
    ("public_services", "Dịch vụ công", "#16a34a"),
    ("religion", "Tôn giáo", "#a16207"),
    ("industrial", "Công nghiệp", "#57534e"),
)
POI_GROUP_CODES = tuple(code for code, _, _ in POI_GROUPS)

INDUSTRIES = (
    ("manufacturing", "Sản xuất, chế biến"),
    ("logistics", "Kho vận, vận tải"),
    ("retail", "Bán lẻ, thương mại"),
    ("construction", "Xây dựng"),
    ("real_estate", "Bất động sản"),
    ("food_beverage", "Thực phẩm, đồ uống"),
    ("it", "Công nghệ thông tin"),
    ("industrial_infrastructure", "Hạ tầng khu công nghiệp"),
    ("other_services", "Dịch vụ khác"),
    ("unknown", "Chưa phân loại"),
)
INDUSTRY_CODES = tuple(code for code, _ in INDUSTRIES)

ROAD_CLASSES = ("national", "provincial", "inter_commune", "local", "alley")
