import { findOptimalChargingWindow, type ChargingInput } from '@/utils/chargingCalculator';
import { CHARGING_EFFICIENCY } from '@/utils/constants';
import type { PriceSlot, PriceDetails } from '@/utils/priceMapper';

/** Helper to create PriceSlot array from prices for testing */
function createSlots(prices: number[], intervalMinutes: number = 60): PriceSlot[] {
  const baseTime = new Date(2025, 0, 1, 0, 0, 0);
  return prices.map((price, i) => ({
    timestamp: new Date(baseTime.getTime() + i * intervalMinutes * 60000),
    total: price,
    hasData: true,
  }));
}

/** Helper to create PriceSlot array with price details (spot + surcharge + tariffs) */
function createSlotsWithDetails(
  prices: { spot: number; surcharge?: number; tariff: number }[],
  intervalMinutes: number = 60
): PriceSlot[] {
  const baseTime = new Date(2025, 0, 1, 0, 0, 0);
  return prices.map((price, i) => {
    const spotValue = price.spot / 1.25; // Remove VAT to get base value
    const spotVat = spotValue * 0.25;
    const surcharge = price.surcharge ?? 0;
    const surchargeValue = surcharge / 1.25;
    const surchargeVat = surchargeValue * 0.25;
    const details: PriceDetails = {
      electricity: {
        value: spotValue,
        vat: spotVat,
        total: price.spot,
        unit: 'kr/kWh',
      },
      surcharge: { value: surchargeValue, vat: surchargeVat, total: surcharge, unit: 'kr/kWh' },
      transmission: {
        systemTariff: { value: 0, vat: 0, total: 0, unit: 'kr/kWh' },
        netTariff: { value: 0, vat: 0, total: 0, unit: 'kr/kWh' },
      },
      electricityTax: { value: 0, vat: 0, total: 0, unit: 'kr/kWh' },
      distribution: { value: 0, vat: 0, total: 0, unit: 'kr/kWh' },
    };
    return {
      timestamp: new Date(baseTime.getTime() + i * intervalMinutes * 60000),
      total: price.spot + surcharge + price.tariff,
      details,
      hasData: true,
    };
  });
}

