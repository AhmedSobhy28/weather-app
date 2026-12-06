// Weather — live conditions from Open-Meteo, rendered inside a
// glass dashboard that floats over an animated sky. The canvas
// layer reacts to the actual weather code + day/night flag: sun
// rays, drifting clouds, falling rain or snow, and storm flashes.

const cityInput = document.getElementById('city-input');
const searchBtn = document.getElementById('search-btn');
const locationBtn = document.getElementById('location-btn');
const unitToggle = document.getElementById('unit-toggle');
const loader = document.getElementById('loader');
const dashboard = document.getElementById('dashboard-content');
const alertContainer = document.getElementById('alert-container');
const alertText = document.getElementById('alert-text');

let hourlyChart = null;
let lastData = null;
let lastPlaceName = '';
let unit = localStorage.getItem('weather-unit') || 'c';

const weatherCodes = {
    0:  { desc: 'Clear sky',            icon: 'fa-sun',                 sky: 'clear' },
    1:  { desc: 'Mostly clear',         icon: 'fa-sun',                 sky: 'clear' },
    2:  { desc: 'Partly cloudy',        icon: 'fa-cloud-sun',           sky: 'cloudy' },
    3:  { desc: 'Overcast',             icon: 'fa-cloud',               sky: 'cloudy' },
    45: { desc: 'Fog',                  icon: 'fa-smog',                sky: 'fog' },
    48: { desc: 'Freezing fog',         icon: 'fa-smog',                sky: 'fog' },
    51: { desc: 'Light drizzle',        icon: 'fa-cloud-rain',          sky: 'rain' },
    53: { desc: 'Drizzle',              icon: 'fa-cloud-rain',          sky: 'rain' },
    55: { desc: 'Dense drizzle',        icon: 'fa-cloud-rain',          sky: 'rain' },
    61: { desc: 'Light rain',           icon: 'fa-cloud-showers-heavy', sky: 'rain' },
    63: { desc: 'Rain',                 icon: 'fa-cloud-showers-heavy', sky: 'rain' },
    65: { desc: 'Heavy rain',           icon: 'fa-cloud-showers-heavy', sky: 'rain' },
    71: { desc: 'Light snow',           icon: 'fa-snowflake',           sky: 'snow' },
    73: { desc: 'Snow',                 icon: 'fa-snowflake',           sky: 'snow' },
    75: { desc: 'Heavy snow',           icon: 'fa-snowflake',           sky: 'snow' },
    56: { desc: 'Freezing drizzle',     icon: 'fa-cloud-rain',          sky: 'rain' },
    57: { desc: 'Freezing drizzle',     icon: 'fa-cloud-rain',          sky: 'rain' },
    66: { desc: 'Freezing rain',        icon: 'fa-cloud-showers-heavy', sky: 'rain' },
    67: { desc: 'Freezing rain',        icon: 'fa-cloud-showers-heavy', sky: 'rain' },
    77: { desc: 'Snow grains',          icon: 'fa-snowflake',           sky: 'snow' },
    80: { desc: 'Light rain showers',   icon: 'fa-cloud-sun-rain',      sky: 'rain' },
    81: { desc: 'Rain showers',         icon: 'fa-cloud-sun-rain',      sky: 'rain' },
    82: { desc: 'Heavy rain showers',   icon: 'fa-cloud-showers-heavy', sky: 'rain' },
    85: { desc: 'Snow showers',         icon: 'fa-snowflake',           sky: 'snow' },
    86: { desc: 'Heavy snow showers',   icon: 'fa-snowflake',           sky: 'snow' },
    95: { desc: 'Thunderstorm',         icon: 'fa-bolt',                sky: 'storm' },
    96: { desc: 'Thunderstorm, hail',   icon: 'fa-bolt',                sky: 'storm' },
    99: { desc: 'Severe thunderstorm, hail', icon: 'fa-bolt',           sky: 'storm' },
};
// night icons for clear and partly cloudy skies
const nightIcons = { 'fa-sun': 'fa-moon', 'fa-cloud-sun': 'fa-cloud-moon', 'fa-cloud-sun-rain': 'fa-cloud-moon-rain' };
const iconFor = (info, isDay) => (isDay === 0 ? (nightIcons[info.icon] || info.icon) : info.icon);
const getWeatherInfo = (code) => weatherCodes[code] || { desc: 'Unknown', icon: 'fa-question', sky: 'cloudy' };

