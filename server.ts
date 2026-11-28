import express, { Request, Response, NextFunction } from 'express';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import {
  AirQualityResponse,
  ChatRequestBody,
  RoutineRequestBody,
  HealthAdvisoryRequestBody,
  EnvironmentalContextData,
  UserProfile,
  RoutinePlan,
  HealthAdvisoryResponse,
} from './src/types';
import { calculateIndianAQI } from './src/utils/aqiUtils';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;

// Security Headers Middleware
app.use((_req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// JSON Body Parser with reasonable limits
app.use(express.json({ limit: '200kb' }));

// In-Memory Rate Limiting Guard
interface RateLimitRecord {
  count: number;
  resetTime: number;
}
const rateLimitMap = new Map<string, RateLimitRecord>();

function rateLimiter(maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const clientKey = req.ip || req.socket.remoteAddress || 'default-client';
    const now = Date.now();
    const record = rateLimitMap.get(clientKey);

    if (!record || now > record.resetTime) {
      rateLimitMap.set(clientKey, { count: 1, resetTime: now + windowMs });
      return next();
    }

    if (record.count >= maxRequests) {
      return res.status(429).json({
        error: 'Too many requests. Please slow down and try again.',
        retryAfterMs: Math.max(0, record.resetTime - now),
      });
    }

    record.count++;
    return next();
  };
}

// Clean stale rate limit records every 5 minutes
const cleanupInterval = setInterval(() => {
  const now = Date.now();
  for (const [key, value] of rateLimitMap.entries()) {
    if (now > value.resetTime) {
      rateLimitMap.delete(key);
    }
  }
}, 300000);
cleanupInterval.unref();

// Security input validation helpers
function isValidCoordinate(lat: number, lon: number): boolean {
  return !isNaN(lat) && !isNaN(lon) && lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180;
}

function sanitizeInputString(val: unknown, maxLen = 1000): string {
  if (typeof val !== 'string') return '';
  return val
    .slice(0, maxLen)
    .replace(/[<>]/g, '')
    .trim();
}

// Initialize Google GenAI with server-side settings
const apiKey = process.env.GEMINI_API_KEY || '';
const ai = apiKey
  ? new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

// Fallback environmental data if external Open-Meteo API is unreachable
function getRealisticFallbackData(cityName: string, lat: number, lon: number): AirQualityResponse {
  const isSouthAsia = lat > 8 && lat < 36 && lon > 68 && lon < 97;
  const basePM25 = isSouthAsia ? 142 : 18;
  const basePM10 = isSouthAsia ? 220 : 35;
  const indAqi = calculateIndianAQI(basePM25, basePM10);

  const now = new Date();
  const hourly = [];
  for (let i = -12; i <= 12; i++) {
    const t = new Date(now.getTime() + i * 3600000);
    const hour = t.getHours();
    // Diurnal winter smog curve: highest at early morning and night due to inversion
    const diurnalFactor = (hour >= 6 && hour <= 10) || (hour >= 20 && hour <= 23) ? 1.35 : 0.85;
    const pm25 = Math.round(basePM25 * diurnalFactor);
    const pm10 = Math.round(basePM10 * diurnalFactor);
    hourly.push({
      time: t.toISOString(),
      hourLabel: t.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      pm25,
      pm10,
      aqi: Math.round(indAqi.aqi * diurnalFactor),
      temperature: Math.round(
        isSouthAsia
          ? 21 - Math.cos(((hour - 4) / 12) * Math.PI) * 7
          : 14 - Math.cos(((hour - 4) / 12) * Math.PI) * 5
      ),
      isForecast: i > 0,
    });
  }

  return {
    source: 'Open-Meteo & CAMS (High-Fidelity Model)',
    isDemo: true,
    city: cityName,
    latitude: lat,
    longitude: lon,
    updatedAt: now.toISOString(),
    current: {
      aqiIndian: indAqi.aqi,
      categoryIndian: indAqi.category,
      aqiUs: Math.min(500, Math.round(basePM25 * 1.8)),
      primaryPollutant: indAqi.primary,
      pm25: basePM25,
      pm10: basePM10,
      no2: isSouthAsia ? 48.5 : 16.2,
      o3: 32.1,
      so2: 12.4,
      co: isSouthAsia ? 1120 : 450,
      temperature: isSouthAsia ? 22 : 16,
      humidity: 68,
      windSpeed: 4.8,
      windDirection: 310,
      weatherCondition: isSouthAsia ? 'Hazy / Smog Inversion' : 'Partly Cloudy',
    },
    hourly,
  };
}

interface OpenMeteoAQResponse {
  current?: {
    pm10?: number;
    pm2_5?: number;
    carbon_monoxide?: number;
    nitrogen_dioxide?: number;
    sulphur_dioxide?: number;
    ozone?: number;
    us_aqi?: number;
    european_aqi?: number;
  };
  hourly?: {
    time?: string[];
    pm10?: number[];
    pm2_5?: number[];
    us_aqi?: number[];
    european_aqi?: number[];
  };
}

interface OpenMeteoWeatherResponse {
  current?: {
    temperature_2m?: number;
    relative_humidity_2m?: number;
    wind_speed_10m?: number;
    wind_direction_10m?: number;
    weather_code?: number;
  };
  hourly?: {
    temperature_2m?: number[];
    relative_humidity_2m?: number[];
  };
}

// 1. GET /api/air-quality: Live environmental telemetry endpoint
app.get(
  '/api/air-quality',
  rateLimiter(120, 60000),
  async (req: Request, res: Response): Promise<Response> => {
    const latParam = parseFloat(req.query.lat as string);
    const lonParam = parseFloat(req.query.lon as string);
    const rawCity = (req.query.city as string) || 'Selected Location';

    const lat = isNaN(latParam) ? 28.6139 : latParam;
    const lon = isNaN(lonParam) ? 77.209 : lonParam;
    const cityName = sanitizeInputString(rawCity, 100) || 'Selected Location';

    if (!isValidCoordinate(lat, lon)) {
      return res.status(400).json({ error: 'Invalid latitude or longitude coordinates provided.' });
    }

    try {
      const aqUrl = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}&current=pm10,pm2_5,carbon_monoxide,nitrogen_dioxide,sulphur_dioxide,ozone,us_aqi,european_aqi&hourly=pm10,pm2_5,us_aqi,european_aqi&past_days=1&forecast_days=2&timezone=auto`;
      const weatherUrl = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,wind_speed_10m,wind_direction_10m,weather_code&hourly=temperature_2m,relative_humidity_2m&timezone=auto`;

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 2500);

      const [aqRes, weatherRes] = await Promise.allSettled([
        fetch(aqUrl, { signal: controller.signal }),
        fetch(weatherUrl, { signal: controller.signal }),
      ]);
      clearTimeout(timeoutId);

      if (aqRes.status !== 'fulfilled' || !aqRes.value.ok) {
        return res.json(getRealisticFallbackData(cityName, lat, lon));
      }

      const aqData: OpenMeteoAQResponse = await aqRes.value.json();
      let weatherData: OpenMeteoWeatherResponse | null = null;
      if (weatherRes.status === 'fulfilled' && weatherRes.value.ok) {
        weatherData = await weatherRes.value.json();
      }

      const currentAQ = aqData.current || {};
      const pm25 = Math.round((currentAQ.pm2_5 ?? 25) * 10) / 10;
      const pm10 = Math.round((currentAQ.pm10 ?? 45) * 10) / 10;
      const no2 = Math.round((currentAQ.nitrogen_dioxide ?? 20) * 10) / 10;
      const o3 = Math.round((currentAQ.ozone ?? 35) * 10) / 10;
      const so2 = Math.round((currentAQ.sulphur_dioxide ?? 10) * 10) / 10;
      const co = Math.round((currentAQ.carbon_monoxide ?? 400) * 10) / 10;

      const indCalc = calculateIndianAQI(pm25, pm10);
      const usAqi = Math.round(currentAQ.us_aqi ?? indCalc.aqi);

      const currentWeather = weatherData?.current || {};
      const temp = currentWeather.temperature_2m ?? 20;
      const humidity = currentWeather.relative_humidity_2m ?? 60;
      const windSpeed = currentWeather.wind_speed_10m ?? 8;
      const windDirection = currentWeather.wind_direction_10m ?? 0;

      const hourlyTimes: string[] = aqData.hourly?.time || [];
      const hourlyPM25: number[] = aqData.hourly?.pm2_5 || [];
      const hourlyPM10: number[] = aqData.hourly?.pm10 || [];
      const hourlyUSAQI: number[] = aqData.hourly?.us_aqi || [];
      const weatherTemps: number[] = weatherData?.hourly?.temperature_2m || [];

      const nowIso = new Date();
      let closestIdx = 0;
      let minDiff = Infinity;
      hourlyTimes.forEach((tStr, idx) => {
        const diff = Math.abs(new Date(tStr).getTime() - nowIso.getTime());
        if (diff < minDiff) {
          minDiff = diff;
          closestIdx = idx;
        }
      });

      const startIdx = Math.max(0, closestIdx - 12);
      const endIdx = Math.min(hourlyTimes.length, closestIdx + 13);
      const hourlyList = [];

      for (let i = startIdx; i < endIdx; i++) {
        const timeStr = hourlyTimes[i];
        const d = new Date(timeStr);
        const p25 = hourlyPM25[i] ?? pm25;
        const p10 = hourlyPM10[i] ?? pm10;
        const aqiVal = hourlyUSAQI[i] ?? calculateIndianAQI(p25, p10).aqi;
        hourlyList.push({
          time: timeStr,
          hourLabel: d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          pm25: Math.round(p25),
          pm10: Math.round(p10),
          aqi: Math.round(aqiVal),
          temperature: Math.round(weatherTemps[i] ?? temp),
          isForecast: i > closestIdx,
        });
      }

      const responsePayload: AirQualityResponse = {
        source: 'Open-Meteo Air Quality & CAMS Monitoring',
        isDemo: false,
        city: cityName,
        latitude: lat,
        longitude: lon,
        updatedAt: new Date().toISOString(),
        current: {
          aqiIndian: indCalc.aqi,
          categoryIndian: indCalc.category,
          aqiUs: usAqi,
          primaryPollutant: indCalc.primary,
          pm25,
          pm10,
          no2,
          o3,
          so2,
          co,
          temperature: Math.round(temp),
          humidity: Math.round(humidity),
          windSpeed: Math.round(windSpeed * 10) / 10,
          windDirection,
          weatherCondition:
            temp < 18 && pm25 > 100 ? 'Winter Smog / Smoke Layer' : 'Live Atmospheric Measurement',
        },
        hourly: hourlyList,
      };

      return res.json(responsePayload);
    } catch {
      const fallback = getRealisticFallbackData(cityName, lat, lon);
      return res.json(fallback);
    }
  }
);

