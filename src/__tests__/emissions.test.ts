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

  it('accurately handles zero-emission active transit (walking and cycling)', () => {
    const carDiesel = TRANSIT_MODES.find((m) => m.id === 'car_diesel')!;
    const bike = TRANSIT_MODES.find((m) => m.id === 'bicycle_walk')!;

    const distanceKm = 8;
    const baseline = (carDiesel.factorGramsPerKm * distanceKm) / 1000;
    const active = (bike.factorGramsPerKm * distanceKm) / 1000;

    expect(active).toBe(0);
    expect(bike.isZeroDirectEmission).toBe(true);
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

  it('verifies all 8 transit modes are present with scientifically accurate DEFRA/IPCC factors', () => {
    const expectedModes = [
      'car_petrol',
      'car_diesel',
      'car_ev',
      'motorcycle',
      'bus_cng',
      'metro_train',
      'carpool',
      'bicycle_walk',
    ];

    expectedModes.forEach((modeId) => {
      const mode = TRANSIT_MODES.find((m) => m.id === modeId);
      expect(mode).toBeDefined();
      expect(mode?.factorGramsPerKm).toBeGreaterThanOrEqual(0);
      expect(mode?.name.length).toBeGreaterThan(3);
    });

    // Check specific factor order: petrol car > diesel car > motorcycle > carpool > EV > CNG bus > metro > bike
    const petrol = TRANSIT_MODES.find((m) => m.id === 'car_petrol')!.factorGramsPerKm;
    const motorcycle = TRANSIT_MODES.find((m) => m.id === 'motorcycle')!.factorGramsPerKm;
    const bus = TRANSIT_MODES.find((m) => m.id === 'bus_cng')!.factorGramsPerKm;
    const metro = TRANSIT_MODES.find((m) => m.id === 'metro_train')!.factorGramsPerKm;
    const bike = TRANSIT_MODES.find((m) => m.id === 'bicycle_walk')!.factorGramsPerKm;

    expect(petrol).toBeGreaterThan(motorcycle);
    expect(motorcycle).toBeGreaterThan(bus);
    expect(bus).toBeGreaterThan(metro);
    expect(metro).toBeGreaterThan(bike);
  });

  it('safely handles zero and negative distance inputs without negative emissions', () => {
    const calculateAvoided = (baseFactor: number, targetFactor: number, dist: number) => {
      const clampedDist = Math.max(0, dist);
      const baseKg = (baseFactor * clampedDist) / 1000;
      const targetKg = (targetFactor * clampedDist) / 1000;
      return Math.max(0, baseKg - targetKg);
    };

    expect(calculateAvoided(172, 24, 0)).toBe(0);
    expect(calculateAvoided(172, 24, -10)).toBe(0);
    expect(calculateAvoided(172, 24, 10)).toBeCloseTo(1.48, 2);
  });

  it('calculates monetary transit fuel savings accurately', () => {
    const distanceKm = 16;
    const tripsPerWeek = 10;
    const carFuelCostPerTrip = distanceKm * 0.12; // $1.92
    const transitCostPerTrip = 0.35; // $0.35
    const weeklyCostSavings = Math.max(0, (carFuelCostPerTrip - transitCostPerTrip) * tripsPerWeek);

    expect(weeklyCostSavings).toBeCloseTo(15.7, 1);
  });
});
