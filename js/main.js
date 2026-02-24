const FEMA_FLOOD_ZONES_URL =
  "https://gis.hartford.gov/arcgis/rest/services/PlanningWebMap/MapServer/5/query?where=1%3D1&outFields=*&returnGeometry=true&f=geojson&outSR=4326";
const MAPBOX_TOKEN =
  "YOUR_MAPBOX_TOKEN";

const mapStatus = document.getElementById("map-status");
const detailContainer = document.getElementById("event-detail");

const formatters = {
  integer: new Intl.NumberFormat("en-US")
};

mapboxgl.accessToken = MAPBOX_TOKEN;

const map = new mapboxgl.Map({
  container: "map",
  style: "mapbox://styles/mapbox/light-v11",
  center: [-72.69, 41.77],
  zoom: 10.8
});

map.addControl(new mapboxgl.NavigationControl(), "top-right");
map.addControl(new mapboxgl.AttributionControl({ compact: true }), "bottom-right");

loadFloodZones()
  .then((geojson) => {
    const prepared = prepareFloodZones(geojson);
    if (!prepared.features.length) {
      throw new Error("No valid flood-zone polygons were returned from the Hartford GIS service.");
    }

    updateDashboardStats(prepared.features);
    setDefaultDetail(prepared.features);

    const initializeMapLayers = () => {
      addFloodZoneLayers(prepared);
      fitToFloodZones(prepared.features);
      mapStatus.textContent = `Loaded ${formatters.integer.format(prepared.features.length)} Hartford FEMA flood-zone polygons.`;
    };

    if (map.isStyleLoaded()) {
      initializeMapLayers();
    } else {
      map.once("load", initializeMapLayers);
    }
  })
  .catch((err) => {
    console.error(err);
    mapStatus.textContent = `Unable to load Hartford FEMA flood zones. ${err.message}`;
    detailContainer.innerHTML = `<p class="muted">${escapeHtml(err.message)}</p>`;
  });

async function loadFloodZones() {
  const response = await fetch(FEMA_FLOOD_ZONES_URL);
  if (!response.ok) {
    throw new Error(`Request failed (${response.status}) for Hartford GIS FEMA flood zones service.`);
  }
  return response.json();
}

function prepareFloodZones(geojson) {
  const features = (geojson.features || [])
    .filter((feature) => feature && feature.geometry && feature.properties)
    .map((feature) => {
      const props = feature.properties;
      const zoneCode = getFirstProperty(props, [
        "ZONE",
        "FLD_ZONE",
        "FLD_ZONE_",
        "FLDZONE"
      ]);
      const legendLabel = getFirstProperty(props, [
        "IMS_LEGEND",
        "LEGEND",
        "SYMBOL",
        "ZONE_DESC"
      ]) || zoneCode || "Unknown";
      const floodwayValue = getFirstProperty(props, ["FLOODWAY", "FW", "FLOODWAY_YN"]);
      const cobraValue = getFirstProperty(props, ["COBRA", "COBRA_YN"]);

      const zoneLabel = String(zoneCode || "").trim();
      const legendText = String(legendLabel || "").trim();
      const floodwayFlag = toYesNo(floodwayValue);
      const cobraFlag = toYesNo(cobraValue);
      const styleClass = classifyFloodZone(legendText, zoneLabel, floodwayFlag, cobraFlag);
      const riskGroup = getRiskGroup(styleClass);

      return {
        ...feature,
        properties: {
          ...props,
          zoneLabel,
          legendText,
          floodwayFlag,
          cobraFlag,
          styleClass,
          riskGroup
        }
      };
    });

  return attachRowIds({
    type: "FeatureCollection",
    features
  });
}