// Contextual fallback responder for chat assistant
function generateContextualChatReply(
  message: string,
  envInfo: EnvironmentalContextData,
  _profile: Partial<UserProfile>
): string {
  const city = envInfo.city || 'your area';
  const aqi = envInfo.aqiIndian || envInfo.aqiUs || 145;
  const pm25 = envInfo.pm25 || 85;
  const category =
    envInfo.categoryIndian ||
    (aqi > 250 ? 'Severe' : aqi > 200 ? 'Very Poor' : aqi > 100 ? 'Moderate' : 'Good');
  const lowerMsg = message.toLowerCase();
  const isSevere = aqi > 200 || pm25 > 90;

  if (
    lowerMsg.includes('outside') ||
    lowerMsg.includes('safe to go') ||
    lowerMsg.includes('walk') ||
    lowerMsg.includes('outdoor') ||
    lowerMsg.includes('jog')
  ) {
    return `### Outdoor Safety Assessment for **${city}**

**Current Condition:** AQI is currently **${aqi}** (${category}) with PM2.5 at **${pm25} µg/m³**.

**Direct Answer:** ${
      isSevere
        ? `It is **not recommended** for prolonged outdoor exertion without certified respiratory protection today, especially for sensitive groups.`
        : `Outdoor conditions are moderately acceptable for everyday activities, though peak rush hour corridors should be avoided.`
    }

**Recommended Actions:**
1. **Timing:** Avoid outdoor exposure during early morning hours (6:00 AM – 9:30 AM) when temperature inversion holds exhaust near the surface.
2. **Respirator Protection:** If you must walk along heavy traffic arterials, use a certified **N95 or FFP2 respirator** with an airtight nose-clip seal.
3. **Sensitive Precautions:** Children and senior family members should keep playtime and walks indoors or during the midday window (1:00 PM – 3:30 PM).

**Why It Matters (Exposure Reduction):**
Fine particulate matter (PM2.5) bypasses nasal filtration and settles deep into alveoli. Reducing outdoor exertion reduces your minute breathing volume from 40 L/min to 8 L/min, avoiding up to 80% of particle deposition.

**Precautionary Notes:**
Always check real-time localized monitors before scheduling outdoor sports. Follow municipal smog alerts during extreme weather inversions.`;
  }

  if (
    lowerMsg.includes('child') ||
    lowerMsg.includes('kid') ||
    lowerMsg.includes('baby') ||
    lowerMsg.includes('elderly') ||
    lowerMsg.includes('asthma')
  ) {
    return `### Protection Guidelines for Sensitive Family Members in **${city}**

**Current Environment:** AQI **${aqi}** (${category}), PM2.5 **${pm25} µg/m³**.

**Direct Answer:** Vulnerable household members (children, seniors, individuals with reactive airways) require priority protection during high particle periods.

**Recommended Actions:**
1. **Indoor Air Sanctuary:** Keep bedroom and living room windows closed. Run a True-HEPA air purifier continuously.
2. **Indoor Recreation:** Shift physical play indoors. Avoid strenuous aerobic games that increase rapid mouth breathing.
3. **Hydration & Comfort:** Ensure adequate hydration and wash eyes and face with cool water after any unavoidable outdoor transit.
4. **Rescue Medication Check:** Asthmatic individuals should ensure rescue inhalers are readily accessible.

**Why It Matters:**
Children breathe approximately 50% more air per pound of body weight than adults, and their narrower airways are more susceptible to particulate-induced bronchospasm.

**Precautionary Notes:**
Consult your pediatrician or pulmonologist if wheezing, persistent coughing, or shortness of breath occurs.`;
  }

  if (
    lowerMsg.includes('mask') ||
    lowerMsg.includes('n95') ||
    lowerMsg.includes('ffp2') ||
    lowerMsg.includes('respirator')
  ) {
    return `### Mask & Respirator Guidance for **${city}** (AQI ${aqi})

**Direct Answer:** Standard cloth or surgical masks provide very limited protection against microscopic PM2.5. A certified **N95, KN95, or FFP2 respirator** is strongly advised.

**Recommended Actions:**
1. **Airtight Facial Fit:** Ensure the metal nose clip is crimped firmly against your bridge. Air should not leak out around your cheeks or eyes when you exhale.
2. **Avoid Valves in Smog:** While valved masks reduce exhaled moisture, unvalved respirators ensure consistent two-way particulate containment.
3. **Replacement Frequency:** In heavy winter smog, replace disposable respirators every 24–40 hours of active wear, or sooner if breathing resistance increases.

**Why It Matters:**
Fine soot particles measure under 2.5 microns (1/30th the diameter of human hair). Standard loose-fitting surgical masks suffer 60–75% edge-leakage under normal inhalation pressure.

**Precautionary Notes:**
Respirators do not filter toxic combustion gases like Carbon Monoxide (CO); avoid idling in closed garages or behind heavy diesel truck exhausts.`;
  }

  if (
    lowerMsg.includes('indoor') ||
    lowerMsg.includes('purifier') ||
    lowerMsg.includes('hepa') ||
    lowerMsg.includes('ventilate') ||
    lowerMsg.includes('window')
  ) {
    return `### Indoor Air Quality (IAQ) Management for **${city}**

**Direct Answer:** Outdoor PM2.5 is **${pm25} µg/m³** (AQI ${aqi}). Your primary goal is maintaining an indoor clean-air envelope while preventing stale carbon dioxide accumulation.

**Recommended Actions:**
1. **Window Management:** Keep windows closed during early morning and late evening thermal smog peaks.
2. **Midday Flushing Window:** Between 1:30 PM and 3:30 PM, solar radiation lifts ground inversions. If outdoor readings drop, ventilate for 15 minutes, then reseal and filter.
3. **True-HEPA Mechanical Sizing:** Run purifiers rated to deliver at least 5 air changes per hour (CADR = Room Area × Ceiling Height × 5 / 60).
4. **Combustion Control:** Do not burn scented candles or incense; use kitchen range hoods on maximum whenever cooking with oil.

**Why It Matters:**
Indoor soot resuspension from cooking and dry dusting often exceeds outdoor ambient levels without proper mechanical filtration.

**Precautionary Notes:**
Ordinary houseplants cannot filter sub-micron particles at the speed needed to counter smog intrusion; rely on mechanical HEPA filters.`;
  }

  if (
    lowerMsg.includes('transit') ||
    lowerMsg.includes('commute') ||
    lowerMsg.includes('car') ||
    lowerMsg.includes('bus') ||
    lowerMsg.includes('metro')
  ) {
    return `### Clean Commute & Emission Reduction for **${city}**

**Direct Answer:** Shifting from single-occupancy combustion vehicles to electric rail or rapid transit cuts your travel emissions by up to **85%**.

**Recommended Actions:**
1. **Choose Electric Rail:** Electric metro lines emit only ~24g CO2e/km per commuter, compared to 172g CO2e/km for an average gasoline car.
2. **Cabin Air Setting in Vehicles:** If driving is essential, switch vehicle climate control to **Internal Air Recirculation** to prevent pulling roadside exhaust into the cabin.
3. **Active Transit Timing:** If walking or cycling, wear an N95 respirator and avoid peak congestion corridors between 8:00 AM – 10:00 AM.

**Why It Matters:**
Distinguishing personal exposure reduction (wearing a mask) from environmental emission reduction (taking the metro) is crucial. Collective transit adoption lowers nitrogen dioxide and soot for the whole urban basin.

**Precautionary Notes:**
Carpooling with colleagues or neighbors is a practical intermediate step when public transit routes are limited.`;
  }

  return `### Environmental Guidance for **${city}** (AQI ${aqi} · ${category})

**Current Situation:** Ambient PM2.5 is currently **${pm25} µg/m³**. Winter atmospheric conditions create boundary inversions that trap vehicular emissions close to street level.

**Recommended Actions:**
1. **Adjust Activity Windows:** Plan outdoor commutes or workouts for the afternoon when sunlight disperses ground-level smog.
2. **Personal Protection:** Wear a certified N95 or FFP2 respirator along busy roadways.
3. **Home Air Shield:** Keep residential windows sealed during peak hours and run a HEPA air cleaner on automatic mode.
4. **Sustainable Transit:** Prefer electric metro or public bus to reduce your carbon and particulate footprint.

**Why It Matters:**
Sub-2.5-micron particles penetrate deep into bronchial branches and enter the bloodstream, triggering systemic inflammatory responses. Preventive lifestyle adaptation mitigates up to 70% of acute exposure.

**Precautionary Notes:**
Sensitive groups, asthmatic individuals, and young children should observe strict exposure limits. Always heed official local municipal health bulletins.`;
}

