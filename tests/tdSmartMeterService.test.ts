import { describe, expect, it } from 'vitest';
import {
  decodeTdOperatingPeriod, decodeTdVehicleType, getSmartMeterOccupancyColor,
  mapTdDistrictToKey,
} from '../src/utils/tdSmartMeterService';

describe('getSmartMeterOccupancyColor', () => {
  it('maps free→busy colours across the range', () => {
    expect(getSmartMeterOccupancyColor(5)).toBe(getSmartMeterOccupancyColor(10));
    expect(getSmartMeterOccupancyColor(95)).not.toBe(getSmartMeterOccupancyColor(5));
  });
});

describe('decodeTdOperatingPeriod', () => {
  it('decodes a standard 24H M/T code into a trilingual label', () => {
    const r = decodeTdOperatingPeriod('24H M/T');
    expect(r.en).toMatch(/24/);
    expect(r.zhHk.length).toBeGreaterThan(0);
    expect(r.zhCn.length).toBeGreaterThan(0);
  });
});

describe('decodeTdVehicleType', () => {
  it('decodes common vehicle type codes', () => {
    expect(decodeTdVehicleType('A').en).toMatch(/car/i);
    expect(decodeTdVehicleType('M').en.length).toBeGreaterThan(0);
  });
});

describe('mapTdDistrictToKey', () => {
  it('maps known TD district names to app district keys', () => {
    expect(mapTdDistrictToKey('Central and Western')).toBeTruthy();
    expect(mapTdDistrictToKey('YAU TSIM MONG')).toBeTruthy();
  });
});
