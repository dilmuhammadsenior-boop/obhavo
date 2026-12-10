const API_KEY = "YOUR_ACCUWEATHER_API_KEY";

const CONFIG = {
  baseUrl: "https://dataservice.accuweather.com",
  language: "uz",
  indicesGroupId: 1
};

const state = {
  unit: "C",
  chart: "temperature",
  city: "Buvayda tumani",
  country: "O'zbekiston",
  locationKey: null,
  current: null,
  forecast: null,
  indices: null
};

const $ = (id) => document.getElementById(id);

const MOCK_CITIES = {
  "buvayda": { name: "Buvayda tumani", country: "O'zbekiston", temp: 6, feel: 4, humidity: 68, wind: 2, precip: 10, text: "Bulutli", icon: 7 },
  "farg'ona": { name: "Farg'ona", country: "O'zbekiston", temp: 8, feel: 6, humidity: 64, wind: 3, precip: 14, text: "Qisman bulutli", icon: 4 },
  "toshkent": { name: "Toshkent", country: "O'zbekiston", temp: 9, feel: 7, humidity: 61, wind: 4, precip: 8, text: "Qisman bulutli", icon: 3 },
  "samarqand": { name: "Samarqand", country: "O'zbekiston", temp: 7, feel: 5, humidity: 66, wind: 3, precip: 12, text: "Bulutli", icon: 6 },
  "buxoro": { name: "Buxoro", country: "O'zbekiston", temp: 11, feel: 9, humidity: 52, wind: 5, precip: 6, text: "Quyoshli", icon: 1 }
};

const HOURLY = {
  temperature: { values: [6,3,2,1,-1,-1,2,6], times: ["17:00","20:00","23:00","02:00","05:00","08:00","11:00","14:00"], suffix: "°", color: "#FBBF24" },
  precipitation: { values: [12,18,26,22,14,10,8,16], times: ["17:00","20:00","23:00","02:00","05:00","08:00","11:00","14:00"], suffix: "%", color: "#38BDF8" },
  wind: { values: [3,2,2,1,2,4,5,4], times: ["17:00","20:00","23:00","02:00","05:00","08:00","11:00","14:00"], suffix: " km/h", color: "#94A3B8" }
};

function init() {
  initTheme();
  bindEvents();
  loadWeather("Buvayda tumani");
}

function initTheme() {
  const saved = localStorage.getItem("weather-theme");
  const theme = saved || (window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark");
  applyTheme(theme);
}

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  $("lightThemeButton").classList.toggle("active", theme === "light");
  $("darkThemeButton").classList.toggle("active", theme === "dark");
  $("lightThemeButton").setAttribute("aria-pressed", String(theme === "light"));
  $("darkThemeButton").setAttribute("aria-pressed", String(theme === "dark"));
  document.querySelector('meta[name="theme-color"]').content = theme === "light" ? "#F8FAFC" : "#090D16";
  if (state.current) drawChart();
}

function bindEvents() {
  $("searchForm").addEventListener("submit", (event) => {
    event.preventEvent?.();
    event.preventDefault();
    const query = $("cityInput").value.trim();
    if (query) loadWeather(query);
  });

  $("celsiusButton").addEventListener("click", () => setUnit("C"));
  $("fahrenheitButton").addEventListener("click", () => setUnit("F"));
  $("lightThemeButton").addEventListener("click", () => setTheme("light"));
  $("darkThemeButton").addEventListener("click", () => setTheme("dark"));
  $("locateButton").addEventListener("click", useGeolocation);

  document.querySelectorAll("[data-chart]").forEach((button) => {
    button.addEventListener("click", () => {
      document.querySelectorAll("[data-chart]").forEach((item) => {
        item.classList.toggle("active", item === button);
        item.setAttribute("aria-selected", String(item === button));
      });
      state.chart = button.dataset.chart;
      drawChart();
    });
  });
}

function setTheme(theme) {
  applyTheme(theme);
  localStorage.setItem("weather-theme", theme);
}

function setUnit(unit) {
  state.unit = unit;
  $("celsiusButton").classList.toggle("active", unit === "C");
  $("fahrenheitButton").classList.toggle("active", unit === "F");
  $("celsiusButton").setAttribute("aria-pressed", String(unit === "C"));
  $("fahrenheitButton").setAttribute("aria-pressed", String(unit === "F"));
  renderCurrent();
}