// 2. POST /api/chat: Conversational AI Air Quality Assistant powered by Gemini
app.post(
  '/api/chat',
  rateLimiter(30, 60000),
  async (req: Request, res: Response): Promise<Response> => {
    try {
      const body = req.body as ChatRequestBody;
      const rawMessage = body.message;

      if (!rawMessage || typeof rawMessage !== 'string' || rawMessage.trim().length === 0) {
        return res.status(400).json({ error: 'Message is required and must be a non-empty string.' });
      }

      const message = sanitizeInputString(rawMessage, 1000);
      const envInfo = body.environmentalContext || {};
      const profile = body.userProfile || {};

      const systemPrompt = `You are BreatheWise AI, an environmental awareness and air-quality guidance assistant.
Your responsibility is to help families and communities understand air pollution and make informed daily decisions.
You are given the following verified live environmental data from the user's dashboard:
- Location: ${envInfo.city || 'Unknown'} (${envInfo.latitude || 'N/A'}, ${envInfo.longitude || 'N/A'})
- Indian CPCB AQI: ${envInfo.aqiIndian ?? 'N/A'} (${envInfo.categoryIndian ?? 'N/A'})
- US EPA AQI: ${envInfo.aqiUs ?? 'N/A'}
- PM2.5: ${envInfo.pm25 ? envInfo.pm25 + ' µg/m³' : 'N/A'}
- PM10: ${envInfo.pm10 ? envInfo.pm10 + ' µg/m³' : 'N/A'}
- Temperature: ${envInfo.temperature ? envInfo.temperature + '°C' : 'N/A'}
- Humidity: ${envInfo.humidity ? envInfo.humidity + '%' : 'N/A'}
- Weather Condition: ${envInfo.weatherCondition || 'N/A'}
- Data Source: ${envInfo.source || 'Open-Meteo & CAMS'}

User Profile & Lifestyle:
- Status: ${profile.occupation || 'Standard Commuter'}
- Typical Travel Method: ${profile.travelMethod || 'Public Transit'}
- Household Vulnerability: ${profile.householdType || 'General Public'}
- Preferred Workout: ${profile.workoutPreference || 'Evening'}

Guidelines you MUST strictly follow:
1. Use the actual environmental information provided above. Never invent AQI values, pollution measurements, or weather information.
2. Generate clear, personalized, practical suggestions.
3. Explain WHY each recommendation matters.
4. Distinguish personal exposure reduction (e.g. wearing well-fitted N95/FFP2 respirators, air purifier with HEPA, avoiding rush hour) from environmental emission reduction (e.g. taking metro/bus, carpooling, avoiding open burning).
5. Do NOT make medical diagnoses or guarantee health outcomes.
6. For severe pollution conditions (AQI > 250 or PM2.5 > 120 µg/m³), explicitly advise following official local public health advisories and cautioning vulnerable groups (children, elderly, asthmatics).
7. Do not claim ordinary houseplants replace mechanical HEPA air filtration.
8. If any information is missing or requested for an unknown area, state the limitation clearly.
9. Format your responses with clean, organized markdown:
   - Brief direct answer
   - **Recommended Actions**
   - **Why It Matters**
   - **Precautionary Notes**`;

      if (!ai) {
        return res.json({ reply: generateContextualChatReply(message, envInfo, profile) });
      }

      interface GenAIContentItem {
        role: 'user' | 'model';
        parts: Array<{ text: string }>;
      }

      const contents: GenAIContentItem[] = [];
      if (Array.isArray(body.history) && body.history.length > 0) {
        const recentHistory = body.history.slice(-6);
        for (const h of recentHistory) {
          if (h && typeof h.text === 'string') {
            contents.push({
              role: h.role === 'assistant' ? 'model' : 'user',
              parts: [{ text: sanitizeInputString(h.text, 500) }],
            });
          }
        }
      }
      contents.push({
        role: 'user',
        parts: [{ text: message }],
      });

      let timer: NodeJS.Timeout | undefined;
      const timeoutPromise = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Chat generation timeout')), 15000);
      });

      const aiPromise = ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents,
        config: {
          systemInstruction: systemPrompt,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      let reply = '';
      try {
        const response = await Promise.race([aiPromise, timeoutPromise]);
        if (timer) clearTimeout(timer);
        if (response && response.text) {
          reply = response.text;
        }
      } catch {
        if (timer) clearTimeout(timer);
        reply = generateContextualChatReply(message, envInfo, profile);
      }

      if (!reply) {
        reply = generateContextualChatReply(message, envInfo, profile);
      }

      return res.json({ reply });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unknown error';
      return res.status(500).json({
        error: 'Failed to process AI chat. ' + msg,
      });
    }
  }
);

