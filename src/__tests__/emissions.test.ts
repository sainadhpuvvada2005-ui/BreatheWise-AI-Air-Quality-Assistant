import { describe, it, expect } from 'vitest';
import { TRANSIT_MODES } from '../utils/aqiUtils';

describe('Emissions & Transit Calculator Math', () => {
  it('accurately calculates avoided carbon between single-occupancy car and electric metro', () => {
    const carMode = TRANSIT_MODES.find((m) => m.id === 'car_petrol')!;
    const metroMode = TRANSIT_MODES.find((m) => m.id === 'metro_train')!;

    const distanceKm = 15;
    const carEmissionsKg = (carMode.factorGramsPerKm * distanceKm) / 1000;
    const metroEmissionsKg = (metroMode.factorGramsPerKm * distanceKm) / 1000;

    // 172g * 15km = 2580g = 2.58 kg
    expect(carEmissionsKg).toBeCloseTo(2.58, 2);
    // 24g * 15km = 360g = 0.36 kg
    expect(metroEmissionsKg).toBeCloseTo(0.36, 2);

    const avoidedKgPerTrip = carEmissionsKg - metroEmissionsKg;
    expect(avoidedKgPerTrip).toBeCloseTo(2.22, 2);

    // 10 trips per week
    const weeklyAvoidedKg = avoidedKgPerTrip * 10;
    expect(weeklyAvoidedKg).toBeCloseTo(22.2, 1);

    // Monthly avoided (4.33 weeks)
    const monthlyAvoidedKg = weeklyAvoidedKg * 4.33;
    expect(monthlyAvoidedKg).toBeGreaterThan(90);
  });

  it('accurately handles zero-emission active transit', () => {
    const carDiesel = TRANSIT_MODES.find((m) => m.id === 'car_diesel')!;
    const bike = TRANSIT_MODES.find((m) => m.id === 'bicycle_walk')!;

    const distanceKm = 8;
    const baseline = (carDiesel.factorGramsPerKm * distanceKm) / 1000;
    const active = (bike.factorGramsPerKm * distanceKm) / 1000;

    expect(active).toBe(0);
    expect(baseline - active).toBeCloseTo(1.344, 2);
  });

  it('calculates carpool savings per passenger accurately', () => {
    const soloCar = TRANSIT_MODES.find((m) => m.id === 'car_petrol')!;
    const carpool = TRANSIT_MODES.find((m) => m.id === 'carpool')!;

    const distanceKm = 20;
    const solo = (soloCar.factorGramsPerKm * distanceKm) / 1000;
    const pooled = (carpool.factorGramsPerKm * distanceKm) / 1000;

    expect(pooled).toBeLessThan(solo);
    // Carpool is ~1/3 of car emissions
    expect(solo - pooled).toBeGreaterThan(2.0);
  });
});