const cToDisplay = (c) => (unit === 'f' ? Math.round(c * 9 / 5 + 32) : Math.round(c));
const kmhToDisplay = (kmh) => (unit === 'f' ? `${Math.round(kmh / 1.609)} mph` : `${Math.round(kmh)} km/h`);

function uvLabel(uv) {
    if (uv == null || Number.isNaN(uv)) return '—';
    const val = Math.round(uv * 10) / 10;
    if (uv < 3) return `${val} · Low`;
    if (uv < 6) return `${val} · Moderate`;
    if (uv < 8) return `${val} · High`;
    if (uv < 11) return `${val} · Very high`;
    return `${val} · Extreme`;
}

function formatClock(isoString) {
    if (!isoString) return '—';
    return new Date(isoString).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

const skyCanvas = document.getElementById('sky-canvas');
const ctx2d = skyCanvas.getContext('2d');
const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

let W = 0, H = 0, DPR = 1;
let particles = [];
let currentMood = '';
let rafId = null;
let lastFlash = 0;

function resizeCanvas() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth;
    H = window.innerHeight;
    skyCanvas.width = W * DPR;
    skyCanvas.height = H * DPR;
    ctx2d.setTransform(DPR, 0, 0, DPR, 0, 0);
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

function rand(min, max) { return Math.random() * (max - min) + min; }

function buildParticles(fullMood) {
    const night = fullMood.endsWith('-night') && fullMood !== 'clear-night';
    const mood = night ? fullMood.replace('-night', '') : fullMood;
    particles = [];
    const density = Math.min(W, 1400) / 1400;

    if (mood === 'clear-day' || mood === 'clear-night') {
        const count = mood === 'clear-night' ? Math.floor(90 * density) : Math.floor(5 * density);
        for (let i = 0; i < count; i++) {
            particles.push({
                type: mood === 'clear-night' ? 'star' : 'cloud',
                x: rand(0, W), y: rand(0, H * 0.55),
                r: mood === 'clear-night' ? rand(0.6, 1.8) : rand(60, 140),
                speed: mood === 'clear-night' ? 0 : rand(4, 10),
                twinkle: rand(0, Math.PI * 2),
                alpha: rand(0.35, 0.9),
            });
        }
    } else if (mood === 'cloudy' || mood === 'storm') {
        const count = Math.floor((mood === 'storm' ? 10 : 8) * density);
        for (let i = 0; i < count; i++) {
            particles.push({
                type: 'cloud', x: rand(0, W), y: rand(0, H * 0.5),
                r: rand(90, 190), speed: rand(6, 14),
                alpha: rand(0.3, 0.55),
            });
        }
    } else if (mood === 'fog') {
        const count = Math.floor(6 * density);
        for (let i = 0; i < count; i++) {
            particles.push({
                type: 'mist', x: rand(0, W), y: rand(H * 0.2, H),
                r: rand(160, 320), speed: rand(3, 8), alpha: rand(0.12, 0.22),
            });
        }
    }

    if (night && mood !== 'rain') {
        // stars behind the clouds, but not in rain
        for (let i = 0; i < Math.floor(55 * density); i++) {
            particles.unshift({ type: 'star', x: rand(0, W), y: rand(0, H * 0.55), r: rand(0.5, 1.4), twinkle: rand(0, Math.PI * 2), alpha: rand(0.25, 0.7) });
        }
    }

    if (mood === 'rain' || mood === 'storm') {
        const count = Math.floor((mood === 'storm' ? 220 : 160) * density);
        for (let i = 0; i < count; i++) {
            particles.push({
                type: 'rain', x: rand(0, W), y: rand(0, H),
                len: rand(10, 22), speed: rand(9, 16), drift: rand(-1, -2.5),
                alpha: rand(0.3, 0.6),
            });
        }
    }

    if (mood === 'snow') {
        const count = Math.floor(130 * density);
        for (let i = 0; i < count; i++) {
            particles.push({
                type: 'snow', x: rand(0, W), y: rand(0, H),
                r: rand(1.5, 4), speed: rand(0.6, 1.8), sway: rand(0, Math.PI * 2),
                alpha: rand(0.5, 0.95),
            });
        }
    }
}

function drawFrame(t) {
    ctx2d.clearRect(0, 0, W, H);

    for (const p of particles) {
        if (p.type === 'cloud') {
            p.x += p.speed * 0.016;
            if (p.x - p.r > W) p.x = -p.r;
            const g = ctx2d.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r);
            g.addColorStop(0, `rgba(255,255,255,${p.alpha})`);
            g.addColorStop(1, 'rgba(255,255,255,0)');
            ctx2d.fillStyle = g;
            ctx2d.beginPath();
            ctx2d.ellipse(p.x, p.y, p.r, p.r * 0.55, 0, 0, Math.PI * 2);
            ctx2d.fill();
        } else if (p.type === 'star') {
            p.twinkle += 0.02;
            const a = p.alpha * (0.55 + 0.45 * Math.sin(p.twinkle));
            ctx2d.fillStyle = `rgba(255,255,255,${a})`;
            ctx2d.beginPath();
            ctx2d.arc(p.x, p.y, p.r, 0, Math.PI * 2);
            ctx2d.fill();
        } else if (p.type === 'mist') {
            p.x += p.speed * 0.016;
            if (p.x - p.r > W) p.x = -p.r;
            const g = ctx2d.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r);
            g.addColorStop(0, `rgba(255,255,255,${p.alpha})`);
            g.addColorStop(1, 'rgba(255,255,255,0)');
            ctx2d.fillStyle = g;
            ctx2d.beginPath();
            ctx2d.ellipse(p.x, p.y, p.r, p.r * 0.4, 0, 0, Math.PI * 2);
            ctx2d.fill();
        } else if (p.type === 'rain') {
            p.y += p.speed;
            p.x += p.drift * 0.4;
            if (p.y > H) { p.y = -p.len; p.x = rand(0, W); }
            ctx2d.strokeStyle = `rgba(190,225,255,${p.alpha})`;
            ctx2d.lineWidth = 1.2;
            ctx2d.beginPath();
            ctx2d.moveTo(p.x, p.y);
            ctx2d.lineTo(p.x + p.drift, p.y + p.len);
            ctx2d.stroke();
        } else if (p.type === 'snow') {
            p.y += p.speed;
            p.sway += 0.02;
            p.x += Math.sin(p.sway) * 0.6;
            if (p.y > H) { p.y = -4; p.x = rand(0, W); }
            ctx2d.shadowColor = 'rgba(150,215,255,0.9)';
            ctx2d.shadowBlur = 6;
            ctx2d.fillStyle = `rgba(205,235,255,${p.alpha})`;
            ctx2d.beginPath();
            ctx2d.arc(p.x, p.y, p.r, 0, Math.PI * 2);
            ctx2d.fill();
            ctx2d.shadowBlur = 0;
        }
    }

    // sun glow
    if (currentMood === 'clear-day') {
        const cx = W * 0.82, cy = H * 0.16;
        const g = ctx2d.createRadialGradient(cx, cy, 0, cx, cy, 220);
        g.addColorStop(0, 'rgba(255,235,180,0.45)');
        g.addColorStop(1, 'rgba(255,235,180,0)');
        ctx2d.fillStyle = g;
        ctx2d.beginPath();
        ctx2d.arc(cx, cy, 220, 0, Math.PI * 2);
        ctx2d.fill();
    }

    // lightning every few seconds in storms
    if (currentMood === 'storm' && t - lastFlash > rand(2500, 6000)) {
        lastFlash = t;
        flashLightning();
    }

    if (!prefersReducedMotion) rafId = requestAnimationFrame(drawFrame);
}