// Helper to generate a tailored deterministic routine matching user profile and conditions
function generateStructuredRoutine(
  profile: Partial<UserProfile>,
  aqi: number,
  category: string,
  _pm25: number,
  city: string
): RoutinePlan {
  const isSevere = aqi > 250;
  const isPoor = aqi > 150;
  const isMorningWorkout = (profile.workoutPreference || '').toLowerCase().includes('morning');
  const isTransit =
    (profile.travelMethod || '').toLowerCase().includes('metro') ||
    (profile.travelMethod || '').toLowerCase().includes('bus');
  const isVulnerable =
    (profile.householdType || '').toLowerCase().includes('children') ||
    (profile.householdType || '').toLowerCase().includes('elderly') ||
    (profile.householdType || '').toLowerCase().includes('asthmatic');

  return {
    summary: `Strategic air protection plan for ${city} at AQI ${aqi} (${category}): prioritize indoor air filtration and shift outdoor exertion away from morning thermal smog traps.`,
    smogRiskLevel: isSevere ? 'Severe' : isPoor ? 'High' : 'Moderate',
    morning: [
      {
        id: 'm1',
        title: isSevere ? 'Strict Window Envelope Seal' : 'Morning Air Quality & Ventilation Check',
        action: isSevere
          ? 'Keep all home and bedroom windows tightly closed. Ground-level temperature inversion holds traffic exhaust near the surface until noon.'
          : 'Check live AQI before opening windows; keep windows closed during rush hour (7:00 AM – 10:00 AM) when commuter emissions peak.',
        reason:
          'Nocturnal radiational cooling creates an atmospheric lid that traps PM2.5 within the lowest 50 meters of the urban boundary layer.',
        isEcoFriendly: false,
      },
      {
        id: 'm2',
        title: isTransit ? 'Protected Transit Commute' : 'Low-Emission Travel Strategy',
        action: isTransit
          ? `Proceed with ${profile.travelMethod || 'Public Transit'}; wear a certified, well-fitted N95/FFP2 respirator while walking and waiting at boarding platforms.`
          : 'Switch to enclosed public rail or electric bus to reduce direct tailpipe exhaust inhalation and prevent additional vehicular emissions.',
        reason:
          'Public transit drastically reduces per-commuter soot discharge while respirators block microscopic sub-2.5-micron aerosols.',
        isEcoFriendly: true,
      },
      ...(isMorningWorkout
        ? [
            {
              id: 'm3',
              title: 'Indoor Workout Re-route',
              action:
                'Shift cardiovascular training indoors into a room with an operating True-HEPA air purifier. Avoid outdoor jogging.',
              reason:
                'Cardio exertion increases ventilation rate by 500-1000%, exponentially multiplying fine particle deposition deep in bronchioles.',
              isEcoFriendly: false,
            },
          ]
        : []),
    ],
    afternoon: [
      {
        id: 'a1',
        title: 'Midday Atmospheric Inversion Lifting Window',
        action:
          'Between 1:30 PM and 3:30 PM, solar radiation lifts the boundary layer. If outdoor PM2.5 drops, run a 15-minute cross-ventilation, then seal and filter.',
        reason:
          'Solar thermal updrafts temporarily disperse particulate concentration before evening cooling re-traps emissions.',
        isEcoFriendly: false,
      },
      {
        id: 'a2',
        title: 'Workplace & Kitchen Air Optimization',
        action:
          'Wipe desks with a damp microfiber cloth instead of dry dusting; ensure range hood exhaust fans run on high during any cooking.',
        reason:
          'Cooking oil smoke and resuspension of settled dust are the primary indoor contributors to dangerous PM2.5 spikes.',
        isEcoFriendly: true,
      },
    ],
    evening: [
      {
        id: 'e1',
        title: (profile.workoutPreference || '').toLowerCase().includes('evening')
          ? 'Filtered Indoor Evening Workout'
          : 'Evening Smog Defense',
        action: isSevere
          ? 'Stay indoors. Evening rush-hour traffic coincides with rapid atmospheric cooling, spiking roadside particulate density.'
          : 'Exercise in a filtered indoor space. Keep window seals locked as ground temperatures drop.',
        reason:
          'The nocturnal boundary layer begins contracting around sunset, capturing commuter soot directly at head height.',
        isEcoFriendly: false,
      },
      {
        id: 'e2',
        title: 'Bedroom Sanctuary Air Cleanse',
        action:
          'Turn bedroom HEPA purifier to continuous sleep mode 30 minutes before sleep with doors closed; change into fresh indoor clothing.',
        reason:
          'Removes commute-borne particulate soot from clothing and maintains sleeping PM2.5 below WHO 15 µg/m³ clean air standards.',
        isEcoFriendly: true,
      },
      ...(isVulnerable
        ? [
            {
              id: 'e3',
              title: 'Sensitive Household Respiratory Check',
              action: `Review respiratory comfort for ${profile.householdType || 'sensitive members'}. Ensure clean filtered air is active throughout the night.`,
              reason:
                'Sub-micron soot causes delayed bronchial inflammation that frequently peaks during nocturnal sleep cycles.',
              isEcoFriendly: false,
            },
          ]
        : []),
    ],
  };
}

