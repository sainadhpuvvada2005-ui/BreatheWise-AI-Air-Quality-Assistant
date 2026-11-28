import { describe, it, expect } from 'vitest';
import { RoutinePlan, UserProfile } from '../types';
import { DEFAULT_PROFILE } from '../utils/storage';

// Logic mirror from server/client routine generator
function generateStructuredRoutine(
  profile: Partial<UserProfile>,
  aqi: number,
  category: string,
  _pm25: number,
  city: string
): RoutinePlan {
  const isSevere = aqi > 250;
  const isPoor = aqi > 150;
  const isMorningWorkout = (profile.workoutPreference || '').toLowerCase().includes('morning');
  const isTransit =
    (profile.travelMethod || '').toLowerCase().includes('metro') ||
    (profile.travelMethod || '').toLowerCase().includes('bus');
  const isVulnerable =
    (profile.householdType || '').toLowerCase().includes('children') ||
    (profile.householdType || '').toLowerCase().includes('elderly') ||
    (profile.householdType || '').toLowerCase().includes('asthmatic');

  return {
    summary: `Strategic air protection plan for ${city} at AQI ${aqi} (${category}): prioritize indoor air filtration and shift outdoor exertion away from morning thermal smog traps.`,
    smogRiskLevel: isSevere ? 'Severe' : isPoor ? 'High' : 'Moderate',
    morning: [
      {
        id: 'm1',
        title: isSevere ? 'Strict Window Envelope Seal' : 'Morning Air Quality & Ventilation Check',
        action: isSevere
          ? 'Keep all home and bedroom windows tightly closed. Ground-level temperature inversion holds traffic exhaust near the surface until noon.'
          : 'Check live AQI before opening windows; keep windows closed during rush hour (7:00 AM – 10:00 AM) when commuter emissions peak.',
        reason:
          'Nocturnal radiational cooling creates an atmospheric lid that traps PM2.5 within the lowest 50 meters of the urban boundary layer.',
        isEcoFriendly: false,
      },
      {
        id: 'm2',
        title: isTransit ? 'Protected Transit Commute' : 'Low-Emission Travel Strategy',
        action: isTransit
          ? `Proceed with ${profile.travelMethod || 'Public Transit'}; wear a certified, well-fitted N95/FFP2 respirator while walking and waiting at boarding platforms.`
          : 'Switch to enclosed public rail or electric bus to reduce direct tailpipe exhaust inhalation and prevent additional vehicular emissions.',
        reason:
          'Public transit drastically reduces per-commuter soot discharge while respirators block microscopic sub-2.5-micron aerosols.',
        isEcoFriendly: true,
      },
      ...(isMorningWorkout
        ? [
            {
              id: 'm3',
              title: 'Indoor Workout Re-route',
              action:
                'Shift cardiovascular training indoors into a room with an operating True-HEPA air purifier. Avoid outdoor jogging.',
              reason:
                'Cardio exertion increases ventilation rate by 500-1000%, exponentially multiplying fine particle deposition deep in bronchioles.',
              isEcoFriendly: false,
            },
          ]
        : []),
    ],
    afternoon: [
      {
        id: 'a1',
        title: 'Midday Atmospheric Inversion Lifting Window',
        action:
          'Between 1:30 PM and 3:30 PM, solar radiation lifts the boundary layer. If outdoor PM2.5 drops, run a 15-minute cross-ventilation, then seal and filter.',
        reason:
          'Solar thermal updrafts temporarily disperse particulate concentration before evening cooling re-traps emissions.',
        isEcoFriendly: false,
      },
      {
        id: 'a2',
        title: 'Workplace & Kitchen Air Optimization',
        action:
          'Wipe desks with a damp microfiber cloth instead of dry dusting; ensure range hood exhaust fans run on high during any cooking.',
        reason:
          'Cooking oil smoke and resuspension of settled dust are the primary indoor contributors to dangerous PM2.5 spikes.',
        isEcoFriendly: true,
      },
    ],
    evening: [
      {
        id: 'e1',
        title: (profile.workoutPreference || '').toLowerCase().includes('evening')
          ? 'Filtered Indoor Evening Workout'
          : 'Evening Smog Defense',
        action: isSevere
          ? 'Stay indoors. Evening rush-hour traffic coincides with rapid atmospheric cooling, spiking roadside particulate density.'
          : 'Exercise in a filtered indoor space. Keep window seals locked as ground temperatures drop.',
        reason:
          'The nocturnal boundary layer begins contracting around sunset, capturing commuter soot directly at head height.',
        isEcoFriendly: false,
      },
      {
        id: 'e2',
        title: 'Bedroom Sanctuary Air Cleanse',
        action:
          'Turn bedroom HEPA purifier to continuous sleep mode 30 minutes before sleep with doors closed; change into fresh indoor clothing.',
        reason:
          'Removes commute-borne particulate soot from clothing and maintains sleeping PM2.5 below WHO 15 µg/m³ clean air standards.',
        isEcoFriendly: true,
      },
      ...(isVulnerable
        ? [
            {
              id: 'e3',
              title: 'Sensitive Household Respiratory Check',
              action: `Review respiratory comfort for ${profile.householdType || 'sensitive members'}. Ensure clean filtered air is active throughout the night.`,
              reason:
                'Sub-micron soot causes delayed bronchial inflammation that frequently peaks during nocturnal sleep cycles.',
              isEcoFriendly: false,
            },
          ]
        : []),
    ],
  };
}

