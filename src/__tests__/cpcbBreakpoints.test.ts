import { describe, it, expect } from 'vitest';
import { getCategoryInfo, calculateIndianAQI } from '../utils/aqiUtils';

describe('Indian CPCB NAQI Breakpoint Calibration & Standards', () => {
  it('correctly maps CPCB NAQI numerical thresholds to standard categories', () => {
    // 0-50: Good
    expect(getCategoryInfo(35, 'indian').label).toBe('Good');
    // 51-100: Satisfactory
    expect(getCategoryInfo(75, 'indian').label).toBe('Satisfactory');
    // 101-200: Moderate
    expect(getCategoryInfo(150, 'indian').label).toBe('Moderate');
    // 201-300: Poor
    expect(getCategoryInfo(250, 'indian').label).toBe('Poor');
    // 301-400: Very Poor
    expect(getCategoryInfo(350, 'indian').label).toBe('Very Poor');
    // 401+: Severe
    expect(getCategoryInfo(440, 'indian').label).toBe('Severe');
  });

  it('correctly computes CPCB AQI from PM2.5 concentrations', () => {
    // PM2.5 = 20, PM10 = 30 -> Good (AQI <= 50)
    const resGood = calculateIndianAQI(20, 30);
    expect(resGood.aqi).toBeLessThanOrEqual(50);
    expect(resGood.category).toBe('Good');

    // PM2.5 = 45, PM10 = 60 -> Satisfactory (AQI 51 - 100)
    const resSatisfactory = calculateIndianAQI(45, 60);
    expect(resSatisfactory.aqi).toBeGreaterThanOrEqual(51);
    expect(resSatisfactory.aqi).toBeLessThanOrEqual(100);
    expect(resSatisfactory.category).toBe('Satisfactory');

    // PM2.5 = 180, PM10 = 200 -> Very Poor (AQI 301 - 400)
    const resVeryPoor = calculateIndianAQI(180, 200);
    expect(resVeryPoor.aqi).toBeGreaterThanOrEqual(301);
    expect(resVeryPoor.aqi).toBeLessThanOrEqual(400);
    expect(resVeryPoor.category).toBe('Very Poor');
    expect(resVeryPoor.primary).toBe('PM2.5');

    // PM2.5 = 320, PM10 = 450 -> Severe (AQI > 400)
    const resSevere = calculateIndianAQI(320, 450);
    expect(resSevere.aqi).toBeGreaterThan(400);
    expect(resSevere.category).toBe('Severe');
  });

  it('correctly checks mask advisories for Severe pollution episodes', () => {
    const severeCategory = getCategoryInfo(420, 'indian');
    expect(severeCategory.advisories.maskRequired).toBe(true);
    expect(severeCategory.advisories.maskType).toContain('N95');
    expect(severeCategory.colorClass).toContain('purple');
  });
});
