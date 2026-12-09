import booleanPointInPolygon from '@turf/boolean-point-in-polygon';
import { point, polygon, multiPolygon } from '@turf/helpers';
import type { VisitedLocation } from '../types/timeline';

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
}

export async function loadCountryData(): Promise<CountryGeoJSON> {
  const response = await fetch(`${import.meta.env.BASE_URL}data/countries.geojson`);
  if (!response.ok) {
    throw new Error('Failed to load country data');
  }
  return response.json();
}

function findCountryForLocation(
  lat: number,
  lng: number,
  countryData: CountryGeoJSON
): CountryGeoJSON['features'][0] | null {
  const pt = point([lng, lat]);

  for (const feature of countryData.features) {
    if (!feature.geometry) continue;

    try {
      if (feature.geometry.type === 'Polygon') {
        const geom = polygon(feature.geometry.coordinates as number[][][]);
        if (booleanPointInPolygon(pt, geom)) {
          return feature;
        }
      } else if (feature.geometry.type === 'MultiPolygon') {
        const geom = multiPolygon(feature.geometry.coordinates as number[][][][]);
        if (booleanPointInPolygon(pt, geom)) {
          return feature;
        }
      }
    } catch (error) {
      console.error('Error checking country:', feature.properties?.NAME, error);
    }
  }

  return null;
}

export function analyzeVisitedCountries(
  locations: VisitedLocation[],
  countryData: CountryGeoJSON
): Record<string, VisitedCountry> {
  const visitedRecord: Record<string, VisitedCountry> = {};

  for (const location of locations) {
    const country = findCountryForLocation(location.lat, location.lng, countryData);

    if (country) {
      const code = country.properties.ISO_A3;
      const name = country.properties.NAME;
      const nameJa = country.properties.NAME_JA || name;

      if (visitedRecord[code]) {
        visitedRecord[code].visitCount++;
      } else {
        visitedRecord[code] = {
          code,
          name,
          nameJa,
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
export async function analyzeVisitedCountriesAsync(
  locations: VisitedLocation[],
  countryData: CountryGeoJSON,
  onProgress?: (processed: number, total: number) => void
): Promise<Record<string, VisitedCountry>> {
  const visitedRecord: Record<string, VisitedCountry> = {};
  const total = locations.length;
  const BATCH_SIZE = 500; // 一度に処理する件数（増やしてパフォーマンス向上）
  const PROGRESS_UPDATE_INTERVAL = Math.ceil(total * 0.05); // 5%ごとに進捗更新
  let lastProgressUpdate = 0;

  for (let i = 0; i < total; i += BATCH_SIZE) {
    const batch = locations.slice(i, Math.min(i + BATCH_SIZE, total));

    // バッチ処理
    for (const location of batch) {
      const country = findCountryForLocation(location.lat, location.lng, countryData);

      if (country) {
        const code = country.properties.ISO_A3;
        const name = country.properties.NAME;
        const nameJa = country.properties.NAME_JA || name;

        if (visitedRecord[code]) {
          visitedRecord[code].visitCount++;
        } else {
          visitedRecord[code] = {
            code,
            name,
            nameJa,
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