function flashLightning() {
    let frame = 0;
    const flicker = () => {
        frame++;
        ctx2d.fillStyle = frame % 2 === 0 ? 'rgba(230,220,255,0.28)' : 'rgba(230,220,255,0)';
        ctx2d.fillRect(0, 0, W, H);
        if (frame < 4) requestAnimationFrame(flicker);
    };
    flicker();
}

function setSkyMood(code, isDay) {
    const info = getWeatherInfo(code);
    let mood = info.sky === 'clear' ? (isDay ? 'clear-day' : 'clear-night') : info.sky;
    // storm is already dark, the rest get a night variant
    if (isDay === 0 && ['cloudy', 'fog', 'rain', 'snow'].includes(mood)) mood += '-night';
    if (mood === currentMood) return;
    currentMood = mood;

    document.body.className = `sky-${mood}`;
    buildParticles(mood);

    if (prefersReducedMotion) {
        drawFrame(0);
    } else if (!rafId) {
        rafId = requestAnimationFrame(drawFrame);
    }
}

function setUnitButtons() {
    unitToggle.querySelectorAll('.unit-option').forEach((btn) => {
        const active = btn.dataset.unit === unit;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
}

unitToggle.addEventListener('click', (e) => {
    const btn = e.target.closest('.unit-option');
    if (!btn || btn.dataset.unit === unit) return;
    unit = btn.dataset.unit;
    localStorage.setItem('weather-unit', unit);
    setUnitButtons();
    renderRecent();
    if (lastData) {
        renderCurrent(lastData, lastPlaceName);
        renderChart(lastData.hourly, hourStart(lastData));
        renderHourly(lastData.hourly, hourStart(lastData));
        renderForecast(lastData.daily);
    }
});

async function getCoordinates(place) {
    const res = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(place)}&count=1&language=en&format=json`);
    const data = await res.json();
    if (!data.results || data.results.length === 0) throw new Error('not found');
    return data.results[0];
}

function getPosition() {
    return new Promise((resolve, reject) => {
        if (!navigator.geolocation) { reject(new Error('unsupported')); return; }
        navigator.geolocation.getCurrentPosition(
            (pos) => resolve(pos.coords),
            (err) => reject(err),
            { enableHighAccuracy: false, timeout: 3500, maximumAge: 300000 }
        );
    });
}

// The card names a place the way a person would: the village or markaz, the
// governorate, then the country, with repeats dropped so a city that is its
// own governorate does not read twice.
const labelKey = (part) => String(part).toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/\b(governorate|province|region|district|markaz|city|municipality)\b/g, '')
    .replace(/^(al|el|the)\s+/, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

function placeLabel(...parts) {
    const kept = [];
    parts.filter(Boolean).forEach((part) => {
        const key = labelKey(part);
        if (key && !kept.some((seen) => labelKey(seen) === key)) kept.push(part);
    });
    return kept.join(', ');
}

// Open-Meteo has no reverse lookup. Nominatim answers with the village itself
// where one exists, which the nearest-town services miss.
async function nominatimPlace(lat, lon) {
    try {
        const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lon}&zoom=18&addressdetails=1&accept-language=en`);
        if (!res.ok) throw new Error('bad response');
        const data = await res.json();
        const a = data.address || {};
        // the village before the district town, but a city before its neighbourhood
        const place = a.village || a.hamlet || a.town || a.city || a.suburb || a.neighbourhood || a.county || a.municipality;
        if (!place) throw new Error('no name');
        return { place, state: a.state || a.county || '', country: a.country || '' };
    } catch {
        return null;
    }
}

