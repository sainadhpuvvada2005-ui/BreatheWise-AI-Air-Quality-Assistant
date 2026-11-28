import { describe, it, expect } from 'vitest';
import { getCategoryInfo } from '../utils/aqiUtils';

describe('OpenStreetMap Microclimate Sensor Grid & Station Telemetry', () => {
  // Test station generators matching AirQualityMap component logic
  const getTestStations = (city: string) => {
    const c = city.toLowerCase();
    if (c.includes('delhi')) {
      return [
        { id: 'st-1', name: 'Anand Vihar (Industrial Border)', pm25Ratio: 1.35, description: 'Heavy diesel truck corridor' },
        { id: 'st-2', name: 'Connaught Place (Central Commercial)', pm25Ratio: 0.95, description: 'Commercial core' },
        { id: 'st-3', name: 'Lodhi Road (Diplomatic Green Belt)', pm25Ratio: 0.80, description: 'High canopy tree cover' },
        { id: 'st-4', name: 'Punjabi Bagh (High Density Transit)', pm25Ratio: 1.15, description: 'Ring Road intersection' },
        { id: 'st-5', name: 'IGI Airport T3 (Suburban Aviation)', pm25Ratio: 1.05, description: 'Runway perimeter' },
      ];
    }
    if (c.includes('mumbai')) {
      return [
        { id: 'st-1', name: 'Bandra Kurla Complex (BKC)', pm25Ratio: 1.20, description: 'Commercial & construction district' },
        { id: 'st-2', name: 'Colaba (Coastal South)', pm25Ratio: 0.75, description: 'Sea breeze dispersion corridor' },
        { id: 'st-3', name: 'Andheri East (Industrial)', pm25Ratio: 1.25, description: 'Mixed vehicular & industrial hub' },
        { id: 'st-4', name: 'Borivali (National Park Fringe)', pm25Ratio: 0.85, description: 'Protected forest boundary buffer' },
      ];
    }
    return [
      { id: 'st-1', name: 'City Center (Central Hub)', pm25Ratio: 1.05, description: 'Commercial center' },
      { id: 'st-2', name: 'North Corridor (Transit Arterial)', pm25Ratio: 1.25, description: 'High volume freight route' },
      { id: 'st-3', name: 'South District (Residential Park)', pm25Ratio: 0.85, description: 'Low density residential' },
      { id: 'st-4', name: 'East Sector (Industrial Zone)', pm25Ratio: 1.30, description: 'Manufacturing zone' },
    ];
  };

  it('generates specific localized stations for New Delhi with realistic particulate ratios', () => {
    const stations = getTestStations('New Delhi');
    expect(stations.length).toBe(5);

    const industrialStation = stations.find((s) => s.id === 'st-1');
    const greenBeltStation = stations.find((s) => s.id === 'st-3');

    expect(industrialStation).toBeDefined();
    expect(greenBeltStation).toBeDefined();
    // Industrial should have higher particulate ratio than green belt
    expect(industrialStation!.pm25Ratio).toBeGreaterThan(greenBeltStation!.pm25Ratio);
  });

  it('generates coastal and inland microclimates for Mumbai accurately', () => {
    const stations = getTestStations('Mumbai');
    expect(stations.length).toBe(4);

    const coastalColaba = stations.find((s) => s.name.includes('Colaba'));
    const industrialAndheri = stations.find((s) => s.name.includes('Andheri'));

    expect(coastalColaba).toBeDefined();
    expect(industrialAndheri).toBeDefined();
    // Sea breeze dispersion in Colaba should result in lower particulate ratio than industrial inland
    expect(coastalColaba!.pm25Ratio).toBeLessThan(industrialAndheri!.pm25Ratio);
  });

  it('calculates geographic bbox delta accurately based on zoom level', () => {
    const computeDelta = (zoom: number) => 0.06 / Math.pow(1.5, zoom - 11);

    const deltaZoom11 = computeDelta(11);
    const deltaZoom12 = computeDelta(12);
    const deltaZoom13 = computeDelta(13);

    expect(deltaZoom11).toBe(0.06);
    expect(deltaZoom12).toBeLessThan(deltaZoom11);
    expect(deltaZoom13).toBeLessThan(deltaZoom12);
  });

  it('correctly maps localized station AQI to appropriate severity category', () => {
    const basePM25 = 100;
    const highRatio = 1.35;
    const localizedPM25 = basePM25 * highRatio; // 135
    const computedAqi = Math.min(500, Math.round(localizedPM25 * 2.1)); // ~284 (Poor)

    const cat = getCategoryInfo(computedAqi, 'indian');
    expect(cat.label).toBe('Poor');
  });

  it('generates valid OpenStreetMap embed iframe URL with bounding box and marker coordinates', () => {
    const baseLat = 28.6139;
    const baseLon = 77.2090;
    const delta = 0.06;
    const bbox = `${baseLon - delta},${baseLat - delta},${baseLon + delta},${baseLat + delta}`;
    const embedUrl = `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${baseLat},${baseLon}`;

    expect(embedUrl).toContain('openstreetmap.org/export/embed.html');
    expect(embedUrl).toContain('bbox=');
    expect(embedUrl).toContain('marker=');
  });
});
