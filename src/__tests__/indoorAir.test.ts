import { describe, it, expect } from 'vitest';

describe('Indoor Air Quality (IAQ) Calculations', () => {
  it('calculates CADR (Clean Air Delivery Rate) correctly for 5 ACH', () => {
    // Formula: (roomArea * ceilingHeight * ACH) / 60
    const roomAreaSqFt = 300;
    const ceilingHeightFt = 9;
    const ach = 5; // Air Changes per Hour for smoke / fine soot
    const cadr = Math.round((roomAreaSqFt * ceilingHeightFt * ach) / 60);

    // 300 * 9 * 5 / 60 = 225 CFM
    expect(cadr).toBe(225);
  });

  it('converts metric square meters to square feet accurately for CADR sizing', () => {
    const sqMeters = 25; // standard 25 m² bedroom
    const sqFt = Math.round(sqMeters * 10.7639);
    const ceilingHeightFt = 8.5;
    const cadr = Math.round((sqFt * ceilingHeightFt * 5) / 60);

    expect(sqFt).toBe(269);
    expect(cadr).toBeGreaterThan(180);
  });

  it('evaluates indoor air quality status accurately across all tiers', () => {
    const evaluateStatus = (pm: number, co2: number) => {
      if (pm <= 15 && co2 <= 800) return 'Optimal Clean Air Sanctuary';
      if (pm <= 35 && co2 <= 1000) return 'Acceptable Indoor Air';
      if (co2 > 1200 && pm <= 40) return 'Elevated CO2 / Stale Air';
      return 'Elevated Particulate Intrusion';
    };

    expect(evaluateStatus(12, 600)).toBe('Optimal Clean Air Sanctuary');
    expect(evaluateStatus(28, 850)).toBe('Acceptable Indoor Air');
    expect(evaluateStatus(30, 1400)).toBe('Elevated CO2 / Stale Air');
    expect(evaluateStatus(75, 700)).toBe('Elevated Particulate Intrusion');
  });

  it('determines ventilation safety based on indoor vs outdoor PM2.5 and CO2', () => {
    const shouldVentilate = (outdoorPM25: number, indoorCO2: number) => {
      return outdoorPM25 < 60 && indoorCO2 > 900;
    };

    // When outdoor air is smoggy (120 µg/m³), never open windows even if indoor CO2 is high
    expect(shouldVentilate(120, 1100)).toBe(false);

    // When outdoor air is clean (35 µg/m³) and indoor CO2 is elevated (1050 ppm), ventilate!
    expect(shouldVentilate(35, 1050)).toBe(true);

    // When indoor air is already fresh, ventilation is not urgently needed
    expect(shouldVentilate(35, 550)).toBe(false);
  });

  it('evaluates wet cleaning particulate resuspension reduction factor vs dry brooming', () => {
    const baselineDustResuspension = 100; // arbitrary units
    const wetMoppingReduction = 0.85; // 85% less aerosolized dust
    const postCleaningAerosol = baselineDustResuspension * (1 - wetMoppingReduction);

    expect(postCleaningAerosol).toBeCloseTo(15, 2);
  });
});
