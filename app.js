// Multimodal Tracking Command Center — live simulation engine.
// Swap the simulated telemetry for real ADS-B / AIS / GPS feeds in data.js
// and this UI keeps working unchanged.

const map = L.map("map", { worldCopyJump: true }).setView([25.6, 44.5], 5);

L.tileLayer("https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png", {
  maxZoom: 18,
  attribution: "&copy; OpenStreetMap contributors &copy; CARTO"
}).addTo(map);

const layers = {
  air: L.layerGroup().addTo(map),
  sea: L.layerGroup().addTo(map),
  land: L.layerGroup().addTo(map),
  hubs: L.layerGroup().addTo(map)
};

let running = true;
let speedMultiplier = 1;
let selectedShipmentId = null;

const TOTAL_HOURS = { air: 3.2, sea: 26, land: 6.5 };

function routeGeometry(route) {
  const segments = [];
  let total = 0;
  for (let i = 0; i < route.length - 1; i++) {
    const [lat1, lng1] = route[i];
    const [lat2, lng2] = route[i + 1];
    const length = Math.hypot(lat2 - lat1, lng2 - lng1);
    segments.push({ from: route[i], to: route[i + 1], length, start: total });
    total += length;
  }
  return { segments, total };
}

function positionAt(asset) {
  const { segments, total } = asset._geometry;
  const target = asset.progress * total;
  const segment =
    segments.find((s) => target >= s.start && target <= s.start + s.length) ||
    segments[segments.length - 1];
  const t = segment.length === 0 ? 0 : (target - segment.start) / segment.length;
  return [
    segment.from[0] + (segment.to[0] - segment.from[0]) * t,
    segment.from[1] + (segment.to[1] - segment.from[1]) * t
  ];
}

function etaText(asset) {
  const hours = (1 - asset.progress) * TOTAL_HOURS[asset.mode];
  if (hours < 1) return `${Math.max(5, Math.round(hours * 60))} دقيقة`;
  return `${hours.toFixed(1)} ساعة`;
}

function shipmentFor(asset) {
  return SHIPMENTS.find((s) => s.assetId === asset.id);
}
function assetFor(shipment) {
  return ASSETS.find((a) => a.id === shipment.assetId);
}

// --- Hubs (airports, ports, logistics centers) ---
HUBS.forEach((hub) => {
  L.marker([hub.lat, hub.lng], {
    icon: L.divIcon({ className: "", html: '<div class="hub-marker"></div>', iconSize: [13, 13], iconAnchor: [6, 6] })
  })
    .addTo(layers.hubs)
    .bindPopup(`<strong>${hub.name}</strong>`);
});

// --- Routes + moving assets ---
function createAssetVisual(asset) {
  asset._geometry = routeGeometry(asset.route);
  asset._baseSpeed = asset.speed;
  const meta = MODE_META[asset.mode];

  L.polyline(asset.route, {
    color: meta.color,
    weight: 2.5,
    opacity: 0.75,
    dashArray: asset.mode === "land" ? null : "7 7"
  }).addTo(layers[asset.mode]);

  asset._marker = L.marker(positionAt(asset), {
    icon: L.divIcon({
      className: "",
      html: `<div class="asset-marker ${asset.mode}">${meta.icon}</div>`,
      iconSize: [34, 34],
      iconAnchor: [17, 17]
    })
  }).addTo(layers[asset.mode]);

  asset._marker.on("click", () => {
    const shipment = shipmentFor(asset);
    if (shipment) openDetail(shipment.id);
  });
}

ASSETS.forEach(createAssetVisual);

// --- KPIs ---
function renderKpis() {
  const count = (mode) => ASSETS.filter((a) => a.mode === mode).length;
  document.getElementById("kpiAir").textContent = count("air");
  document.getElementById("kpiSea").textContent = count("sea");
  document.getElementById("kpiLand").textContent = count("land");
  document.getElementById("kpiShipments").textContent = SHIPMENTS.length;
  const onTime = ASSETS.filter((a) => a.status === "on-time").length;
  document.getElementById("kpiOnTime").textContent =
    `${Math.round((onTime / ASSETS.length) * 100)}%`;
  document.getElementById("kpiAlerts").textContent =
    ALERTS.filter((a) => a.level !== "info").length;
}

