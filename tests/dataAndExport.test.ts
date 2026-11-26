import { readFileSync } from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';
import {
  DISTRICT_PRESETS, INITIAL_CCTV_CAMERAS, INITIAL_ROADS,
  INITIAL_TRAFFIC_INCIDENTS, INITIAL_TUNNEL_MONITORS,
} from '../src/data/hkParkingData';
import { generateStandaloneSingleFileHtml } from '../src/utils/exportStandaloneHtml';
import { isWithinHongKongBounds } from '../src/utils/proactiveRouteEngine';

const catalog = JSON.parse(
  readFileSync(path.resolve(__dirname, '../public/hk-gov-carparks-catalog.json'), 'utf8')
);

describe('static catalogs', () => {
  it('district presets all have valid HK center coordinates', () => {
    expect(DISTRICT_PRESETS.length).toBeGreaterThanOrEqual(18);
    for (const d of DISTRICT_PRESETS) {
      if (d.key === 'all') continue;
      expect(isWithinHongKongBounds(d.center)).toBe(true);
    }
  });
  it('gov carpark catalog is a non-empty array of objects', () => {
    expect(Array.isArray(catalog)).toBe(true);
    expect(catalog.length).toBeGreaterThan(0);
    expect(typeof catalog[0]).toBe('object');
  });
  it('Tunnel monitors are 3 with sane travel times', () => {
    expect(INITIAL_TUNNEL_MONITORS.length).toBe(3);
    for (const t of INITIAL_TUNNEL_MONITORS) {
      expect(t.toHkMins).toBeGreaterThan(0);
      expect(t.toKlnMins).toBeGreaterThan(0);
    }
  });
  it('CCTV camera ids are unique', () => {
    const ids = new Set(INITIAL_CCTV_CAMERAS.map(c => c.id));
    expect(ids.size).toBe(INITIAL_CCTV_CAMERAS.length);
  });
  it('incidents parse', () => {
    expect(INITIAL_TRAFFIC_INCIDENTS.length).toBeGreaterThan(0);
  });
  it('roads have coordinates polylines', () => {
    expect(INITIAL_ROADS.length).toBeGreaterThan(0);
    expect(INITIAL_ROADS[0].coordinates.length).toBeGreaterThan(1);
  });
});

describe('standalone HTML export', () => {
  it('embeds the dataset and no live-network key', () => {
    const html = generateStandaloneSingleFileHtml(
      [], [], [], INITIAL_CCTV_CAMERAS, INITIAL_TUNNEL_MONITORS, INITIAL_TRAFFIC_INCIDENTS
    );
    expect(html.toLowerCase()).toContain('<!doctype html>');
    expect(html).not.toMatch(/__PP_KEY__/);
    expect(html).not.toContain('__DATA__');
    const i = html.indexOf('var STATE = {');
    expect(i).toBeGreaterThan(-1);
    expect(html).toContain(INITIAL_TUNNEL_MONITORS[0].nameZh);
    expect(html.length).toBeGreaterThan(20000);
  });
});
