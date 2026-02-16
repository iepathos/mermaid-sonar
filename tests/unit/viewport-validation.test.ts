/**
 * Viewport validation unit tests
 *
 * Tests the extracted pure validation functions
 */

import { describe, it, expect } from '@jest/globals';
import {
  validatePositiveNumber,
  validateThresholdOrdering,
  validateProfile,
  validateViewport,
  validateViewportConfigOrThrow,
  formatValidationError,
} from '../../src/config/viewport-validation';
import type { ViewportProfile } from '../../src/config/types';

describe('validatePositiveNumber', () => {
  it('should return valid for positive numbers', () => {
    expect(validatePositiveNumber(100, 'field')).toEqual({ valid: true });
    expect(validatePositiveNumber(1, 'field')).toEqual({ valid: true });
    expect(validatePositiveNumber(0.5, 'field')).toEqual({ valid: true });
  });

  it('should return invalid for zero', () => {
    const result = validatePositiveNumber(0, 'field');
    expect(result.valid).toBe(false);
    if (!result.valid) {
      expect(result.error.field).toBe('field');
      expect(result.error.value).toBe(0);
    }
  });

  it('should return invalid for negative numbers', () => {
    const result = validatePositiveNumber(-10, 'field');
    expect(result.valid).toBe(false);
    if (!result.valid) {
      expect(result.error.value).toBe(-10);
    }
  });

  it('should return invalid for non-numbers', () => {
    expect(validatePositiveNumber('100', 'field').valid).toBe(false);
    expect(validatePositiveNumber(null, 'field').valid).toBe(false);
    expect(validatePositiveNumber(undefined, 'field').valid).toBe(false);
    expect(validatePositiveNumber({}, 'field').valid).toBe(false);
  });
});

describe('validateThresholdOrdering', () => {
  it('should return valid when no thresholds provided', () => {
    const result = validateThresholdOrdering({}, 'width', 'test', 800);
    expect(result).toEqual({ valid: true });
  });

  it('should return valid for correct ascending order', () => {
    const result = validateThresholdOrdering(
      { info: 400, warning: 600, error: 800 },
      'width',
      'test',
      800
    );
    expect(result).toEqual({ valid: true });
  });

  it('should return invalid when info >= warning', () => {
    const result = validateThresholdOrdering(
      { info: 600, warning: 500 },
      'width',
      'test',
      800
    );
    expect(result.valid).toBe(false);
    if (!result.valid) {
      expect(result.error.message).toContain('info (600) must be less than warning (500)');
    }
  });

  it('should return invalid when warning > error', () => {
    const result = validateThresholdOrdering(
      { warning: 700, error: 600 },
      'width',
      'test',
      800
    );
    expect(result.valid).toBe(false);
    if (!result.valid) {
      expect(result.error.message).toContain('warning (700) must be less than or equal to error (600)');
    }
  });

  it('should return invalid when error does not match max value', () => {
    const result = validateThresholdOrdering(
      { error: 600 },
      'width',
      'test',
      800
    );
    expect(result.valid).toBe(false);
    if (!result.valid) {
      expect(result.error.message).toContain('must match maxWidth (800)');
    }
  });

  it('should validate individual threshold values are positive', () => {
    const result = validateThresholdOrdering(
      { info: -100 },
      'height',
      'test',
      600
    );
    expect(result.valid).toBe(false);
    if (!result.valid) {
      expect(result.error.field).toContain('heightThresholds.info');
    }
  });
});