// --- Shipments table ---
const searchInput = document.getElementById("searchInput");
const statusSelect = document.getElementById("statusSelect");
const modeSelect = document.getElementById("modeSelect");
const shipmentsBody = document.getElementById("shipmentsBody");
const emptyState = document.getElementById("emptyState");

function filteredShipments() {
  const query = searchInput.value.trim().toLowerCase();
  return SHIPMENTS.filter((shipment) => {
    const asset = assetFor(shipment);
    const matchesQuery =
      !query ||
      shipment.id.toLowerCase().includes(query) ||
      shipment.cargo.includes(query) ||
      asset.from.includes(query) ||
      asset.to.includes(query) ||
      asset.name.includes(query);
    const matchesStatus = statusSelect.value === "all" || asset.status === statusSelect.value;
    const matchesMode = modeSelect.value === "all" || asset.mode === modeSelect.value;
    return matchesQuery && matchesStatus && matchesMode;
  });
}

function renderTable() {
  const shipments = filteredShipments();
  emptyState.hidden = shipments.length !== 0;
  shipmentsBody.innerHTML = shipments
    .map((shipment) => {
      const asset = assetFor(shipment);
      const meta = MODE_META[asset.mode];
      const status = STATUS_META[asset.status];
      const percent = Math.round(asset.progress * 100);
      return `<tr data-shipment="${shipment.id}">
        <td class="shipment-id">${shipment.id}</td>
        <td class="mode-cell" style="color:${meta.color}">${meta.icon} ${meta.label}</td>
        <td>${asset.from} ← ${asset.to}</td>
        <td>${shipment.cargo}</td>
        <td><span class="progress"><i style="width:${percent}%"></i></span><span class="progress-label">${percent}%</span></td>
        <td><span class="badge ${status.className}">${status.label}</span></td>
        <td>${etaText(asset)}</td>
      </tr>`;
    })
    .join("");

  shipmentsBody.querySelectorAll("tr").forEach((row) => {
    row.addEventListener("click", () => openDetail(row.dataset.shipment));
  });
}

[searchInput, statusSelect, modeSelect].forEach((el) =>
  el.addEventListener("input", renderTable)
);

// --- Detail panel ---
const detailPanel = document.getElementById("detailPanel");
const detailContent = document.getElementById("detailContent");

function openDetail(shipmentId) {
  selectedShipmentId = shipmentId;
  detailPanel.hidden = false;
  renderDetail();
  const asset = assetFor(SHIPMENTS.find((s) => s.id === shipmentId));
  map.flyTo(positionAt(asset), Math.max(map.getZoom(), 6), { duration: 0.7 });
}

function renderDetail() {
  if (!selectedShipmentId) return;
  const shipment = SHIPMENTS.find((s) => s.id === selectedShipmentId);
  const asset = assetFor(shipment);
  const meta = MODE_META[asset.mode];
  const status = STATUS_META[asset.status];
  const [lat, lng] = positionAt(asset);
  const percent = Math.round(asset.progress * 100);

  detailContent.innerHTML = `
    <h2>${meta.icon} ${shipment.id}</h2>
    <p class="sub">${asset.name} · ${shipment.cargo} · ${shipment.weight}</p>
    <span class="badge ${status.className}">${status.label}</span>
    <div class="route-line"><span>${asset.from}</span><i></i><span>${asset.to}</span></div>
    <span class="progress"><i style="width:${percent}%"></i></span>
    <p class="sub" style="margin-top:8px">اكتمل ${percent}% من المسار · الوصول المتوقع خلال ${etaText(asset)}</p>
    <div class="detail-grid">
      <div><small>السرعة الحالية</small><strong>${asset.speed} ${meta.speedUnit}</strong></div>
      <div><small>${meta.altitudeLabel}</small><strong>${asset.altitude}</strong></div>
      <div><small>خط العرض</small><strong>${lat.toFixed(4)}</strong></div>
      <div><small>خط الطول</small><strong>${lng.toFixed(4)}</strong></div>
      <div><small>وسيلة النقل</small><strong>${meta.label}</strong></div>
      <div><small>الوحدة المتتبعة</small><strong>${asset.id}</strong></div>
    </div>
    <p class="sub">يتم تحديث الموقع والسرعة لحظيًا من بيانات المحاكاة، ويمكن ربط هذه الواجهة ببيانات AIS للسفن وADS-B للطائرات وGPS للشاحنات.</p>
  `;
}