// Nominatim's English name for a governorate can be a literal translation
// (Beheira comes back as "Lake"), so the governorate is taken from the
// Open-Meteo gazetteer entry for the same place when there is one.
async function governorateName(place, lat, lon) {
    try {
        const res = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(place)}&count=5&language=en&format=json`);
        const data = await res.json();
        const hit = (data.results || []).find((r) => r.admin1
            && Math.abs(r.latitude - lat) < 0.6 && Math.abs(r.longitude - lon) < 0.6);
        return hit ? hit.admin1 : '';
    } catch {
        return '';
    }
}

async function bigDataCloudPlace(lat, lon) {
    try {
        const res = await fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=en`);
        if (!res.ok) throw new Error('bad response');
        const data = await res.json();
        const place = data.city || data.locality || data.principalSubdivision;
        if (!place) throw new Error('no name');
        return { place, state: data.principalSubdivision || '', country: data.countryName || '' };
    } catch {
        return null;
    }
}

// Coordinates on their own are not a place name. If both lookups fail the
// coordinates are shown as they are, rather than a label that names nothing.
async function placeFromCoords(lat, lon) {
    const osm = await nominatimPlace(lat, lon);
    if (osm) {
        const governorate = await governorateName(osm.place, lat, lon) || osm.state;
        return placeLabel(osm.place, governorate, osm.country);
    }
    const other = await bigDataCloudPlace(lat, lon);
    if (other) return placeLabel(other.place, other.state, other.country);
    return `${lat.toFixed(2)}, ${lon.toFixed(2)}`;
}

