import type { TimelineData, VisitedLocation } from '../types/timeline';

interface TimelineExport extends Partial<TimelineData> {
  semanticSegments?: Array<{
    startTime?: string;
    timelinePath?: Array<{ point?: string; time?: string }>;
    visit?: { topCandidate?: { placeLocation?: { latLng?: string } } };
  }>;
  locations?: Array<{
    latitudeE7?: number;
    longitudeE7?: number;
    timestamp?: string;
    timestampMs?: string;
  }>;
}

// 座標文字列をパースする関数
// 例: "35.1403862°, 136.92538°" -> { lat: 35.1403862, lng: 136.92538 }
function parseLatLngString(latLngStr: string): { lat: number; lng: number } | null {
  try {
    // "35.1403862°, 136.92538°" 形式をパース
    const parts = latLngStr.split(',').map(s => s.trim().replace('°', ''));
    if (parts.length === 2) {
      const lat = parseFloat(parts[0]);
      const lng = parseFloat(parts[1]);
      if (!isNaN(lat) && !isNaN(lng)) {
        return { lat, lng };
      }
    }
  } catch (error) {
    console.error('座標パースエラー:', latLngStr, error);
  }
  return null;
}

export function parseTimelineJSON(jsonContent: string): VisitedLocation[] {
  try {
    const data = JSON.parse(jsonContent) as TimelineExport;
    const locations: VisitedLocation[] = [];

    console.log('=== JSON構造のデバッグ ===');
    console.log('トップレベルのキー:', Object.keys(data));

    // semanticSegments形式（新しい端末エクスポート形式）
    if (data.semanticSegments && Array.isArray(data.semanticSegments)) {
      console.log(`semanticSegments形式を検出: ${data.semanticSegments.length}件のセグメント`);

      for (const segment of data.semanticSegments) {
        // timelinePathから移動経路のポイントを抽出
        if (segment.timelinePath && Array.isArray(segment.timelinePath)) {
          for (const pathPoint of segment.timelinePath) {
            if (pathPoint.point) {
              const coords = parseLatLngString(pathPoint.point);
              if (coords) {
                locations.push({
                  lat: coords.lat,
                  lng: coords.lng,
                  timestamp: pathPoint.time || segment.startTime || '',
                });
              }
            }
          }
        }

        // visitから訪問地の位置を抽出
        if (segment.visit?.topCandidate?.placeLocation?.latLng) {
          const coords = parseLatLngString(segment.visit.topCandidate.placeLocation.latLng);
          if (coords) {
            locations.push({
              lat: coords.lat,
              lng: coords.lng,
              timestamp: segment.startTime || '',
            });
          }
        }
      }

      console.log(`抽出された位置情報: ${locations.length}件`);
      return locations;
    }

    // Records.json形式（古い端末エクスポート）の判定と処理
    if (data.locations && Array.isArray(data.locations)) {
      console.log(`Records.json形式を検出: ${data.locations.length}件のレコード`);

      for (const record of data.locations) {
        if (record.latitudeE7 && record.longitudeE7) {
          const timestamp = record.timestamp || record.timestampMs || new Date().toISOString();

          locations.push({
            lat: record.latitudeE7 / 1e7,
            lng: record.longitudeE7 / 1e7,
            timestamp: timestamp,
          });
        }
      }

      console.log(`抽出された位置情報: ${locations.length}件`);
      return locations;
    }

    // Semantic Location History形式（Google Takeout）の処理
    const timelineData = data as TimelineData;
    if (!timelineData.timelineObjects || !Array.isArray(timelineData.timelineObjects)) {
      console.warn('未知のJSON形式です。データ構造:', JSON.stringify(Object.keys(data)));
      return locations;
    }

    console.log(`Semantic Location History形式を検出: ${timelineData.timelineObjects.length}件のオブジェクト`);

    for (const obj of timelineData.timelineObjects) {
      // placeVisitから位置情報を抽出
      if (obj.placeVisit && obj.placeVisit.location) {
        const { latitudeE7, longitudeE7 } = obj.placeVisit.location;
        const timestamp = obj.placeVisit.duration.startTimestamp;

        locations.push({
          lat: latitudeE7 / 1e7,
          lng: longitudeE7 / 1e7,
          timestamp,
        });
      }

      // activitySegmentから開始・終了位置を抽出
      if (obj.activitySegment) {
        if (obj.activitySegment.startLocation) {
          const { latitudeE7, longitudeE7 } = obj.activitySegment.startLocation;
          const timestamp = obj.activitySegment.duration.startTimestamp;

          locations.push({
            lat: latitudeE7 / 1e7,
            lng: longitudeE7 / 1e7,
            timestamp,
          });
        }

        if (obj.activitySegment.endLocation) {
          const { latitudeE7, longitudeE7 } = obj.activitySegment.endLocation;
          const timestamp = obj.activitySegment.duration.endTimestamp;

          locations.push({
            lat: latitudeE7 / 1e7,
            lng: longitudeE7 / 1e7,
            timestamp,
          });
        }
      }
    }

    return locations;
  } catch (error) {
    console.error('Failed to parse Timeline JSON:', error);
    return [];
  }
}

export async function parseTimelineFiles(files: FileList): Promise<VisitedLocation[]> {
  const allLocations: VisitedLocation[] = [];

  for (let i = 0; i < files.length; i++) {
    const file = files[i];

    if (!file.name.endsWith('.json')) {
      continue;
    }

    try {
      const content = await file.text();
      const locations = parseTimelineJSON(content);

      // スタックオーバーフロー回避のため、スプレッド演算子ではなくconcatを使用
      // 大量のデータがある場合、push(...locations)はスタックを溢れさせる
      for (let j = 0; j < locations.length; j++) {
        allLocations.push(locations[j]);
      }
    } catch (error) {
      console.error(`Failed to read file ${file.name}:`, error);
    }
  }

  return allLocations;
}
