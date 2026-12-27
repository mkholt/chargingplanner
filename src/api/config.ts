import { VEHICLE_API_PATH, VEHICLE_CAPABILITIES_PATH } from '../../shared/vehicleRoutes';

// Centralized API configuration
export const API_BASE = import.meta.env.VITE_API_BASE || 'https://stromligning.dk';
export const USE_MOCK_API = import.meta.env.VITE_USE_MOCK_API === 'true';
export const VEHICLE_CAPABILITIES_URL = `${window.location.origin}${VEHICLE_CAPABILITIES_PATH}`;
/**
 * The vehicle proxy is served from the app's own origin, so tokens never leave it and the CSP needs no extra source.
 * Whether one is deployed there is detected at runtime (VehicleProxyContext).
 */
export const VEHICLE_PROXY_URL = `${window.location.origin}${VEHICLE_API_PATH}`;