async function showDeviceLocation(reportError) {
    let coords;
    try {
        coords = await getPosition();
    } catch {
        if (reportError) showError('Location access was blocked \u2014 allow it in your browser, or search a city instead.');
        return false;
    }
    const name = await placeFromCoords(coords.latitude, coords.longitude);
    await loadWeather(coords.latitude, coords.longitude, name);
    return true;
}

async function loadWeather(lat, lon, placeName) {
    dashboard.classList.remove('is-visible');
    dashboard.style.display = 'none';
    alertContainer.style.display = 'none';
    loader.style.display = 'flex';

    try {
        const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}`
            + `&current=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,pressure_msl,weather_code,is_day`
            + `&hourly=temperature_2m,relative_humidity_2m,weather_code,precipitation_probability,uv_index,is_day`
            + `&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max,precipitation_probability_max`
            + `&forecast_days=8&timezone=auto`;
        const res = await fetch(url);
        if (!res.ok) throw new Error('bad response');
        const data = await res.json();

        lastData = data;
        lastPlaceName = placeName;
        localStorage.setItem('weather-last-place', JSON.stringify({ lat, lon, name: placeName }));
        rememberPlace({ lat, lon, name: placeName });

        renderCurrent(data, placeName);
        renderChart(data.hourly, hourStart(data));
        renderHourly(data.hourly, hourStart(data));
        renderForecast(data.daily);

        loader.style.display = 'none';
        dashboard.style.display = 'block';
        requestAnimationFrame(() => dashboard.classList.add('is-visible'));
    } catch (err) {
        showError(`Couldn't load the forecast — the weather service may be unreachable. Try again in a moment.`);
        console.error(err);
    }
}

function renderCurrent(data, placeName) {
    const current = data.current;
    const daily = data.daily;
    const info = getWeatherInfo(current.weather_code);
    setSkyMood(current.weather_code, current.is_day);

    document.getElementById('city-name').textContent = placeName;
    const now = new Date();
    document.getElementById('date-time').textContent = now.toLocaleDateString('en-US', {
        weekday: 'long', month: 'long', day: 'numeric',
    }) + ' \u00b7 updated ' + now.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
    const hi = hourStart(data);
    const rain = data.hourly.precipitation_probability ? data.hourly.precipitation_probability[hi] : null;
    document.getElementById('current-rain').textContent = rain == null ? '\u2014' : `${Math.round(rain)}%`;
    document.getElementById('current-pressure').textContent = current.pressure_msl == null ? '\u2014' : `${Math.round(current.pressure_msl)} hPa`;
    document.getElementById('current-temp').textContent = cToDisplay(current.temperature_2m);
    document.getElementById('feels-like-temp').textContent = cToDisplay(current.apparent_temperature);
    document.getElementById('weather-desc').textContent = info.desc;
    document.getElementById('current-icon').className = `fas ${iconFor(info, current.is_day)} weather-icon`;
    document.getElementById('current-humidity').textContent = `${current.relative_humidity_2m}%`;
    document.getElementById('current-wind').textContent = kmhToDisplay(current.wind_speed_10m);
    document.getElementById('current-uv').textContent = uvLabel(data.hourly.uv_index ? data.hourly.uv_index[hi] : null);
    document.getElementById('current-sunrise').textContent = formatClock(daily.sunrise ? daily.sunrise[0] : null);
    document.getElementById('current-sunset').textContent = formatClock(daily.sunset ? daily.sunset[0] : null);

    const severe = current.wind_speed_10m > 40 || current.temperature_2m > 45 || [95, 96, 99].includes(current.weather_code);
    if (severe) {
        alertContainer.style.display = 'block';
        alertText.textContent = `Severe weather right now — wind ${kmhToDisplay(current.wind_speed_10m)}, ${cToDisplay(current.temperature_2m)}°.`;
    } else {
        alertContainer.style.display = 'none';
        alertText.textContent = '';
    }
}

