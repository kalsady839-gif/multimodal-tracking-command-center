// Simulated live telemetry dataset.
// Architecture note: replace this module with real feeds —
// ADS-B (air), AIS (sea), GPS/telematics (land) — without changing the UI layer.

const HUBS = [
  { name: "مطار الملك خالد — الرياض", type: "airport", lat: 24.9576, lng: 46.6988 },
  { name: "مطار الملك عبدالعزيز — جدة", type: "airport", lat: 21.6796, lng: 39.1565 },
  { name: "مطار الملك فهد — الدمام", type: "airport", lat: 26.4712, lng: 49.7979 },
  { name: "مطار الأمير محمد — المدينة", type: "airport", lat: 24.5534, lng: 39.7051 },
  { name: "ميناء جدة الإسلامي", type: "port", lat: 21.4736, lng: 39.1508 },
  { name: "ميناء الملك عبدالعزيز — الدمام", type: "port", lat: 26.5019, lng: 50.1830 },
  { name: "ميناء ينبع التجاري", type: "port", lat: 24.0642, lng: 38.0507 },
  { name: "ميناء الجبيل التجاري", type: "port", lat: 27.0117, lng: 49.6540 },
  { name: "مركز الرياض اللوجستي", type: "logistics", lat: 24.7136, lng: 46.6753 },
  { name: "مركز القصيم اللوجستي", type: "logistics", lat: 26.3260, lng: 43.9750 }
];

const MODE_META = {
  air:  { label: "جوي",  icon: "✈",  color: "#38bdf8", speedUnit: "كم/س", altitudeLabel: "الارتفاع" },
  sea:  { label: "بحري", icon: "🚢", color: "#22d3ee", speedUnit: "عقدة",  altitudeLabel: "الغاطس" },
  land: { label: "بري",  icon: "🚚", color: "#f59e0b", speedUnit: "كم/س", altitudeLabel: "الحمولة" }
};

const STATUS_META = {
  "on-time":   { label: "في الموعد",  className: "ok" },
  "delayed":   { label: "متأخرة",     className: "bad" },
  "customs":   { label: "في الجمارك", className: "warn" },
  "delivered": { label: "تم التسليم", className: "done" }
};

// Each asset moves along its waypoint route; progress loops for continuous monitoring.
const ASSETS = [
  { id: "SV-1042", mode: "air", name: "رحلة SV1042", from: "الرياض", to: "دبي",
    route: [[24.9576, 46.6988], [25.30, 48.60], [25.20, 51.20], [25.2532, 55.3657]],
    progress: 0.35, pace: 0.010, speed: 842, altitude: "11,300 م", cargo: "إلكترونيات", status: "on-time" },
  { id: "SV-2210", mode: "air", name: "رحلة SV2210", from: "جدة", to: "القاهرة",
    route: [[21.6796, 39.1565], [24.20, 37.40], [27.40, 34.60], [30.1219, 31.4056]],
    progress: 0.62, pace: 0.009, speed: 815, altitude: "10,700 م", cargo: "أدوية ومستلزمات طبية", status: "on-time" },
  { id: "XY-0785", mode: "air", name: "رحلة XY785", from: "الدمام", to: "الدوحة",
    route: [[26.4712, 49.7979], [26.10, 50.60], [25.2731, 51.6081]],
    progress: 0.18, pace: 0.016, speed: 760, altitude: "9,400 م", cargo: "قطع غيار صناعية", status: "delayed" },
  { id: "SV-3308", mode: "air", name: "رحلة SV3308", from: "المدينة المنورة", to: "إسطنبول",
    route: [[24.5534, 39.7051], [28.40, 36.80], [33.20, 34.20], [37.20, 32.40], [41.2753, 28.7519]],
    progress: 0.47, pace: 0.007, speed: 868, altitude: "11,900 م", cargo: "تمور ومنتجات غذائية", status: "on-time" },

  { id: "MV-NOURA", mode: "sea", name: "سفينة نورة", from: "ميناء جدة", to: "ميناء ينبع",
    route: [[21.4736, 39.1508], [22.30, 38.85], [23.30, 38.35], [24.0642, 38.0507]],
    progress: 0.55, pace: 0.006, speed: 14.2, altitude: "12.5 م", cargo: "حاويات بضائع عامة", status: "on-time" },
  { id: "MV-SAFWA", mode: "sea", name: "سفينة صفوة", from: "ميناء الدمام", to: "ميناء الجبيل",
    route: [[26.5019, 50.1830], [26.90, 50.25], [27.0117, 49.6540]],
    progress: 0.28, pace: 0.008, speed: 11.8, altitude: "10.1 م", cargo: "مواد بتروكيماوية", status: "customs" },
  { id: "MV-REDSEA", mode: "sea", name: "سفينة البحر الأحمر", from: "ميناء جدة", to: "قناة السويس",
    route: [[21.4736, 39.1508], [23.80, 37.90], [26.20, 35.60], [28.10, 33.40], [29.90, 32.55]],
    progress: 0.71, pace: 0.005, speed: 16.4, altitude: "14.8 م", cargo: "حاويات مبردة", status: "on-time" },
  { id: "MV-GULF", mode: "sea", name: "سفينة الخليج", from: "رأس تنورة", to: "جبل علي — دبي",
    route: [[26.6445, 50.1600], [26.30, 51.80], [25.90, 53.60], [25.0118, 55.0615]],
    progress: 0.40, pace: 0.006, speed: 13.1, altitude: "13.2 م", cargo: "معدات طاقة", status: "delayed" },

  { id: "TRK-551", mode: "land", name: "شاحنة TRK-551", from: "الرياض", to: "الدمام",
    route: [[24.7136, 46.6753], [25.10, 47.90], [25.70, 49.10], [26.4207, 50.0888]],
    progress: 0.66, pace: 0.012, speed: 88, altitude: "24 طن", cargo: "مواد بناء", status: "on-time" },
  { id: "TRK-902", mode: "land", name: "شاحنة TRK-902", from: "المدينة المنورة", to: "الرياض",
    route: [[24.5247, 39.5692], [24.90, 41.60], [25.10, 43.60], [24.90, 45.40], [24.7136, 46.6753]],
    progress: 0.30, pace: 0.009, speed: 92, altitude: "18 طن", cargo: "منتجات زراعية", status: "on-time" },
  { id: "TRK-317", mode: "land", name: "شاحنة TRK-317", from: "جدة", to: "مكة المكرمة",
    route: [[21.4858, 39.1925], [21.43, 39.55], [21.3891, 39.8579]],
    progress: 0.82, pace: 0.018, speed: 74, altitude: "12 طن", cargo: "سلع استهلاكية", status: "delayed" },
  { id: "TRK-640", mode: "land", name: "شاحنة TRK-640", from: "الرياض", to: "بريدة — القصيم",
    route: [[24.7136, 46.6753], [25.40, 45.20], [25.90, 44.40], [26.3260, 43.9750]],
    progress: 0.12, pace: 0.011, speed: 95, altitude: "20 طن", cargo: "أجهزة كهربائية", status: "on-time" }
];