describe('validateProfile', () => {
  const validProfile: ViewportProfile = {
    name: 'test',
    maxWidth: 800,
    maxHeight: 600,
  };

  it('should return valid for minimal profile', () => {
    const result = validateProfile(validProfile, 'test');
    expect(result).toEqual({ valid: true });
  });

  it('should return valid for profile with thresholds', () => {
    const profile: ViewportProfile = {
      ...validProfile,
      widthThresholds: { info: 400, warning: 600, error: 800 },
      heightThresholds: { info: 300, warning: 450, error: 600 },
    };
    const result = validateProfile(profile, 'test');
    expect(result).toEqual({ valid: true });
  });

  it('should return invalid for non-positive maxWidth', () => {
    const profile: ViewportProfile = { ...validProfile, maxWidth: 0 };
    const result = validateProfile(profile, 'test');
    expect(result.valid).toBe(false);
    if (!result.valid) {
      expect(result.error.field).toContain('maxWidth');
    }
  });

  it('should return invalid for non-positive maxHeight', () => {
    const profile: ViewportProfile = { ...validProfile, maxHeight: -100 };
    const result = validateProfile(profile, 'test');
    expect(result.valid).toBe(false);
    if (!result.valid) {
      expect(result.error.field).toContain('maxHeight');
    }
  });

  it('should validate width thresholds', () => {
    const profile: ViewportProfile = {
      ...validProfile,
      widthThresholds: { info: 600, warning: 400 }, // Invalid: info > warning
    };
    const result = validateProfile(profile, 'test');
    expect(result.valid).toBe(false);
  });

  it('should validate height thresholds', () => {
    const profile: ViewportProfile = {
      ...validProfile,
      heightThresholds: { warning: 500, error: 400 }, // Invalid: warning > error
    };
    const result = validateProfile(profile, 'test');
    expect(result.valid).toBe(false);
  });
});

describe('validateViewport', () => {
  it('should return valid for empty config', () => {
    const result = validateViewport({});
    expect(result).toEqual({ valid: true });
  });

  it('should return valid for config without viewport', () => {
    const result = validateViewport({ rules: {} });
    expect(result).toEqual({ valid: true });
  });

  it('should validate direct maxWidth override', () => {
    const result = validateViewport({ viewport: { maxWidth: -100 } });
    expect(result.valid).toBe(false);
    if (!result.valid) {
      expect(result.error.field).toBe('viewport.maxWidth');
    }
  });

  it('should validate direct maxHeight override', () => {
    const result = validateViewport({ viewport: { maxHeight: 0 } });
    expect(result.valid).toBe(false);
    if (!result.valid) {
      expect(result.error.field).toBe('viewport.maxHeight');
    }
  });

  it('should return valid for valid direct overrides', () => {
    const result = validateViewport({ viewport: { maxWidth: 800, maxHeight: 600 } });
    expect(result).toEqual({ valid: true });
  });

  it('should validate custom profiles', () => {
    const result = validateViewport({
      viewport: {
        profiles: {
          custom: {
            name: 'custom',
            maxWidth: 0, // Invalid
            maxHeight: 600,
          },
        },
      },
    });
    expect(result.valid).toBe(false);
  });

  it('should return valid for valid custom profiles', () => {
    const result = validateViewport({
      viewport: {
        profiles: {
          custom: {
            name: 'custom',
            maxWidth: 800,
            maxHeight: 600,
          },
        },
      },
    });
    expect(result).toEqual({ valid: true });
  });
});

describe('formatValidationError', () => {
  it('should format error with all fields', () => {
    const formatted = formatValidationError({
      field: 'viewport.maxWidth',
      message: 'must be a positive number',
      value: -100,
    });
    expect(formatted).toBe('Invalid viewport.maxWidth: must be a positive number, got -100');
  });

  it('should handle object values', () => {
    const formatted = formatValidationError({
      field: 'thresholds',
      message: 'invalid order',
      value: { info: 500, warning: 400 },
    });
    expect(formatted).toContain('{"info":500,"warning":400}');
  });
});

describe('validateViewportConfigOrThrow', () => {
  it('should not throw for valid config', () => {
    expect(() => validateViewportConfigOrThrow({})).not.toThrow();
    expect(() =>
      validateViewportConfigOrThrow({ viewport: { maxWidth: 800 } })
    ).not.toThrow();
  });

  it('should throw for invalid config', () => {
    expect(() =>
      validateViewportConfigOrThrow({ viewport: { maxWidth: -100 } })
    ).toThrow('Invalid viewport.maxWidth');
  });

  it('should throw with descriptive error message', () => {
    expect(() =>
      validateViewportConfigOrThrow({
        viewport: {
          profiles: {
            custom: {
              name: 'custom',
              maxWidth: 800,
              maxHeight: 0,
            },
          },
        },
      })
    ).toThrow(/maxHeight in profile "custom"/);
  });
});