function addFloodZoneLayers(geojson) {
  map.addSource("fema-flood-zones", {
    type: "geojson",
    data: geojson
  });

  map.addLayer({
    id: "fema-flood-zone-fill",
    type: "fill",
    source: "fema-flood-zones",
    paint: {
      "fill-color": [
        "match",
        ["get", "styleClass"],
        "floodway", "#ef4444",
        "100yr", "#0f766e",
        "500yr", "#f59e0b",
        "coastal_other", "#8b5cf6",
        "#94a3b8"
      ],
      "fill-opacity": 0.52
    }
  });

  map.addLayer({
    id: "fema-flood-zone-outline",
    type: "line",
    source: "fema-flood-zones",
    paint: {
      "line-color": "#334155",
      "line-width": 0.8,
      "line-opacity": 0.65
    }
  });

  map.addLayer({
    id: "fema-flood-zone-highlight",
    type: "line",
    source: "fema-flood-zones",
    paint: {
      "line-color": "#111827",
      "line-width": 2
    },
    filter: ["==", ["get", "_rowId"], ""]
  });

  const popup = new mapboxgl.Popup({
    closeButton: false,
    closeOnClick: false
  });

  map.on("mouseenter", "fema-flood-zone-fill", () => {
    map.getCanvas().style.cursor = "pointer";
  });

  map.on("mouseleave", "fema-flood-zone-fill", () => {
    map.getCanvas().style.cursor = "";
    popup.remove();
  });

  map.on("mousemove", "fema-flood-zone-fill", (e) => {
    const feature = e.features && e.features[0];
    if (!feature) return;
    popup
      .setLngLat(e.lngLat)
      .setHTML(getPopupHtml(feature.properties))
      .addTo(map);
  });

  map.on("click", "fema-flood-zone-fill", (e) => {
    const feature = e.features && e.features[0];
    if (!feature) return;
    highlightFeature(feature.properties._rowId);
    renderDetail(feature.properties);
  });
}

function highlightFeature(rowId) {
  if (!map.getLayer("fema-flood-zone-highlight")) return;
  map.setFilter("fema-flood-zone-highlight", ["==", ["get", "_rowId"], rowId || ""]);
}

function fitToFloodZones(features) {
  const bounds = new mapboxgl.LngLatBounds();
  let found = false;

  features.forEach((feature) => {
    const coords = [];
    collectCoordinates(feature.geometry && feature.geometry.coordinates, coords);
    coords.forEach(([lon, lat]) => {
      if (!Number.isFinite(lon) || !Number.isFinite(lat)) return;
      bounds.extend([lon, lat]);
      found = true;
    });
  });

  if (found) {
    map.fitBounds(bounds, { padding: 32, duration: 700, maxZoom: 13 });
  }
}

function updateDashboardStats(features) {
  const totalPolygons = features.length;
  const classSet = new Set();
  let floodwayCount = 0;
  let cobraCount = 0;

  features.forEach((feature) => {
    const label = feature.properties.legendText || feature.properties.zoneLabel || "Unknown";
    classSet.add(label);
    if (feature.properties.floodwayFlag === "Yes") floodwayCount += 1;
    if (feature.properties.cobraFlag === "Yes") cobraCount += 1;
  });

  document.getElementById("total-events").textContent = formatters.integer.format(totalPolygons);
  document.getElementById("largest-mag").textContent = formatters.integer.format(classSet.size);
  document.getElementById("avg-depth").textContent = formatters.integer.format(floodwayCount);
  document.getElementById("last-event").textContent = formatters.integer.format(cobraCount);
}

function setDefaultDetail(features) {
  const preferred =
    features.find((feature) => feature.properties.styleClass === "floodway") ||
    features.find((feature) => feature.properties.styleClass === "100yr") ||
    features[0];

  if (!preferred) return;
  highlightFeature(preferred.properties._rowId);
  renderDetail(preferred.properties, true);
}

