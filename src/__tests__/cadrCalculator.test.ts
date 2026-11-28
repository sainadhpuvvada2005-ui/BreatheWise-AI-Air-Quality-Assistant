import { describe, it, expect } from 'vitest';

describe('Clean Air Delivery Rate (CADR) & Indoor IAQ Optimization', () => {
  // CADR sizing calculation formula used in IndoorAirTab
  const calculateRequiredCADR = (roomAreaSqFt: number, ceilingHeightFt: number, airChangesPerHour = 5): number => {
    const roomVolumeCuFt = roomAreaSqFt * ceilingHeightFt;
    return Math.round((roomVolumeCuFt * airChangesPerHour) / 60);
  };

  it('correctly calculates required CADR for typical living areas at 5 ACH', () => {
    // 150 sq ft bedroom with 8 ft ceiling at 5 ACH: 150 * 8 * 5 / 60 = 100 CFM
    const bedroomCADR = calculateRequiredCADR(150, 8, 5);
    expect(bedroomCADR).toBe(100);

    // 250 sq ft master bedroom with 9 ft ceiling at 5 ACH: 250 * 9 * 5 / 60 = 188 CFM
    const masterSuiteCADR = calculateRequiredCADR(250, 9, 5);
    expect(masterSuiteCADR).toBe(188);

    // 300 sq ft living room with 10 ft ceiling at 5 ACH: 300 * 10 * 5 / 60 = 250 CFM
    const livingRoomCADR = calculateRequiredCADR(300, 10, 5);
    expect(livingRoomCADR).toBe(250);

    // 500 sq ft open studio with 12 ft high ceilings: 500 * 12 * 5 / 60 = 500 CFM
    const studioCADR = calculateRequiredCADR(500, 12, 5);
    expect(studioCADR).toBe(500);
  });

  it('evaluates required CADR across differing Air Changes Per Hour (ACH) targets', () => {
    const area = 200;
    const height = 9;

    const ach3 = calculateRequiredCADR(area, height, 3); // Light particulate load
    const ach5 = calculateRequiredCADR(area, height, 5); // Standard winter smog defense
    const ach6 = calculateRequiredCADR(area, height, 6); // Severe wildfire / intense smoke

    expect(ach3).toBe(90);
    expect(ach5).toBe(150);
    expect(ach6).toBe(180);
    expect(ach6).toBeGreaterThan(ach5);
  });

  it('verifies filter maintenance threshold warnings and degradation calculation', () => {
    const checkFilterStatus = (daysSincePreClean: number, daysSinceHepaReplace: number) => {
      const hepaRemainingPercent = Math.max(0, Math.round(100 - (daysSinceHepaReplace / 180) * 100));
      return {
        needsPreFilterClean: daysSincePreClean >= 21,
        needsHepaReplacement: daysSinceHepaReplace >= 180,
        hepaRemainingPercent,
      };
    };

    const newFilters = checkFilterStatus(10, 60);
    expect(newFilters.needsPreFilterClean).toBe(false);
    expect(newFilters.needsHepaReplacement).toBe(false);
    expect(newFilters.hepaRemainingPercent).toBe(67);

    const dueFilters = checkFilterStatus(25, 200);
    expect(dueFilters.needsPreFilterClean).toBe(true);
    expect(dueFilters.needsHepaReplacement).toBe(true);
    expect(dueFilters.hepaRemainingPercent).toBe(0);
  });

  it('evaluates indoor ventilation safety decision logic based on outdoor PM2.5 and indoor CO2', () => {
    const shouldVentilate = (outdoorPM25: number, indoorCO2: number): boolean => {
      // Safe to ventilate when outdoor air is clean (< 60) and indoor CO2 is elevated (> 900)
      return outdoorPM25 < 60 && indoorCO2 > 900;
    };

    // Clean outside and high indoor CO2 -> safe to open windows
    expect(shouldVentilate(35, 1100)).toBe(true);

    // Smog outside (>60) -> keep sealed regardless of high indoor CO2
    expect(shouldVentilate(140, 1200)).toBe(false);

    // Clean outside and fresh indoor CO2 (<900) -> no urgent need
    expect(shouldVentilate(40, 650)).toBe(false);
  });

  it('validates indoor relative humidity target sweet spot for mucous membrane comfort', () => {
    const checkHumidityTier = (humidity: number): 'too_dry' | 'optimal' | 'too_humid' => {
      if (humidity < 40) return 'too_dry';
      if (humidity <= 55) return 'optimal';
      return 'too_humid';
    };

    expect(checkHumidityTier(30)).toBe('too_dry');
    expect(checkHumidityTier(48)).toBe('optimal');
    expect(checkHumidityTier(72)).toBe('too_humid');
  });
});