// Open-Meteo sends plain local dates ("2026-12-07") for the searched place.
// new Date("2026-12-07") reads that as UTC midnight, which is still the day
// before in the Americas, so the weekday label would be wrong there.
function localDate(isoDate) {
    const [y, m, d] = String(isoDate).split('-').map(Number);
    return new Date(y, m - 1, d);
}

function renderForecast(daily) {
    const grid = document.getElementById('forecast-grid');
    grid.innerHTML = '';

    for (let i = 1; i <= 7; i++) {
        const date = localDate(daily.time[i]);
        const dayName = date.toLocaleDateString('en-US', { weekday: 'short' });
        const info = getWeatherInfo(daily.weather_code[i]);
        const hi = cToDisplay(daily.temperature_2m_max[i]);
        const lo = cToDisplay(daily.temperature_2m_min[i]);

        const card = document.createElement('div');
        card.className = 'forecast-day';
        card.innerHTML = `
            <h4>${dayName}</h4>
            <i class="fas ${info.icon}"></i>
            <div class="cond">${info.desc}</div>
            <div class="minmax"><span class="hi">${hi}°</span><span class="lo">${lo}°</span></div>
        `;
        grid.appendChild(card);
    }
}

// Index of the current hour in the hourly arrays (the API returns local
// times for the searched place because of timezone=auto).
function hourStart(data) {
    const now = data.current && data.current.time ? `${data.current.time.slice(0, 13)}:00` : '';
    const i = data.hourly.time.indexOf(now);
    return i < 0 ? 0 : i;
}

function hourLabel(iso) {
    const h = Number(iso.slice(11, 13));
    return `${h.toString().padStart(2, '0')}:00`;
}

function renderHourly(hourly, start) {
    const strip = document.getElementById('hourly-strip');
    if (!strip) return;
    strip.innerHTML = '';
    const end = Math.min(start + 24, hourly.time.length);
    for (let i = start; i < end; i++) {
        const info = getWeatherInfo(hourly.weather_code[i]);
        const icon = iconFor(info, hourly.is_day ? hourly.is_day[i] : 1);
        const rain = hourly.precipitation_probability ? hourly.precipitation_probability[i] : null;
        const cell = document.createElement('div');
        cell.className = 'hour';
        cell.innerHTML = `
            <span class="h-time">${i === start ? 'Now' : hourLabel(hourly.time[i])}</span>
            <i class="fas ${icon}" title="${info.desc}"></i>
            <strong class="h-temp">${cToDisplay(hourly.temperature_2m[i])}\u00b0</strong>
            <span class="h-rain">${rain == null ? '' : `<i class="fas fa-droplet"></i> ${Math.round(rain)}%`}</span>
        `;
        strip.appendChild(cell);
    }
}

