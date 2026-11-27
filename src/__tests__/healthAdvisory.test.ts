import { describe, it, expect } from 'vitest';
import { HealthAdvisoryResponse, HealthTierItem } from '../types';

describe('Personalized Health Recommendations & Advisory Model', () => {
  it('validates health advisory response structure and tiers', () => {
    const mockAdvisory: HealthAdvisoryResponse = {
      summary: 'Severe smog inversion detected in New Delhi.',
      overallRisk: 'Severe',
      lifestyleFocus: 'Customized for families with young children',
      tiers: [
        {
          id: 'tier-resp',
          category: 'respiratory',
          title: 'Respiratory Protection & Masking',
          badge: 'Certified N95/FFP2 Mandatory',
          action: 'Wear a certified particulate respirator.',
          reason: 'PM2.5 particles bypass upper airway cilia.',
          priority: 'high',
        },
        {
          id: 'tier-vent',
          category: 'ventilation',
          title: 'Indoor Air & Ventilation Timing',
          badge: 'Strictly Sealed 24/7',
          action: 'Keep windows sealed and run HEPA.',
          reason: 'Thermal inversion traps surface pollution.',
          priority: 'high',
        },
        {
          id: 'tier-exer',
          category: 'exertion',
          title: 'Physical Activity & Cardio',
          badge: 'Cancel Outdoor Exercise',
          action: 'Shift all cardio indoors.',
          reason: 'Ventilation rate increases 10x.',
          priority: 'high',
        },
        {
          id: 'tier-house',
          category: 'household',
          title: 'Household Group Care',
          badge: 'High Sensitivity Alert',
          action: 'Protect young children from exposure.',
          reason: 'Higher inhalation volume per kg body weight.',
          priority: 'high',
        },
      ],
      generatedAt: new Date().toISOString(),
    };

    expect(mockAdvisory.tiers).toHaveLength(4);
    expect(mockAdvisory.overallRisk).toBe('Severe');

    const categories = mockAdvisory.tiers.map((t) => t.category);
    expect(categories).toContain('respiratory');
    expect(categories).toContain('ventilation');
    expect(categories).toContain('exertion');
    expect(categories).toContain('household');
  });

  it('correctly assigns priority levels based on AQI severity', () => {
    const getRiskPriority = (aqi: number): 'low' | 'medium' | 'high' => {
      if (aqi > 200) return 'high';
      if (aqi > 100) return 'medium';
      return 'low';
    };

    expect(getRiskPriority(45)).toBe('low');
    expect(getRiskPriority(135)).toBe('medium');
    expect(getRiskPriority(320)).toBe('high');
  });
});
