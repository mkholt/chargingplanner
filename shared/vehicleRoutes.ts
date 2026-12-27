/** Same-origin API paths shared by the browser, Vite and the combined server. */
export const VEHICLE_API_PATH = '/api/vehicle';
export const CAPABILITIES_PATH = '/capabilities';
export const VEHICLE_CAPABILITIES_PATH = `${VEHICLE_API_PATH}${CAPABILITIES_PATH}`;

/** Volvo account and read-only vehicle routes beneath the shared proxy. */
export const VOLVO_PATH = '/v1/volvo';
export const VOLVO_CALLBACK_PATH = `${VEHICLE_API_PATH}${VOLVO_PATH}/callback`;