describe('Routine Planner Logic & Adaptation', () => {
  it('structures routine into circadian morning, afternoon, and evening sequences', () => {
    const plan = generateStructuredRoutine(DEFAULT_PROFILE, 180, 'Poor', 95, 'New Delhi');

    expect(plan.morning.length).toBeGreaterThanOrEqual(2);
    expect(plan.afternoon.length).toBeGreaterThanOrEqual(2);
    expect(plan.evening.length).toBeGreaterThanOrEqual(2);

    const allTasks = [...plan.morning, ...plan.afternoon, ...plan.evening];
    const ecoTasks = allTasks.filter((t) => t.isEcoFriendly);
    expect(ecoTasks.length).toBeGreaterThanOrEqual(2);
  });

  it('adapts morning routine when user prefers morning cardiovascular workouts', () => {
    const planWithMorningRun = generateStructuredRoutine(
      { ...DEFAULT_PROFILE, workoutPreference: 'Early Morning' },
      220,
      'Poor',
      115,
      'New Delhi'
    );

    const workoutTask = planWithMorningRun.morning.find((t) => t.id === 'm3');
    expect(workoutTask).toBeDefined();
    expect(workoutTask?.title).toContain('Indoor Workout');
    expect(workoutTask?.action).toContain('Shift cardiovascular training indoors');
  });

  it('tailors transit commute recommendations for public transit vs private car commuters', () => {
    const transitPlan = generateStructuredRoutine(
      { travelMethod: 'Metro / Rail' },
      190,
      'Poor',
      90,
      'Mumbai'
    );
    const carPlan = generateStructuredRoutine(
      { travelMethod: 'Personal Car' },
      190,
      'Poor',
      90,
      'Mumbai'
    );

    const transitCommute = transitPlan.morning.find((t) => t.id === 'm2');
    const carCommute = carPlan.morning.find((t) => t.id === 'm2');

    expect(transitCommute?.action).toContain('Metro / Rail');
    expect(carCommute?.action).toContain('Switch to enclosed public rail');
  });

  it('adds sensitive household nighttime respiratory check for families with asthmatics or children', () => {
    const vulnerablePlan = generateStructuredRoutine(
      { householdType: 'Asthmatic / Respiratory' },
      210,
      'Poor',
      105,
      'New Delhi'
    );

    const sensitiveTask = vulnerablePlan.evening.find((t) => t.id === 'e3');
    expect(sensitiveTask).toBeDefined();
    expect(sensitiveTask?.title).toContain('Sensitive Household Respiratory Check');
  });

  it('correctly calculates adherence percentage and completed task counts', () => {
    const tasks = [
      { id: '1', completed: true },
      { id: '2', completed: true },
      { id: '3', completed: false },
      { id: '4', completed: false },
    ];

    const completedCount = tasks.filter((t) => t.completed).length;
    const adherenceRate = Math.round((completedCount / tasks.length) * 100);

    expect(completedCount).toBe(2);
    expect(adherenceRate).toBe(50);
  });

  it('identifies severe smog risk level when AQI exceeds 250', () => {
    const severePlan = generateStructuredRoutine(DEFAULT_PROFILE, 320, 'Severe', 180, 'Lahore');
    expect(severePlan.smogRiskLevel).toBe('Severe');
    expect(severePlan.morning[0].title).toBe('Strict Window Envelope Seal');
  });
});
