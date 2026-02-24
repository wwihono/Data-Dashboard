# Hartford FEMA Flood Zones Smart Dashboard

Smart dashboard for visualizing FEMA flood zones in Hartford, Connecticut using a choropleth map and linked information components.

## AI Disclosure

AI was used during the development of this smart dashboard to help design and adjust the dimensions of the analytic components. 
AI was also used to debug stylistic and technical issues, including Git commands. If needed, I am able 
to explain all relevant code and stylistic decisions made in this project

## Dashboard Theme

This project visualizes **FEMA flood-zone polygons for Hartford, Connecticut** using the Hartford GIS / Data.gov FEMA Flood Zones dataset. The dashboard maps flood-zone classes and summarizes polygon counts by zone class and broad risk grouping.

## Why a Choropleth Map?

I used a **choropleth map** because the FEMA flood-zones dataset is a polygon layer where each area already represents a flood-zone classification. Filling each polygon by flood-zone class (for example floodway, 100-year floodplain, and 500-year floodplain) is the most direct way to show spatial differences in flood risk. A proportional symbol map would hide the actual flood-zone boundaries.

## Data Sources (Geospatial Datasets)

1. **FEMA Flood Zones (Hartford, CT) - Data.gov**
   - Dataset page: `https://catalog.data.gov/dataset/fema-flood-zones-e5639`
   - Hartford GIS ArcGIS REST layer (used by this dashboard):
   - `https://gis.hartford.gov/arcgis/rest/services/PlanningWebMap/MapServer/5/query?where=1%3D1&outFields=*&returnGeometry=true&f=geojson&outSR=4326`

2. **Mapbox Basemap**
   - Style: `mapbox://styles/mapbox/light-v11`
   - API: `https://api.mapbox.com/mapbox-gl-js/`

## Thematic Map Design

- **Map type:** Choropleth map
- **Fill color:** FEMA flood-zone class (floodway / 100-year / 500-year / coastal-other)
- **Reasoning:** The dataset is polygon-based and classifies areas directly, so choropleth mapping preserves the flood-zone boundaries.

## Visualization Components Included

- Choropleth map (FEMA flood-zone polygons colored by zone class)
- Dynamic KPI summary cards (polygon count, number of classes, floodway polygon count, COBRA polygon count)
- Interactive detail panel (click a polygon on the map)

## How to Run

1. Open `index.html` in a web browser (internet connection required), or serve the folder with a local static server.
2. The dashboard loads Hartford FEMA flood-zone polygons from the Hartford GIS ArcGIS REST service and uses Mapbox GL JS for the basemap.
3. Update private mapbox keys, to display the web map

## Project Structure

- `index.html` - dashboard layout
- `css/style.css` - dashboard styling and responsive layout
- `js/main.js` - Hartford FEMA flood-zone data loading, choropleth styling, charts, and interactions
- `img/` - optional image assets

## GitHub Pages URL

Repository URL:
`https://github.com/wwihono/Data-Dashboard`

Web map URL:
`https://wwihono.github.io/Data-Dashboard/index.html`

## Notes

- This dashboard loads live data from the internet, so an internet connection is required.
- The FEMA flood-zones layer is polygon-based and is rendered directly as a choropleth map.
- If the Hartford GIS service is unavailable, you can export the layer to a local GeoJSON file and load that file from a `data/` folder.
- The Mapbox public token is currently stored in `js/main.js` for this class project setup.
