import booleanPointInPolygon from '@turf/boolean-point-in-polygon';
import { bbox, booleanIntersects, lineString, point } from '@turf/turf';
import type { MovementSegment, VisitedLocation } from '../types/timeline';
import type { VisitStatus } from './municipalityMatcher';

export interface CountryGeoJSON {
  type: 'FeatureCollection';
  features: Array<{
    type: 'Feature';
    properties: {
      NAME: string;
      NAME_JA?: string;
      ISO_A2: string;
      ISO_A3: string;
    };
    geometry: {
      type: 'Polygon' | 'MultiPolygon';
      coordinates: number[][][] | number[][][][];
    };
  }>;
}

export interface VisitedCountry {
  code: string;
  name: string;
  nameJa: string;
  visitCount: number;
  transitCount?: number;
  status?: VisitStatus;
}

type CountryFeature = CountryGeoJSON['features'][0];

interface IndexedCountry {
  feature: CountryFeature;
  minLng: number;
  minLat: number;
  maxLng: number;
  maxLat: number;
}

export function getCountryStatus(item: VisitedCountry | undefined): VisitStatus | null {
  if (!item) return null;
  if (item.status) return item.status;
  return item.visitCount > 0 ? 'visited' : 'passed';
}

export async function loadCountryData(): Promise<CountryGeoJSON> {
  const response = await fetch(`${import.meta.env.BASE_URL}data/countries.geojson`);
  if (!response.ok) {
    throw new Error('Failed to load country data');
  }
  return response.json();
}

function buildCountryIndex(countryData: CountryGeoJSON): IndexedCountry[] {
  const indexed: IndexedCountry[] = [];
  for (const feature of countryData.features) {
    if (!feature.geometry || !feature.properties?.ISO_A3) continue;
    try {
      const [minLng, minLat, maxLng, maxLat] = bbox(
        feature as GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon>
      );
      indexed.push({ feature, minLng, minLat, maxLng, maxLat });
    } catch {
      continue;
    }
  }
  return indexed;
}

function recordCountryHit(
  visitedRecord: Record<string, VisitedCountry>,
  country: CountryFeature,
  kind: 'visit' | 'transit'
) {
  const code = country.properties.ISO_A3;
  const name = country.properties.NAME;
  const nameJa = country.properties.NAME_JA || name;

  const existing = visitedRecord[code];
  if (existing) {
    if (kind === 'visit') {
      existing.visitCount++;
      existing.status = 'visited';
    } else {
      existing.transitCount = (existing.transitCount || 0) + 1;
      if (!existing.status) {
        existing.status = existing.visitCount > 0 ? 'visited' : 'passed';
      }
    }
  } else {
    visitedRecord[code] = {
      code,
      name,
      nameJa,
      visitCount: kind === 'visit' ? 1 : 0,
      transitCount: kind === 'transit' ? 1 : 0,
      status: kind === 'visit' ? 'visited' : 'passed',
    };
  }
}

function findCountryIndexed(
  lat: number,
  lng: number,
  indexed: IndexedCountry[]
): CountryFeature | null {
  const pt = point([lng, lat]);

  for (const entry of indexed) {
    if (lng < entry.minLng || lng > entry.maxLng || lat < entry.minLat || lat > entry.maxLat) {
      continue;
    }
    try {
      if (
        booleanPointInPolygon(
          pt,
          entry.feature as GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon>
        )
      ) {
        return entry.feature;
      }
    } catch {
      continue;
    }
  }

  return null;
}

function findCountriesForSegment(
  segment: MovementSegment,
  indexed: IndexedCountry[]
): CountryFeature[] {
  const segMinLng = Math.min(segment.from.lng, segment.to.lng);
  const segMaxLng = Math.max(segment.from.lng, segment.to.lng);
  const segMinLat = Math.min(segment.from.lat, segment.to.lat);
  const segMaxLat = Math.max(segment.from.lat, segment.to.lat);

  const line = lineString([
    [segment.from.lng, segment.from.lat],
    [segment.to.lng, segment.to.lat],
  ]);

  const hits: CountryFeature[] = [];
  for (const entry of indexed) {
    if (
      segMaxLng < entry.minLng ||
      segMinLng > entry.maxLng ||
      segMaxLat < entry.minLat ||
      segMinLat > entry.maxLat
    ) {
      continue;
    }
    try {
      if (
        booleanIntersects(
          line,
          entry.feature as GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon>
        )
      ) {
        hits.push(entry.feature);
      }
    } catch {
      continue;
    }
  }

  return hits;
}

/**
 * 非同期バッチ処理版：ポイント＋移動ライン交差判定で国を解析
 */
export async function analyzeVisitedCountriesAsync(
  locations: VisitedLocation[],
  movementSegments: MovementSegment[],
  countryData: CountryGeoJSON,
  onProgress?: (processed: number, total: number) => void
): Promise<Record<string, VisitedCountry>> {
  const visitedRecord: Record<string, VisitedCountry> = {};
  const indexed = buildCountryIndex(countryData);

  const totalWork = locations.length + movementSegments.length;
  if (totalWork === 0) return visitedRecord;

  const POINT_BATCH_SIZE = 500;
  const SEGMENT_BATCH_SIZE = 200;
  const PROGRESS_UPDATE_INTERVAL = Math.max(1, Math.ceil(totalWork * 0.05));
  let processed = 0;
  let lastProgressUpdate = 0;

  for (let i = 0; i < locations.length; i += POINT_BATCH_SIZE) {
    const end = Math.min(i + POINT_BATCH_SIZE, locations.length);
    for (let j = i; j < end; j++) {
      const location = locations[j];
      const country = findCountryIndexed(location.lat, location.lng, indexed);
      if (country) {
        recordCountryHit(visitedRecord, country, location.kind);
      }
    }

    processed = end;
    if (onProgress && (processed - lastProgressUpdate >= PROGRESS_UPDATE_INTERVAL || processed === totalWork)) {
      onProgress(processed, totalWork);
      lastProgressUpdate = processed;
    }

    if (end < locations.length || movementSegments.length > 0) {
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  }

  for (let i = 0; i < movementSegments.length; i += SEGMENT_BATCH_SIZE) {
    const end = Math.min(i + SEGMENT_BATCH_SIZE, movementSegments.length);
    for (let j = i; j < end; j++) {
      const hits = findCountriesForSegment(movementSegments[j], indexed);
      for (const country of hits) {
        recordCountryHit(visitedRecord, country, 'transit');
      }
    }

    processed = locations.length + end;
    if (onProgress && (processed - lastProgressUpdate >= PROGRESS_UPDATE_INTERVAL || processed === totalWork)) {
      onProgress(processed, totalWork);
      lastProgressUpdate = processed;
    }

    if (end < movementSegments.length) {
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  }

  return visitedRecord;
}
