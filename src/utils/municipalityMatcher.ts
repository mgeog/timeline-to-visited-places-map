import booleanPointInPolygon from '@turf/boolean-point-in-polygon';
import { bbox, booleanIntersects, lineString, point } from '@turf/turf';
import type { MovementSegment, VisitedLocation } from '../types/timeline';

export interface MunicipalityFeature {
  type: 'Feature';
  geometry: {
    type: 'Polygon' | 'MultiPolygon';
    coordinates: number[][][] | number[][][][];
  };
  properties: {
    N03_001: string; // 都道府県名
    N03_002?: string; // 振興局名
    N03_003?: string; // 市区町村名
    N03_004?: string; // 区名
    N03_007: string; // 市区町村コード
  };
}

export interface MunicipalityGeoJSON {
  type: 'FeatureCollection';
  features: MunicipalityFeature[];
}

export type VisitStatus = 'visited' | 'passed';

export interface VisitedMunicipality {
  code: string;
  name: string;
  prefecture: string;
  visitCount: number;
  transitCount?: number;
  status?: VisitStatus;
}

interface IndexedMunicipality {
  feature: MunicipalityFeature;
  minLng: number;
  minLat: number;
  maxLng: number;
  maxLat: number;
}

export function getMunicipalityStatus(item: VisitedMunicipality | undefined): VisitStatus | null {
  if (!item) return null;
  if (item.status) return item.status;
  return item.visitCount > 0 ? 'visited' : 'passed';
}

export async function loadMunicipalityData(): Promise<MunicipalityGeoJSON> {
  const response = await fetch(`${import.meta.env.BASE_URL}data/municipalities.geojson`);
  if (!response.ok) {
    throw new Error('Failed to load municipality data');
  }
  return response.json();
}

function buildSpatialIndex(municipalityData: MunicipalityGeoJSON): IndexedMunicipality[] {
  const indexed: IndexedMunicipality[] = [];
  for (const feature of municipalityData.features) {
    if (!feature.geometry || !feature.properties?.N03_007) continue;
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

function recordMunicipalityHit(
  visitedRecord: Record<string, VisitedMunicipality>,
  municipality: MunicipalityFeature,
  kind: 'visit' | 'transit'
) {
  const code = municipality.properties.N03_007;
  const prefecture = municipality.properties.N03_001;
  const city = municipality.properties.N03_003 || '';
  const ward = municipality.properties.N03_004 || '';
  const name = [city, ward].filter(Boolean).join(' ');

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
      prefecture,
      visitCount: kind === 'visit' ? 1 : 0,
      transitCount: kind === 'transit' ? 1 : 0,
      status: kind === 'visit' ? 'visited' : 'passed',
    };
  }
}

function findMunicipalityIndexed(
  lat: number,
  lng: number,
  indexed: IndexedMunicipality[]
): MunicipalityFeature | null {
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

function findMunicipalitiesForSegment(
  segment: MovementSegment,
  indexed: IndexedMunicipality[]
): MunicipalityFeature[] {
  const segMinLng = Math.min(segment.from.lng, segment.to.lng);
  const segMaxLng = Math.max(segment.from.lng, segment.to.lng);
  const segMinLat = Math.min(segment.from.lat, segment.to.lat);
  const segMaxLat = Math.max(segment.from.lat, segment.to.lat);

  const line = lineString([
    [segment.from.lng, segment.from.lat],
    [segment.to.lng, segment.to.lat],
  ]);

  const hits: MunicipalityFeature[] = [];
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
 * 非同期バッチ処理版：ポイント（滞在/経路点）＋移動ライン交差判定で市区町村を解析
 */
export async function analyzeVisitedMunicipalitiesAsync(
  locations: VisitedLocation[],
  movementSegments: MovementSegment[],
  municipalityData: MunicipalityGeoJSON,
  onProgress?: (processed: number, total: number) => void
): Promise<Record<string, VisitedMunicipality>> {
  const visitedRecord: Record<string, VisitedMunicipality> = {};
  const indexed = buildSpatialIndex(municipalityData);

  const totalWork = locations.length + movementSegments.length;
  if (totalWork === 0) return visitedRecord;

  const POINT_BATCH_SIZE = 500;
  const SEGMENT_BATCH_SIZE = 200;
  const PROGRESS_UPDATE_INTERVAL = Math.max(1, Math.ceil(totalWork * 0.05));
  let processed = 0;
  let lastProgressUpdate = 0;

  // 1. ポイント判定（滞在・経路点）
  for (let i = 0; i < locations.length; i += POINT_BATCH_SIZE) {
    const end = Math.min(i + POINT_BATCH_SIZE, locations.length);
    for (let j = i; j < end; j++) {
      const location = locations[j];
      const municipality = findMunicipalityIndexed(location.lat, location.lng, indexed);
      if (municipality) {
        recordMunicipalityHit(visitedRecord, municipality, location.kind);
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

  // 2. 移動ライン交差判定（通過市区町村）
  for (let i = 0; i < movementSegments.length; i += SEGMENT_BATCH_SIZE) {
    const end = Math.min(i + SEGMENT_BATCH_SIZE, movementSegments.length);
    for (let j = i; j < end; j++) {
      const hits = findMunicipalitiesForSegment(movementSegments[j], indexed);
      for (const municipality of hits) {
        recordMunicipalityHit(visitedRecord, municipality, 'transit');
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
