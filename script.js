// DOM Elements
const cityInput = document.getElementById('city-input');
const searchBtn = document.getElementById('search-btn');
const errorMessage = document.getElementById('error-message');

const locationNameEl = document.getElementById('location-name');
const tempEl = document.getElementById('temperature');
const conditionEl = document.getElementById('condition');
const weatherIconEl = document.getElementById('weather-icon');

const clockEl = document.getElementById('clock');
const dateDisplayEl = document.getElementById('date-display');
const dateDayEl = document.getElementById('date-day');
const hijriDateEl = document.getElementById('hijri-date');

const nextPrayerNameEl = document.getElementById('next-prayer-name');
const nextPrayerArabicEl = document.getElementById('next-prayer-arabic');
const nextPrayerCountdownEl = document.getElementById('next-prayer-countdown');
const prayerGridEl = document.getElementById('prayer-grid');

const formatToggleBtn = document.getElementById('format-toggle');
const adhanAudio = document.getElementById('adhan-audio');
const adhanControls = document.getElementById('adhan-controls');
const stopAdhanBtn = document.getElementById('stop-adhan-btn');

// State
let is24Hour = false;
let currentPrayers = null;
let currentMeta = null;
let lastAdhanPlayed = null;

// Arabic Names Mapping
const arabicNames = {
    'Fajr': 'الفجر',
    'Sunrise': 'الشروق',
    'Dhuhr': 'الظهر',
    'Asr': 'العصر',
    'Maghrib': 'المغرب',
    'Isha': 'العشاء'
};

// Event Listeners
formatToggleBtn.addEventListener('click', () => {
    is24Hour = !is24Hour;
    formatToggleBtn.textContent = is24Hour ? '12h Format' : '24h Format';
    updateTime();
    if (currentPrayers) renderPrayerGrid();
});

stopAdhanBtn.addEventListener('click', () => {
    adhanAudio.pause();
    adhanAudio.currentTime = 0;
    adhanControls.classList.add('hidden');
});

searchBtn.addEventListener('click', (e) => {
    e.preventDefault();
    handleSearch();
});

cityInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
        e.preventDefault();
        handleSearch();
    }
});

// Update Clock
function updateTime() {
    const now = new Date();
    const options = { 
        hour12: !is24Hour, 
        hour: '2-digit', 
        minute: '2-digit', 
        second: '2-digit' 
    };
    clockEl.textContent = now.toLocaleTimeString('en-US', options);
    
    // Dates
    dateDayEl.textContent = now.toLocaleDateString('en-US', { weekday: 'long' });
    dateDisplayEl.textContent = now.toLocaleDateString('en-US', { day: 'numeric', month: 'long', year: 'numeric' });

    updateNextPrayerCountdown();
}

setInterval(updateTime, 1000);
updateTime();

function formatToDisplayTime(timeStr) {
    if (!timeStr) return '';
    if (is24Hour) return timeStr;
    
    const [hours, minutes] = timeStr.split(':');
    const h = parseInt(hours);
    const m = minutes;
    const ampm = h >= 12 ? 'PM' : 'AM';
    const displayH = h % 12 || 12;
    return `${displayH}:${m} ${ampm}`;
}

// Geolocation Initial Load
window.addEventListener('load', () => {
    if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
            (position) => {
                const { latitude, longitude } = position.coords;
                getWeatherAndPrayersByCoords(latitude, longitude);
            },
            () => {
                console.log('Geolocation denied or failed. Showing default.');
                handleSearch('Mecca'); // Default beautiful location
            }
        );
    } else {
        handleSearch('Mecca');
    }
});

async function getWeatherAndPrayersByCoords(latitude, longitude) {
    errorMessage.classList.add('hidden');
    try {
        const geoResponse = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}&zoom=10`);
        const geoData = await geoResponse.json();
        const city = geoData.address.city || geoData.address.town || geoData.address.village || "Current Location";
        const country = geoData.address.country || "";

        const weatherUrl = `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current=temperature_2m,weather_code&timezone=auto`;
        const weatherResponse = await fetch(weatherUrl);
        const weatherData = await weatherResponse.json();

        updateUI(city, country, weatherData.current, latitude, longitude);
    } catch (e) {
        console.error(e);
    }
}

async function handleSearch(forcedQuery = null) {
    const query = forcedQuery || cityInput.value.trim();
    if (!query) return;

    errorMessage.classList.add('hidden');
    
    try {
        // 1. Geocoding
        const geoResponse = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=1&language=en&format=json`);
        const geoData = await geoResponse.json();

        if (!geoData.results || geoData.results.length === 0) {
            throw new Error('City not found');
        }

        const location = geoData.results[0];
        const { latitude, longitude, name, country } = location;

        // 2. Weather
        const weatherUrl = `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current=temperature_2m,weather_code&timezone=auto`;
        const weatherResponse = await fetch(weatherUrl);
        const weatherData = await weatherResponse.json();

        updateUI(name, country, weatherData.current, latitude, longitude);
        cityInput.value = ''; // clear input
        cityInput.blur(); // Remove focus after search to hide mobile keyboard
        
    } catch (error) {
        console.error(error);
        errorMessage.classList.remove('hidden');
    }
}