// 3. POST /api/routine/generate: Personalized Daily Routine Planner
app.post(
  '/api/routine/generate',
  rateLimiter(30, 60000),
  async (req: Request, res: Response): Promise<Response> => {
    try {
      const body = req.body as RoutineRequestBody;
      const envInfo = body.environmentalContext || {};
      const profile = body.userProfile || {};

      const aqi = envInfo.aqiIndian || envInfo.aqiUs || 150;
      const category = envInfo.categoryIndian || 'Moderate';
      const pm25 = envInfo.pm25 || 80;
      const city = sanitizeInputString(envInfo.city || 'your area', 100);

      const fallbackPlan = generateStructuredRoutine(profile, aqi, category, pm25, city);

      if (!ai) {
        return res.json(fallbackPlan);
      }

      try {
        const prompt = `Generate a personalized 3-part daily routine plan (Morning, Afternoon, Evening) for a resident in ${city} with current AQI ${aqi} (${category}, PM2.5: ${pm25} µg/m³).
User lifestyle details:
- Status: ${profile.occupation || 'Working professional'}
- Travel Method: ${profile.travelMethod || 'Public Transit'}
- Preferred Exercise: ${profile.workoutPreference || 'Morning'}
- Household Sensitivity: ${profile.householdType || 'General'}

Return a valid JSON object matching this schema:
{
  "summary": "Short 1-2 sentence overview of today's air quality strategy",
  "smogRiskLevel": "Low" | "Moderate" | "High" | "Severe",
  "morning": [
    { "id": "m1", "title": "short task name", "action": "concrete practical recommendation", "reason": "why it matters", "isEcoFriendly": true }
  ],
  "afternoon": [
    { "id": "a1", "title": "short task name", "action": "concrete practical recommendation", "reason": "why it matters", "isEcoFriendly": true }
  ],
  "evening": [
    { "id": "e1", "title": "short task name", "action": "concrete practical recommendation", "reason": "why it matters", "isEcoFriendly": true }
  ]
}`;

        let timer: NodeJS.Timeout | undefined;
        const timeoutPromise = new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error('Gemini generation timeout')), 15000);
        });

        const aiPromise = ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: prompt,
          config: {
            responseMimeType: 'application/json',
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            systemInstruction:
              'You are an environmental epidemiologist. Return valid JSON only adhering strictly to the schema provided.',
          },
        });

        try {
          const response = await Promise.race([aiPromise, timeoutPromise]);
          if (timer) clearTimeout(timer);
          let rawText = (response.text || '').trim();
          if (rawText.startsWith('```')) {
            rawText = rawText.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();
          }

          const parsed = JSON.parse(rawText) as RoutinePlan;
          if (parsed && Array.isArray(parsed.morning) && Array.isArray(parsed.afternoon)) {
            return res.json(parsed);
          }
          return res.json(fallbackPlan);
        } catch {
          if (timer) clearTimeout(timer);
          return res.json(fallbackPlan);
        }
      } catch {
        return res.json(fallbackPlan);
      }
    } catch {
      return res.json(generateStructuredRoutine({}, 150, 'Moderate', 80, 'your area'));
    }
  }
);

