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
ASSETS.forEach((asset) => {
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
});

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
