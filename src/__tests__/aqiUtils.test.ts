import { describe, it, expect } from 'vitest';
import {
  INDIAN_AQI_CATEGORIES,
  US_AQI_CATEGORIES,
  getCategoryInfo,
  PRESET_CITIES,
  TRANSIT_MODES,
} from '../utils/aqiUtils';

describe('AQI Utilities & Calculations', () => {
  it('correctly maps Indian AQI categories across all breakpoints', () => {
    // Good: 0 - 50
    const catGood = getCategoryInfo(25, 'indian');
    expect(catGood.label).toBe('Good');
    expect(catGood.advisories.maskRequired).toBe(false);

    // Satisfactory: 51 - 100
    const catSat = getCategoryInfo(75, 'indian');
    expect(catSat.label).toBe('Satisfactory');

    // Moderate: 101 - 200
    const catMod = getCategoryInfo(150, 'indian');
    expect(catMod.label).toBe('Moderate');

    // Poor: 201 - 300
    const catPoor = getCategoryInfo(250, 'indian');
    expect(catPoor.label).toBe('Poor');
    expect(catPoor.advisories.maskRequired).toBe(true);

    // Very Poor: 301 - 400
    const catVeryPoor = getCategoryInfo(350, 'indian');
    expect(catVeryPoor.label).toBe('Very Poor');
    expect(catVeryPoor.advisories.maskRequired).toBe(true);

    // Severe: 401 - 500
    const catSevere = getCategoryInfo(450, 'indian');
    expect(catSevere.label).toBe('Severe');
    expect(catSevere.advisories.maskRequired).toBe(true);
  });

  it('correctly maps US EPA AQI categories', () => {
    const usGood = getCategoryInfo(35, 'us');
    expect(usGood.label).toContain('Good');

    const usModerate = getCategoryInfo(75, 'us');
    expect(usModerate.label).toContain('Moderate');

    const usSensitive = getCategoryInfo(125, 'us');
    expect(usSensitive.label).toContain('Sensitive');

    const usUnhealthy = getCategoryInfo(180, 'us');
    expect(usUnhealthy.label).toContain('Unhealthy');

    const usVeryUnhealthy = getCategoryInfo(250, 'us');
    expect(usVeryUnhealthy.label).toContain('Very Unhealthy');

    const usHazardous = getCategoryInfo(380, 'us');
    expect(usHazardous.label).toContain('Hazardous');
  });

  it('gracefully handles extreme and out-of-range AQI values', () => {
    // AQI > 500 should return most severe category
    const extremeInd = getCategoryInfo(650, 'indian');
    expect(extremeInd.label).toBe('Severe');

    const extremeUs = getCategoryInfo(750, 'us');
    expect(extremeUs.label).toContain('Hazardous');

    // Negative AQI should default to lowest or fallback category
    const negInd = getCategoryInfo(-10, 'indian');
    expect(negInd).toBeDefined();
  });

  it('contains comprehensive global and smog-prone preset cities with valid coordinates', () => {
    expect(PRESET_CITIES.length).toBeGreaterThanOrEqual(10);
    PRESET_CITIES.forEach((city) => {
      expect(city.name.length).toBeGreaterThan(2);
      expect(city.lat).toBeGreaterThanOrEqual(-90);
      expect(city.lat).toBeLessThanOrEqual(90);
      expect(city.lon).toBeGreaterThanOrEqual(-180);
      expect(city.lon).toBeLessThanOrEqual(180);
    });

    const newDelhi = PRESET_CITIES.find((c) => c.name === 'New Delhi');
    expect(newDelhi).toBeDefined();
    expect(newDelhi?.lat).toBeCloseTo(28.6139, 2);
    expect(newDelhi?.lon).toBeCloseTo(77.2090, 2);
    expect(newDelhi?.isSmogProne).toBe(true);

    const london = PRESET_CITIES.find((c) => c.name === 'London');
    expect(london).toBeDefined();
    expect(london?.lat).toBeCloseTo(51.5074, 2);
  });

  it('verifies transit modes and emission factors', () => {
    expect(TRANSIT_MODES.length).toBeGreaterThanOrEqual(7);

    const carPetrol = TRANSIT_MODES.find((m) => m.id === 'car_petrol');
    expect(carPetrol?.factorGramsPerKm).toBe(172);
    expect(carPetrol?.isZeroDirectEmission).toBe(false);

    const metro = TRANSIT_MODES.find((m) => m.id === 'metro_train');
    expect(metro?.factorGramsPerKm).toBe(24);
    expect(metro?.isZeroDirectEmission).toBe(true);

    const activeTransit = TRANSIT_MODES.find((m) => m.id === 'bicycle_walk');
    expect(activeTransit?.factorGramsPerKm).toBe(0);
    expect(activeTransit?.isZeroDirectEmission).toBe(true);
  });
});
