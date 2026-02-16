/**
 * Viewport configuration validation
 *
 * Pure validation functions for viewport config with clear error messages.
 * Extracted from loader.ts to reduce complexity and enable unit testing.
 */

import type { PartialConfig, ViewportProfile } from './types';

/**
 * Validation error with context
 */
export interface ValidationError {
  field: string;
  message: string;
  value: unknown;
}

/**
 * Result of validation - either success or error
 */
export type ValidationResult =
  | { valid: true }
  | { valid: false; error: ValidationError };

/**
 * Validates that a value is a positive number
 *
 * @param value - Value to validate
 * @param fieldName - Name of the field for error messages
 * @returns Validation result
 */
export function validatePositiveNumber(
  value: unknown,
  fieldName: string
): ValidationResult {
  if (typeof value !== 'number' || value <= 0) {
    return {
      valid: false,
      error: {
        field: fieldName,
        message: `must be a positive number`,
        value,
      },
    };
  }
  return { valid: true };
}

/**
 * Validates threshold ordering (info < warning <= error)
 *
 * @param thresholds - Threshold values to validate
 * @param dimension - 'width' or 'height' for error messages
 * @param profileName - Profile name for error context
 * @param maxValue - Maximum value that error threshold must match
 * @returns Validation result
 */
export function validateThresholdOrdering(
  thresholds: { info?: number; warning?: number; error?: number },
  dimension: 'width' | 'height',
  profileName: string,
  maxValue: number
): ValidationResult {
  const { info, warning, error } = thresholds;
  const thresholdType = `${dimension}Thresholds`;

  // Validate individual values are positive
  if (info !== undefined) {
    const result = validatePositiveNumber(info, `${thresholdType}.info in profile "${profileName}"`);
    if (!result.valid) return result;
  }

  if (warning !== undefined) {
    const result = validatePositiveNumber(warning, `${thresholdType}.warning in profile "${profileName}"`);
    if (!result.valid) return result;
  }

  if (error !== undefined) {
    const result = validatePositiveNumber(error, `${thresholdType}.error in profile "${profileName}"`);
    if (!result.valid) return result;
  }

  // Check ascending order: info < warning
  if (info !== undefined && warning !== undefined && info >= warning) {
    return {
      valid: false,
      error: {
        field: `${thresholdType} in profile "${profileName}"`,
        message: `info (${info}) must be less than warning (${warning})`,
        value: { info, warning },
      },
    };
  }

  // Check ascending order: warning <= error
  if (warning !== undefined && error !== undefined && warning > error) {
    return {
      valid: false,
      error: {
        field: `${thresholdType} in profile "${profileName}"`,
        message: `warning (${warning}) must be less than or equal to error (${error})`,
        value: { warning, error },
      },
    };
  }

  // Check error matches max value
  const maxField = dimension === 'width' ? 'maxWidth' : 'maxHeight';
  if (error !== undefined && error !== maxValue) {
    return {
      valid: false,
      error: {
        field: `${thresholdType}.error in profile "${profileName}"`,
        message: `must match ${maxField} (${maxValue})`,
        value: error,
      },
    };
  }

  return { valid: true };
}

/**
 * Validates a single viewport profile
 *
 * @param profile - Profile to validate
 * @param profileName - Name of the profile for error messages
 * @returns Validation result
 */
export function validateProfile(
  profile: ViewportProfile,
  profileName: string
): ValidationResult {
  // Validate required maxWidth
  const widthResult = validatePositiveNumber(
    profile.maxWidth,
    `maxWidth in profile "${profileName}"`
  );
  if (!widthResult.valid) return widthResult;

  // Validate required maxHeight
  const heightResult = validatePositiveNumber(
    profile.maxHeight,
    `maxHeight in profile "${profileName}"`
  );
  if (!heightResult.valid) return heightResult;

  // Validate width thresholds if present
  if (profile.widthThresholds) {
    const result = validateThresholdOrdering(
      profile.widthThresholds,
      'width',
      profileName,
      profile.maxWidth
    );
    if (!result.valid) return result;
  }

  // Validate height thresholds if present
  if (profile.heightThresholds) {
    const result = validateThresholdOrdering(
      profile.heightThresholds,
      'height',
      profileName,
      profile.maxHeight
    );
    if (!result.valid) return result;
  }

  return { valid: true };
}

/**
 * Formats a validation error into a human-readable message
 *
 * @param error - Validation error
 * @returns Formatted error message
 */
export function formatValidationError(error: ValidationError): string {
  return `Invalid ${error.field}: ${error.message}, got ${JSON.stringify(error.value)}`;
}

/**
 * Validates complete viewport configuration
 *
 * @param config - User-provided configuration to validate
 * @returns Validation result
 */
export function validateViewport(config: PartialConfig): ValidationResult {
  const viewport = config.viewport;
  if (!viewport) {
    return { valid: true };
  }

  // Validate direct maxWidth override
  if (viewport.maxWidth !== undefined) {
    const result = validatePositiveNumber(viewport.maxWidth, 'viewport.maxWidth');
    if (!result.valid) return result;
  }

  // Validate direct maxHeight override
  if (viewport.maxHeight !== undefined) {
    const result = validatePositiveNumber(viewport.maxHeight, 'viewport.maxHeight');
    if (!result.valid) return result;
  }

  // Validate custom profiles
  if (viewport.profiles) {
    for (const [profileName, profile] of Object.entries(viewport.profiles)) {
      const result = validateProfile(profile, profileName);
      if (!result.valid) return result;
    }
  }

  return { valid: true };
}

/**
 * Validates viewport configuration, throwing on error
 *
 * This is the main entry point matching the original API.
 *
 * @param config - User-provided configuration to validate
 * @throws Error if configuration is invalid
 */
export function validateViewportConfigOrThrow(config: PartialConfig): void {
  const result = validateViewport(config);
  if (!result.valid) {
    throw new Error(formatValidationError(result.error));
  }
}
