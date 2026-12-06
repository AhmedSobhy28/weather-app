# Weather Station

A small weather dashboard in plain HTML, CSS and JavaScript. Search a city or use your location and see the current conditions, the next 24 hours and a 7-day outlook, with an animated sky that follows the real weather.

**Live:** https://ahmedsobhy28.github.io/weather-app/

| Desktop | Phone |
| --- | --- |
| ![Desktop view](docs/desktop.svg) | ![Phone view](docs/phone.svg) |

## What it does

- City search and "use my location" (the browser asks for permission). The card names the place your coordinates fall in, and that name drives the forecast.
- Current temperature, feels-like, humidity, wind, pressure, UV index, chance of rain today, sunrise and sunset.
- Hour by hour strip for the next 24 hours (icon, temperature and chance of rain per hour), scrollable sideways on phones.
- 24-hour chart of temperature and humidity (Chart.js), starting from the current hour of the searched place.
- 7-day outlook with highs and lows.
- Switch between °C and °F.
- Animated sky that changes with the weather code and day or night.
- Your last place and your 5 most recent places are remembered in this browser only (localStorage). Nothing is sent to a server of mine.

## Data and privacy

Forecast and city search come from the free [Open-Meteo](https://open-meteo.com/) APIs. The coordinates your browser reports are turned into a place name by OpenStreetMap's [Nominatim](https://nominatim.org/), with [BigDataCloud](https://www.bigdatacloud.net/)'s reverse geocoder as a second try. No API key is needed and the project has no backend. The page loads Chart.js, Font Awesome and Google Fonts from their CDNs.

## Run it locally

No build step. Any static file server works:

```bash
python3 -m http.server 8000
# open http://localhost:8000
```

## Files

- `index.html` page structure
- `style.css` layout, glass panels and responsive rules
- `script.js` data fetching, rendering, chart, sky animation, unit switch and recent places

## Known limits

- Needs an internet connection to load data and the CDN libraries.
- Weather values come straight from Open-Meteo and are not checked against other sources.
- Tested by hand in Chromium on desktop and at phone width, no automated tests yet.

## Author

Ahmed Sobhy, [portfolio](https://ahmedsobhy28.github.io/portfolio-redesign/).