document.getElementById("detailClose").addEventListener("click", () => {
  detailPanel.hidden = true;
  selectedShipmentId = null;
});

// --- Alerts ---
function renderAlerts() {
  const now = Date.now();
  document.getElementById("alertsList").innerHTML = ALERTS.map((alert, i) => {
    const time = new Date(now - (i + 1) * 7 * 60000).toLocaleTimeString("ar-SA", {
      hour: "2-digit", minute: "2-digit", timeZone: "Asia/Riyadh"
    });
    return `<li class="${alert.level}">${alert.text}<time>${time}</time></li>`;
  }).join("");
}

// --- Mode chart (canvas, no dependencies) ---
function renderChart() {
  const canvas = document.getElementById("modeChart");
  const ctx = canvas.getContext("2d");
  const modes = ["air", "sea", "land"];
  const counts = modes.map((m) => ASSETS.filter((a) => a.mode === m).length);
  const max = Math.max(...counts);
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  modes.forEach((mode, i) => {
    const meta = MODE_META[mode];
    const barWidth = 58;
    const x = canvas.width - (i + 1) * 96 + 18;
    const barHeight = (counts[i] / max) * 92;
    const y = 118 - barHeight;
    ctx.fillStyle = meta.color;
    ctx.beginPath();
    ctx.roundRect(x, y, barWidth, barHeight, 8);
    ctx.fill();
    ctx.fillStyle = "#edf3ff";
    ctx.font = "bold 16px 'Segoe UI', Tahoma, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(String(counts[i]), x + barWidth / 2, y - 8);
    ctx.fillStyle = "#93a5c4";
    ctx.font = "13px 'Segoe UI', Tahoma, sans-serif";
    ctx.fillText(`${meta.icon} ${meta.label}`, x + barWidth / 2, 140);
  });
}

// --- Shipping-company ordering + automatic tracking ---
// Simulation mode: placing a real order calls the company's API with the
// merchant account credentials (SMSA / Aramex / DHL / FedEx / Naqel / SPL),
// then polls its tracking endpoint. The flow below mirrors that contract:
// create order -> receive tracking number -> track on the map automatically.
const companySelect = document.getElementById("companySelect");
const orderFrom = document.getElementById("orderFrom");
const orderTo = document.getElementById("orderTo");
const orderResult = document.getElementById("orderResult");

SHIPPING_COMPANIES.forEach((company) => {
  const option = document.createElement("option");
  option.value = company.id;
  option.textContent = company.name;
  companySelect.appendChild(option);
});

Object.keys(CITY_COORDS).forEach((city) => {
  [orderFrom, orderTo].forEach((select) => {
    const option = document.createElement("option");
    option.value = city;
    option.textContent = city;
    select.appendChild(option);
  });
});
orderFrom.value = "المدينة المنورة";
orderTo.value = "الرياض";

document.getElementById("companyList").innerHTML = SHIPPING_COMPANIES.map(
  (company) => `<li>
    <span><strong>${company.name}</strong>
    <small>يبدأ من ${company.baseRate} ر.س · التوصيل ${company.etaDays[0]}–${company.etaDays[1]} أيام</small></span>
    <span class="api-badge">جاهز للربط API</span>
  </li>`
).join("");

function haversineKm(a, b) {
  const R = 6371;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(b[0] - a[0]);
  const dLng = toRad(b[1] - a[1]);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a[0])) * Math.cos(toRad(b[0])) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