describe('findOptimalChargingWindow', () => {
  describe('invalid inputs', () => {
    it('returns null when endPercent <= startPercent', () => {
      const input: ChargingInput = {
        startPercent: 80,
        endPercent: 20,
        batterySize: 60,
        chargingSpeed: 11,
        slots: createSlots([1, 2, 3, 4]),
        intervalMinutes: 60,
      };
      expect(findOptimalChargingWindow(input)).toBeNull();

      // Also test equal percentages
      input.endPercent = 80;
      expect(findOptimalChargingWindow(input)).toBeNull();
    });

    it('returns null when chargingSpeed is zero or negative', () => {
      const input: ChargingInput = {
        startPercent: 20,
        endPercent: 80,
        batterySize: 60,
        chargingSpeed: 0,
        slots: createSlots([1, 2, 3, 4]),
        intervalMinutes: 60,
      };
      expect(findOptimalChargingWindow(input)).toBeNull();
    });

    it('returns null when batterySize is zero or negative', () => {
      const input: ChargingInput = {
        startPercent: 20,
        endPercent: 80,
        batterySize: 0,
        chargingSpeed: 11,
        slots: createSlots([1, 2, 3, 4]),
        intervalMinutes: 60,
      };
      expect(findOptimalChargingWindow(input)).toBeNull();
    });

    it('returns null when duration exceeds available price slots', () => {
      const input: ChargingInput = {
        startPercent: 0,
        endPercent: 100,
        batterySize: 100,
        chargingSpeed: 11,
        slots: createSlots([1, 2]), // Only 2 hours of prices, need ~9 hours
        intervalMinutes: 60,
      };
      expect(findOptimalChargingWindow(input)).toBeNull();
    });
  });

  describe('energy calculation', () => {
    it('correctly calculates energy needed including charging losses', () => {
      const input: ChargingInput = {
        startPercent: 20,
        endPercent: 80,
        batterySize: 60,
        chargingSpeed: 50, // Fast charging to complete quickly
        slots: createSlots([1, 1, 1, 1]),
        intervalMinutes: 60,
      };
      const result = findOptimalChargingWindow(input);
      expect(result).not.toBeNull();
      // 60% of 60kWh = 36kWh in battery, but we need 36/0.9 = 40kWh from grid
      const batteryEnergy = 36;
      const gridEnergy = batteryEnergy / CHARGING_EFFICIENCY;
      expect(result!.energyNeeded).toBe(gridEnergy);
    });
  });

  describe('optimal window finding with 60-minute intervals', () => {
    it('finds the cheapest single-hour window', () => {
      // With 90% efficiency: 9kWh in battery needs 10kWh from grid
      // At 10kW charging speed, this takes exactly 1 hour
      const slots = createSlots([3, 5, 1, 4, 2]);
      const input: ChargingInput = {
        startPercent: 0,
        endPercent: 18, // 18% of 50kWh = 9kWh in battery = 10kWh from grid
        batterySize: 50,
        chargingSpeed: 10, // 10kWh from grid, 1 hour charging
        slots,
        intervalMinutes: 60,
      };
      const result = findOptimalChargingWindow(input);
      expect(result).not.toBeNull();
      // Cheapest price (1) is at index 2 (02:00)
      expect(result!.startTime).toEqual(slots[2].timestamp);
      expect(result!.windowSlots).toHaveLength(1);
      expect(result!.durationHours).toBe(1);
    });

    it('finds the cheapest multi-hour window', () => {
      // With 90% efficiency: 27kWh in battery needs 30kWh from grid
      // At 10kW charging speed, this takes exactly 3 hours
      const slots = createSlots([5, 4, 1, 2, 3, 6]);
      const input: ChargingInput = {
        startPercent: 0,
        endPercent: 54, // 54% of 50kWh = 27kWh in battery = 30kWh from grid
        batterySize: 50,
        chargingSpeed: 10, // 30kWh from grid, 3 hours charging
        slots,
        intervalMinutes: 60,
      };
      const result = findOptimalChargingWindow(input);
      expect(result).not.toBeNull();
      // Window [1, 2, 3] starts at index 2 (02:00)
      expect(result!.startTime).toEqual(slots[2].timestamp);
      expect(result!.durationHours).toBe(3);
      expect(result!.windowSlots.map(s => s.total)).toEqual([1, 2, 3]);
    });

    it('calculates total cost correctly', () => {
      // With 90% efficiency: 18kWh in battery needs 20kWh from grid
      // At 10kW charging speed, this takes 2 hours
      const input: ChargingInput = {
        startPercent: 0,
        endPercent: 36, // 36% of 50kWh = 18kWh in battery = 20kWh from grid
        batterySize: 50,
        chargingSpeed: 10, // 20kWh from grid, 2 hours charging
        slots: createSlots([2, 3]),
        intervalMinutes: 60,
      };
      const result = findOptimalChargingWindow(input);
      expect(result).not.toBeNull();
      // Cost = (2 + 3) * 10kW * 1h = 50 kr
      expect(result!.totalCost).toBe(50);
    });
  });

  describe('optimal window finding with 15-minute intervals', () => {
    it('finds the cheapest window with 15-minute intervals', () => {
      // With 90% efficiency: 8kWh in battery needs 8.89kWh from grid
      // At 8.89kW charging speed, this takes 1 hour = 4 intervals
      const slots = createSlots([4, 4, 4, 4, 1, 1, 1, 1, 3, 3, 3, 3], 15);
      const input: ChargingInput = {
        startPercent: 0,
        endPercent: 20,
        batterySize: 40,
        chargingSpeed: 8.89, // 8.89kWh from grid, 1 hour = 4 intervals
        slots,
        intervalMinutes: 15,
      };
      const result = findOptimalChargingWindow(input);
      expect(result).not.toBeNull();
      // Cheapest window starts at index 4 (01:00)
      expect(result!.startTime).toEqual(slots[4].timestamp);
      expect(result!.intervalMinutes).toBe(15);
      expect(result!.windowSlots.map(s => s.total)).toEqual([1, 1, 1, 1]);
    });

    it('handles partial intervals correctly', () => {
      // With 90% efficiency: 4kWh in battery needs 4.44kWh from grid
      // At 8.89kW charging speed, this takes 0.5 hours = 2 intervals at 15m
      const slots = createSlots([5, 5, 1, 2, 3, 3], 15);
      const input: ChargingInput = {
        startPercent: 0,
        endPercent: 10,
        batterySize: 40,
        chargingSpeed: 8.89, // 4.44kWh from grid, 0.5 hours
        slots,
        intervalMinutes: 15,
      };
      const result = findOptimalChargingWindow(input);
      expect(result).not.toBeNull();
      // Window [1, 2] starts at index 2 (00:30)
      expect(result!.startTime).toEqual(slots[2].timestamp);
      expect(result!.durationHours).toBe(0.5);
    });
  });

  describe('edge cases', () => {
    it('handles charging from 0% to 100%', () => {
      // With 90% efficiency: 50kWh in battery needs 55.56kWh from grid
      // At 55.56kW charging speed, this takes 1 hour
      const slots = createSlots([1, 2, 3]);
      const input: ChargingInput = {
        startPercent: 0,
        endPercent: 100,
        batterySize: 50,
        chargingSpeed: 55.56, // 55.56kWh from grid, 1 hour charging
        slots,
        intervalMinutes: 60,
      };
      const result = findOptimalChargingWindow(input);
      expect(result).not.toBeNull();
      // Grid energy = 50 / 0.9 = 55.56kWh
      expect(result!.energyNeeded).toBeCloseTo(55.56, 1);
      expect(result!.durationHours).toBe(1);
      // Cheapest slot is at index 0 (00:00)
      expect(result!.startTime).toEqual(slots[0].timestamp);
    });

    it('works when only one valid window exists', () => {
      // With 90% efficiency: 18kWh in battery needs 20kWh from grid
      // At 10kW charging speed, this takes 2 hours
      const slots = createSlots([1, 2]);
      const input: ChargingInput = {
        startPercent: 0,
        endPercent: 45, // 45% of 40kWh = 18kWh in battery = 20kWh from grid
        batterySize: 40,
        chargingSpeed: 10, // 20kWh from grid, 2 hours
        slots,
        intervalMinutes: 60,
      };
      const result = findOptimalChargingWindow(input);
      expect(result).not.toBeNull();
      // Only window starts at index 0 (00:00)
      expect(result!.startTime).toEqual(slots[0].timestamp);
      expect(result!.windowSlots).toHaveLength(2);
    });

    it('handles uniform prices', () => {
      // With 90% efficiency: 10kWh in battery needs 11.11kWh from grid
      // At 11.11kW charging speed, this takes 1 hour
      const slots = createSlots([2, 2, 2, 2]);
      const input: ChargingInput = {
        startPercent: 20,
        endPercent: 40,
        batterySize: 50,
        chargingSpeed: 11.11, // 11.11kWh from grid, 1 hour
        slots,
        intervalMinutes: 60,
      };
      const result = findOptimalChargingWindow(input);
      expect(result).not.toBeNull();
      // Should return first window since all costs are equal
      expect(result!.startTime).toEqual(slots[0].timestamp);
    });
  });

  describe('timestamp-based results', () => {
    it('returns correct startTime and endTime', () => {
      const slots = createSlots([3, 5, 1, 4, 2]);
      const input: ChargingInput = {
        startPercent: 0,
        endPercent: 18, // 18% of 50kWh = 9kWh in battery = 10kWh from grid
        batterySize: 50,
        chargingSpeed: 10, // 10kWh from grid, 1 hour charging
        slots,
        intervalMinutes: 60,
      };
      const result = findOptimalChargingWindow(input);
      expect(result).not.toBeNull();
      // Cheapest is at index 2, which is 02:00
      expect(result!.startTime).toEqual(slots[2].timestamp);
      // End time is 1 hour later (03:00)
      expect(result!.endTime.getTime()).toBe(slots[2].timestamp.getTime() + 60 * 60 * 1000);
    });

    it('returns windowSlots containing the selected slots', () => {
      const slots = createSlots([5, 4, 1, 2, 3, 6]);
      const input: ChargingInput = {
        startPercent: 0,
        endPercent: 54, // 54% of 50kWh = 27kWh in battery = 30kWh from grid
        batterySize: 50,
        chargingSpeed: 10, // 30kWh from grid, 3 hours charging
        slots,
        intervalMinutes: 60,
      };
      const result = findOptimalChargingWindow(input);
      expect(result).not.toBeNull();
      expect(result!.windowSlots).toHaveLength(3);
      expect(result!.windowSlots.map(s => s.total)).toEqual([1, 2, 3]);
    });
  });

  describe('earliestStart and latestEnd constraints', () => {
    it('constrains search window with earliestStart', () => {
      // Prices: [5, 4, 1, 2, 3] at hours 00:00, 01:00, 02:00, 03:00, 04:00
      // Cheapest is at index 2 (02:00), but we constrain to start at 03:00
      const slots = createSlots([5, 4, 1, 2, 3]);
      const input: ChargingInput = {
        startPercent: 0,
        endPercent: 18, // 9kWh in battery = 10kWh from grid, 1 hour at 10kW
        batterySize: 50,
        chargingSpeed: 10,
        slots,
        intervalMinutes: 60,
        earliestStart: new Date(2025, 0, 1, 3, 0, 0), // 03:00
      };
      const result = findOptimalChargingWindow(input);
      expect(result).not.toBeNull();
      // Should pick index 3 (price 2) since index 2 (price 1) is before earliestStart
      expect(result!.startTime).toEqual(slots[3].timestamp);
      expect(result!.windowSlots[0].total).toBe(2);
    });

    it('constrains search window with latestEnd', () => {
      // Prices: [5, 4, 1, 2, 3] at hours 00:00, 01:00, 02:00, 03:00, 04:00
      // Cheapest is at index 2 (02:00), but we constrain to end by 02:00
      const slots = createSlots([5, 4, 1, 2, 3]);
      const input: ChargingInput = {
        startPercent: 0,
        endPercent: 18, // 9kWh in battery = 10kWh from grid, 1 hour at 10kW
        batterySize: 50,
        chargingSpeed: 10,
        slots,
        intervalMinutes: 60,
        latestEnd: new Date(2025, 0, 1, 2, 0, 0), // 02:00 - must finish by here
      };
      const result = findOptimalChargingWindow(input);
      expect(result).not.toBeNull();
      // Should pick index 1 (price 4) since it's the cheapest that ends by 02:00
      expect(result!.startTime).toEqual(slots[1].timestamp);
      expect(result!.windowSlots[0].total).toBe(4);
    });

    it('constrains search window with both earliestStart and latestEnd', () => {
      // Prices: [5, 4, 1, 2, 3, 6] at hours 00:00, 01:00, 02:00, 03:00, 04:00, 05:00
      const slots = createSlots([5, 4, 1, 2, 3, 6]);
      const input: ChargingInput = {
        startPercent: 0,
        endPercent: 18, // 9kWh in battery = 10kWh from grid, 1 hour at 10kW
        batterySize: 50,
        chargingSpeed: 10,
        slots,
        intervalMinutes: 60,
        earliestStart: new Date(2025, 0, 1, 1, 0, 0), // 01:00
        latestEnd: new Date(2025, 0, 1, 4, 0, 0), // 04:00
      };
      const result = findOptimalChargingWindow(input);
      expect(result).not.toBeNull();
      // Within 01:00-04:00 window, cheapest is at index 2 (price 1)
      expect(result!.startTime).toEqual(slots[2].timestamp);
      expect(result!.windowSlots[0].total).toBe(1);
    });

    it('handles earliestStart with partial offset into interval', () => {
      // Prices: [5, 1, 3] at hours 00:00, 01:00, 02:00
      // Start constrained to 01:30 (30 minutes into the 01:00 slot)
      const slots = createSlots([5, 1, 3]);
      const input: ChargingInput = {
        startPercent: 0,
        endPercent: 9, // 4.5kWh in battery = 5kWh from grid, 0.5 hours at 10kW
        batterySize: 50,
        chargingSpeed: 10,
        slots,
        intervalMinutes: 60,
        earliestStart: new Date(2025, 0, 1, 1, 30, 0), // 01:30
      };
      const result = findOptimalChargingWindow(input);
      expect(result).not.toBeNull();
      // Should start at 01:30, not 01:00
      expect(result!.startTime.getHours()).toBe(1);
      expect(result!.startTime.getMinutes()).toBe(30);
    });

    it('returns null when earliestStart equals latestEnd', () => {
      const slots = createSlots([1, 2, 3]);
      const sameTime = new Date(2025, 0, 1, 1, 0, 0);
      const input: ChargingInput = {
        startPercent: 0,
        endPercent: 18,
        batterySize: 50,
        chargingSpeed: 10,
        slots,
        intervalMinutes: 60,
        earliestStart: sameTime,
        latestEnd: sameTime,
      };
      const result = findOptimalChargingWindow(input);
      // No time available for charging
      expect(result).toBeNull();
    });

    it('returns null when charging duration exceeds constrained window', () => {
      // Need 2 hours of charging but window is only 1 hour
      const slots = createSlots([1, 2, 3, 4, 5]);
      const input: ChargingInput = {
        startPercent: 0,
        endPercent: 36, // 18kWh in battery = 20kWh from grid, 2 hours at 10kW
        batterySize: 50,
        chargingSpeed: 10,
        slots,
        intervalMinutes: 60,
        earliestStart: new Date(2025, 0, 1, 1, 0, 0), // 01:00
        latestEnd: new Date(2025, 0, 1, 2, 0, 0), // 02:00 - only 1 hour window
      };
      const result = findOptimalChargingWindow(input);
      expect(result).toBeNull();
    });

    it('handles 15-minute intervals with constraints', () => {
      // Prices at 15-minute intervals: 00:00, 00:15, 00:30, 00:45, 01:00, 01:15, 01:30, 01:45
      const slots = createSlots([5, 5, 1, 1, 3, 3, 3, 3], 15);
      const input: ChargingInput = {
        startPercent: 0,
        endPercent: 9, // 4.5kWh in battery = 5kWh from grid, 0.5 hours at 10kW = 2 intervals
        batterySize: 50,
        chargingSpeed: 10,
        slots,
        intervalMinutes: 15,
        earliestStart: new Date(2025, 0, 1, 0, 30, 0), // 00:30
        latestEnd: new Date(2025, 0, 1, 1, 30, 0), // 01:30
      };
      const result = findOptimalChargingWindow(input);
      expect(result).not.toBeNull();
      // Cheapest within window starts at 00:30 (index 2, price 1)
      expect(result!.startTime).toEqual(slots[2].timestamp);
      // Duration is 0.5 hours = 2 intervals, so windowSlots includes 2 slots
      expect(result!.durationHours).toBe(0.5);
      expect(result!.windowSlots).toHaveLength(2);
      expect(result!.windowSlots.map(s => s.total)).toEqual([1, 1]);
    });
  });

  describe('start time optimisation', () => {
    it('ends the window on a slot boundary when that is cheaper than starting on one', () => {
      // Only 02:00-03:00 is cheap and charging takes 1.665 hours, so the window
      // should be placed to finish exactly at 03:00 instead of starting at 02:00
      const slots = createSlots([9, 9, 1, 9, 9]);
      const input: ChargingInput = {
        startPercent: 0,
        endPercent: 33.3,
        batterySize: 50,
        chargingSpeed: 11.1111111,
        slots,
        intervalMinutes: 60,
      };
      const result = findOptimalChargingWindow(input);
      expect(result).not.toBeNull();
      expect(result!.endTime).toEqual(new Date(2025, 0, 1, 3, 0, 0));
      const actualDurationHours = (result!.endTime.getTime() - result!.startTime.getTime()) / (60 * 60 * 1000);
      expect(actualDurationHours).toBeCloseTo(result!.durationHours, 2);
    });

    it('still reaches the last slots when earliestStart falls mid-interval', () => {
      // The cheap slot is the second to last one; a mid-interval earliestStart
      // must not shrink the searchable range
      const slots = createSlots([4.1, 8.4, 7.1, 4.7, 4.8, 7.3, 9.7, 7.2, 2.7, 7.6]);
      const input: ChargingInput = {
        startPercent: 20,
        endPercent: 47, // 13.5kWh in battery = 15kWh from grid, ~1.36 hours at 11kW
        batterySize: 50,
        chargingSpeed: 11,
        slots,
        intervalMinutes: 60,
        earliestStart: new Date(2025, 0, 1, 0, 45, 0),
      };
      const result = findOptimalChargingWindow(input);
      expect(result).not.toBeNull();
      // Uses the cheap 08:00 slot, ending exactly when it ends
      expect(result!.endTime).toEqual(new Date(2025, 0, 1, 9, 0, 0));
      expect(result!.windowSlots.map(s => s.total)).toEqual([7.2, 2.7]);
    });

    it('never plans a later start when earliestStart is tightened past the previous plan', () => {
      const slots = createSlots([9.4, 1.3, 6.2, 6.9, 4.9, 2.5, 6.5, 6.8, 3.6, 2.5]);
      const baseInput: ChargingInput = {
        startPercent: 20,
        endPercent: 54,
        batterySize: 50,
        chargingSpeed: 11,
        slots,
        intervalMinutes: 60,
      };
      const atHour = findOptimalChargingWindow({
        ...baseInput,
        earliestStart: new Date(2025, 0, 1, 1, 0, 0),
      });
      const quarterPast = findOptimalChargingWindow({
        ...baseInput,
        earliestStart: new Date(2025, 0, 1, 1, 15, 0),
      });
      expect(atHour).not.toBeNull();
      expect(quarterPast).not.toBeNull();
      // The plan found from 01:00 starts well after 01:15, so tightening the
      // constraint must not push the plan later or make it more expensive
      expect(atHour!.startTime.getTime()).toBeGreaterThan(new Date(2025, 0, 1, 1, 15, 0).getTime());
      expect(quarterPast!.startTime.getTime()).toBeLessThanOrEqual(atHour!.startTime.getTime());
      expect(quarterPast!.totalCost).toBeLessThanOrEqual(atHour!.totalCost);
    });
  });

  describe('gaps in the price data', () => {
    // 00:00-02:00 and 03:00-05:00 have prices, 02:00-03:00 is missing
    const slots = createSlots([5, 4, 0, 3, 6]).filter((_, i) => i !== 2);
    const baseInput: ChargingInput = {
      startPercent: 0,
      endPercent: 9, // 4.5kWh in battery = 5kWh from grid, ~0.45 hours at 11kW
      batterySize: 50,
      chargingSpeed: 11,
      slots,
      intervalMinutes: 60,
    };

    it('never charges during a gap', () => {
      const result = findOptimalChargingWindow(baseInput);
      expect(result).not.toBeNull();
      expect(result!.startTime).toEqual(new Date(2025, 0, 1, 3, 0, 0));
      expect(result!.windowSlots.map(s => s.total)).toEqual([3]);
      expect(result!.totalCost).toBeGreaterThan(0);
    });

    it('ignores zero-price placeholders without rejecting genuine zero prices', () => {
      const [first, gap, last] = createSlots([4, 0, 0]);
      const result = findOptimalChargingWindow({ ...baseInput, slots: [first, { ...gap, hasData: false }, last] });
      expect(result?.startTime).toEqual(last.timestamp);
      expect(result?.totalCost).toBe(0);
    });

    it('does not count placeholders toward coverage of a charging window', () => {
      const slots = createSlots([4, 0, 3]);
      slots[1].hasData = false;
      const result = findOptimalChargingWindow({ ...baseInput, slots, endPercent: 30 }); // ~1.5 hours
      expect(result).toBeNull();
    });

    it('can end the window where the prices stop before a gap', () => {
      // Only 02:00-03:00 is cheap and 03:00-04:00 is missing, so the window must finish exactly at 03:00
      const gapSlots = createSlots([5, 9, 1, 0, 7, 7]).filter((_, i) => i !== 3);
      const result = findOptimalChargingWindow({ ...baseInput, slots: gapSlots, endPercent: 30 }); // ~1.5 hours
      expect(result).not.toBeNull();
      expect(result!.endTime).toEqual(new Date(2025, 0, 1, 3, 0, 0));
      expect(result!.windowSlots.map(s => s.total)).toEqual([9, 1]);
    });

    it('returns null when no window fits between the gaps', () => {
      const result = findOptimalChargingWindow({ ...baseInput, endPercent: 50 }); // ~2.5 hours
      expect(result).toBeNull();
    });
  });

  describe('cost breakdown calculation', () => {
    it('returns undefined costBreakdown when slots have no price details', () => {
      // Using createSlots which doesn't include details
      const slots = createSlots([2, 3]);
      const input: ChargingInput = {
        startPercent: 0,
        endPercent: 36, // 18kWh in battery = 20kWh from grid, 2 hours at 10kW
        batterySize: 50,
        chargingSpeed: 10,
        slots,
        intervalMinutes: 60,
      };
      const result = findOptimalChargingWindow(input);
      expect(result).not.toBeNull();
      expect(result!.costBreakdown).toBeUndefined();
    });

    it('calculates cost breakdown when price details are available', () => {
      // Spot: 1 kr/kWh, Tariff: 0.5 kr/kWh, Total: 1.5 kr/kWh
      // 10kWh at 1.5 kr/kWh = 15 kr total
      // Spot portion: 10kWh × 1 kr/kWh = 10 kr
      // Tariff portion: 10kWh × 0.5 kr/kWh = 5 kr
      const slots = createSlotsWithDetails([
        { spot: 1, tariff: 0.5 },
      ]);
      const input: ChargingInput = {
        startPercent: 0,
        endPercent: 18, // 9kWh in battery = 10kWh from grid, 1 hour at 10kW
        batterySize: 50,
        chargingSpeed: 10,
        slots,
        intervalMinutes: 60,
      };
      const result = findOptimalChargingWindow(input);
      expect(result).not.toBeNull();
      expect(result!.costBreakdown).toBeDefined();
      expect(result!.costBreakdown!.spotCost).toBe(10);
      expect(result!.costBreakdown!.tariffCost).toBe(5);
    });

    it('breakdown components sum to total cost', () => {
      const slots = createSlotsWithDetails([
        { spot: 1.2, tariff: 0.8 },
        { spot: 1.5, tariff: 0.7 },
      ]);
      const input: ChargingInput = {
        startPercent: 0,
        endPercent: 36, // 18kWh in battery = 20kWh from grid, 2 hours at 10kW
        batterySize: 50,
        chargingSpeed: 10,
        slots,
        intervalMinutes: 60,
      };
      const result = findOptimalChargingWindow(input);
      expect(result).not.toBeNull();
      expect(result!.costBreakdown).toBeDefined();
      // Verify spot + surcharges + tariff = total (within rounding tolerance)
      const summedCost = result!.costBreakdown!.spotCost +
                         result!.costBreakdown!.surchargesCost +
                         result!.costBreakdown!.tariffCost;
      expect(summedCost).toBeCloseTo(result!.totalCost, 2);
    });

    it('calculates breakdown correctly with varying prices per slot', () => {
      // Hour 1: spot=1, tariff=0.5, total=1.5
      // Hour 2: spot=2, tariff=1.0, total=3.0
      // 10kWh per hour at 10kW
      // Spot cost: 10×1 + 10×2 = 30
      // Tariff cost: 10×0.5 + 10×1.0 = 15
      const slots = createSlotsWithDetails([
        { spot: 1, tariff: 0.5 },
        { spot: 2, tariff: 1.0 },
      ]);
      const input: ChargingInput = {
        startPercent: 0,
        endPercent: 36, // 18kWh in battery = 20kWh from grid, 2 hours at 10kW
        batterySize: 50,
        chargingSpeed: 10,
        slots,
        intervalMinutes: 60,
      };
      const result = findOptimalChargingWindow(input);
      expect(result).not.toBeNull();
      expect(result!.costBreakdown).toBeDefined();
      expect(result!.costBreakdown!.spotCost).toBe(30);
      expect(result!.costBreakdown!.tariffCost).toBe(15);
      expect(result!.totalCost).toBe(45);
    });

    it('calculates breakdown correctly with supplier surcharges', () => {
      // Hour 1: spot=1, surcharge=0.2, tariff=0.3, total=1.5
      // Hour 2: spot=2, surcharge=0.5, tariff=0.5, total=3.0
      // 10kWh per hour at 10kW
      // Spot cost: 10×1 + 10×2 = 30
      // Surcharge cost: 10×0.2 + 10×0.5 = 7
      // Tariff cost: 10×0.3 + 10×0.5 = 8
      const slots = createSlotsWithDetails([
        { spot: 1, surcharge: 0.2, tariff: 0.3 },
        { spot: 2, surcharge: 0.5, tariff: 0.5 },
      ]);
      const input: ChargingInput = {
        startPercent: 0,
        endPercent: 36, // 18kWh in battery = 20kWh from grid, 2 hours at 10kW
        batterySize: 50,
        chargingSpeed: 10,
        slots,
        intervalMinutes: 60,
      };
      const result = findOptimalChargingWindow(input);
      expect(result).not.toBeNull();
      expect(result!.costBreakdown).toBeDefined();
      expect(result!.costBreakdown!.spotCost).toBe(30);
      expect(result!.costBreakdown!.surchargesCost).toBe(7);
      expect(result!.costBreakdown!.tariffCost).toBe(8);
      expect(result!.totalCost).toBe(45);
    });

    it('calculates breakdown correctly with 15-minute intervals', () => {
      // 4 intervals of 15 minutes each = 1 hour
      // Each interval: spot=1, tariff=0.5, total=1.5
      // At 10kW for 1 hour = 10kWh total
      // Spot cost: 10 × 1 = 10
      // Tariff cost: 10 × 0.5 = 5
      const slots = createSlotsWithDetails([
        { spot: 1, tariff: 0.5 },
        { spot: 1, tariff: 0.5 },
        { spot: 1, tariff: 0.5 },
        { spot: 1, tariff: 0.5 },
      ], 15);
      const input: ChargingInput = {
        startPercent: 0,
        endPercent: 18, // 9kWh in battery = 10kWh from grid, 1 hour at 10kW
        batterySize: 50,
        chargingSpeed: 10,
        slots,
        intervalMinutes: 15,
      };
      const result = findOptimalChargingWindow(input);
      expect(result).not.toBeNull();
      expect(result!.costBreakdown).toBeDefined();
      expect(result!.costBreakdown!.spotCost).toBe(10);
      expect(result!.costBreakdown!.tariffCost).toBe(5);
    });

    it('handles partial intervals in breakdown calculation', () => {
      // Need 0.5 hours at 10kW = 5kWh
      // Uses first slot fully (if starting mid-slot) or partially
      // With 2 slots at 15min each, using 2 full intervals = 0.5 hours
      const slots = createSlotsWithDetails([
        { spot: 2, tariff: 1 },
        { spot: 2, tariff: 1 },
        { spot: 4, tariff: 2 }, // More expensive, won't be selected
      ], 15);
      const input: ChargingInput = {
        startPercent: 0,
        endPercent: 9, // 4.5kWh in battery = 5kWh from grid, 0.5 hours at 10kW
        batterySize: 50,
        chargingSpeed: 10,
        slots,
        intervalMinutes: 15,
      };
      const result = findOptimalChargingWindow(input);
      expect(result).not.toBeNull();
      expect(result!.costBreakdown).toBeDefined();
      // 5kWh × 2 kr/kWh spot = 10 kr spot
      // 5kWh × 1 kr/kWh tariff = 5 kr tariff
      expect(result!.costBreakdown!.spotCost).toBe(10);
      expect(result!.costBreakdown!.tariffCost).toBe(5);
    });

    it('accounts for partial start offset in breakdown', () => {
      // Start at 00:30, so first slot only has 0.5 fraction available
      // Need 0.5 hours = 5kWh at 10kW
      const slots = createSlotsWithDetails([
        { spot: 1, tariff: 0.5 }, // Only 0.5 fraction available due to earliestStart
        { spot: 1, tariff: 0.5 },
      ]);
      const input: ChargingInput = {
        startPercent: 0,
        endPercent: 9, // 4.5kWh in battery = 5kWh from grid, 0.5 hours at 10kW
        batterySize: 50,
        chargingSpeed: 10,
        slots,
        intervalMinutes: 60,
        earliestStart: new Date(2025, 0, 1, 0, 30, 0), // 00:30 - half into first slot
      };
      const result = findOptimalChargingWindow(input);
      expect(result).not.toBeNull();
      expect(result!.costBreakdown).toBeDefined();
      // 5kWh × 1 kr/kWh = 5 kr spot
      // 5kWh × 0.5 kr/kWh = 2.5 kr tariff
      expect(result!.costBreakdown!.spotCost).toBe(5);
      expect(result!.costBreakdown!.tariffCost).toBe(2.5);
    });
  });
});