// Helper to generate a tailored deterministic health advisory matching current conditions
function generateStructuredHealthAdvisory(
  profile: Partial<UserProfile>,
  aqi: number,
  category: string,
  pm25: number,
  city: string
): HealthAdvisoryResponse {
  const isSevere = aqi > 250;
  const isHigh = aqi > 150;
  const isModerate = aqi > 100;
  const overallRisk = isSevere ? 'Severe' : isHigh ? 'High' : isModerate ? 'Moderate' : 'Low';
  const workout = (profile.workoutPreference || '').toLowerCase();
  const household = (profile.householdType || '').toLowerCase();

  return {
    summary: isSevere
      ? `Severe smog inversion detected in ${city}. Ultrafine PM2.5 is concentrated at surface level. Mandatory respiratory precautions apply.`
      : isHigh
      ? `Air quality is unhealthy in ${city} (AQI ${aqi}). Fine particulate soot requires sealed indoor protection and modified cardio routines.`
      : isModerate
      ? `Moderate air quality in ${city}. Vulnerable groups should limit prolonged outdoor exertion during peak rush hours.`
      : `Air quality in ${city} is satisfactory (AQI ${aqi}). Optimal conditions for normal outdoor activities and natural home ventilation.`,
    overallRisk,
    lifestyleFocus: household.includes('children')
      ? 'Customized for families with young children (higher inhalation volume per kg body weight)'
      : household.includes('elderly')
      ? 'Customized for senior family members (cardiopulmonary preservation)'
      : household.includes('asthmatic')
      ? 'Customized for asthmatic / chronic bronchial sensitivity'
      : 'Customized for everyday urban commuters and active residents',
    tiers: [
      {
        id: 'tier-resp',
        category: 'respiratory',
        title: 'Respiratory Protection & Masking',
        badge: isSevere
          ? 'Certified N95/FFP2 Mandatory'
          : isHigh
          ? 'N95/FFP2 Recommended'
          : 'Optional / Low Risk',
        action:
          isHigh || isSevere
            ? 'Wear a certified particulate respirator (N95, KN95, or FFP2) with an airtight nasal seal whenever outdoors. Standard cloth or surgical masks leak up to 70% of fine sub-micron soot.'
            : 'Particulate masking is generally optional, but recommended when commuting along high-density diesel truck routes.',
        reason:
          'PM2.5 particles are 30 times smaller than human hair and bypass upper airway cilia directly into bronchial alveoli.',
        priority: isHigh || isSevere ? 'high' : 'low',
      },
      {
        id: 'tier-vent',
        category: 'ventilation',
        title: 'Indoor Air & Ventilation Timing',
        badge: isSevere
          ? 'Strictly Sealed 24/7'
          : isHigh
          ? 'Midday 15-Min Window Only'
          : 'Safe to Ventilate',
        action: isSevere
          ? 'Keep building envelopes tightly sealed. Run continuous True-HEPA air purification on medium/high speed in primary rooms.'
          : isHigh
          ? 'Avoid opening windows in early morning and late night. If cross-ventilation is needed, limit to 1:30 PM – 3:30 PM when solar warming lifts the boundary layer.'
          : 'Open windows during clean afternoon hours to flush out exhaled carbon dioxide and replenish indoor oxygen.',
        reason:
          'Winter temperature inversions form at dawn and dusk, creating a cold lid that traps combustion soot directly at street level.',
        priority: isSevere ? 'high' : isHigh ? 'medium' : 'low',
      },
      {
        id: 'tier-exer',
        category: 'exertion',
        title: 'Physical Activity & Cardio Adaptation',
        badge: isSevere
          ? 'Cancel Outdoor Exercise'
          : isHigh
          ? 'Shift Workouts Indoors'
          : 'Full Outdoor Cardio Safe',
        action: isSevere
          ? 'Cancel all outdoor running, cycling, and strenuous exercise. Shift cardio routines to indoor spaces equipped with operating HEPA filtration.'
          : isHigh
          ? workout.includes('morning')
            ? 'Avoid morning outdoor jogging. Shift cardiovascular exertion indoors to prevent inhaling concentrated nocturnal inversion smog.'
            : 'Reduce prolonged cardio duration outdoors; avoid busy highway corridors during peak transit hours.'
          : 'Outdoor running, cycling, and sports are safe for all fitness levels under current atmospheric conditions.',
        reason:
          'Vigorous exercise increases minute ventilation by 5x to 10x, forcing fine particles deep into pulmonary capillary beds.',
        priority: isHigh || isSevere ? 'high' : 'low',
      },
      {
        id: 'tier-house',
        category: 'household',
        title: 'Household & Sensitive Group Care',
        badge:
          household.includes('children') ||
          household.includes('elderly') ||
          household.includes('asthmatic')
            ? 'High Sensitivity Alert'
            : 'Standard Baseline',
        action: household.includes('children')
          ? 'Children breathe 50% more air per pound of body weight than adults. Keep play indoors during high smog episodes and ensure school rooms use air cleaners.'
          : household.includes('elderly')
          ? 'Seniors should avoid sudden thermal transitions and keep prescribed cardiopulmonary medications easily accessible.'
          : household.includes('asthmatic')
          ? 'Keep rescue inhalers accessible. Ensure bedroom humidity is kept in the 40-50% sweet spot to avoid airway irritation.'
          : 'Maintain general hydration, wash eyes and face with cool water after commuting, and minimize indoor combustion (candles, incense, frying).',
        reason:
          'Children, seniors, and individuals with reactive airways experience heightened acute inflammatory responses to fine PM2.5 and NO2.',
        priority: isSevere || isHigh ? 'high' : 'medium',
      },
    ],
    generatedAt: new Date().toISOString(),
  };
}

