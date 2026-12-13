// Representative urban locations (latitude, longitude), not county averages.
// Reference points: https://tccip.ncdr.nat.gov.tw/upload/book/20240830100002.pdf#page=22
const LOCATIONS = {
  台北市: [25.04, 121.51], 新北市: [25.01, 121.46], 基隆市: [25.13, 121.74],
  桃園市: [24.99, 121.30], 新竹市: [24.80, 120.99], 新竹縣: [24.83, 121.01],
  苗栗縣: [24.56, 120.82], 台中市: [24.15, 120.68], 彰化縣: [24.08, 120.54],
  南投縣: [23.91, 120.69], 雲林縣: [23.72, 120.54], 嘉義市: [23.50, 120.43],
  嘉義縣: [23.46, 120.33], 台南市: [22.99, 120.20], 高雄市: [22.62, 120.30],
  屏東縣: [22.67, 120.49], 宜蘭縣: [24.76, 121.76], 花蓮縣: [23.98, 121.61],
  台東縣: [22.75, 121.15], 澎湖縣: [23.57, 119.56], 金門縣: [24.41, 118.29],
  連江縣: [26.17, 119.92],
};
export const CITIES = Object.freeze(Object.keys(LOCATIONS));

// WMO weather interpretation codes, https://open-meteo.com/en/docs
const CONDITIONS = {
  0: '晴天', 1: '晴時多雲', 2: '多雲', 3: '陰天', 45: '有霧', 48: '霧淞',
  51: '毛毛雨', 53: '細雨', 55: '濃密細雨', 56: '凍毛雨', 57: '凍毛雨',
  61: '小雨', 63: '中雨', 65: '大雨', 66: '凍雨', 67: '凍雨',
  71: '小雪', 73: '中雪', 75: '大雪', 77: '雪粒', 80: '短暫陣雨', 81: '陣雨',
  82: '強陣雨', 85: '陣雪', 86: '強陣雪', 95: '雷陣雨', 96: '雷雨伴冰雹',
  97: '強雷雨', 99: '雷雨伴冰雹',
};
const HOURS = 6;
const LOCATION_ERROR = '無法定位，請改選縣市。';
const LOCATION_TIMEOUT = '定位逾時，請重試或改選縣市。';

function locate() {
  return new Promise((resolve, reject) => {
    // The browser's own timeout may not include time spent waiting for permission.
    const timer = setTimeout(() => reject(new Error(LOCATION_TIMEOUT)), 15000);
    const fail = error => {
      clearTimeout(timer);
      reject(new Error(error?.code === 1 ? '未允許定位，請改選縣市。' :
        error?.code === 3 ? LOCATION_TIMEOUT : LOCATION_ERROR));
    };
    try {
      const geo = globalThis.navigator?.geolocation;
      if (!geo) return fail();
      geo.getCurrentPosition(({ coords }) => {
        clearTimeout(timer);
        const { latitude, longitude } = coords;
        if (!Number.isFinite(latitude) || !Number.isFinite(longitude) ||
            Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return fail();
        resolve([latitude, longitude]);
      }, fail, { enableHighAccuracy: false, maximumAge: 0, timeout: 10000 });
    } catch { fail(); }
  });
}

async function requestForecast([latitude, longitude]) {
  const query = new URLSearchParams({
    latitude: latitude.toFixed(2), longitude: longitude.toFixed(2),
    current: 'temperature_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m',
    hourly: 'temperature_2m,apparent_temperature,precipitation_probability,weather_code,wind_speed_10m',
    forecast_hours: String(HOURS + 1), timezone: 'auto',
  });
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  let status;
  try {
    const response = await fetch('https://api.open-meteo.com/v1/forecast?' + query, {
      signal: controller.signal, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer',
    });
    if (response.ok) return await response.json();
    status = response.status;
  } catch {
    if (controller.signal.aborted) throw new Error('天氣查詢逾時，請稍後再試。');
  } finally { clearTimeout(timer); }
  if (status === 429) throw new Error('天氣查詢次數過多，請稍後再試。');
  throw new Error('無法取得天氣，請檢查網路或稍後再試。');
}

function dressHint({ minFeels, maxFeels, maxWind, wet }) {
  const layers = minFeels < 12 ? '用保暖內搭配厚外套' :
    minFeels < 18 ? '穿長袖和長褲，帶件保暖外套' :
    minFeels < 23 || maxFeels - minFeels >= 6 ? '穿透氣上衣，帶件方便穿脫的薄外套' :
    maxFeels >= 29 ? '選輕薄透氣的短袖和寬鬆下身' : '選輕便上衣搭配薄長褲';
  const windy = maxWind >= 25;
  const extra = wet && windy ? '，外層選防風防水款，搭配防滑鞋' :
    wet ? '，帶把傘並穿防潑水鞋' : windy ? '，外層選防風款' : '';
  return layers + extra + '。';
}

function reading(time, temp, feels, wind, code, rain = 0) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(time) ||
      ![temp, feels, wind, code, rain].every(Number.isFinite) || wind < 0 || rain < 0 || rain > 100) {
    throw new Error('天氣資料不完整，請稍後再試。');
  }
  return {
    time, temp: Math.round(temp), feels: Math.round(feels), wind: Math.round(wind),
    condition: CONDITIONS[code] || '天況不明', rain: Math.round(rain), wet: code >= 51 || rain >= 40,
  };
}

/** Call without a city only in response to an explicit request to use geolocation. */
export async function getWeather(city = '') {
  if (typeof city !== 'string') throw new Error('請選擇有效的縣市。');
  const place = city.replace('臺', '台');
  if (place && !CITIES.includes(place)) throw new Error('請選擇有效的縣市。');
  const data = await requestForecast(place ? LOCATIONS[place] : await locate());
  const { current: now, hourly: hours } = data || {};
  if (!now || !Number.isFinite(now.precipitation) || !Array.isArray(hours?.time)) {
    throw new Error('天氣資料不完整，請稍後再試。');
  }
  const current = reading(now.time, now.temperature_2m, now.apparent_temperature, now.wind_speed_10m, now.weather_code);
  // Probabilities cover the hour ending at each time. Skip the previous interval.
  // Both current and hourly use the location's ISO clock, including at midnight.
  const hourly = [];
  for (let i = 0; i < hours.time.length && hourly.length < HOURS; i++) {
    if (hours.time[i] <= current.time) continue;
    hourly.push(reading(hours.time[i], hours.temperature_2m?.[i], hours.apparent_temperature?.[i],
      hours.wind_speed_10m?.[i], hours.weather_code?.[i], hours.precipitation_probability?.[i] ?? null));
  }
  if (hourly.length !== HOURS) throw new Error('天氣資料不完整，請稍後再試。');
  const values = [current, ...hourly];
  const summary = {
    ...current, place: place || '目前位置', hourly,
    rain: Math.max(...hourly.map(h => h.rain)),
    wet: now.precipitation > 0 || values.some(h => h.wet),
    minFeels: Math.min(...values.map(h => h.feels)),
    maxFeels: Math.max(...values.map(h => h.feels)),
    maxWind: Math.max(...values.map(h => h.wind)),
  };
  return { ...summary, hint: dressHint(summary) };
}
