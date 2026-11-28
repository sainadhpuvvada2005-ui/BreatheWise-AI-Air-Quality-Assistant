import { describe, it, expect, beforeEach } from 'vitest';

// In-memory mock of Storage for Node.js test runner environment
const createLocalStorageMock = () => {
  let store: Record<string, string> = {};
  return {
    getItem: (key: string) => store[key] || null,
    setItem: (key: string, value: string) => {
      store[key] = value.toString();
    },
    removeItem: (key: string) => {
      delete store[key];
    },
    clear: () => {
      store = {};
    },
    get length() {
      return Object.keys(store).length;
    },
    key: (index: number) => Object.keys(store)[index] || null,
  };
};

if (typeof globalThis.localStorage === 'undefined') {
  Object.defineProperty(globalThis, 'localStorage', {
    value: createLocalStorageMock(),
    writable: true,
  });
}

import {
  loadProfile,
  saveProfile,
  DEFAULT_PROFILE,
  loadIndoorReading,
  saveIndoorReading,
  loadRoutine,
  saveRoutine,
  loadChallenges,
  saveChallenges,
  loadImpactRecords,
  saveImpactRecords,
} from '../utils/storage';
import { UserProfile, RoutinePlan, IndoorReading } from '../types';

describe('Local State & Storage Persistence', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('loads default profile when localStorage is empty', () => {
    const profile = loadProfile();
    expect(profile).toBeDefined();
    expect(profile.name).toBe(DEFAULT_PROFILE.name);
    expect(profile.defaultCity).toBe(DEFAULT_PROFILE.defaultCity);
    expect(profile.aqiStandard).toBe('indian');
  });

  it('persists and retrieves updated profile', () => {
    const updated: UserProfile = {
      ...DEFAULT_PROFILE,
      name: 'Dr. Priya Sharma',
      defaultCity: 'Mumbai',
      householdType: 'Asthmatic / Sensitive',
    };
    saveProfile(updated);

    const reloaded = loadProfile();
    expect(reloaded.name).toBe('Dr. Priya Sharma');
    expect(reloaded.defaultCity).toBe('Mumbai');
    expect(reloaded.householdType).toBe('Asthmatic / Sensitive');
  });

  it('persists and retrieves indoor air sensor readings', () => {
    const testReading: IndoorReading = {
      pm25: 18,
      co2: 720,
      humidity: 46,
      temp: 21,
      hasPhysicalMonitor: true,
      lastUpdated: new Date().toISOString(),
    };

    saveIndoorReading(testReading);
    const loaded = loadIndoorReading();

    expect(loaded.pm25).toBe(18);
    expect(loaded.co2).toBe(720);
    expect(loaded.hasPhysicalMonitor).toBe(true);
  });

  it('persists and retrieves circadian daily routine plans', () => {
    const testPlan: RoutinePlan = {
      summary: 'Test routine plan',
      smogRiskLevel: 'High',
      morning: [{ id: 'm1', title: 'Window Check', action: 'Seal windows', reason: 'Morning inversion', isEcoFriendly: false }],
      afternoon: [{ id: 'a1', title: 'Midday vent', action: 'Open 15 min', reason: 'Boundary lifting', isEcoFriendly: false }],
      evening: [{ id: 'e1', title: 'HEPA sleep', action: 'Turn on HEPA', reason: 'Overnight clean air', isEcoFriendly: true }],
    };

    saveRoutine(testPlan);
    const loaded = loadRoutine();

    expect(loaded).toBeDefined();
    expect(loaded?.summary).toBe('Test routine plan');
    expect(loaded?.morning).toHaveLength(1);
  });

  it('persists and updates community challenges progress', () => {
    const challenges = loadChallenges();
    expect(challenges.length).toBeGreaterThan(0);

    const first = challenges[0];
    const updated = challenges.map((ch) =>
      ch.id === first.id ? { ...ch, joined: true, progressDays: ch.progressDays + 1 } : ch
    );
    saveChallenges(updated);

    const reloaded = loadChallenges();
    expect(reloaded[0].joined).toBe(true);
    expect(reloaded[0].progressDays).toBe(first.progressDays + 1);
  });

  it('persists and prepends impact records', () => {
    const initialRecords = loadImpactRecords();
    const newRecord = {
      id: 'test-imp-1',
      date: '2026-11-27',
      title: 'Metro commute test',
      category: 'transit' as const,
      co2SavedKg: 3.2,
      details: 'Test transit entry',
    };

    saveImpactRecords([newRecord, ...initialRecords]);
    const reloaded = loadImpactRecords();
    expect(reloaded[0].id).toBe('test-imp-1');
    expect(reloaded[0].co2SavedKg).toBe(3.2);
  });

  it('handles corrupted localStorage JSON gracefully across all store items', () => {
    localStorage.setItem('breathewise_user_profile', 'invalid-json{{{');
    const profile = loadProfile();
    expect(profile).toEqual(DEFAULT_PROFILE);

    localStorage.setItem('breathewise_routine_plan', 'corrupt-routine{{{');
    const routine = loadRoutine();
    expect(routine).toBeNull();

    localStorage.setItem('breathewise_indoor_reading', 'corrupt-indoor{{{');
    const indoor = loadIndoorReading();
    expect(indoor.pm25).toBe(35);
  });
});