function renderChart(hourly, start = 0) {
    const canvasCtx = document.getElementById('hourlyChart').getContext('2d');

    const labels = hourly.time.slice(start, start + 24).map(hourLabel);
    const temps = hourly.temperature_2m.slice(start, start + 24).map(cToDisplay);
    const humidity = hourly.relative_humidity_2m.slice(start, start + 24);
    const tempLabel = `Temperature (°${unit.toUpperCase()})`;

    if (hourlyChart) hourlyChart.destroy();

    Chart.defaults.font.family = "'Plus Jakarta Sans', sans-serif";
    Chart.defaults.color = 'rgba(255,255,255,0.72)';

    hourlyChart = new Chart(canvasCtx, {
        type: 'line',
        data: {
            labels,
            datasets: [
                {
                    label: tempLabel,
                    data: temps,
                    borderColor: '#FFB266',
                    backgroundColor: 'rgba(255, 178, 102, 0.18)',
                    borderWidth: 2.5,
                    tension: 0.35,
                    fill: true,
                    pointRadius: 0,
                    yAxisID: 'y',
                },
                {
                    label: 'Humidity (%)',
                    data: humidity,
                    borderColor: '#7FD9FF',
                    borderWidth: 1.5,
                    borderDash: [4, 3],
                    tension: 0.35,
                    pointRadius: 0,
                    yAxisID: 'y1',
                },
            ],
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: { mode: 'index', intersect: false },
            plugins: {
                legend: { position: 'bottom', labels: { boxWidth: 14, padding: 16, font: { size: 11 } } },
                tooltip: {
                    backgroundColor: 'rgba(15, 12, 24, 0.9)',
                    titleColor: '#FFFFFF',
                    bodyColor: '#FFFFFF',
                    borderColor: 'rgba(255,255,255,0.15)',
                    borderWidth: 1,
                    padding: 10,
                },
            },
            scales: {
                x: { grid: { color: 'rgba(255,255,255,0.06)' } },
                y: { type: 'linear', position: 'left', grid: { color: 'rgba(255,255,255,0.08)' }, ticks: { color: '#FFB266' } },
                y1: { type: 'linear', position: 'right', grid: { drawOnChartArea: false }, ticks: { color: '#7FD9FF' } },
            },
        },
    });
}

const RECENT_KEY = 'weather-recent-places';

function readRecent() {
    try {
        const list = JSON.parse(localStorage.getItem(RECENT_KEY));
        return Array.isArray(list) ? list.filter((p) => p && typeof p.lat === 'number' && typeof p.lon === 'number' && typeof p.name === 'string') : [];
    } catch { return []; }
}

function rememberPlace(place) {
    // an older label for the same place would sit next to the new one
    const key = labelKey(String(place.name).split(',')[0]);
    const list = readRecent().filter((p) => labelKey(String(p.name).split(',')[0]) !== key);
    list.unshift(place);
    localStorage.setItem(RECENT_KEY, JSON.stringify(list.slice(0, 5)));
    renderRecent();
}

function renderRecent() {
    const box = document.getElementById('recent-places');
    if (!box) return;
    const list = readRecent();
    box.innerHTML = '';
    box.style.display = list.length ? 'flex' : 'none';
    list.forEach((p) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'chip';
        b.textContent = p.name;
        b.addEventListener('click', () => loadWeather(p.lat, p.lon, p.name));
        box.appendChild(b);
    });
}

searchBtn.addEventListener('click', async () => {
    const place = cityInput.value.trim();
    if (!place) return;
    searchBtn.disabled = true;
    try {
        const loc = await getCoordinates(place);
        await loadWeather(loc.latitude, loc.longitude, placeLabel(loc.name, loc.admin1, loc.country));
    } catch {
        showError(`Couldn't find that place — check the spelling and try again.`);
    } finally {
        searchBtn.disabled = false;
    }
});

cityInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') searchBtn.click();
});

locationBtn.addEventListener('click', () => {
    locationBtn.disabled = true;
    showDeviceLocation(true).finally(() => { locationBtn.disabled = false; });
});

setUnitButtons();

const savedPlace = (() => {
    try { return JSON.parse(localStorage.getItem('weather-last-place')); }
    catch { return null; }
})();

function showError(message) {
    loader.style.display = 'none';
    alertContainer.style.display = 'block';
    alertText.textContent = message;
}

function loadSavedPlace() {
    if (savedPlace && typeof savedPlace.lat === 'number' && typeof savedPlace.lon === 'number') {
        loadWeather(savedPlace.lat, savedPlace.lon, savedPlace.name);
        return;
    }
    getCoordinates('Cairo')
        .then((loc) => loadWeather(loc.latitude, loc.longitude, placeLabel(loc.name, loc.admin1, loc.country)))
        .catch(() => showError(`Couldn't load the forecast — the weather service may be unreachable. Try again in a moment.`));
}

// The device location is what the card should show on load. A refused or
// ignored permission just falls back to the saved or default city.
showDeviceLocation(false).then((shown) => {
    if (!shown) loadSavedPlace();
});
