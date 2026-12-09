import booleanPointInPolygon from '@turf/boolean-point-in-polygon';
import { point } from '@turf/turf';
import type { VisitedLocation } from '../types/timeline';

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

export interface VisitedMunicipality {
  code: string;
  name: string;
  prefecture: string;
  visitCount: number;
}

export async function loadMunicipalityData(): Promise<MunicipalityGeoJSON> {
  const response = await fetch(`${import.meta.env.BASE_URL}data/municipalities.geojson`);
  if (!response.ok) {
    throw new Error('Failed to load municipality data');
  }
  return response.json();
}

export function findMunicipalityForLocation(
  lat: number,
  lng: number,
  municipalityData: MunicipalityGeoJSON
): MunicipalityFeature | null {
  const pt = point([lng, lat]);

  for (const feature of municipalityData.features) {
    try {
      if (booleanPointInPolygon(
        pt,
        feature as GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon>
      )) {
        return feature;
      }
    } catch {
      // 無効なジオメトリの場合はスキップ
      continue;
    }
  }

  return null;
}

export function analyzeVisitedMunicipalities(
  locations: VisitedLocation[],
  municipalityData: MunicipalityGeoJSON
): Record<string, VisitedMunicipality> {
  const visitedRecord: Record<string, VisitedMunicipality> = {};

  for (const location of locations) {
    const municipality = findMunicipalityForLocation(
      location.lat,
      location.lng,
      municipalityData
    );

    if (municipality) {
      const code = municipality.properties.N03_007;
      const prefecture = municipality.properties.N03_001;
      const city = municipality.properties.N03_003 || '';
      const ward = municipality.properties.N03_004 || '';
      const name = ward ? `${city} ${ward}` : city;

      if (visitedRecord[code]) {
        visitedRecord[code].visitCount++;
      } else {
        visitedRecord[code] = {
          code,
          name,
          prefecture,
          visitCount: 1,
        };
      }
    }
  }

  return visitedRecord;
}

/**
 * 非同期バッチ処理版：ブラウザをフリーズさせずに処理
 */
export async function analyzeVisitedMunicipalitiesAsync(
  locations: VisitedLocation[],
  municipalityData: MunicipalityGeoJSON,
  onProgress?: (processed: number, total: number) => void
): Promise<Record<string, VisitedMunicipality>> {
  const visitedRecord: Record<string, VisitedMunicipality> = {};
  const total = locations.length;
  const BATCH_SIZE = 500; // 一度に処理する件数（増やしてパフォーマンス向上）
  const PROGRESS_UPDATE_INTERVAL = Math.ceil(total * 0.05); // 5%ごとに進捗更新
  let lastProgressUpdate = 0;

  for (let i = 0; i < total; i += BATCH_SIZE) {
    const batch = locations.slice(i, Math.min(i + BATCH_SIZE, total));

    // バッチ処理
    for (const location of batch) {
      const municipality = findMunicipalityForLocation(
        location.lat,
        location.lng,
        municipalityData
      );

      if (municipality) {
        const code = municipality.properties.N03_007;
        const prefecture = municipality.properties.N03_001;
        const city = municipality.properties.N03_003 || '';
        const ward = municipality.properties.N03_004 || '';
        const name = ward ? `${city} ${ward}` : city;

        if (visitedRecord[code]) {
          visitedRecord[code].visitCount++;
        } else {
          visitedRecord[code] = {
            code,
            name,
            prefecture,
            visitCount: 1,
          };
        }
      }
    }

    const processed = Math.min(i + BATCH_SIZE, total);

    // 進捗通知（5%以上進んだときのみ更新）
    if (onProgress && (processed - lastProgressUpdate >= PROGRESS_UPDATE_INTERVAL || processed === total)) {
      onProgress(processed, total);
      lastProgressUpdate = processed;
    }

    // メインスレッドに制御を戻す（最後のバッチ以外）
    if (i + BATCH_SIZE < total) {
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  }

  return visitedRecord;
}
