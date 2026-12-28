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

TARGET_GROUPS = (
    ("grocery", "Tạp hóa, siêu thị, tiện lợi", ("tạp hóa", "tạp hoá", "siêu thị", "bách hóa", "bách hoá", "convenience", "supermarket", "department_store", "general", "variety_store", "mart", "mini mart", "minimart", "coopmart")),
    ("pharmacy", "Nhà thuốc", ("quầy thuốc", "nhà thuốc", "tiệm thuốc", "hiệu thuốc", "pharmacy", "chemist")),
    ("electronics", "Điện máy, điện thoại", ("điện máy", "điện tử", "điện lạnh", "điện thoại", "electronics", "mobile_phone", "computer", "appliance", "electrical", "telecommunication")),
    ("cafe", "Cà phê, trà sữa", ("cafe", "cà phê", "coffee", "trà sữa", "tea")),
    ("restaurant", "Quán ăn, nhà hàng", ("quán", "nhà hàng", "restaurant", "fast_food", "bún", "phở", "cơm", "cháo", "bánh mì", "bánh canh", "nướng", "lẩu", "hủ tiếu", "mì quảng", "buffet", "nhậu")),
    ("fashion", "Thời trang, giày dép", ("quần áo", "thời trang", "giày", "clothes", "shoes", "bag", "fashion_accessories")),
    ("beauty", "Làm đẹp, tóc, spa", ("tóc", "salon", "mỹ phẩm", "spa", "thẩm mỹ viện", "hairdresser", "beauty", "cosmetics", "massage", "perfumery")),
    ("clinic", "Phòng khám, nha khoa", ("phòng khám", "nha khoa", "răng hàm mặt", "phòng mạch", "bác sĩ", "clinic", "doctors", "dentist")),
    ("bank", "Ngân hàng, ATM", ("ngân hàng", "phòng giao dịch", "quỹ tín dụng", "bank", "atm", "agribank", "vietcombank", "bidv", "hdbank", "sacombank", "techcombank", "vpbank")),
    ("fuel", "Xăng dầu", ("cây xăng", "trạm xăng", "xăng dầu", "fuel", "petrolimex")),
    ("vehicle_repair", "Sửa xe, gara", ("sửa xe", "gara", "garage", "motorcycle_repair", "car_repair", "tyres")),
    ("lodging", "Nhà nghỉ, khách sạn, nhà trọ", ("nhà nghỉ", "khách sạn", "nhà trọ", "phòng trọ", "hotel", "motel", "guest_house", "homestay", "resort")),
)
TARGET_GROUP_CODES = tuple(code for code, _, _ in TARGET_GROUPS)

CHAINS = (
    ("bhx", "Bách Hóa Xanh", "b[áa]ch h(óa|oá|oa) xanh", "grocery"),
    ("dmx", "Điện Máy Xanh", "điện máy xanh|dien may xanh", "electronics"),
    ("tgdd", "Thế Giới Di Động", "thế giới di động|the gioi di dong|thegioididong", "electronics"),
    ("pharmacy_chains", "Nhà thuốc chuỗi", "^nhà thuốc (fpt )?long châu|^nhà thuốc an khang|pharmacity", "pharmacy"),
)

ROUTING_MARGIN_DEGREES = 0.35
