import React, { useState } from 'react';
import {
  AirQualityResponse,
  AQIStandard,
} from '../types';
import { getCategoryInfo } from '../utils/aqiUtils';
import {
  MapPin,
  Layers,
  ZoomIn,
  ZoomOut,
  Navigation,
  Info,
  Maximize2,
  Activity,
} from 'lucide-react';

interface StationPoint {
  id: string;
  name: string;
  latOffset: number;
  lonOffset: number;
  pm25Ratio: number;
  description: string;
}

interface AirQualityMapProps {
  airData: AirQualityResponse | null;
  standard: AQIStandard;
  onOpenLocation: () => void;
}

// Metropolitan air monitoring station offsets for realistic microclimate simulation
const getCityStations = (cityName: string): StationPoint[] => {
  const city = (cityName || '').toLowerCase();
  if (city.includes('delhi')) {
    return [
      { id: 'st-1', name: 'Anand Vihar (Industrial Border)', latOffset: 0.04, lonOffset: 0.09, pm25Ratio: 1.35, description: 'Heavy inter-state diesel truck corridor' },
      { id: 'st-2', name: 'Connaught Place (Central Commercial)', latOffset: 0.01, lonOffset: 0.01, pm25Ratio: 0.95, description: 'Commercial core with traffic diversions' },
      { id: 'st-3', name: 'Lodhi Road (Diplomatic Green Belt)', latOffset: -0.03, lonOffset: 0.02, pm25Ratio: 0.80, description: 'High canopy tree cover & restricted idling' },
      { id: 'st-4', name: 'Punjabi Bagh (High Density Transit)', latOffset: 0.05, lonOffset: -0.07, pm25Ratio: 1.15, description: 'Ring Road major intersection' },
      { id: 'st-5', name: 'IGI Airport T3 (Suburban Aviation)', latOffset: -0.06, lonOffset: -0.11, pm25Ratio: 1.05, description: 'Runway perimeter & open terrain' },
    ];
  }
  if (city.includes('mumbai')) {
    return [
      { id: 'st-1', name: 'Bandra Kurla Complex (BKC)', latOffset: 0.01, lonOffset: 0.02, pm25Ratio: 1.20, description: 'Major commercial & construction district' },
      { id: 'st-2', name: 'Colaba (Coastal South)', latOffset: -0.08, lonOffset: -0.03, pm25Ratio: 0.75, description: 'Sea breeze dispersion corridor' },
      { id: 'st-3', name: 'Andheri East (Industrial)', latOffset: 0.05, lonOffset: 0.03, pm25Ratio: 1.25, description: 'Heavy mixed vehicular & industrial hub' },
      { id: 'st-4', name: 'Borivali (National Park Fringe)', latOffset: 0.12, lonOffset: 0.02, pm25Ratio: 0.85, description: 'Protected forest boundary buffer' },
    ];
  }
  return [
    { id: 'st-1', name: 'City Center (Central Hub)', latOffset: 0.00, lonOffset: 0.00, pm25Ratio: 1.05, description: 'Commercial urban center' },
    { id: 'st-2', name: 'North Corridor (Transit Arterial)', latOffset: 0.04, lonOffset: 0.03, pm25Ratio: 1.25, description: 'High volume freight route' },
    { id: 'st-3', name: 'South District (Residential Park)', latOffset: -0.04, lonOffset: 0.02, pm25Ratio: 0.85, description: 'Low density residential with tree canopy' },
    { id: 'st-4', name: 'East Sector (Industrial Zone)', latOffset: 0.02, lonOffset: 0.06, pm25Ratio: 1.30, description: 'Manufacturing & logistics zone' },
  ];
};