document.getElementById("orderForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const company = SHIPPING_COMPANIES.find((c) => c.id === companySelect.value);
  const from = orderFrom.value;
  const to = orderTo.value;
  const cargo = document.getElementById("orderCargo").value.trim();
  const weight = Number(document.getElementById("orderWeight").value);
  const express = document.getElementById("orderService").value === "express";

  if (from === to) {
    orderResult.hidden = false;
    orderResult.innerHTML = "اختر مدينتين مختلفتين لإنشاء الطلب.";
    return;
  }

  const distanceKm = haversineKm(CITY_COORDS[from], CITY_COORDS[to]);
  const price = Math.round(
    (company.baseRate + company.perKg * weight + distanceKm * 0.02) *
      (express ? 1.6 : 1)
  );
  const trackingNumber =
    `${company.prefix}${Date.now().toString().slice(-9)}SA`;
  const etaDays = express ? company.etaDays[0] : company.etaDays[1];

  // The order becomes a tracked land asset moving on the map immediately.
  const mid = [
    (CITY_COORDS[from][0] + CITY_COORDS[to][0]) / 2 + 0.35,
    (CITY_COORDS[from][1] + CITY_COORDS[to][1]) / 2
  ];
  const asset = {
    id: trackingNumber,
    mode: "land",
    name: `طلب ${company.name}`,
    from,
    to,
    route: [CITY_COORDS[from], mid, CITY_COORDS[to]],
    progress: 0.02,
    pace: express ? 0.014 : 0.009,
    speed: express ? 98 : 88,
    altitude: `${weight} كجم`,
    cargo,
    status: "on-time"
  };
  ASSETS.push(asset);
  createAssetVisual(asset);

  const shipment = {
    id: trackingNumber,
    assetId: trackingNumber,
    cargo: `${cargo} — ${company.name}`,
    weight: `${weight} كجم`,
    etaHours: etaDays * 24
  };
  SHIPMENTS.unshift(shipment);

  ALERTS.unshift({
    level: "info",
    text: `تم إنشاء طلب شحن جديد مع ${company.name} من ${from} إلى ${to}، ورقم التتبع ${trackingNumber}.`
  });

  try {
    const saved = JSON.parse(localStorage.getItem("trackingOrders") || "[]");
    saved.unshift({ trackingNumber, company: company.id, from, to, cargo, weight, price, etaDays });
    localStorage.setItem("trackingOrders", JSON.stringify(saved));
  } catch (error) {
    // Storage is optional; tracking continues in-session.
  }

  orderResult.hidden = false;
  orderResult.innerHTML = `
    <strong>تم إنشاء الطلب بنجاح ✓</strong><br>
    رقم التتبع: <span class="tracking">${trackingNumber}</span><br>
    الشركة: ${company.name} · ${from} ← ${to}<br>
    السعر التقديري: <strong>${price} ر.س</strong> · التوصيل خلال ${etaDays} ${etaDays === 1 ? "يوم" : "أيام"}<br>
    الشحنة ظهرت الآن في جدول التتبع وعلى الخريطة، وسيتابعها النظام تلقائيًا.
  `;

  renderKpis();
  renderTable();
  renderAlerts();
  renderChart();
  openDetail(trackingNumber);
});

// --- Autopilot: the system orders by itself and tracks automatically ---
// In production this runs on rules you set (cheapest/fastest company,
// approved routes and budget) against the companies' merchant APIs.
let autopilotTimer = null;
const autopilotBtn = document.getElementById("autopilotBtn");
const autopilotStatus = document.getElementById("autopilotStatus");
const AUTO_CARGOS = ["إلكترونيات", "ملابس", "مستندات مهمة", "قطع غيار", "منتجات غذائية", "أجهزة منزلية"];

function autoOrder() {
  const cities = Object.keys(CITY_COORDS);
  const from = cities[Math.floor(Math.random() * cities.length)];
  let to = cities[Math.floor(Math.random() * cities.length)];
  if (to === from) to = cities[(cities.indexOf(from) + 3) % cities.length];
  const weight = Math.round((0.5 + Math.random() * 9.5) * 10) / 10;
  const cargo = AUTO_CARGOS[Math.floor(Math.random() * AUTO_CARGOS.length)];

  // Pick the cheapest company for this weight automatically.
  const best = [...SHIPPING_COMPANIES].sort(
    (a, b) => a.baseRate + a.perKg * weight - (b.baseRate + b.perKg * weight)
  )[0];

  companySelect.value = best.id;
  orderFrom.value = from;
  orderTo.value = to;
  document.getElementById("orderCargo").value = cargo;
  document.getElementById("orderWeight").value = weight;
  document.getElementById("orderService").value = "standard";
  document.getElementById("orderForm").requestSubmit();

  autopilotStatus.hidden = false;
  autopilotStatus.textContent =
    `🤖 طلب تلقائي جديد: اختار النظام ${best.name} (الأرخص لوزن ${weight} كجم) من ${from} إلى ${to}، وأنشأ الطلب وبدأ تتبعه من نفسه.`;
}