async function loadWeather(query) {
  showLoading(true);

  const configured = API_KEY && API_KEY !== "YOUR_API_KEY" && API_KEY !== "YOUR_ACCUWEATHER_API_KEY";
  if (!configured) {
    state.current = createMockCurrent(query);
    state.forecast = createMockForecast(state.current.temp);
    state.indices = createMockIndices();
    renderAll();
    $("dataSource").textContent = "Demo ma'lumotlar";
    showLoading(false);
    return;
  }

  try {
    const location = await searchLocation(query);
    state.locationKey = location.key;
    state.city = location.name;
    state.country = location.country;

    const [currentData, forecastData] = await Promise.all([
      fetchJson(`${CONFIG.baseUrl}/currentconditions/v1/${location.key}?apikey=${encodeURIComponent(API_KEY)}&language=${CONFIG.language}&details=true`),
      fetchJson(`${CONFIG.baseUrl}/forecasts/v1/daily/5day/${location.key}?apikey=${encodeURIComponent(API_KEY)}&language=${CONFIG.language}&details=true&metric=true`)
    ]);

    state.current = currentData[0];
    state.forecast = forecastData;

    try {
      state.indices = await fetchJson(`${CONFIG.baseUrl}/indices/v1/daily/10day/${location.key}/groups/${CONFIG.indicesGroupId}?apikey=${encodeURIComponent(API_KEY)}&language=${CONFIG.language}&details=true`);
    } catch (_) {
      state.indices = createMockIndices();
    }

    $("dataSource").textContent = "AccuWeather";
    renderAll();
  } catch (error) {
    state.current = createMockCurrent(query);
    state.forecast = createMockForecast(state.current.temp);
    state.indices = createMockIndices();
    $("dataSource").textContent = "Demo ma'lumotlar";
    renderAll();
    showNotification(error.message || "Xizmatdan ma'lumot olish mumkin emas. Demo ma'lumotlar ko'rsatildi.");
  } finally {
    showLoading(false);
  }
}

async function fetchJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error("Ob-havo xizmatiga ulanishda xatolik.");
  return response.json();
}

async function searchLocation(query) {
  const url = `${CONFIG.baseUrl}/locations/v1/cities/search?apikey=${encodeURIComponent(API_KEY)}&q=${encodeURIComponent(query)}&language=${CONFIG.language}`;
  const data = await fetchJson(url);
  if (!Array.isArray(data) || data.length === 0) throw new Error("Shahar topilmadi.");
  return {
    key: data[0].Key,
    name: data[0].LocalizedName || data[0].EnglishName || query,
    country: data[0].Country?.LocalizedName || data[0].Country?.EnglishName || ""
  };
}

function useGeolocation() {
  if (!navigator.geolocation) {
    showNotification("Brauzer joylashuvni qo'llab-quvvatlamaydi.");
    return;
  }
  showLoading(true);
  navigator.geolocation.getCurrentPosition(
    async ({ coords }) => {
      try {
        if (API_KEY && API_KEY !== "YOUR_API_KEY" && API_KEY !== "YOUR_ACCUWEATHER_API_KEY") {
          const url = `${CONFIG.baseUrl}/locations/v1/cities/geoposition/search?apikey=${encodeURIComponent(API_KEY)}&q=${coords.latitude},${coords.longitude}&language=${CONFIG.language}`;
          const location = await fetchJson(url);
          await loadWeather(location.LocalizedName || location.EnglishName || "Toshkent");
        } else {
          state.current = createMockCurrent("Toshkent");
          state.forecast = createMockForecast(state.current.temp);
          state.indices = createMockIndices();
          renderAll();
          showLoading(false);
        }
      } catch (_) {
        showLoading(false);
        showNotification("Aniq joylashuv ma'lumotini yuklab bo'lmadi.");
      }
    },
    () => { showLoading(false); showNotification("Joylashuv ruxsati berilmadi."); },
    { enableHighAccuracy: true, timeout: 9000 }
  );
}