function updateUI(city, country, currentData, lat, lon) {
    locationNameEl.textContent = `${city}, ${country || ''}`;
    tempEl.textContent = `${Math.round(currentData.temperature_2m)}°`;

    // Map WMO Weather Codes to Icons and Text
    let { description, iconClass } = getWeatherInfo(currentData.weather_code);
    conditionEl.textContent = description;
    weatherIconEl.className = `fas ${iconClass}`;
    
    fetchPrayerTimes(lat, lon, country);
}

function getWeatherInfo(wmoCode) {
    const codes = {
        0: { description: 'Clear', iconClass: 'fa-sun' },
        1: { description: 'Mostly Clear', iconClass: 'fa-cloud-sun' },
        2: { description: 'Partly Cloudy', iconClass: 'fa-cloud-sun' },
        3: { description: 'Overcast', iconClass: 'fa-cloud' },
        45: { description: 'Fog', iconClass: 'fa-smog' },
        48: { description: 'Fog', iconClass: 'fa-smog' },
        51: { description: 'Drizzle', iconClass: 'fa-cloud-rain' },
        61: { description: 'Rain', iconClass: 'fa-cloud-showers-heavy' },
        71: { description: 'Snow', iconClass: 'fa-snowflake' },
        95: { description: 'Thunderstorm', iconClass: 'fa-bolt' },
    };
    return codes[wmoCode] || codes[0] || { description: 'Unknown', iconClass: 'fa-question' };
}

async function fetchPrayerTimes(lat, lon, country = '') {
    try {
        let method = 3; 
        const lowerCountry = country ? country.toLowerCase() : '';
        if (lowerCountry.includes('saudi') || lowerCountry.includes('mecca')) method = 4;
        else if (lowerCountry.includes('egypt')) method = 5;
        else if (lowerCountry.includes('turkey')) method = 13;
        else if (lowerCountry.includes('usa') || lowerCountry.includes('united states')) method = 2;

        const response = await fetch(`https://api.aladhan.com/v1/timings?latitude=${lat}&longitude=${lon}&method=${method}`);
        const data = await response.json();
        
        currentPrayers = data.data.timings;
        currentMeta = data.data.meta;
        const hijri = data.data.date.hijri;
        
        // Update Hijri Date
        hijriDateEl.textContent = `${hijri.day} ${hijri.month.ar} ${hijri.year} AH`;

        renderPrayerGrid();
        updateNextPrayerCountdown();
    } catch (e) {
        console.error("Error fetching prayer times:", e);
    }
}

function renderPrayerGrid() {
    if (!currentPrayers) return;
    
    const prayerDisplayOrder = ['Fajr', 'Sunrise', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];

    prayerGridEl.innerHTML = '';
    
    prayerDisplayOrder.forEach(key => {
        if (currentPrayers[key]) {
            const row = document.createElement('div');
            row.className = 'prayer-row';
            row.id = `prayer-row-${key.toLowerCase()}`;
            
            row.innerHTML = `
                <div class="p-name">${key}</div>
                <div class="p-time">${formatToDisplayTime(currentPrayers[key])}</div>
            `;
            prayerGridEl.appendChild(row);
        }
    });
}

function updateNextPrayerCountdown() {
    if (!currentPrayers || !currentMeta) return;

    // Use target location's current time for countdown
    const targetTimezone = currentMeta.timezone;
    const nowInTarget = new Date(new Date().toLocaleString('en-US', { timeZone: targetTimezone }));
    
    const prayerNames = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha']; // Exclude Sunrise from "next prayer" target
    let nextPrayer = null;
    let minDiff = Infinity;

    // Reset highlights
    document.querySelectorAll('.prayer-row').forEach(el => el.classList.remove('active'));

    for (const name of prayerNames) {
        const timeStr = currentPrayers[name];
        const [hours, minutes] = timeStr.split(':');
        
        const prayerTime = new Date(nowInTarget);
        prayerTime.setHours(parseInt(hours), parseInt(minutes), 0, 0);

        let diff = prayerTime - nowInTarget;
        
        // If prayer is earlier today, check for tomorrow
        if (diff < 0) {
            prayerTime.setDate(prayerTime.getDate() + 1);
            diff = prayerTime - nowInTarget;
        }

        if (diff < minDiff) {
            minDiff = diff;
            nextPrayer = { name, time: prayerTime };
        }
    }

    if (nextPrayer) {
        nextPrayerNameEl.textContent = nextPrayer.name;
        nextPrayerArabicEl.textContent = arabicNames[nextPrayer.name] || '';
        
        const diffMs = nextPrayer.time - nowInTarget;
        const h = Math.floor(diffMs / 3600000);
        const m = Math.floor((diffMs % 3600000) / 60000);
        const s = Math.floor((diffMs % 60000) / 1000);
        
        // Format with leading zeros
        const fH = String(h).padStart(2, '0');
        const fM = String(m).padStart(2, '0');
        const fS = String(s).padStart(2, '0');

        nextPrayerCountdownEl.textContent = `${fH}:${fM}:${fS}`;

        // Highlight active prayer in list
        const activeItem = document.getElementById(`prayer-row-${nextPrayer.name.toLowerCase()}`);
        if (activeItem) activeItem.classList.add('active');
        
        // Play Adhan logic
        if (h === 0 && m === 0 && s === 0) {
            if (lastAdhanPlayed !== nextPrayer.name) {
                lastAdhanPlayed = nextPrayer.name;
                adhanAudio.play().catch(e => console.log("Audio play failed:", e));
                adhanControls.classList.remove('hidden');
            }
        }
    }
}