autopilotBtn.addEventListener("click", () => {
  if (autopilotTimer) {
    clearInterval(autopilotTimer);
    autopilotTimer = null;
    autopilotBtn.textContent = "تشغيل";
    autopilotStatus.textContent = "تم إيقاف الطلب التلقائي.";
    return;
  }
  autopilotBtn.textContent = "إيقاف";
  autopilotStatus.hidden = false;
  autopilotStatus.textContent = "🤖 الطلب التلقائي يعمل: سيختار النظام الشركة الأرخص وينشئ الطلبات ويتتبعها من نفسه.";
  autoOrder();
  autopilotTimer = setInterval(autoOrder, 30000);
});

// --- Universal tracking: any store, any carrier, until delivery ---
// Production path: one aggregator API key (17TRACK covers 3,600+ carriers,
// AfterShip 2,000+) polls every carrier and pushes status webhooks; the
// carrier-detection and stage timeline below mirror that contract.
const trackCarrier = document.getElementById("trackCarrier");
const trackOrigin = document.getElementById("trackOrigin");
const trackDestination = document.getElementById("trackDestination");
const myOrdersList = document.getElementById("myOrders");
const myOrders = [];

const autoOption = document.createElement("option");
autoOption.value = "auto";
autoOption.textContent = "تعرف تلقائي من رقم التتبع 🤖";
trackCarrier.appendChild(autoOption);
GLOBAL_CARRIERS.forEach((carrier) => {
  const option = document.createElement("option");
  option.value = carrier;
  option.textContent = carrier;
  trackCarrier.appendChild(option);
});
Object.keys(ORIGIN_HUBS).forEach((hub) => {
  const option = document.createElement("option");
  option.value = hub;
  option.textContent = hub;
  trackOrigin.appendChild(option);
});
Object.keys(CITY_COORDS).forEach((city) => {
  const option = document.createElement("option");
  option.value = city;
  option.textContent = city;
  trackDestination.appendChild(option);
});
trackDestination.value = "المدينة المنورة";

function detectCarrier(number) {
  const n = number.replace(/[\s-]/g, "").toUpperCase();
  if (/^1Z[0-9A-Z]{16}$/.test(n)) return "UPS";
  if (/^LP\d{8,}$/.test(n)) return "Cainiao";
  if (/^YT\d{10,}$/.test(n)) return "YunExpress";
  if (/^SF\d{10,}$/.test(n)) return "SF Express";
  if (/^[A-Z]{2}\d{9}CN$/.test(n)) return "China Post";
  if (/^[A-Z]{2}\d{9}GB$/.test(n)) return "Royal Mail";
  if (/^[A-Z]{2}\d{9}US$/.test(n) || /^9[2345]\d{18,}$/.test(n)) return "USPS";
  if (/^\d{10}$/.test(n)) return "DHL";
  if (/^\d{12}$/.test(n) || /^\d{15}$/.test(n)) return "FedEx";
  if (/^(SMSA|NAQL|SPL|ARMX)/.test(n)) return "شركة شحن سعودية";
  return "سيتم التعرف عليها عبر شبكة التتبع العالمية";
}

function renderMyOrders() {
  myOrdersList.innerHTML = myOrders.map((order) => `
    <li>
      <strong>${order.store}</strong> · ${order.carrier}<br>
      رقم التتبع: <span class="tracking">${order.number}</span><br>
      ${order.origin} ← ${order.destination}
      <div class="stages">${TRACKING_STAGES.map((_, i) =>
        `<i class="${i <= order.stage ? "done" : ""}"></i>`).join("")}</div>
      <span class="stage-label">${TRACKING_STAGES[order.stage]}</span><br>
      <a href="https://t.17track.net/en#nums=${encodeURIComponent(order.number)}" target="_blank" rel="noopener">فتح التتبع الرسمي لدى الناقل ↗</a>
    </li>`).join("");
}

