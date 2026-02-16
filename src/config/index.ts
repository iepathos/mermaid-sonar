/**
 * Configuration module
 *
 * Provides configuration loading, defaults, and viewport profile management.
 *
 * @example
 * ```typescript
 * import { loadConfig, defaultConfig } from './config';
 *
 * // Load configuration from file system
 * const config = await loadConfig();
 *
 * // Or use defaults directly
 * const rules = defaultConfig.rules;
 * ```
 *
 * @module config
 */

/** Configuration loaders for file-based config discovery */
export { loadConfig, loadConfigSync } from './loader';

/** Default configuration with research-backed thresholds */
export { defaultConfig } from './defaults';

/** Built-in viewport profiles for common rendering contexts */
export { builtInViewportProfiles, getBuiltInProfile, getDefaultProfile } from './viewport-profiles';

/** Viewport resolution utilities for applying constraints to rules */
export { resolveViewportConfig, applyViewportToRuleConfig } from './viewport-resolver';

/** Core configuration types */
export type { Config, PartialConfig, ViewportConfig, ViewportProfile } from './types';

/** Viewport resolution types */
export type { ResolvedViewportConfig, CliViewportOptions } from './viewport-resolver';
