export { findOptimalChargingWindow } from './chargingCalculator';
export type { ChargingResult } from './chargingCalculator';
export {
  decodeSyncData,
  encodeSyncData,
  formatShareableUrl,
  formatSyncCode,
  mergeCars,
  parseAnyFormat,
  parseShareableUrl,
  SyncDataTooLargeError,
} from './carSyncCodec';
export type { MergeResult, SkodaAccessExport, SyncCar, SyncData } from './carSyncCodec';
export {
  CHARGING_EFFICIENCY,
  CHARGING_POWER_OPTIONS,
  DEBOUNCE_MS,
  LS_KEYS,
  MS_PER_DAY,
  MS_PER_HOUR,
  MS_PER_MINUTE,
  QUERY_TIMING,
  roundToCents,
  VIN_PATTERN,
} from './constants';
export {
  findSlotIndexByTime,
  formatDuration,
  formatMediumDate,
  formatShortDate,
  formatTime,
  formatTimeValue,
  getIntervalOffset,
  getLocalDateString,
  getNextOccurrence,
  isToday,
  isTomorrow,
  roundToNext15Minutes,
  toDateTimeLocalString,
} from './dateUtils';
export { getPriceUnit, mapApiResponseToPrices } from './priceMapper';
export { getPriceSourceString } from './priceSourceUtils';
export type { PriceDetails, PriceMapResult, PriceSlot } from './priceMapper';
export { buildTimeline } from './timelineBuilder';
export type { TimelineData } from './timelineBuilder';
export { CALCULATION_ERROR_CODES, type CalculationErrorCode } from './errors';
export { getErrorMessage } from './errorMessages';
export {
  assertPasswordLength,
  EXPORT_PBES2_ITERATIONS,
  generateExportCode,
  normalizeExportCode,
  openAccess,
  openWithPassword,
  PasswordTooShortError,
  sealAccess,
  sealWithPassword,
  VAULT_MIN_PASSWORD_LENGTH,
  VAULT_PBES2_ITERATIONS,
  VaultLockedError,
  WrongExportCodeError,
  WrongPasswordError,
} from './skodaVaultCrypto';
export { getSkodaLinkStatus, SKODA_EXPIRY_WARNING_DAYS, type SkodaLinkStatus } from './skodaLinkStatus';

export { createHostedShare, parseHostedShare, openHostedShare, WrongShareCodeError } from './hostedShare';
export type { HostedShare, HostedShareReference } from './hostedShare';