const SHIPMENTS = [
  { id: "SHP-2026-001", assetId: "SV-1042", cargo: "إلكترونيات", weight: "1,240 كجم", etaHours: 1.4 },
  { id: "SHP-2026-002", assetId: "SV-2210", cargo: "أدوية ومستلزمات طبية", weight: "860 كجم", etaHours: 1.1 },
  { id: "SHP-2026-003", assetId: "XY-0785", cargo: "قطع غيار صناعية", weight: "2,050 كجم", etaHours: 0.8 },
  { id: "SHP-2026-004", assetId: "SV-3308", cargo: "تمور ومنتجات غذائية", weight: "3,400 كجم", etaHours: 2.6 },
  { id: "SHP-2026-005", assetId: "MV-NOURA", cargo: "حاويات بضائع عامة", weight: "412 طن", etaHours: 9.5 },
  { id: "SHP-2026-006", assetId: "MV-SAFWA", cargo: "مواد بتروكيماوية", weight: "268 طن", etaHours: 6.2 },
  { id: "SHP-2026-007", assetId: "MV-REDSEA", cargo: "حاويات مبردة", weight: "530 طن", etaHours: 14.0 },
  { id: "SHP-2026-008", assetId: "MV-GULF", cargo: "معدات طاقة", weight: "355 طن", etaHours: 11.3 },
  { id: "SHP-2026-009", assetId: "TRK-551", cargo: "مواد بناء", weight: "24 طن", etaHours: 1.8 },
  { id: "SHP-2026-010", assetId: "TRK-902", cargo: "منتجات زراعية", weight: "18 طن", etaHours: 4.4 },
  { id: "SHP-2026-011", assetId: "TRK-317", cargo: "سلع استهلاكية", weight: "12 طن", etaHours: 0.4 },
  { id: "SHP-2026-012", assetId: "TRK-640", cargo: "أجهزة كهربائية", weight: "20 طن", etaHours: 3.1 }
];

