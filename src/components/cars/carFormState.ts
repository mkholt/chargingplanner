import { DEFAULT_TARGET_PERCENT, isValidTargetPercent } from '@/utils/constants';

/** Form state for editing/adding a car */
export type CarFormState = {
  name: string;
  batterySize: number;
  maxPower: number;
  defaultTargetPercent: string;
};

export const DEFAULT_CAR_FORM: CarFormState = {
  name: '',
  batterySize: 60,
  maxPower: 11,
  defaultTargetPercent: String(DEFAULT_TARGET_PERCENT),
};

export function isCarFormValid({ name, batterySize, maxPower, defaultTargetPercent }: CarFormState): boolean {
  return name.trim() !== '' && batterySize > 0 && maxPower > 0 && isValidTargetPercent(Number(defaultTargetPercent));
}

export function toCarProfile(state: CarFormState) {
  return { ...state, name: state.name.trim(), defaultTargetPercent: Number(state.defaultTargetPercent) };
}
