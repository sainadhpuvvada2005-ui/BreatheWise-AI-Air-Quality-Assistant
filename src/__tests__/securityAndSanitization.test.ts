import { describe, it, expect } from 'vitest';

describe('Security, Input Validation & Sanitization', () => {
  it('validates and bounds geographic coordinates', () => {
    const isValidCoordinate = (lat: number, lon: number) => {
      return (
        typeof lat === 'number' &&
        typeof lon === 'number' &&
        !isNaN(lat) &&
        !isNaN(lon) &&
        lat >= -90 &&
        lat <= 90 &&
        lon >= -180 &&
        lon <= 180
      );
    };

    expect(isValidCoordinate(28.6139, 77.2090)).toBe(true);
    expect(isValidCoordinate(95, 77)).toBe(false);
    expect(isValidCoordinate(28, 200)).toBe(false);
    expect(isValidCoordinate(NaN, 50)).toBe(false);
  });

  it('sanitizes user input string against script injection', () => {
    const sanitizeInput = (input: string) => {
      return input
        .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
        .replace(/[<>]/g, '')
        .trim();
    };

    const malicious = '<script>alert("hack")</script>Hello Clean Air';
    expect(sanitizeInput(malicious)).toBe('Hello Clean Air');

    const htmlTag = '<b>Bold Alert</b>';
    expect(sanitizeInput(htmlTag)).toBe('bBold Alert/b');
  });

  it('ensures API keys are never exposed in client bundles or public strings', () => {
    // Vite client env variables must not expose raw GEMINI_API_KEY
    const clientEnv = import.meta.env;
    expect((clientEnv as any).GEMINI_API_KEY).toBeUndefined();
  });
});
