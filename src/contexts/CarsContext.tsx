import React, { createContext, useCallback, useContext, useMemo } from 'react';

import { useLocalStorage } from '@/hooks';
import { LS_KEYS } from '@/utils';

// ============ Types ============

/**
 * Link between a car profile and a Škoda vehicle (through the Škoda proxy).
 * `token` is absent while it is kept in the password-protected vault, or after the vault was reset.
 */
export type SkodaLink = {
  vin: string;
  /** ISO 8601 expiry of the proxy token (the same as the Škoda key behind it) */
  expiresAt: string;
  /** The proxy that issued the token. The token is only ever sent to this proxy. */
  proxyUrl: string;
  token?: string;
};

export type Car = {
  id: string;
  name: string;
  batterySize: number;
  maxPower: number;
  defaultTargetPercent?: number;
  skoda?: SkodaLink;
  /** Volvo VIN only. Account credentials stay on the proxy and are not exported. */
  volvoVin?: string;
};

/** Consolidated state for cars and selection */
type CarsState = {
  cars: Car[];
  selectedId: string | null;
};

type CarsContextType = {
  cars: Car[];
  selectedCarId: string | null;
  /** Derived: the currently selected car, or null if none selected */
  selectedCar: Car | null;
  setSelectedCarId: (id: string | null) => void;
  addCar: (car: Omit<Car, 'id'>) => Car;
  updateCar: (id: string, updates: Partial<Omit<Car, 'id'>>) => void;
  /** Update every car in one state change (used to move Škoda tokens in and out of the vault) */
  updateAllCars: (update: (car: Car) => Car) => void;
  deleteCar: (id: string) => void;
};

// ============ Context ============

const CarsContext = createContext<CarsContextType | null>(null);

// ============ Helpers ============

function generateId(): string {
  return Math.random().toString(36).slice(2);
}

const DEFAULT_STATE: CarsState = { cars: [], selectedId: null };

// ============ Provider ============

export const CarsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { value: state, setValue: setState } = useLocalStorage<CarsState>(
    LS_KEYS.CARS,
    DEFAULT_STATE
  );

  const setSelectedCarId = useCallback((id: string | null) => {
    setState(prev => ({ ...prev, selectedId: id }));
  }, [setState]);

  const addCar = useCallback((car: Omit<Car, 'id'>) => {
    const newCar: Car = { ...car, id: generateId() };
    setState(prev => ({ ...prev, cars: [...prev.cars, newCar] }));
    return newCar;
  }, [setState]);

  const updateCar = useCallback((id: string, updates: Partial<Omit<Car, 'id'>>) => {
    setState(prev => ({
      ...prev,
      cars: prev.cars.map(c => c.id === id ? { ...c, ...updates } : c),
    }));
  }, [setState]);

  const updateAllCars = useCallback((update: (car: Car) => Car) => {
    setState(prev => ({ ...prev, cars: prev.cars.map(update) }));
  }, [setState]);

  const deleteCar = useCallback((id: string) => {
    setState(prev => ({
      cars: prev.cars.filter(c => c.id !== id),
      // Atomically clear selection if deleted car was selected
      selectedId: prev.selectedId === id ? null : prev.selectedId,
    }));
  }, [setState]);

  // Derived: selected car lookup (memoized to avoid repeated finds)
  const selectedCar = useMemo(
    () => state.cars.find(c => c.id === state.selectedId) ?? null,
    [state.cars, state.selectedId]
  );

  return (
    <CarsContext.Provider
      value={{
        cars: state.cars,
        selectedCarId: state.selectedId,
        selectedCar,
        setSelectedCarId,
        addCar,
        updateCar,
        updateAllCars,
        deleteCar,
      }}
    >
      {children}
    </CarsContext.Provider>
  );
};

// ============ Hook ============

// eslint-disable-next-line react-refresh/only-export-components
export function useCars(): CarsContextType {
  const context = useContext(CarsContext);
  if (!context) {
    throw new Error('useCars must be used within a CarsProvider');
  }
  return context;
}