function renderDetail(props, isDefault = false) {
  const note = isDefault
    ? "Sample zone selected automatically."
    : "Selected from the map.";

  const objectId = getFirstDefined([
    props.OBJECTID,
    props.ObjectID,
    props.OBJECTID_1,
    props.FID
  ]);

  detailContainer.innerHTML = `
    <p class="muted" style="margin-bottom:0.75rem">${note}</p>
    <dl class="detail-grid">
      <dt>Legend Class</dt><dd>${escapeHtml(props.legendText || "Unknown")}</dd>
      <dt>FEMA Zone</dt><dd>${escapeHtml(props.zoneLabel || "Unknown")}</dd>
      <dt>Risk Group</dt><dd>${escapeHtml(props.riskGroup || "Unknown")}</dd>
      <dt>Floodway</dt><dd>${escapeHtml(props.floodwayFlag || "Unknown")}</dd>
      <dt>COBRA</dt><dd>${escapeHtml(props.cobraFlag || "Unknown")}</dd>
      <dt>Object ID</dt><dd>${objectId != null ? escapeHtml(String(objectId)) : "N/A"}</dd>
      <dt>Source</dt><dd><a href="https://catalog.data.gov/dataset/fema-flood-zones-e5639" target="_blank" rel="noopener noreferrer">Data.gov dataset page</a></dd>
    </dl>
  `;
}

function getPopupHtml(props) {
  return `
    <p class="popup-title">${escapeHtml(props.legendText || "Flood Zone")}</p>
    <p class="popup-meta">Zone: ${escapeHtml(props.zoneLabel || "Unknown")} | Floodway: ${escapeHtml(props.floodwayFlag || "Unknown")} | COBRA: ${escapeHtml(props.cobraFlag || "Unknown")}</p>
  `;
}

function classifyFloodZone(legendText, zoneLabel, floodwayFlag, cobraFlag) {
  const legend = `${legendText} ${zoneLabel}`.toLowerCase();

  if (floodwayFlag === "Yes" || legend.includes("floodway")) return "floodway";
  if (cobraFlag === "Yes" || legend.includes("cobra") || legend.includes("coastal")) {
    return "coastal_other";
  }
  if (
    legend.includes("500") ||
    legend.includes("0.2 pct") ||
    legend.includes("0.2%") ||
    legend.includes("shaded x")
  ) {
    return "500yr";
  }
  if (
    legend.includes("100") ||
    legend.includes("1 pct") ||
    legend.includes("1%") ||
    ["A", "AE", "AH", "AO", "VE", "V", "A99"].includes(zoneLabel)
  ) {
    return "100yr";
  }
  return "coastal_other";
}

function getRiskGroup(styleClass) {
  if (styleClass === "floodway" || styleClass === "100yr") {
    return "High Risk (100-year/Floodway)";
  }
  if (styleClass === "500yr") {
    return "Moderate Risk (500-year)";
  }
  return "Other / Coastal";
}

function getFirstProperty(obj, candidateKeys) {
  for (const key of candidateKeys) {
    if (Object.prototype.hasOwnProperty.call(obj, key) && obj[key] != null) {
      return obj[key];
    }
    const foundKey = Object.keys(obj).find(
      (existingKey) => existingKey.toLowerCase() === key.toLowerCase()
    );
    if (foundKey && obj[foundKey] != null) {
      return obj[foundKey];
    }
  }
  return null;
}

function toYesNo(value) {
  const text = String(value == null ? "" : value).trim().toLowerCase();
  if (!text) return "No";
  if (["y", "yes", "1", "true", "t"].includes(text)) return "Yes";
  if (["n", "no", "0", "false", "f"].includes(text)) return "No";
  return text;
}

function collectCoordinates(node, out) {
  if (!Array.isArray(node)) return;
  if (
    node.length >= 2 &&
    typeof node[0] === "number" &&
    typeof node[1] === "number"
  ) {
    out.push([node[0], node[1]]);
    return;
  }
  node.forEach((child) => collectCoordinates(child, out));
}

function getFirstDefined(values) {
  return values.find((value) => value !== undefined && value !== null);
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Attach a stable per-feature row id for highlighting after load.
function attachRowIds(geojson) {
  return {
    ...geojson,
    features: (geojson.features || []).map((feature, index) => ({
      ...feature,
      properties: {
        ...(feature.properties || {}),
        _rowId: String(index)
      }
    }))
  };
}