function createMockCurrent(query) {
  const key = String(query || "").trim().toLowerCase().replace(/[^a-zа-яʻ']/gi, "");
  let preset = MOCK_CITIES[key] || MOCK_CITIES[Object.keys(MOCK_CITIES).find((name) => key.includes(name))];
  if (!preset) preset = MOCK_CITIES.buvayda;
  state.city = preset.name;
  state.country = preset.country;
  return { temp: preset.temp, feel: preset.feel, humidity: preset.humidity, wind: preset.wind, precip: preset.precip, text: preset.text, icon: preset.icon, isDay: true };
}

function createMockForecast(baseTemp) {
  const names = ["Sesh","Chor","Pay","Jum","Shan"];
  const patterns = [
    { high: baseTemp + 3, low: baseTemp - 5, precip: 10, icon: 7 },
    { high: baseTemp + 5, low: baseTemp - 4, precip: 18, icon: 3 },
    { high: baseTemp + 4, low: baseTemp - 3, precip: 24, icon: 6 },
    { high: baseTemp + 6, low: baseTemp - 2, precip: 8, icon: 1 },
    { high: baseTemp + 5, low: baseTemp - 2, precip: 12, icon: 4 }
  ];
  return { DailyForecasts: patterns.map((item, index) => ({ Date: new Date(Date.now() + index * 86400000).toISOString(), dayName: names[index], ...item })) };
}

function createMockIndices() {
  return [
    { Name: "Xavfsiz suv bilan shug'ullanish", Category: "Yaxshi", Value: 8 },
    { Name: "Bugun yurish", Category: "O'rtacha", Value: 5 },
    { Name: "Uyqu sifati", Category: "Yaxshi", Value: 7 },
    { Name: "Allergiya xavfi", Category: "Past", Value: 3 }
  ];
}

function renderAll() {
  renderCurrent();
  renderForecast();
  renderIndices();
  drawChart();
}

function renderCurrent() {
  let temp, feel, humidity, wind, precip, text, icon, isDay;
  if (state.current && "temp" in state.current) {
    temp = state.current.temp;
    feel = state.current.feel;
    humidity = state.current.humidity;
    wind = state.current.wind;
    precip = state.current.precip;
    text = state.current.text;
    icon = state.current.icon;
    isDay = state.current.isDay;
  } else {
    const metric = state.current?.Temperature?.Metric;
    const imperial = state.current?.Temperature?.Imperial;
    temp = state.unit === "C" ? metric?.Value : imperial?.Value;
    const feelMetric = state.current?.RealFeelTemperature?.Metric;
    const feelImperial = state.current?.RealFeelTemperature?.Imperial;
    feel = state.unit === "C" ? feelMetric?.Value : feelImperial?.Value;
    humidity = state.current?.RelativeHumidity;
    wind = state.unit === "C" ? state.current?.Wind?.Speed?.Metric?.Value : state.current?.Wind?.Speed?.Imperial?.Value;
    precip = state.forecast?.DailyForecasts?.[0]?.Day?.PrecipitationProbability ?? 10;
    text = state.current?.WeatherText;
    icon = state.current?.WeatherIcon;
    isDay = state.current?.IsDayTime;
  }

  const tempText = state.unit === "F" && state.current && !("temp" in state.current) ? temp : celsiusToDisplay(temp);
  const feelText = state.unit === "F" && state.current && !("feel" in state.current) ? feel : celsiusToDisplay(feel);
  $("cityName").textContent = state.city;
  $("temperature").textContent = `${Math.round(tempText ?? 0)}°`;
  $("feelsLike").textContent = `${Math.round(feelText ?? 0)}°`;
  $("humidity").textContent = `${humidity ?? 68}%`;
  $("wind").textContent = state.unit === "C" ? `${Math.round(wind ?? 2)} km/h` : `${Math.round((wind ?? 2) * 0.621371)} mph`;
  $("precipitation").textContent = `${precip ?? 10}%`;
  $("conditionChip").textContent = text || "Bulutli";
  $("weatherIcon").innerHTML = weatherIcon(icon, isDay !== false);

  const now = new Date();
  $("dateLine").textContent = now.toLocaleDateString("uz-UZ", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
}

function celsiusToDisplay(value) {
  if (value == null) return 0;
  return state.unit === "C" ? value : value * 9 / 5 + 32;
}

function renderForecast() {
  const strip = $("forecastStrip");
  strip.innerHTML = "";
  const days = state.forecast?.DailyForecasts;
  if (!days) return;

  days.slice(0, 5).forEach((day, index) => {
    let high, low, precip, icon;
    if (day.high != null) {
      high = celsiusToDisplay(day.high); low = celsiusToDisplay(day.low); precip = day.precip; icon = day.icon;
    } else {
      high = celsiusToDisplay(day.Temperature?.Maximum?.Value); low = celsiusToDisplay(day.Temperature?.Minimum?.Value);
      precip = Math.max(day.Day?.PrecipitationProbability ?? 0, day.Night?.PrecipitationProbability ?? 0);
      icon = day.Day?.Icon;
    }

    const name = day.dayName || (index === 0 ? "Bugun" : new Date(day.Date).toLocaleDateString("uz-UZ", { weekday: "short" }));
    const card = document.createElement("div");
    card.className = "forecast-day";
    card.innerHTML = `
      <span class="forecast-day-name">${escapeHtml(name)}</span>
      <span class="forecast-day-icon">${weatherIcon(icon, true)}</span>
      <span class="forecast-precip">${precip ?? 0}%</span>
      <div class="range-wrap"><div class="range-track"><span class="range-fill" style="left:${12 + index * 4}%;width:${58 + index * 2}%"></span></div></div>
      <div class="range-values"><strong>${Math.round(high)}°</strong><span>${Math.round(low)}°</span></div>`;
    strip.appendChild(card);
  });
}

function renderIndices() {
  const grid = $("indicesGrid");
  grid.innerHTML = "";
  const indices = Array.isArray(state.indices) ? state.indices : createMockIndices();

  indices.slice(0, 4).forEach((item) => {
    const name = item.Name || item.LocalizedName || "Kunlik ko'rsatkich";
    const category = item.Category || item.CategoryLabel || item.Text || "Yaxshi";
    const score = item.Value ?? item.IndexValue ?? 7;
    const el = document.createElement("div");
    el.className = "index-item";
    el.innerHTML = `<div class="index-info"><strong>${escapeHtml(name)}</strong><span>${escapeHtml(category)}</span></div><span class="index-score">${escapeHtml(String(score))}</span>`;
    grid.appendChild(el);
  });
}

function drawChart() {
  const svg = $("trendChart");
  if (!svg) return;
  const css = getComputedStyle(document.documentElement);
  const dataSet = HOURLY[state.chart];
  let values = [...dataSet.values];
  if (state.chart === "temperature" && state.unit === "F") values = values.map((value) => value * 9 / 5 + 32);

  const width = 460, height = 280, left = 18, right = 18, top = 28, bottom = 38;
  const innerW = width - left - right, innerH = height - top - bottom;
  const min = Math.min(...values), max = Math.max(...values);
  const spread = max - min || 1;
  const points = values.map((value, index) => ({
    x: left + index * (innerW / (values.length - 1)),
    y: top + (max - value) / spread * (innerH * .72) + 6,
    value,
    time: dataSet.times[index]
  }));

  const path = smoothPath(points);
  const area = `${path} L ${points.at(-1).x} ${height - bottom} L ${points[0].x} ${height - bottom} Z`;
  const accent = document.documentElement.dataset.theme === "light" ? (state.chart === "temperature" ? "#0284C7" : dataSet.color) : (state.chart === "temperature" ? "#38BDF8" : dataSet.color);

  let grid = "";
  for (let i = 0; i < 4; i++) {
    const y = top + i * (innerH / 3);
    grid += `<line class="chart-grid" x1="${left}" y1="${y}" x2="${width-right}" y2="${y}"/>`;
  }

  let pointsMarkup = points.map((point, index) => `
    <text class="chart-label" x="${point.x}" y="${point.y-11}" text-anchor="middle">${formatChartValue(point.value,state.chart)}</text>
    <circle class="chart-point" cx="${point.x}" cy="${point.y}" r="3" stroke="${accent}"/>
    <text class="chart-time" x="${point.x}" y="${height-10}" text-anchor="middle">${point.time}</text>
    <rect class="chart-hit" data-index="${index}" x="${point.x-26}" y="${top}" width="52" height="${innerH+10}"/>`).join("");

  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  svg.innerHTML = `
    <defs><linearGradient id="chartGradient" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${accent}" stop-opacity=".30"/><stop offset="1" stop-color="${accent}" stop-opacity="0"/></linearGradient></defs>
    ${grid}<path class="chart-area" d="${area}" fill="url(#chartGradient)"/><path class="chart-line" d="${path}" stroke="${accent}"/>${pointsMarkup}`;

  svg.querySelectorAll(".chart-hit").forEach((hit) => {
    hit.addEventListener("pointerenter", (event) => showChartTooltip(event, points[Number(hit.dataset.index)], dataSet));
    hit.addEventListener("pointermove", (event) => showChartTooltip(event, points[Number(hit.dataset.index)], dataSet));
    hit.addEventListener("pointerleave", () => { $("chartTooltip").hidden = true; });
  });
}

function smoothPath(points) {
  if (points.length < 2) return "";
  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i - 1] || points[i];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2] || p2;
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${p2.x} ${p2.y}`;
  }
  return d;
}

function showChartTooltip(event, point, dataSet) {
  const tooltip = $("chartTooltip");
  const wrap = document.querySelector(".chart-wrap");
  const rect = wrap.getBoundingClientRect();
  const svgRect = $("trendChart").getBoundingClientRect();
  const x = svgRect.left - rect.left + point.x / 460 * svgRect.width;
  const y = svgRect.top - rect.top + point.y / 280 * svgRect.height;
  tooltip.style.left = `${x}px`;
  tooltip.style.top = `${y}px`;
  tooltip.innerHTML = `${point.time}<strong>${formatChartValue(point.value,state.chart)}</strong>`;
  tooltip.hidden = false;
}

function formatChartValue(value, chart) {
  if (chart === "temperature") return `${Math.round(value)}°`;
  if (chart === "precipitation") return `${Math.round(value)}%`;
  return `${Math.round(value)} km/h`;
}

function weatherIcon(iconNumber, isDay) {
  const n = Number(iconNumber);
  const sunny = [1,2,33,34].includes(n);
  const cloudy = [6,7,8,11,38].includes(n) || iconNumber == null;
  const rain = [12,13,14,18,25,26,39,40].includes(n);
  const storm = [15,16,17,41,42].includes(n);

  if (storm) return `<svg viewBox="0 0 120 120"><path d="M29 73c-12 0-20-8-20-18 0-11 9-19 20-19 4-13 16-22 31-22 19 0 35 14 35 33 0 14-10 26-24 26Z" fill="#CBD5E1"/><path d="m57 68-13 24h15l-6 20 23-30H61l10-14Z" fill="#38BDF8"/></svg>`;
  if (rain) return `<svg viewBox="0 0 120 120"><path d="M29 68c-12 0-20-8-20-18 0-11 9-19 20-19 4-13 16-22 31-22 19 0 35 14 35 33 0 14-10 26-24 26Z" fill="#CBD5E1"/><g stroke="#38BDF8" stroke-width="5" stroke-linecap="round"><path d="m37 78-6 16"/><path d="m61 78-6 16"/><path d="m85 78-6 16"/></g></svg>`;
  if (cloudy) return `<svg viewBox="0 0 120 120"><ellipse cx="60" cy="88" rx="40" ry="5" fill="#64748B" opacity=".12"/><path d="M25 78c-13 0-21-9-21-20 0-12 10-21 22-21 5-14 18-24 34-24 21 0 38 16 38 36 0 16-12 29-28 29Z" fill="#CBD5E1"/><path d="M32 64c8-18 22-27 39-27 13 0 25 7 31 18-8-7-18-10-28-10-20 0-35 10-42 19Z" fill="#F8FAFC" opacity=".55"/></svg>`;
  if (sunny) return `<svg viewBox="0 0 120 120"><g stroke="#FBBF24" stroke-width="5" stroke-linecap="round"><path d="M60 8v12"/><path d="M60 100v12"/><path d="M8 60h12"/><path d="M100 60h12"/><path d="m23 23 9 9"/><path d="m88 88 9 9"/><path d="m97 23-9 9"/><path d="m32 88-9 9"/></g><circle cx="60" cy="60" r="32" fill="#FCD34D"/><circle cx="51" cy="51" r="8" fill="#FFF7CC" opacity=".7"/></svg>`;
  return `<svg viewBox="0 0 120 120"><circle cx="43" cy="43" r="24" fill="#FCD34D"/><g stroke="#FBBF24" stroke-width="4" stroke-linecap="round"><path d="M43 8v8"/><path d="m18 18 6 6"/><path d="m68 18-6 6"/></g><path d="M29 83c-12 0-21-9-21-20 0-12 10-21 22-21 5-14 18-24 34-24 21 0 38 16 38 36 0 16-12 29-28 29Z" fill="#CBD5E1"/></svg>`;
}

function showLoading(visible) { $("loadingOverlay").hidden = !visible; }
function showNotification(message) {
  const el = $("notification");
  el.textContent = message;
  el.hidden = false;
  clearTimeout(el.timeoutId);
  el.timeoutId = setTimeout(() => { el.hidden = true; }, 4200);
}
function escapeHtml(value) { const div = document.createElement("div"); div.textContent = String(value); return div.innerHTML; }

document.addEventListener("DOMContentLoaded", init);
