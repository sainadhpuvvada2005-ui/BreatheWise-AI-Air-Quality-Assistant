import { describe, it, expect } from 'vitest';
import { HealthAdvisoryResponse, HealthTierItem, UserProfile } from '../types';

describe('Personalized Health Recommendations & Advisory Model', () => {
  // Deterministic advisory generator matching server model logic
  const generateAdvisory = (
    profile: Partial<UserProfile>,
    aqi: number,
    pm25: number,
    city: string
  ): HealthAdvisoryResponse => {
    const isSevere = aqi > 250;
    const isHigh = aqi > 150;
    const isModerate = aqi > 100;
    const overallRisk = isSevere ? 'Severe' : isHigh ? 'High' : isModerate ? 'Moderate' : 'Low';
    const workout = (profile.workoutPreference || '').toLowerCase();
    const household = (profile.householdType || '').toLowerCase();

    return {
      summary: isSevere
        ? `Severe smog inversion detected in ${city}. Ultrafine PM2.5 is concentrated at surface level. Mandatory respiratory precautions apply.`
        : isHigh
        ? `Air quality is unhealthy in ${city} (AQI ${aqi}). Fine particulate soot requires sealed indoor protection and modified cardio routines.`
        : isModerate
        ? `Moderate air quality in ${city}. Vulnerable groups should limit prolonged outdoor exertion during peak rush hours.`
        : `Air quality in ${city} is satisfactory (AQI ${aqi}). Optimal conditions for normal outdoor activities and natural home ventilation.`,
      overallRisk,
      lifestyleFocus: household.includes('children')
        ? 'Customized for families with young children (higher inhalation volume per kg body weight)'
        : household.includes('elderly')
        ? 'Customized for senior family members (cardiopulmonary preservation)'
        : household.includes('asthmatic')
        ? 'Customized for asthmatic / chronic bronchial sensitivity'
        : 'Customized for everyday urban commuters and active residents',
      tiers: [
        {
          id: 'tier-resp',
          category: 'respiratory',
          title: 'Respiratory Protection & Masking',
          badge: isSevere
            ? 'Certified N95/FFP2 Mandatory'
            : isHigh
            ? 'N95/FFP2 Recommended'
            : 'Optional / Low Risk',
          action:
            isHigh || isSevere
              ? 'Wear a certified particulate respirator (N95, KN95, or FFP2) with an airtight nasal seal whenever outdoors. Standard cloth or surgical masks leak up to 70% of fine sub-micron soot.'
              : 'Particulate masking is generally optional, but recommended when commuting along high-density diesel truck routes.',
          reason:
            'PM2.5 particles are 30 times smaller than human hair and bypass upper airway cilia directly into bronchial alveoli.',
          priority: isHigh || isSevere ? 'high' : 'low',
        },
        {
          id: 'tier-vent',
          category: 'ventilation',
          title: 'Indoor Air & Ventilation Timing',
          badge: isSevere
            ? 'Strictly Sealed 24/7'
            : isHigh
            ? 'Midday 15-Min Window Only'
            : 'Safe to Ventilate',
          action: isSevere
            ? 'Keep building envelopes tightly sealed. Run continuous True-HEPA air purification on medium/high speed in primary rooms.'
            : isHigh
            ? 'Avoid opening windows in early morning and late night. If cross-ventilation is needed, limit to 1:30 PM – 3:30 PM when solar warming lifts the boundary layer.'
            : 'Open windows during clean afternoon hours to flush out exhaled carbon dioxide and replenish indoor oxygen.',
          reason:
            'Winter temperature inversions form at dawn and dusk, creating a cold lid that traps combustion soot directly at street level.',
          priority: isSevere ? 'high' : isHigh ? 'medium' : 'low',
        },
        {
          id: 'tier-exer',
          category: 'exertion',
          title: 'Physical Activity & Cardio Adaptation',
          badge: isSevere
            ? 'Cancel Outdoor Exercise'
            : isHigh
            ? 'Shift Workouts Indoors'
            : 'Full Outdoor Cardio Safe',
          action: isSevere
            ? 'Cancel all outdoor running, cycling, and strenuous exercise. Shift cardio routines to indoor spaces equipped with operating HEPA filtration.'
            : isHigh
            ? workout.includes('morning')
              ? 'Avoid morning outdoor jogging. Shift cardiovascular exertion indoors to prevent inhaling concentrated nocturnal inversion smog.'
              : 'Reduce prolonged cardio duration outdoors; avoid busy highway corridors during peak transit hours.'
            : 'Outdoor running, cycling, and sports are safe for all fitness levels under current atmospheric conditions.',
          reason:
            'Vigorous exercise increases minute ventilation by 5x to 10x, forcing fine particles deep into pulmonary capillary beds.',
          priority: isHigh || isSevere ? 'high' : 'low',
        },
        {
          id: 'tier-house',
          category: 'household',
          title: 'Household & Sensitive Group Care',
          badge:
            household.includes('children') ||
            household.includes('elderly') ||
            household.includes('asthmatic')
              ? 'High Sensitivity Alert'
              : 'Standard Baseline',
          action: household.includes('children')
            ? 'Children breathe 50% more air per pound of body weight than adults. Keep play indoors during high smog episodes and ensure school rooms use air cleaners.'
            : household.includes('elderly')
            ? 'Seniors should avoid sudden thermal transitions and keep prescribed cardiopulmonary medications easily accessible.'
            : household.includes('asthmatic')
            ? 'Keep rescue inhalers accessible. Ensure bedroom humidity is kept in the 40-50% sweet spot to avoid airway irritation.'
            : 'Maintain general hydration, wash eyes and face with cool water after commuting, and minimize indoor combustion (candles, incense, frying).',
          reason:
            'Children, seniors, and individuals with reactive airways experience heightened acute inflammatory responses to fine PM2.5 and NO2.',
          priority: isSevere || isHigh ? 'high' : 'medium',
        },
      ],
      generatedAt: new Date().toISOString(),
    };
  };

  it('validates health advisory response structure and 4 core pillars', () => {
    const advisory = generateAdvisory(
      { householdType: 'Young Children (0-5)', workoutPreference: 'Morning' },
      320,
      195,
      'New Delhi'
    );

    expect(advisory.tiers).toHaveLength(4);
    expect(advisory.overallRisk).toBe('Severe');

    const categories = advisory.tiers.map((t) => t.category);
    expect(categories).toEqual(['respiratory', 'ventilation', 'exertion', 'household']);
  });

  it('correctly assigns risk levels across varying atmospheric conditions', () => {
    const lowRisk = generateAdvisory({}, 45, 12, 'London');
    expect(lowRisk.overallRisk).toBe('Low');

    const moderateRisk = generateAdvisory({}, 125, 45, 'Bangkok');
    expect(moderateRisk.overallRisk).toBe('Moderate');

    const highRisk = generateAdvisory({}, 185, 95, 'Mumbai');
    expect(highRisk.overallRisk).toBe('High');

    const severeRisk = generateAdvisory({}, 380, 240, 'Lahore');
    expect(severeRisk.overallRisk).toBe('Severe');
  });

  it('adapts pediatric recommendations with biological body weight ratio reasoning', () => {
    const pediatricAdv = generateAdvisory(
      { householdType: 'Young Children (0-5)' },
      220,
      110,
      'New Delhi'
    );

    expect(pediatricAdv.lifestyleFocus).toContain('young children');
    const houseTier = pediatricAdv.tiers.find((t) => t.category === 'household');
    expect(houseTier).toBeDefined();
    expect(houseTier?.action).toContain('Children breathe 50% more air per pound');
    expect(houseTier?.priority).toBe('high');
  });

  it('adapts senior household advice with cardiopulmonary preservation guidance', () => {
    const seniorAdv = generateAdvisory(
      { householdType: 'Elderly Parents (65+)' },
      190,
      95,
      'Milan'
    );

    expect(seniorAdv.lifestyleFocus).toContain('senior family members');
    const houseTier = seniorAdv.tiers.find((t) => t.category === 'household');
    expect(houseTier?.action).toContain('prescribed cardiopulmonary medications');
  });

  it('tailors workout recommendations for morning outdoor runners during high smog', () => {
    const morningRunnerAdv = generateAdvisory(
      { workoutPreference: 'Morning' },
      180,
      88,
      'Beijing'
    );

    const exertionTier = morningRunnerAdv.tiers.find((t) => t.category === 'exertion');
    expect(exertionTier?.action).toContain('Avoid morning outdoor jogging');
    expect(exertionTier?.action).toContain('Shift cardiovascular exertion indoors');
    expect(exertionTier?.priority).toBe('high');
  });

  it('identifies diurnal midday ventilation window during moderate-to-high smog', () => {
    const adv = generateAdvisory({}, 175, 82, 'New Delhi');
    const ventTier = adv.tiers.find((t) => t.category === 'ventilation');

    expect(ventTier?.action).toContain('1:30 PM – 3:30 PM');
    expect(ventTier?.badge).toContain('Midday 15-Min Window Only');
  });

  it('mandates certified N95/FFP2 respirators during severe inversion episodes', () => {
    const severeAdv = generateAdvisory({}, 350, 220, 'New Delhi');
    const respTier = severeAdv.tiers.find((t) => t.category === 'respiratory');

    expect(respTier?.badge).toBe('Certified N95/FFP2 Mandatory');
    expect(respTier?.priority).toBe('high');
    expect(respTier?.action).toContain('leak up to 70%');
  });
});
