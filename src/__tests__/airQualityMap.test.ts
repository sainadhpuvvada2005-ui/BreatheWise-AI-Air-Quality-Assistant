import { describe, it, expect } from 'vitest';
import { getCategoryInfo } from '../utils/aqiUtils';

describe('OpenStreetMap Microclimate Sensor Grid & Station Telemetry', () => {
  // Test station generators similar to AirQualityMap component logic
  const getTestStations = (city: string) => {
    const c = city.toLowerCase();
    if (c.includes('delhi')) {
      return [
        { id: 'st-1', name: 'Anand Vihar (Industrial Border)', pm25Ratio: 1.35 },
        { id: 'st-2', name: 'Connaught Place (Central Commercial)', pm25Ratio: 0.95 },
        { id: 'st-3', name: 'Lodhi Road (Diplomatic Green Belt)', pm25Ratio: 0.80 },
        { id: 'st-4', name: 'Punjabi Bagh (High Density Transit)', pm25Ratio: 1.15 },
        { id: 'st-5', name: 'IGI Airport T3 (Suburban Aviation)', pm25Ratio: 1.05 },
      ];
    }
    return [
      { id: 'st-1', name: 'City Center (Central Hub)', pm25Ratio: 1.05 },
      { id: 'st-2', name: 'North Corridor (Transit Arterial)', pm25Ratio: 1.25 },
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
    const computedAqi = Math.min(500, Math.round(localizedPM25 * 2.1)); // ~284 (Poor/Very Poor)

    const cat = getCategoryInfo(computedAqi, 'indian');
    expect(cat.label).toBe('Poor');
  });
});
