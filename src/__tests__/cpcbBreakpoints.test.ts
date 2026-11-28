import { describe, it, expect } from 'vitest';
import { getCategoryInfo, calculateIndianAQI } from '../utils/aqiUtils';

describe('Indian CPCB NAQI Breakpoint Calibration & Standards', () => {
  it('correctly maps CPCB NAQI numerical thresholds to standard categories', () => {
    // 0-50: Good
    expect(getCategoryInfo(0, 'indian').label).toBe('Good');
    expect(getCategoryInfo(35, 'indian').label).toBe('Good');
    expect(getCategoryInfo(50, 'indian').label).toBe('Good');

    // 51-100: Satisfactory
    expect(getCategoryInfo(51, 'indian').label).toBe('Satisfactory');
    expect(getCategoryInfo(75, 'indian').label).toBe('Satisfactory');
    expect(getCategoryInfo(100, 'indian').label).toBe('Satisfactory');

    // 101-200: Moderate
    expect(getCategoryInfo(101, 'indian').label).toBe('Moderate');
    expect(getCategoryInfo(150, 'indian').label).toBe('Moderate');
    expect(getCategoryInfo(200, 'indian').label).toBe('Moderate');

    // 201-300: Poor
    expect(getCategoryInfo(201, 'indian').label).toBe('Poor');
    expect(getCategoryInfo(250, 'indian').label).toBe('Poor');
    expect(getCategoryInfo(300, 'indian').label).toBe('Poor');

    // 301-400: Very Poor
    expect(getCategoryInfo(301, 'indian').label).toBe('Very Poor');
    expect(getCategoryInfo(350, 'indian').label).toBe('Very Poor');
    expect(getCategoryInfo(400, 'indian').label).toBe('Very Poor');

    // 401+: Severe
    expect(getCategoryInfo(401, 'indian').label).toBe('Severe');
    expect(getCategoryInfo(440, 'indian').label).toBe('Severe');
    expect(getCategoryInfo(500, 'indian').label).toBe('Severe');
  });

  it('correctly computes CPCB AQI from PM2.5 concentrations across all linear segments', () => {
    // Segment 1 (0-30 µg/m³ -> 0-50 AQI)
    const res1 = calculateIndianAQI(15, 20);
    expect(res1.aqi).toBe(25);
    expect(res1.category).toBe('Good');

    // Segment 2 (31-60 µg/m³ -> 51-100 AQI)
    const res2 = calculateIndianAQI(45, 60);
    expect(res2.aqi).toBe(75);
    expect(res2.category).toBe('Satisfactory');

    // Segment 3 (61-90 µg/m³ -> 101-200 AQI)
    const res3 = calculateIndianAQI(75, 100);
    expect(res3.aqi).toBe(150);
    expect(res3.category).toBe('Moderate');

    // Segment 4 (91-120 µg/m³ -> 201-300 AQI)
    const res4 = calculateIndianAQI(105, 150);
    expect(res4.aqi).toBe(250);
    expect(res4.category).toBe('Poor');

    // Segment 5 (121-250 µg/m³ -> 301-400 AQI)
    const res5 = calculateIndianAQI(185, 200);
    expect(res5.aqi).toBeGreaterThanOrEqual(301);
    expect(res5.aqi).toBeLessThanOrEqual(400);
    expect(res5.category).toBe('Very Poor');

    // Segment 6 (250+ µg/m³ -> 401-500 AQI)
    const res6 = calculateIndianAQI(315, 450);
    expect(res6.aqi).toBeGreaterThan(400);
    expect(res6.category).toBe('Severe');
  });

  it('correctly identifies primary pollutant when PM10 index exceeds PM2.5', () => {
    // Coarse dust storm scenario: PM10 is proportionally much higher than PM2.5
    const dustStorm = calculateIndianAQI(20, 320); // PM2.5 low, PM10 in Poor tier (~270 AQI)
    expect(dustStorm.primary).toBe('PM10');
    expect(dustStorm.category).toBe('Poor');

    // Combustion smog scenario: PM2.5 dominates
    const winterSmog = calculateIndianAQI(220, 150);
    expect(winterSmog.primary).toBe('PM2.5');
  });

  it('correctly checks mask advisories for Severe pollution episodes', () => {
    const severeCategory = getCategoryInfo(420, 'indian');
    expect(severeCategory.advisories.maskRequired).toBe(true);
    expect(severeCategory.advisories.maskType).toContain('N95');
    expect(severeCategory.colorClass).toContain('purple');
  });

  it('correctly checks optional mask status for Satisfactory vs mandatory for Poor', () => {
    const satisfactory = getCategoryInfo(75, 'indian');
    expect(satisfactory.advisories.maskRequired).toBe(false);

    const poor = getCategoryInfo(240, 'indian');
    expect(poor.advisories.maskRequired).toBe(true);
    expect(poor.advisories.maskType).toContain('N95');
  });
});