// Shipping companies the platform can place orders with and track.
// Real ordering requires a merchant/API account and credentials from each
// company; until those are connected, orders run in simulation mode.
const SHIPPING_COMPANIES = [
  { id: "smsa",   name: "سمسا إكسبريس SMSA", prefix: "SMSA", baseRate: 35, perKg: 6,  etaDays: [1, 3] },
  { id: "aramex", name: "أرامكس Aramex",      prefix: "ARMX", baseRate: 42, perKg: 7,  etaDays: [1, 4] },
  { id: "dhl",    name: "دي إتش إل DHL",      prefix: "DHL",  baseRate: 95, perKg: 14, etaDays: [1, 2] },
  { id: "fedex",  name: "فيديكس FedEx",       prefix: "FDX",  baseRate: 88, perKg: 13, etaDays: [1, 3] },
  { id: "naqel",  name: "ناقل إكسبريس Naqel", prefix: "NAQL", baseRate: 32, perKg: 5,  etaDays: [2, 4] },
  { id: "spl",    name: "سبل — البريد السعودي SPL", prefix: "SPL", baseRate: 28, perKg: 4, etaDays: [2, 5] }
];

const CITY_COORDS = {
  "الرياض": [24.7136, 46.6753],
  "جدة": [21.4858, 39.1925],
  "مكة المكرمة": [21.3891, 39.8579],
  "المدينة المنورة": [24.5247, 39.5692],
  "الدمام": [26.4207, 50.0888],
  "الخبر": [26.2172, 50.1971],
  "الطائف": [21.2703, 40.4158],
  "تبوك": [28.3838, 36.5550],
  "أبها": [18.2465, 42.5117],
  "حائل": [27.5114, 41.7208],
  "بريدة": [26.3260, 43.9750],
  "جازان": [16.8892, 42.5511],
  "نجران": [17.5656, 44.2289],
  "ينبع": [24.0895, 38.0618],
  "الجبيل": [27.0117, 49.6540],
  "سكاكا": [29.9697, 40.2064]
};

// Global carriers for universal order tracking. In production these are
// reached through one aggregator API (e.g. 17TRACK: 3,600+ carriers, or
// AfterShip: 2,000+ carriers) with a single API key, instead of integrating
// every carrier separately.
const GLOBAL_CARRIERS = [
  "DHL", "FedEx", "UPS", "Aramex أرامكس", "SMSA سمسا", "Naqel ناقل",
  "SPL سبل", "USPS", "Royal Mail", "China Post", "Cainiao", "SF Express",
  "YunExpress", "4PX", "Yanwen", "PostNL", "La Poste", "Deutsche Post",
  "Japan Post", "Australia Post", "Canada Post", "Emirates Post",
  "Qatar Post", "Kuwait Post", "Bahrain Post", "Oman Post", "Egypt Post",
  "Jordan Post", "Turkish Post PTT", "India Post", "Korea Post",
  "Singapore Post", "Hong Kong Post", "Correos", "Poste Italiane",
  "TNT", "GLS", "DPD", "Hermes / Evri", "iMile", "AJEX", "Zajil زاجل",
  "Torod طرود", "Shipa", "Fetchr", "Noon Express", "Amazon Logistics"
];

const ORIGIN_HUBS = {
  "الصين — شنتشن": [22.5431, 114.0579],
  "الصين — قوانغتشو": [23.1291, 113.2644],
  "أمريكا — نيويورك": [40.7128, -74.0060],
  "أمريكا — لوس أنجلوس": [34.0522, -118.2437],
  "بريطانيا — لندن": [51.5074, -0.1278],
  "ألمانيا — فرانكفورت": [50.1109, 8.6821],
  "الإمارات — دبي": [25.2048, 55.2708],
  "تركيا — إسطنبول": [41.0082, 28.9784],
  "اليابان — طوكيو": [35.6762, 139.6503],
  "كوريا — سيول": [37.5665, 126.9780],
  "الهند — مومباي": [19.0760, 72.8777],
  "مصر — القاهرة": [30.0444, 31.2357]
};

const TRACKING_STAGES = [
  "تم استلام الطلب", "تم الشحن من المتجر", "في الطريق دوليًا",
  "وصل إلى السعودية", "في الجمارك", "خرج للتوصيل", "تم التسليم ✓"
];

const ALERTS = [
  { level: "warn", text: "ازدحام مروري على طريق جدة — مكة، تأخير متوقع 25 دقيقة للشاحنة TRK-317." },
  { level: "info", text: "سفينة البحر الأحمر تجاوزت 70% من مسارها نحو قناة السويس." },
  { level: "warn", text: "شحنة سفينة صفوة بانتظار إنهاء إجراءات الجمارك في ميناء الجبيل." },
  { level: "bad",  text: "رحلة XY785 متأخرة عن جدولها بـ 18 دقيقة بسبب حركة الطيران." },
  { level: "info", text: "تم تحديث بيانات التتبع لجميع الوسائل قبل لحظات." }
];
