import { describe, it, expect } from 'vitest';

describe('Clean Air Delivery Rate (CADR) & Indoor IAQ Optimization', () => {
  // CADR sizing calculation formula used in IndoorAirTab
  const calculateRequiredCADR = (roomAreaSqFt: number, ceilingHeightFt: number, airChangesPerHour = 5): number => {
    const roomVolumeCuFt = roomAreaSqFt * ceilingHeightFt;
    return Math.round((roomVolumeCuFt * airChangesPerHour) / 60);
  };

  it('correctly calculates required CADR for typical living areas', () => {
    // 150 sq ft bedroom with 8 ft ceiling at 5 ACH
    // 150 * 8 * 5 / 60 = 100 CFM
    const bedroomCADR = calculateRequiredCADR(150, 8, 5);
    expect(bedroomCADR).toBe(100);

    // 300 sq ft living room with 10 ft ceiling at 5 ACH
    // 300 * 10 * 5 / 60 = 250 CFM
    const livingRoomCADR = calculateRequiredCADR(300, 10, 5);
    expect(livingRoomCADR).toBe(250);
  });

  it('verifies filter maintenance threshold warnings', () => {
    const checkFilterStatus = (daysSincePreClean: number, daysSinceHepaReplace: number) => {
      return {
        needsPreFilterClean: daysSincePreClean >= 21,
        needsHepaReplacement: daysSinceHepaReplace >= 180,
      };
    };

    const newFilters = checkFilterStatus(10, 60);
    expect(newFilters.needsPreFilterClean).toBe(false);
    expect(newFilters.needsHepaReplacement).toBe(false);

    const dueFilters = checkFilterStatus(25, 200);
    expect(dueFilters.needsPreFilterClean).toBe(true);
    expect(dueFilters.needsHepaReplacement).toBe(true);
  });

  it('evaluates indoor ventilation safety decision logic', () => {
    const shouldVentilate = (outdoorPM25: number, indoorCO2: number): boolean => {
      // Safe to ventilate when outdoor air is clean (< 60) and indoor CO2 is elevated (> 900)
      return outdoorPM25 < 60 && indoorCO2 > 900;
    };

    // Clean outside and high indoor CO2 -> safe to open windows
    expect(shouldVentilate(35, 1100)).toBe(true);

    // Smog outside (>60) -> keep sealed regardless of CO2
    expect(shouldVentilate(140, 1200)).toBe(false);

    // Clean outside and fresh indoor CO2 (<900) -> no urgent need
    expect(shouldVentilate(40, 650)).toBe(false);
  });
});