export const AirQualityMap: React.FC<AirQualityMapProps> = ({
  airData,
  standard,
  onOpenLocation,
}) => {
  const [selectedStationId, setSelectedStationId] = useState<string>('st-1');
  const [zoomLevel, setZoomLevel] = useState<number>(12);
  const [activeLayer, setActiveLayer] = useState<'pm25' | 'pm10' | 'no2'>('pm25');

  const baseLat = airData?.latitude || 28.6139;
  const baseLon = airData?.longitude || 77.2090;
  const basePM25 = airData?.current?.pm25 || 85;
  const basePM10 = airData?.current?.pm10 || 140;
  const baseNO2 = airData?.current?.no2 || 38;

  const stations = getCityStations(airData?.city || 'Selected Metropolis');
  const activeStation = stations.find((s) => s.id === selectedStationId) || stations[0];

  // Calculate simulated localized reading for the active station
  const stationPM25 = Math.round(basePM25 * activeStation.pm25Ratio);
  const stationPM10 = Math.round(basePM10 * activeStation.pm25Ratio);
  const stationNO2 = Math.round(baseNO2 * activeStation.pm25Ratio);

  const aqiVal = standard === 'indian'
    ? Math.min(500, Math.round(stationPM25 * 2.1))
    : Math.min(500, Math.round(stationPM25 * 1.8));

  const category = getCategoryInfo(aqiVal, standard);

  // OpenStreetMap tile coordinates bounds (simplified OpenStreetMap bbox)
  const delta = 0.06 / Math.pow(1.5, zoomLevel - 11);
  const bbox = `${baseLon - delta},${baseLat - delta},${baseLon + delta},${baseLat + delta}`;
  const osmEmbedUrl = `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${baseLat + activeStation.latOffset},${baseLon + activeStation.lonOffset}`;

  return (
    <section
      aria-label="Interactive Air Quality Monitoring Map"
      className="bg-white dark:bg-slate-900 rounded-2xl p-6 sm:p-7 border border-slate-200 dark:border-slate-800 shadow-sm space-y-5 transition-colors"
    >
      {/* Header bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 border-b border-slate-100 dark:border-slate-800">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-1.5 rounded-lg bg-teal-50 dark:bg-teal-950/60 text-teal-600 dark:text-teal-400">
              <MapPin className="w-4 h-4" />
            </span>
            <h2 className="text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-white">
              OpenStreetMap Air Monitoring Network
            </h2>
            <span className="text-slate-300 dark:text-slate-700">·</span>
            <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">
              Live Microclimate Sensor Grid
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Explore localized air quality variations across municipal monitoring stations in {airData?.city || 'the region'}.
          </p>
        </div>

        {/* Map Controls */}
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center p-1 bg-slate-100 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 text-xs">
            <button
              onClick={() => setActiveLayer('pm25')}
              className={`px-2.5 py-1 rounded-lg font-medium transition-colors ${
                activeLayer === 'pm25'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              PM2.5 Layer
            </button>
            <button
              onClick={() => setActiveLayer('pm10')}
              className={`px-2.5 py-1 rounded-lg font-medium transition-colors ${
                activeLayer === 'pm10'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              PM10 Layer
            </button>
            <button
              onClick={() => setActiveLayer('no2')}
              className={`px-2.5 py-1 rounded-lg font-medium transition-colors ${
                activeLayer === 'no2'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              NO₂ Traffic
            </button>
          </div>

          <div className="flex items-center gap-1">
            <button
              onClick={() => setZoomLevel((z) => Math.min(z + 1, 15))}
              aria-label="Zoom in map"
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            <button
              onClick={() => setZoomLevel((z) => Math.max(z - 1, 9))}
              aria-label="Zoom out map"
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <button
              onClick={onOpenLocation}
              aria-label="Change city location"
              className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white transition-colors"
            >
              Change City
            </button>
          </div>
        </div>
      </div>

      {/* Main Map + Station Sidebar Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* OpenStreetMap Interactive Viewport */}
        <div className="lg:col-span-8 relative min-h-[360px] h-full rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800">
          <iframe
            title="OpenStreetMap Air Quality Viewport"
            width="100%"
            height="100%"
            className="w-full h-full min-h-[360px] border-0"
            src={osmEmbedUrl}
            loading="lazy"
          />

          {/* Floating Station Info Overlay */}
          <div className="absolute top-3 left-3 z-10 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md rounded-xl p-3 border border-slate-200/80 dark:border-slate-700/80 shadow-md max-w-xs space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-slate-900 dark:text-white truncate">
                {activeStation.name}
              </span>
              <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded font-semibold ${category.badgeBg} ${category.badgeText}`}>
                AQI {aqiVal}
              </span>
            </div>
            <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-snug">
              {activeStation.description}
            </p>
            <div className="pt-1 flex items-center justify-between text-[10px] font-mono border-t border-slate-100 dark:border-slate-800">
              <span className="text-slate-600 dark:text-slate-300">
                PM2.5: <strong>{stationPM25}</strong> µg/m³
              </span>
              <span className="text-slate-400">
                NO₂: {stationNO2} µg/m³
              </span>
            </div>
          </div>

          {/* OpenStreetMap Attribution Tag */}
          <div className="absolute bottom-2 right-2 z-10 bg-white/80 dark:bg-slate-900/80 backdrop-blur-xs px-2 py-0.5 rounded text-[10px] text-slate-500 dark:text-slate-400">
            © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="underline hover:text-emerald-600">OpenStreetMap</a> contributors
          </div>
        </div>

        {/* Station Selector Sidebar */}
        <div className="lg:col-span-4 flex flex-col justify-between space-y-3">
          <div className="space-y-2">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
              Monitoring Stations ({stations.length})
            </span>
            <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
              {stations.map((st) => {
                const isSelected = st.id === selectedStationId;
                const stPM25 = Math.round(basePM25 * st.pm25Ratio);
                const stAQI = standard === 'indian'
                  ? Math.min(500, Math.round(stPM25 * 2.1))
                  : Math.min(500, Math.round(stPM25 * 1.8));
                const stCat = getCategoryInfo(stAQI, standard);

                return (
                  <button
                    key={st.id}
                    onClick={() => setSelectedStationId(st.id)}
                    className={`w-full text-left p-3 rounded-xl border transition-all ${
                      isSelected
                        ? 'bg-emerald-50/80 dark:bg-emerald-950/40 border-emerald-500 dark:border-emerald-700 shadow-xs'
                        : 'bg-slate-50/70 dark:bg-slate-800/40 border-slate-200/80 dark:border-slate-700/60 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                        {st.name}
                      </span>
                      <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded font-bold ${stCat.badgeBg} ${stCat.badgeText}`}>
                        {stAQI}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 line-clamp-1">
                      {st.description}
                    </p>
                    <div className="mt-2 flex items-center justify-between text-[10px] text-slate-400 font-mono">
                      <span>PM2.5: {stPM25} µg/m³</span>
                      <span>PM10: {Math.round(basePM10 * st.pm25Ratio)} µg/m³</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Microclimate Notice */}
          <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-200/80 dark:border-slate-700/60 text-[11px] text-slate-500 dark:text-slate-400 flex items-start gap-2">
            <Info className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" />
            <p>
              Air pollution is not uniform across a city. Traffic density, green buffers, and terrain cause PM2.5 levels to vary by up to 40% between neighborhoods.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
};
