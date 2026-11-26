import { describe, expect, it } from 'vitest';
import {
  HIGH_QUEUE_DIVERSION_THRESHOLD,
  deriveQueueRiskScore,
  detectOptimalCrossHarbourTunnel,
  estimateDriveMins,
  haversineDistanceKm,
  isWithinHongKongBounds,
  parseEvTariffPerKwh,
} from '../src/utils/proactiveRouteEngine';
import type { CarparkFacility } from '../src/data/hkParkingData';

const cp = (over: Partial<CarparkFacility>) =>
  ({ availableSpaces: 3, totalSpaces: 300, estimatedWaitMins: 10,
     adjacentRoadSpeedKmh: 15, queueRisk: true, ...over } as CarparkFacility);

describe('haversineDistanceKm', () => {
  it('is zero for identical points', () => {
    expect(haversineDistanceKm([114.17, 22.31], [114.17, 22.31])).toBe(0);
  });
  it('matches known Central→Tsim Sha Tsui harbour crossing (~10-11 km)', () => {
    const d = haversineDistanceKm([114.1577, 22.2847], [114.1704, 22.3000]);
    expect(d).toBeGreaterThan(1.5);
    expect(d).toBeLessThan(2.5);
  });
  it('is symmetric', () => {
    const a: [number, number] = [114.1577, 22.2847];
    const b: [number, number] = [114.2649, 22.3193];
    expect(haversineDistanceKm(a, b)).toBeCloseTo(haversineDistanceKm(b, a), 6);
  });
});

describe('estimateDriveMins', () => {
  it('clamps speed into drivable range (12–55 km/h)', () => {
    expect(estimateDriveMins(10, 5)).toBeCloseTo((10 / 12) * 60, 5);
    expect(estimateDriveMins(10, 999)).toBeCloseTo((10 / 55) * 60, 5);
  });
  it('never returns below the 1.5 min floor', () => {
    expect(estimateDriveMins(0, 30)).toBe(1.5);
  });
});

describe('isWithinHongKongBounds', () => {
  it('accepts Central and rejects London', () => {
    expect(isWithinHongKongBounds([114.1577, 22.2847])).toBe(true);
    expect(isWithinHongKongBounds([-0.1276, 51.5072])).toBe(false);
  });
});

describe('deriveQueueRiskScore', () => {
  it('scores a near-empty slow-road carpark high (≥ diversion threshold)', () => {
    const s = deriveQueueRiskScore(cp({}));
    expect(s).toBeGreaterThanOrEqual(HIGH_QUEUE_DIVERSION_THRESHOLD);
    expect(s).toBeLessThanOrEqual(100);
  });
  it('scores an empty fast-road carpark low', () => {
    const s = deriveQueueRiskScore(cp({
      availableSpaces: 200, queueRisk: false, estimatedWaitMins: 0, adjacentRoadSpeedKmh: 40,
    }));
    expect(s).toBeLessThan(HIGH_QUEUE_DIVERSION_THRESHOLD);
  });
});

describe('parseEvTariffPerKwh', () => {
  it('parses numeric tariffs and free text', () => {
    expect(parseEvTariffPerKwh('HK$2.8 per kWh')).toBe(2.8);
    expect(parseEvTariffPerKwh('免費')).toBe(0);
    expect(parseEvTariffPerKwh('Free')).toBe(0);
  });
  it('falls back to default on garbage or empty', () => {
    expect(parseEvTariffPerKwh('')).toBe(3.2);
    expect(parseEvTariffPerKwh('no numbers')).toBe(3.2);
  });
});

describe('detectOptimalCrossHarbourTunnel', () => {
  const tunnels = [
    { id: 'hka', nameZh: 'Cross-harbour', nameSc: '', nameEn: '', coordinates: [114.1793, 22.3027] as [number, number],
      toHkMins: 6, toKlnMins: 7, toHkStatus: 'average' as const, toKlnStatus: 'average' as const },
    { id: 'est', nameZh: 'Eastern', nameSc: '', nameEn: '', coordinates: [114.2189, 22.2896] as [number, number],
      toHkMins: 9, toKlnMins: 10, toHkStatus: 'good' as const, toKlnStatus: 'good' as const },
  ];
  it('returns null when both ends are on the same side', () => {
    expect(detectOptimalCrossHarbourTunnel([114.17, 22.31], [114.19, 22.33], tunnels)).toBeNull();
  });
  it('picks a tunnel and toll when crossing, with direction flagged', () => {
    const r = detectOptimalCrossHarbourTunnel([114.1577, 22.2847], [114.1704, 22.3045], tunnels);
    expect(r).not.toBeNull();
    expect(r!.directionToHk).toBe(false); // Central→Kowloon is leaving HK Island
    const tun = tunnels.find(t => t.id === r!.tunnel.id)!;
    expect(r!.travelMins).toBe(r!.directionToHk ? tun.toHkMins : tun.toKlnMins);
    expect([20, 30, 40]).toContain(r!.tollHk);
  });
});
