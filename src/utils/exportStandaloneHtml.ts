import {
  CarparkFacility,
  SmartMeterSpot,
  RoadSegment,
  TdCctvCamera,
  TunnelCrossingMonitor,
  TrafficIncidentNotice,
  DISTRICT_PRESETS,
} from '../data/hkParkingData';

/**
 * Generates a single-file production HTML bundle (`index.html`).
 *
 * The app shell, stylesheet, trilingual dictionary and the FULL HK dataset
 * (carparks, smart meters, tunnels, CCTV camera codes, incidents, districts)
 * are inlined, so the exported file opens and browses with zero network.
 * Two components remain network-enhanced by nature: the OpenFreeMap raster
 * basemap / MapLibre WebGL engine and the live TD CCTV JPEG snapshots — when
 * offline, the bundle detects this, shows a clear notice and keeps every
 * facility card, corridor, tunnel and incident record fully usable.
 */
export function generateStandaloneSingleFileHtml(
  carparks: CarparkFacility[],
  meters: SmartMeterSpot[],
  roads: RoadSegment[],
  cctvCameras: TdCctvCamera[] = [],
  tunnels: TunnelCrossingMonitor[] = [],
  incidents: TrafficIncidentNotice[] = []
): string {
  const serializedData = JSON.stringify({
    carparks,
    meters,
    roads,
    cctvCameras,
    tunnels,
    incidents,
    districts: DISTRICT_PRESETS,
    exportedAt: new Date().toISOString(),
  })
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026');

  return `<!doctype html>
<html lang="zh-HK">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
<title>ParkPulse HK · 泊快充 3D · Offline Export</title>
<link href="https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.css" rel="stylesheet" />
<script src="https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js"></script>
<style>
  :root {
    --bg: #020617; --panel: rgba(15, 23, 42, 0.94); --card: rgba(15, 23, 42, 0.78);
    --line: #1e293b; --line2: #334155; --fg: #f8fafc; --muted: #94a3b8;
    --cyan: #22d3ee; --cyan-deep: #06b6d4; --emerald: #10b981; --amber: #f59e0b;
    --rose: #f43f5e; --purple: #a78bfa; --violet-bg: rgba(168, 85, 247, 0.16);
  }
  * { box-sizing: border-box; }
  html, body { height: 100%; }
  body {
    margin: 0; overflow: hidden; color: var(--fg); background: var(--bg);
    font-family: 'Plus Jakarta Sans', 'Noto Sans TC', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
    -webkit-user-select: none; user-select: none;
  }
  .tnum { font-variant-numeric: tabular-nums; font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace; }
  button { font: inherit; cursor: pointer; border: none; background: none; color: inherit; }
  a { color: var(--cyan); text-decoration: none; }
  .hidden { display: none !important; }

  #app { display: flex; flex-direction: column; height: 100%; }
  header {
    height: 56px; flex: 0 0 auto; display: flex; align-items: center; justify-content: space-between;
    gap: 12px; padding: 0 16px; background: rgba(2, 6, 23, 0.96); border-bottom: 1px solid var(--line); z-index: 40;
  }
  .brand { display: flex; align-items: center; gap: 8px; white-space: nowrap; font-weight: 800; letter-spacing: -0.02em; font-size: 16px; }
  .brand .spark { width: 26px; height: 26px; border-radius: 9px; background: rgba(34, 211, 238, 0.16); border: 1px solid rgba(34, 211, 238, 0.5);
    display: inline-flex; align-items: center; justify-content: center; color: var(--cyan); font-weight: 900; }
  .brand em { font-style: normal; color: var(--cyan); }
  .brand .tag { font-size: 10px; font-weight: 700; padding: 2px 6px; border-radius: 5px; background: rgba(34, 211, 238, 0.14);
    color: #67e8f9; border: 1px solid rgba(34, 211, 238, 0.35); }
  .brand .sub { font-size: 12px; font-weight: 600; color: #cbd5e1; padding-left: 8px; border-left: 1px solid var(--line2); }
  #district-nav { display: flex; align-items: center; gap: 14px; font-size: 12px; overflow: hidden; }
  #district-nav button { padding: 4px 2px; color: var(--muted); border-bottom: 2px solid transparent; white-space: nowrap; }
  #district-nav button:hover { color: var(--fg); }
  #district-nav button.on { color: var(--cyan); border-bottom-color: var(--cyan); font-weight: 700; }
  .hdr-right { display: flex; align-items: center; gap: 8px; flex: 0 0 auto; }
  .langs { display: flex; background: var(--panel); border: 1px solid var(--line); border-radius: 9px; padding: 2px; }
  .langs button { padding: 4px 9px; font-size: 11px; font-weight: 700; border-radius: 7px; color: var(--muted); }
  .langs button.on { background: var(--cyan); color: #020617; }
  .cam-btn { padding: 7px 12px; font-size: 12px; font-weight: 700; border-radius: 9px; background: var(--cyan); color: #020617; }
  .cam-btn:hover { background: #67e8f9; }

  .notice { margin: 0; padding: 8px 16px; font-size: 12px; background: rgba(146, 64, 14, 0.28);
    border-bottom: 1px solid rgba(245, 158, 11, 0.45); color: #fde68a; flex: 0 0 auto; }

  main { position: relative; flex: 1 1 auto; overflow: hidden; }
  #map { position: absolute; inset: 0; background: #0b1220; }
  #map-offline { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center;
    gap: 10px; background: radial-gradient(ellipse at 50% 40%, #102038 0%, #060b18 70%); text-align: center; padding: 24px; }
  #map-offline .globe { font-size: 44px; }
  #map-offline h3 { margin: 0; font-size: 15px; }
  #map-offline p { margin: 0; font-size: 12px; color: var(--muted); max-width: 420px; line-height: 1.6; }

  .hud { position: absolute; top: 12px; left: 12px; right: 12px; z-index: 20; display: flex; flex-direction: column; gap: 8px;
    pointer-events: none; margin-left: 356px; }
  .hud > * { pointer-events: auto; width: fit-content; max-width: 100%; }
  .filters { display: flex; flex-wrap: wrap; gap: 6px; padding: 7px; border-radius: 13px; background: var(--panel);
    border: 1px solid var(--line); box-shadow: 0 16px 34px -16px rgba(0,0,0,.8); }
  .filter-btn { padding: 6px 12px; font-size: 12px; font-weight: 600; border-radius: 9px; color: #cbd5e1; white-space: nowrap; }
  .filter-btn:hover { color: var(--fg); background: var(--line); }
  .filter-btn.on { background: var(--cyan); color: #020617; font-weight: 800; }
  .tunnels { display: flex; flex-wrap: wrap; gap: 6px; }
  .tunnel-chip { display: inline-flex; align-items: center; gap: 8px; padding: 6px 11px; border-radius: 11px; font-size: 12px;
    background: var(--panel); border: 1px solid var(--line); box-shadow: 0 10px 24px -14px rgba(0,0,0,.8); }
  .tunnel-chip:hover { border-color: rgba(34,211,238,.55); }
  .tunnel-chip b { font-weight: 800; }
  .good { color: var(--emerald); } .avg { color: var(--amber); } .bad { color: #fb7185; font-weight: 700; }

  aside { position: absolute; top: 12px; left: 12px; bottom: 12px; width: 336px; z-index: 25; display: flex; flex-direction: column;
    background: rgba(2, 6, 23, 0.93); backdrop-filter: blur(12px); border: 1px solid rgba(30, 41, 59, 0.9);
    border-radius: 16px; box-shadow: 0 24px 48px -20px rgba(0,0,0,.9); overflow: hidden; }
  .sheet-head { padding: 13px 14px 11px; border-bottom: 1px solid rgba(30,41,59,.85); }
  .sheet-head .t { font-size: 13px; font-weight: 700; color: var(--fg); }
  .sheet-head .s { font-size: 11px; color: var(--muted); margin-top: 2px; }
  .sheet-head .c { position: absolute; top: 15px; right: 14px; font-size: 11px; font-weight: 700; color: var(--cyan); }
  #incident-strip { border-bottom: 1px solid rgba(30,41,59,.85); max-height: 108px; overflow-y: auto; }
  .incident { display: flex; align-items: center; gap: 7px; width: 100%; text-align: left; padding: 6px 12px; font-size: 11px;
    border-bottom: 1px solid rgba(30,41,59,.55); color: #fecdd3; }
  .incident:hover { background: rgba(159, 18, 57, 0.22); }
  .incident .sev { font-size: 9px; font-weight: 800; letter-spacing: .04em; padding: 1px 5px; border-radius: 4px; flex: 0 0 auto; }
  .incident .sev.high { background: rgba(244, 63, 94, 0.25); border: 1px solid rgba(244,63,94,.5); color: #fda4af; }
  .incident .sev.med { background: rgba(245, 158, 11, 0.18); border: 1px solid rgba(245,158,11,.45); color: #fcd34d; }
  .incident .tt { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: #f1f5f9; }
  #facility-list { flex: 1 1 auto; overflow-y: auto; padding: 8px; display: flex; flex-direction: column; gap: 7px; }
  .card { padding: 11px 12px; border-radius: 12px; background: var(--card); border: 1px solid rgba(30,41,59,.9); cursor: pointer; }
  .card:hover { border-color: rgba(51,65,85,1); background: rgba(30, 41, 59, 0.55); }
  .card.q { border-color: rgba(244, 63, 94, 0.5); }
  .card .row1 { display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; }
  .card .nm { font-size: 12px; font-weight: 700; color: var(--fg); overflow: hidden; text-overflow: ellipsis; }
  .card .meta { font-size: 10.5px; color: var(--muted); margin-top: 3px; }
  .card .nums { text-align: right; flex: 0 0 auto; }
  .card .big { font-size: 14px; font-weight: 800; }
  .card .sub { font-size: 10px; color: #64748b; }
  .vac-g { color: var(--emerald); } .vac-a { color: var(--amber); } .vac-r { color: #fb7185; }
  .dot { display: inline-block; width: 9px; height: 9px; border-radius: 50%; vertical-align: baseline; }
  .bar { height: 5px; border-radius: 4px; background: var(--line); overflow: hidden; margin-top: 7px; }
  .bar i { display: block; height: 100%; border-radius: 4px; }
  .cctv { margin-top: 8px; position: relative; height: 92px; border-radius: 9px; overflow: hidden; background: #0b1220; border: 1px solid rgba(8,51,68,.8); }
  .cctv img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .cctv .live { position: absolute; top: 6px; left: 6px; font-size: 9px; font-weight: 800; padding: 2px 6px; border-radius: 5px;
    background: rgba(2,6,23,.85); color: #67e8f9; border: 1px solid rgba(34,211,238,.4); letter-spacing: .05em; }
  .warn { margin-top: 7px; font-size: 10.5px; font-weight: 700; color: #fda4af; background: rgba(76, 5, 25, 0.5);
    border: 1px solid rgba(244,63,94,.4); border-radius: 8px; padding: 5px 8px; }
  .navlink { display: inline-block; margin-top: 8px; padding: 5px 10px; font-size: 11px; font-weight: 700; border-radius: 8px;
    background: rgba(34,211,238,.15); border: 1px solid rgba(34,211,238,.4); color: #67e8f9; }
  .navlink:hover { background: var(--cyan); color: #020617; }
  @media (max-width: 760px) {
    .hud { margin-left: 0; top: 8px; }
    aside { top: auto; left: 0; right: 0; bottom: 0; width: auto; height: 46%; border-radius: 16px 16px 0 0; }
    #district-nav { display: none; }
    .brand .sub { display: none; }
  }
</style>
</head>
<body>
<div id="app">
  <header>
    <div class="brand">
      <span class="spark">P</span>
      <span>Park<em>Pulse</em></span>
      <span class="tag">HK</span>
      <span class="sub" id="brand-sub">泊快充 3D · 離線快照</span>
    </div>
    <nav id="district-nav"></nav>
    <div class="hdr-right">
      <div class="langs">
        <button id="lang-zh-HK" onclick="setLocale('zh-HK')">繁</button>
        <button id="lang-zh-CN" onclick="setLocale('zh-CN')">简</button>
        <button id="lang-en" onclick="setLocale('en')">EN</button>
      </div>
      <button class="cam-btn" id="btn-3d" onclick="toggleCamera()">3D / 2D</button>
    </div>
  </header>
  <div class="notice hidden" id="offline-notice"></div>
  <main>
    <div id="map"></div>
    <div id="map-offline" class="hidden">
      <div class="globe">🛰️</div>
      <h3 id="off-title"></h3>
      <p id="off-body"></p>
    </div>
    <div class="hud">
      <div class="filters" id="filter-bar"></div>
      <div class="tunnels" id="tunnel-bar"></div>
    </div>
    <aside>
      <div class="sheet-head">
        <div class="t" id="sheet-title"></div>
        <div class="s" id="sheet-sub"></div>
        <span class="c tnum" id="facility-count"></span>
      </div>
      <div id="incident-strip"></div>
      <div id="facility-list"></div>
    </aside>
  </main>
</div>
<script>
var STATE = ${serializedData};
var locale = 'zh-HK';
var activeFilter = 'all';
var is3D = true;
var map = null;
var ORIGIN = [114.1698, 22.2978];

var L = {
  'zh-HK': {
    brandSub: '泊快充 3D · 離線快照', sheetTitle: '即時泊車、EV 充電與智能咪錶', filters: { all: '全部', available: '只要有位', meters: '路邊咪錶', ev_dc: 'DC 超快充', no_queue: '避開排隊' },
    cam3d: '3D 立體', cam2d: '2D 平面', vacant: '空置', spaces: '位', queue: '⚠️ 門口排隊', wait: '約等', mins: '分',
    navig: '導航', pole: '咪錶柱', occ: '佔用', hours: '小時', exported: '导出数据时间', districts: '地區',
    offTitle: '3D 底圖需要聯網載入', offBody: '此單一檔案已完整內嵌全港停車場、EV 充電、智能咪錶、隧道與交通消息數據及介面樣式，可離線瀏覽左欄全部清單；地圖底圖與運輸署 CCTV 實時圖片需恢復網絡後自動顯示。',
    cctvOff: '（CCTV 即時圖片需聯網）', meter: '咪錶', type: '類'
  },
  'zh-CN': {
    brandSub: '泊快充 3D · 离线快照', sheetTitle: '实时泊车、EV 充电与智能咪表', filters: { all: '全部', available: '只要有位', meters: '路边咪表', ev_dc: 'DC 超快充', no_queue: '避开排队' },
    cam3d: '3D 立体', cam2d: '2D 平面', vacant: '空置', spaces: '位', queue: '⚠️ 门口排队', wait: '约等', mins: '分',
    navig: '导航', pole: '咪表柱', occ: '占用', hours: '小时', exported: '导出数据时间', districts: '地区',
    offTitle: '3D 底图需要联网载入', offBody: '此单一文件已完整内嵌全港停车场、EV 充电、智能咪表、隧道与交通消息数据及界面样式，可离线浏览左栏全部清单；地图底图与运输署 CCTV 实时图片需恢复网络后自动显示。',
    cctvOff: '（CCTV 实时图片需联网）', meter: '咪表', type: '类'
  },
  en: {
    brandSub: 'Offline Snapshot', sheetTitle: 'Live Parking, EV Charge & Smart Meters', filters: { all: 'All', available: 'Available Only', meters: 'Curbside Meters', ev_dc: 'DC Fast EV', no_queue: 'No Queue Risk' },
    cam3d: '3D On', cam2d: '2D On', vacant: 'Vacant', spaces: 'bays', queue: '⚠️ Entrance Queue', wait: 'Wait', mins: 'min',
    navig: 'Navigate', pole: 'Pole', occ: 'occupied', hours: 'hrs', exported: 'Data exported', districts: 'Districts',
    offTitle: '3D basemap requires a network connection', offBody: 'This single file fully inlines the HK carpark, EV, smart-meter, tunnel and incident dataset plus the entire interface stylesheet — browse every list offline. The OpenFreeMap basemap and live TD CCTV snapshots reload automatically once connectivity returns.',
    cctvOff: '(Live CCTV image requires network)', meter: 'Meter', type: 'class'
  }
};

function esc(raw) {
  return String(raw == null ? '' : raw)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function pick3(zh, sc, en) { return esc(locale === 'zh-CN' ? sc : locale === 'en' ? en : zh); }
function T() { return L[locale]; }
function distKm(a, b) {
  var R = 6371, r = Math.PI / 180;
  var dLat = (b[1] - a[1]) * r, dLng = (b[0] - a[0]) * r;
  var s = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(a[1] * r) * Math.cos(b[1] * r) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return R * 2 * Math.atan2(Math.sqrt(s), Math.sqrt(1 - s));
}
function vacClass(n) { return n > 20 ? 'vac-g' : n >= 5 ? 'vac-a' : 'vac-r'; }
function vacColor(n) { return n > 20 ? '#10b981' : n >= 5 ? '#f59e0b' : '#ef4444'; }

function getFilteredCarparks() {
  var out = STATE.carparks.filter(function (cp) { return cp.availableSpaces >= 0; });
  if (activeFilter === 'available') out = out.filter(function (cp) { return cp.availableSpaces >= 5; });
  if (activeFilter === 'ev_dc') out = out.filter(function (cp) { return cp.evInfo.dcAvailable > 0; });
  if (activeFilter === 'no_queue') out = out.filter(function (cp) { return !cp.queueRisk; });
  return out.slice().sort(function (a, b) { return distKm(ORIGIN, a.coordinates) - distKm(ORIGIN, b.coordinates); });
}

function getCorridors() {
  var byKey = {};
  for (var i = 0; i < STATE.meters.length; i++) {
    var m = STATE.meters[i];
    var key = m.districtKey + '|' + m.streetEn + '|' + (m.sectionOfStreetEn || '') + '|' + (m.vehicleTypeCode || 'A');
    var c = byKey[key];
    if (!c) {
      c = byKey[key] = {
        streetZh: m.streetZh, streetSc: m.streetSc, streetEn: m.streetEn,
        districtZh: m.districtZh, districtSc: m.districtSc, districtEn: m.districtEn,
        vehicleTypeCode: m.vehicleTypeCode || 'A', pole: m.meterPoleId,
        rate: m.ratePer15MinHk, max: m.maxDurationMins, coords: m.coordinates,
        total: 0, occupied: 0
      };
    }
    c.total += 1;
    if (m.occupied) c.occupied += 1;
  }
  var list = Object.keys(byKey).map(function (k) { return byKey[k]; });
  list.sort(function (a, b) { return distKm(ORIGIN, a.coords) - distKm(ORIGIN, b.coords); });
  return list.slice(0, 240);
}

function createOctagon(center, radiusMeters) {
  var lng0 = center[0], lat0 = center[1], pts = [];
  var latDeg = 1 / 111320, lngDeg = 1 / (111320 * Math.cos(lat0 * Math.PI / 180));
  for (var i = 0; i <= 8; i++) {
    var a = (i * 2 * Math.PI) / 8;
    pts.push([lng0 + Math.cos(a) * radiusMeters * lngDeg, lat0 + Math.sin(a) * radiusMeters * latDeg]);
  }
  return pts;
}
function pillarGeoJSON() {
  return {
    type: 'FeatureCollection',
    features: getFilteredCarparks().map(function (cp) {
      return {
        type: 'Feature',
        properties: { id: cp.id, color: vacColor(cp.availableSpaces), height: Math.max(32, Math.min(260, cp.availableSpaces * 2.6 + 24)) },
        geometry: { type: 'Polygon', coordinates: [createOctagon(cp.coordinates, 24)] }
      };
    })
  };
}
function meterGeoJSON() {
  return {
    type: 'FeatureCollection',
    features: STATE.meters.map(function (m) {
      return { type: 'Feature', properties: { occ: m.occupied ? 1 : 0 }, geometry: { type: 'Point', coordinates: m.coordinates } };
    })
  };
}

function renderLangButtons() {
  var ids = ['zh-HK', 'zh-CN', 'en'];
  for (var i = 0; i < ids.length; i++) {
    var b = document.getElementById('lang-' + ids[i]);
    b.className = locale === ids[i] ? 'on' : '';
  }
}

function renderFilters() {
  var keys = ['all', 'available', 'meters', 'ev_dc', 'no_queue'];
  var html = '';
  for (var i = 0; i < keys.length; i++) {
    var k = keys[i];
    html += '<button class="filter-btn' + (activeFilter === k ? ' on' : '') + '" data-filter="' + k + '">' + esc(T().filters[k]) + '</button>';
  }
  var bar = document.getElementById('filter-bar');
  bar.innerHTML = html;
  var btns = bar.querySelectorAll('.filter-btn');
  for (var j = 0; j < btns.length; j++) {
    btns[j].addEventListener('click', function () {
      activeFilter = this.getAttribute('data-filter');
      renderAll();
    });
  }
}

function renderDistrictNav() {
  var nav = document.getElementById('district-nav');
  var html = '';
  for (var i = 0; i < STATE.districts.length; i++) {
    var d = STATE.districts[i];
    html += '<button data-i="' + i + '">' + pick3(d.labelZh, d.labelSc, d.labelEn) + '</button>';
  }
  nav.innerHTML = html;
  var btns = nav.querySelectorAll('button');
  for (var j = 0; j < btns.length; j++) {
    btns[j].addEventListener('click', function () {
      var d = STATE.districts[parseInt(this.getAttribute('data-i'), 10)];
      flyTo(d.center, d.key === 'all' ? 11.2 : d.zoom);
      var all = nav.querySelectorAll('button');
      for (var x = 0; x < all.length; x++) all[x].className = '';
      this.className = 'on';
    });
  }
}

function renderTunnels() {
  var el = document.getElementById('tunnel-bar');
  if (!el || !STATE.tunnels || STATE.tunnels.length === 0) return;
  var html = '';
  for (var i = 0; i < STATE.tunnels.length; i++) {
    var t = STATE.tunnels[i];
    var cHk = t.toHkStatus === 'bad' ? 'bad' : t.toHkStatus === 'average' ? 'avg' : 'good';
    var cKln = t.toKlnStatus === 'bad' ? 'bad' : t.toKlnStatus === 'average' ? 'avg' : 'good';
    html += '<button class="tunnel-chip" data-i="' + i + '">' +
      '<b>' + pick3(t.shortZh, t.shortSc, t.shortEn) + '</b>' +
      '<span class="tnum ' + cHk + '">' + esc(locale === 'en' ? 'HK ' : pick3('往港島 ', '往港岛 ', 'HK ')) + t.toHkMins + esc(T().mins) + '</span><span style="color:#334155">·</span>' +
      '<span class="tnum ' + cKln + '">' + esc(locale === 'en' ? 'KLN ' : pick3('往九龍 ', '往九龙 ', 'KLN ')) + t.toKlnMins + esc(T().mins) + '</span></button>';
  }
  el.innerHTML = html;
  var btns = el.querySelectorAll('.tunnel-chip');
  for (var j = 0; j < btns.length; j++) {
    btns[j].addEventListener('click', function () {
      var t = STATE.tunnels[parseInt(this.getAttribute('data-i'), 10)];
      flyTo(t.coordinates, 15.6);
    });
  }
}

function renderIncidents() {
  var strip = document.getElementById('incident-strip');
  if (!STATE.incidents || STATE.incidents.length === 0) { strip.className = 'hidden'; return; }
  strip.className = '';
  var html = '';
  for (var i = 0; i < STATE.incidents.length; i++) {
    var inc = STATE.incidents[i];
    var sev = inc.severity === 'high' ? 'high' : 'med';
    html += '<button class="incident" data-i="' + i + '"><span class="sev ' + sev + '">' +
      (inc.severity === 'high' ? pick3('嚴重', '严重', 'HIGH') : pick3('提示', '提示', 'NOTICE')) +
      '</span><span class="tt">' + pick3(inc.titleZh, inc.titleSc, inc.titleEn) + '</span></button>';
  }
  strip.innerHTML = html;
  var btns = strip.querySelectorAll('.incident');
  for (var j = 0; j < btns.length; j++) {
    btns[j].addEventListener('click', function () {
      var inc = STATE.incidents[parseInt(this.getAttribute('data-i'), 10)];
      flyTo(inc.coordinates, 15.8);
    });
  }
}

function renderList() {
  var listEl = document.getElementById('facility-list');
  var countEl = document.getElementById('facility-count');
  var html = '';

  if (activeFilter === 'meters') {
    var corridors = getCorridors();
    countEl.textContent = String(corridors.length);
    for (var ci = 0; ci < corridors.length; ci++) {
      var c = corridors[ci];
      var occPct = Math.round((c.occupied / c.total) * 100);
      var vac = c.total - c.occupied;
      var dotColor = occPct >= 80 ? '#ef4444' : occPct >= 50 ? '#f59e0b' : '#00f59b';
      html += '<div class="card" onclick="flyTo([' + c.coords[0] + ',' + c.coords[1] + '],16.2)">' +
        '<div class="row1"><div class="nm"><span class="dot" style="background:' + dotColor + '"></span> ' +
        pick3(c.streetZh, c.streetSc, c.streetEn) + ' <span class="tnum" style="color:#67e8f9;font-size:10px">' + esc(c.vehicleTypeCode) + esc(T().type) + '</span></div>' +
        '<div class="nums tnum"><div class="big" style="color:' + dotColor + '">' + vac + ' / ' + c.total + '</div>' +
        '<div class="sub">' + occPct + '% ' + esc(T().occ) + '</div></div></div>' +
        '<div class="meta">' + pick3(c.districtZh, c.districtSc, c.districtEn) + ' · ' + esc(T().pole) + ' #' + esc(c.pole) +
        ' · HK$' + esc(c.rate) + '/15m · ' + esc(c.max) + esc(T().mins) + '</div></div>';
    }
  } else {
    var filtered = getFilteredCarparks();
    countEl.textContent = String(filtered.length);
    for (var i = 0; i < filtered.length; i++) {
      var cp = filtered[i];
      var navUrl = 'https://www.google.com/maps/dir/?api=1&destination=' + cp.coordinates[1] + ',' + cp.coordinates[0];
      var camHtml = '';
      if (cp.cctvCameraId) {
        camHtml = '<div class="cctv"><img src="https://tdcctv.data.one.gov.hk/' + encodeURIComponent(cp.cctvCameraId) + '.JPG" ' +
          'alt="TD CCTV ' + esc(cp.cctvCameraId) + '" loading="lazy" onerror="this.style.display=\\'none\\'" />' +
          '<span class="live">LIVE · ' + esc(cp.cctvCameraId) + '</span></div>';
      }
      var qHtml = cp.queueRisk
        ? '<div class="warn">' + esc(T().queue) + ' · ' + esc(T().wait) + ' ' + cp.estimatedWaitMins + ' ' + esc(T().mins) + '</div>'
        : '';
      var evHtml = cp.evInfo.hasEv
        ? '<div class="meta tnum">⚡ DC ' + cp.evInfo.dcAvailable + '/' + cp.evInfo.dcFastCount + ' (' + cp.evInfo.dcMaxKw + 'kW) · 🔌 AC ' +
          cp.evInfo.acAvailable + '/' + cp.evInfo.acCount + (cp.evInfo.operator ? ' · ' + esc(cp.evInfo.operator) : '') + '</div>'
        : '';
      html += '<div class="card' + (cp.queueRisk ? ' q' : '') + '" onclick="flyTo([' + cp.coordinates[0] + ',' + cp.coordinates[1] + '],16.2)">' +
        '<div class="row1"><div><div class="nm">' + pick3(cp.nameZh, cp.nameSc, cp.nameEn) + '</div>' +
        '<div class="meta">' + pick3(cp.districtZh, cp.districtSc, cp.districtEn) + ' · ' + distKm(ORIGIN, cp.coordinates).toFixed(1) + ' km · HK$' +
        esc(cp.hourlyFeeHk) + '/' + esc(T().hours) + '</div>' +
        '<div class="bar"><i style="width:' + Math.min(100, Math.max(6, Math.round((cp.availableSpaces / cp.totalSpaces) * 100))) + '%;background:' + vacColor(cp.availableSpaces) + '"></i></div></div>' +
        '<div class="nums tnum"><div class="big ' + vacClass(cp.availableSpaces) + '">' + cp.availableSpaces + '</div>' +
        '<div class="sub">/ ' + esc(cp.totalSpaces) + '</div></div></div>' + evHtml + qHtml + camHtml +
        '<div style="text-align:right"><a class="navlink" href="' + navUrl + '" target="_blank" rel="noopener noreferrer" onclick="event.stopPropagation()">🧭 ' + esc(T().navig) + '</a></div></div>';
    }
  }
  listEl.innerHTML = html;
}

function renderChrome() {
  document.getElementById('brand-sub').textContent = T().brandSub;
  document.getElementById('sheet-title').textContent = T().sheetTitle;
  document.getElementById('sheet-sub').textContent = T().exported + ': ' + (STATE.exportedAt || '').slice(0, 16).replace('T', ' ');
  document.getElementById('btn-3d').textContent = is3D ? T().cam3d : T().cam2d;
  document.getElementById('off-title').textContent = T().offTitle;
  document.getElementById('off-body').textContent = T().offBody + ' ' + T().cctvOff;
  renderLangButtons();
  renderFilters();
}

function refreshMapData() {
  if (!map || !map.getLayer) return;
  try {
    var s1 = map.getSource('carparks-3d');
    if (s1) s1.setData(pillarGeoJSON());
    var s2 = map.getSource('smart-meters');
    if (s2) s2.setData(meterGeoJSON());
  } catch (e) {}
}

function flyTo(coords, zoom) {
  if (map && map.flyTo) {
    map.flyTo({ center: coords, zoom: zoom || 15.6, pitch: is3D ? 58 : 0, duration: 1100 });
  }
}

function renderAll() {
  renderChrome();
  renderDistrictNav();
  renderTunnels();
  renderIncidents();
  renderList();
  refreshMapData();
}

window.setLocale = function (l) {
  locale = l === 'zh-CN' || l === 'en' ? l : 'zh-HK';
  document.documentElement.lang = locale;
  renderAll();
};
window.toggleCamera = function () {
  is3D = !is3D;
  renderChrome();
  if (map && map.easeTo) map.easeTo({ pitch: is3D ? 58 : 0, bearing: is3D ? -18 : 0, duration: 750 });
};
window.flyTo = flyTo;

if (typeof maplibregl !== 'undefined') {
  map = new maplibregl.Map({
    container: 'map',
    style: 'https://tiles.openfreemap.org/styles/liberty',
    center: ORIGIN, zoom: 14.2, pitch: 56, bearing: -16, antialias: true
  });
  map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'bottom-right');
  map.on('load', function () {
    map.addSource('carparks-3d', { type: 'geojson', data: pillarGeoJSON() });
    map.addLayer({
      id: 'carpark-pillars', type: 'fill-extrusion', source: 'carparks-3d',
      paint: { 'fill-extrusion-color': ['get', 'color'], 'fill-extrusion-height': ['get', 'height'], 'fill-extrusion-base': 0, 'fill-extrusion-opacity': 0.88 }
    });
    map.on('click', 'carpark-pillars', function (e) {
      var id = e.features[0].properties.id;
      var cp = STATE.carparks.filter(function (c) { return c.id === id; })[0];
      if (cp) map.flyTo({ center: cp.coordinates, zoom: 16.4, pitch: is3D ? 60 : 0, duration: 1100 });
    });
    map.addSource('smart-meters', { type: 'geojson', data: meterGeoJSON() });
    map.addLayer({
      id: 'meter-dots', type: 'circle', source: 'smart-meters',
      paint: {
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 12, 1.4, 16, 4.2],
        'circle-color': ['case', ['==', ['get', 'occ'], 1], '#ef4444', '#00f59b'],
        'circle-opacity': 0.85,
        'circle-stroke-color': '#0f172a', 'circle-stroke-width': 0.6
      }
    });
  });
  map.on('error', function () {});
} else {
  document.getElementById('map').classList.add('hidden');
  document.getElementById('map-offline').classList.remove('hidden');
}

renderAll();
</script>
</body>
</html>`;
}
