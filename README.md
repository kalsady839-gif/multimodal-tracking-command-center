# Multimodal Tracking Command Center 🛰️

**مركز مراقبة المسارات والشحنات** — a professional operations dashboard for monitoring **air ✈, sea 🚢 and land 🚚 routes** and tracking shipments in real time on one interactive map.

![HTML5](https://img.shields.io/badge/HTML5-E34F26?logo=html5&logoColor=white)
![CSS3](https://img.shields.io/badge/CSS3-1572B6?logo=css3&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?logo=javascript&logoColor=black)
![Leaflet](https://img.shields.io/badge/Leaflet-199900?logo=leaflet&logoColor=white)

## ✨ Features

- **Unified live map** — aircraft, ships and trucks moving along their routes in real time, with color-coded route lines per transport mode
- **Layer control** — toggle air, sea, land routes and hubs (airports, ports, logistics centers) independently
- **Operations KPIs** — active flights, vessels at sea, trucks on road, tracked shipments, on-time percentage and active alerts
- **Shipment tracking table** — search by ID, city or cargo; filter by status (on-time / delayed / customs / delivered) and transport mode; live progress bars and ETAs
- **Detail panel** — click any shipment or moving asset for speed, altitude/draft/load, live coordinates, route progress and ETA
- **Shipping-company ordering** — place an order with SMSA, Aramex, DHL, FedEx, Naqel or SPL from the dashboard: pick the company, route, cargo and weight, get an instant price estimate and tracking number, and the shipment appears on the map and in the tracking table automatically
- **Universal order tracking** — bought something from any store in the world? Enter the tracking number and the system auto-detects the carrier from its format (UPS, Cainiao, YunExpress, SF Express, China Post, Royal Mail, USPS, DHL, FedEx…), follows the parcel stage by stage until delivery, shows it travelling on the map, and links to the carrier's official tracking page. 48 global and regional carriers are listed
- **Live alerts feed** — delays, customs holds and traffic warnings with timestamps
- **Analytics chart** — shipments by transport mode, drawn on canvas with zero dependencies
- **Simulation controls** — pause/resume and speed multipliers (×0.5 – ×8), plus a live Asia/Riyadh clock
- **Responsive RTL Arabic interface** with a dark command-center theme

## 🛠️ Tech Stack

| Layer | Technology |
| --- | --- |
| Markup | HTML5 |
| Styling | CSS3 (Grid, Flexbox, custom properties) |
| Logic | Vanilla JavaScript (ES6+) |
| Mapping | Leaflet.js + CARTO dark basemap |
| Charts | HTML5 Canvas |

No build step and no dependencies to install — it runs entirely in the browser.

## 🚀 Getting Started

```bash
git clone https://github.com/kalsady839-gif/multimodal-tracking-command-center.git
cd multimodal-tracking-command-center
python3 -m http.server 8000
# visit http://localhost:8000
```

## 📁 Project Structure

```
multimodal-tracking-command-center/
├── index.html    # Dashboard layout: KPIs, map, shipments table
├── styles.css    # Dark command-center theme (RTL)
├── data.js       # Hubs, routes, assets, shipments, alerts (telemetry layer)
├── app.js        # Simulation engine, map layers, filters, detail panel
├── README.md
└── LICENSE
```

## 🧭 How It Works

1. `data.js` defines hubs (airports, ports, logistics centers), waypoint routes, moving assets and shipments.
2. `app.js` interpolates each asset's position along its route and animates markers every second.
3. Progress, ETA, speed jitter, KPIs, table and detail panel all update from the same live state.
4. Layer toggles, search and filters re-render the map and table without a page reload.

## 🔌 From Simulation to Real Data

The telemetry layer is intentionally isolated in `data.js`, so the same UI can be connected to live feeds:

- **Air:** ADS-B data (e.g. OpenSky Network API)
- **Sea:** AIS vessel tracking APIs
- **Land:** GPS / fleet telematics APIs
- **Ordering:** each shipping company's merchant API (SMSA, Aramex, DHL, FedEx, Naqel, SPL) — real orders require a merchant account, API credentials and a payment method with the company; the order flow in this app mirrors that contract (create order → tracking number → automatic tracking)
- **Universal tracking:** one aggregator API key instead of integrating every carrier — 17TRACK covers 3,600+ carriers and AfterShip 2,000+; the app polls the aggregator (or receives webhooks) and notifies the buyer at every stage until delivery

Current positions and speeds are **simulated** for demonstration and learning in Geographic Information Systems (GIS) and logistics operations.

## 👤 Author

**Khaled Alsaadi** — Geographic Information Systems student, Taibah University.

- GitHub: [@kalsady839-gif](https://github.com/kalsady839-gif)

## 📄 License

This project is licensed under the [MIT License](LICENSE).
