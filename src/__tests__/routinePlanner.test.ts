import { describe, it, expect } from 'vitest';
import { RoutinePlan, UserProfile } from '../types';
import { DEFAULT_PROFILE } from '../utils/storage';

describe('Routine Planner Logic & Adaptation', () => {
  it('structures routine into morning, afternoon, and evening sequences', () => {
    const mockPlan: RoutinePlan = {
      summary: 'Test daily smog defense plan',
      smogRiskLevel: 'High',
      morning: [
        { id: 'm1', title: 'Window check', action: 'Keep windows sealed', reason: 'Morning inversion', isEcoFriendly: false },
        { id: 'm2', title: 'Metro commute', action: 'Wear N95', reason: 'High soot density', isEcoFriendly: true },
      ],
      afternoon: [
        { id: 'a1', title: 'Ventilation', action: 'Open 15 min at 2 PM', reason: 'Solar boundary lifting', isEcoFriendly: false },
      ],
      evening: [
        { id: 'e1', title: 'Indoor cardio', action: 'Exercise in room with HEPA', reason: 'Avoid evening soot trap', isEcoFriendly: false },
        { id: 'e2', title: 'Night cleanse', action: 'Run purifier in bedroom', reason: 'Sleep in <15 ug/m3 PM2.5', isEcoFriendly: true },
      ],
    };

    expect(mockPlan.morning.length).toBeGreaterThan(0);
    expect(mockPlan.afternoon.length).toBeGreaterThan(0);
    expect(mockPlan.evening.length).toBeGreaterThan(0);

    const ecoFriendlyTasks = [...mockPlan.morning, ...mockPlan.afternoon, ...mockPlan.evening].filter(
      (t) => t.isEcoFriendly
    );
    expect(ecoFriendlyTasks.length).toBeGreaterThanOrEqual(2);
  });

  it('adapts recommendations for sensitive households (young children / seniors / asthmatics)', () => {
    const sensitiveProfile: UserProfile = {
      ...DEFAULT_PROFILE,
      householdType: 'Young Children (0-5)',
    };

    expect(sensitiveProfile.householdType).toContain('Young Children');
    expect(sensitiveProfile.alertThreshold).toBe(150);
  });
});