// 4. POST /api/health-advisory: Context-aware personalized health recommendations
app.post(
  '/api/health-advisory',
  rateLimiter(30, 60000),
  async (req: Request, res: Response): Promise<Response> => {
    try {
      const body = req.body as HealthAdvisoryRequestBody;
      const envInfo = body.environmentalContext || {};
      const profile = body.userProfile || {};

      const aqi = envInfo.aqiIndian || envInfo.aqiUs || 150;
      const category = envInfo.categoryIndian || 'Moderate';
      const pm25 = envInfo.pm25 || 80;
      const city = sanitizeInputString(envInfo.city || 'your area', 100);

      const fallbackAdvisory = generateStructuredHealthAdvisory(profile, aqi, category, pm25, city);

      if (!ai) {
        return res.json(fallbackAdvisory);
      }

      try {
        const prompt = `Generate a personalized, medically accurate environmental health advisory for a resident in ${city} with current AQI ${aqi} (${category}, PM2.5: ${pm25} µg/m³, Temp: ${envInfo.temperature || 20}°C, Humidity: ${envInfo.humidity || 60}%).
User Profile:
- Occupation: ${profile.occupation || 'Resident'}
- Travel Mode: ${profile.travelMethod || 'Public Transit'}
- Workout Habit: ${profile.workoutPreference || 'Evening'}
- Household Sensitivity: ${profile.householdType || 'General Public'}

Return a valid JSON object matching this exact schema:
{
  "summary": "1-2 sentence clinical-grade summary diagnosing today's atmospheric threat level and primary exposure vector",
  "overallRisk": "Low" | "Moderate" | "High" | "Severe" | "Critical",
  "lifestyleFocus": "Short 1-sentence note on why this advice is specifically tailored to their household or workout habits",
  "tiers": [
    {
      "id": "tier-resp",
      "category": "respiratory",
      "title": "Respiratory Protection & Masking",
      "badge": "Short badge text (e.g. N95 Mandatory, FFP2 Recommended, Optional)",
      "action": "Concrete practical recommendation on mask type and seal checking",
      "reason": "Scientific explanation of particle penetration and filtration physics",
      "priority": "high" | "medium" | "low"
    },
    {
      "id": "tier-vent",
      "category": "ventilation",
      "title": "Indoor Air & Ventilation Timing",
      "badge": "Short badge text (e.g. Seal Windows, 1:30-3:30 PM Window)",
      "action": "Concrete instructions on window management and HEPA filtration",
      "reason": "Explanation of thermal inversion layer diurnal dynamics",
      "priority": "high" | "medium" | "low"
    },
    {
      "id": "tier-exer",
      "category": "exertion",
      "title": "Physical Activity & Cardio Adaptation",
      "badge": "Short badge text (e.g. Indoor Gym Only, Safe for Outdoor Cardio)",
      "action": "Guidance on modifying workout timing and intensity for their preference (${profile.workoutPreference || 'Evening'})",
      "reason": "Explanation of alveolar particle deposition at elevated minute ventilation rates",
      "priority": "high" | "medium" | "low"
    },
    {
      "id": "tier-house",
      "category": "household",
      "title": "Household & Sensitive Group Care",
      "badge": "Short badge text (e.g. Pediatric Alert, Senior Care, Standard)",
      "action": "Tailored guidance specifically for ${profile.householdType || 'General Population'}",
      "reason": "Vulnerability physiology explanation",
      "priority": "high" | "medium" | "low"
    }
  ]
}`;

        let timer: NodeJS.Timeout | undefined;
        const timeoutPromise = new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error('Health advisory Gemini timeout')), 15000);
        });

        const aiPromise = ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: prompt,
          config: {
            responseMimeType: 'application/json',
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            systemInstruction:
              'You are an environmental epidemiologist and pulmonologist. Return valid JSON only adhering strictly to the schema provided. Prioritize safety, factual accuracy, and clear distinctions between personal exposure reduction and emission reduction.',
          },
        });

        try {
          const response = await Promise.race([aiPromise, timeoutPromise]);
          if (timer) clearTimeout(timer);
          let rawText = (response.text || '').trim();
          if (rawText.startsWith('```')) {
            rawText = rawText.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();
          }

          const parsed = JSON.parse(rawText) as HealthAdvisoryResponse;
          if (parsed && Array.isArray(parsed.tiers) && parsed.tiers.length >= 3) {
            return res.json({
              ...parsed,
              generatedAt: new Date().toISOString(),
            });
          }
          return res.json(fallbackAdvisory);
        } catch {
          if (timer) clearTimeout(timer);
          return res.json(fallbackAdvisory);
        }
      } catch {
        return res.json(fallbackAdvisory);
      }
    } catch {
      return res.json(generateStructuredHealthAdvisory({}, 150, 'Moderate', 80, 'your area'));
    }
  }
);

// Vite middleware in dev or static files in production
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.resolve(__dirname, 'dist')));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.resolve(__dirname, 'dist', 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`BreatheWise server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err: unknown) => {
  console.error('Server startup error:', err);
});