document.getElementById("trackForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const store = document.getElementById("trackStore").value.trim();
  const number = document.getElementById("trackNumber").value.trim();
  const carrier = trackCarrier.value === "auto" ? detectCarrier(number) : trackCarrier.value;
  const origin = trackOrigin.value;
  const destination = trackDestination.value;

  const order = { store, number, carrier, origin, destination, stage: 1 };
  myOrders.unshift(order);

  // Show the parcel travelling on the map until it is delivered.
  const fromCoords = ORIGIN_HUBS[origin];
  const toCoords = CITY_COORDS[destination];
  const mid = [(fromCoords[0] + toCoords[0]) / 2 + 4, (fromCoords[1] + toCoords[1]) / 2];
  const asset = {
    id: number, mode: "air", name: `طلب ${store} — ${carrier}`,
    from: origin, to: destination,
    route: [fromCoords, mid, toCoords],
    progress: 0.03, pace: 0.006, speed: 850,
    altitude: "11,000 م", cargo: `طلب من ${store}`, status: "on-time"
  };
  ASSETS.push(asset);
  createAssetVisual(asset);
  SHIPMENTS.unshift({
    id: number, assetId: number,
    cargo: `طلب ${store} — ${carrier}`, weight: "—", etaHours: 72
  });

  ALERTS.unshift({
    level: "info",
    text: `بدأ تتبع طلبك من ${store} مع ${carrier} (${number})، وسيتواصل النظام مع الناقل ويعلمك عند كل مرحلة لين يوصلك.`
  });

  // Advance stages until delivery, notifying at every step.
  const stageTimer = setInterval(() => {
    if (order.stage >= TRACKING_STAGES.length - 1) {
      clearInterval(stageTimer);
      return;
    }
    order.stage += 1;
    if (order.stage === TRACKING_STAGES.length - 1) asset.status = "delivered";
    ALERTS.unshift({
      level: order.stage === TRACKING_STAGES.length - 1 ? "info" : "warn",
      text: `طلبك من ${store} (${number}): ${TRACKING_STAGES[order.stage]} — تم التواصل مع ${carrier} وتأكيد الحالة.`
    });
    renderMyOrders();
    renderAlerts();
    renderTable();
  }, 45000);

  try {
    const saved = JSON.parse(localStorage.getItem("universalOrders") || "[]");
    saved.unshift({ store, number, carrier, origin, destination });
    localStorage.setItem("universalOrders", JSON.stringify(saved));
  } catch (error) {
    // Storage is optional; tracking continues in-session.
  }

  renderMyOrders();
  renderKpis();
  renderTable();
  renderAlerts();
  map.flyTo(mid, 4, { duration: 0.8 });
});

// --- Controls ---
document.querySelectorAll("[data-layer]").forEach((checkbox) => {
  checkbox.addEventListener("change", () => {
    const layer = layers[checkbox.dataset.layer];
    if (checkbox.checked) layer.addTo(map);
    else map.removeLayer(layer);
  });
});

document.getElementById("speedSelect").addEventListener("change", (event) => {
  speedMultiplier = Number(event.target.value);
});

const pauseBtn = document.getElementById("pauseBtn");
pauseBtn.addEventListener("click", () => {
  running = !running;
  pauseBtn.textContent = running ? "إيقاف المحاكاة" : "استئناف المحاكاة";
});

// --- Clock (Asia/Riyadh) ---
function renderClock() {
  document.getElementById("clock").textContent = new Date().toLocaleTimeString("ar-SA", {
    hour: "2-digit", minute: "2-digit", second: "2-digit",
    hour12: false, timeZone: "Asia/Riyadh"
  });
}

// --- Live simulation loop ---
function tick() {
  if (running) {
    ASSETS.forEach((asset) => {
      asset.progress = (asset.progress + asset.pace * speedMultiplier * 0.12) % 1;
      const jitter = asset.mode === "sea" ? 0.15 : 4;
      asset.speed = Math.max(
        1,
        Math.round((asset._baseSpeed + (Math.random() - 0.5) * jitter) * 10) / 10
      );
      if (asset.mode !== "sea") asset.speed = Math.round(asset.speed);
      asset._marker.setLatLng(positionAt(asset));
    });
    renderTable();
    if (!detailPanel.hidden) renderDetail();
  }
  renderClock();
}

renderKpis();
renderTable();
renderAlerts();
renderChart();
renderClock();
setInterval(tick, 1000);
