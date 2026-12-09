import type {
  MovementSegment,
  ParsedTimeline,
  TimelineData,
  VisitedLocation,
} from '../types/timeline';

interface SemanticSegment {
  startTime?: string;
  endTime?: string;
  timelinePath?: Array<{ point?: string; time?: string }>;
  visit?: {
    topCandidate?: {
      placeLocation?: { latLng?: string };
    };
  };
  activity?: {
    start?: { latLng?: string };
    end?: { latLng?: string };
    distanceMeters?: number;
    topCandidate?: {
      type?: string;
      probability?: number;
    };
  };
}

interface RawSignal {
  position?: {
    LatLng?: string;
    latLng?: string;
    timestamp?: string;
  };
}

interface TimelineExport extends Partial<TimelineData> {
  semanticSegments?: SemanticSegment[];
  rawSignals?: RawSignal[];
  locations?: Array<{
    latitudeE7?: number;
    longitudeE7?: number;
    timestamp?: string;
    timestampMs?: string;
  }>;
}

const MAX_SEGMENT_DISTANCE_KM = 100;
const MIN_SEGMENT_DISTANCE_KM = 0.05;
const MAX_TIMELINE_PATH_GAP_MS = 4 * 60 * 60 * 1000; // 4時間
const MAX_RAW_SIGNAL_DISTANCE_KM = 30;
const MAX_RAW_SIGNAL_GAP_MS = 30 * 60 * 1000; // 30分

// 座標文字列をパースする関数
// 対応形式:
// - "35.1403862°, 136.92538°"
// - "geo:35.1403862,136.92538"
// - "35.1403862, 136.92538"
function parseLatLngString(latLngStr: string): { lat: number; lng: number } | null {
  try {
    const cleaned = latLngStr.trim().replace(/^geo:/i, '');
    const parts = cleaned.split(',').map((s) => s.trim().replace(/°/g, ''));
    if (parts.length === 2) {
      const lat = parseFloat(parts[0]);
      const lng = parseFloat(parts[1]);
      if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
        return { lat, lng };
      }
    }
  } catch (error) {
    console.error('座標パースエラー:', latLngStr, error);
  }
  return null;
}

function haversineKm(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number }
): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h = sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

function parseTimestampMs(ts?: string): number | null {
  if (!ts) return null;
  if (/^\d+$/.test(ts)) {
    const num = Number(ts);
    return Number.isFinite(num) ? num : null;
  }
  const ms = Date.parse(ts);
  return Number.isFinite(ms) ? ms : null;
}

function maybeAddSegment(
  segments: MovementSegment[],
  from: { lat: number; lng: number },
  to: { lat: number; lng: number },
  fromTime: string | undefined,
  toTime: string | undefined,
  maxDistanceKm: number,
  maxGapMs: number
) {
  const distKm = haversineKm(from, to);
  if (distKm < MIN_SEGMENT_DISTANCE_KM || distKm > maxDistanceKm) {
    return;
  }

  const fromMs = parseTimestampMs(fromTime);
  const toMs = parseTimestampMs(toTime);
  if (fromMs !== null && toMs !== null && Math.abs(toMs - fromMs) > maxGapMs) {
    return;
  }

  segments.push({
    from,
    to,
    timestamp: toTime || fromTime || '',
  });
}

export function parseTimelineJSON(jsonContent: string): ParsedTimeline {
  const locations: VisitedLocation[] = [];
  const movementSegments: MovementSegment[] = [];

  try {
    const data = JSON.parse(jsonContent) as TimelineExport;
    let recognized = false;

    // 1. semanticSegments形式（新しい端末エクスポート形式）
    if (data.semanticSegments && Array.isArray(data.semanticSegments)) {
      recognized = true;
      for (const segment of data.semanticSegments) {
        // visitから滞在地点を抽出
        if (segment.visit?.topCandidate?.placeLocation?.latLng) {
          const coords = parseLatLngString(segment.visit.topCandidate.placeLocation.latLng);
          if (coords) {
            locations.push({
              lat: coords.lat,
              lng: coords.lng,
              timestamp: segment.startTime || '',
              kind: 'visit',
            });
          }
        }

        // timelinePathから移動経路のポイントおよび連続する移動ラインを抽出
        if (segment.timelinePath && Array.isArray(segment.timelinePath)) {
          let prevPoint: { lat: number; lng: number; time?: string } | null = null;

          for (const pathPoint of segment.timelinePath) {
            if (!pathPoint.point) continue;
            const coords = parseLatLngString(pathPoint.point);
            if (!coords) continue;

            const time = pathPoint.time || segment.startTime || '';
            locations.push({
              lat: coords.lat,
              lng: coords.lng,
              timestamp: time,
              kind: 'transit',
            });

            if (prevPoint) {
              maybeAddSegment(
                movementSegments,
                prevPoint,
                coords,
                prevPoint.time,
                time,
                MAX_SEGMENT_DISTANCE_KM,
                MAX_TIMELINE_PATH_GAP_MS
              );
            }
            prevPoint = { ...coords, time };
          }
        }

        // activityから移動の始点・終点および移動ラインを抽出（飛行機を除く）
        if (segment.activity) {
          const activityType = segment.activity.topCandidate?.type;
          const startCoords = segment.activity.start?.latLng
            ? parseLatLngString(segment.activity.start.latLng)
            : null;
          const endCoords = segment.activity.end?.latLng
            ? parseLatLngString(segment.activity.end.latLng)
            : null;

          if (startCoords) {
            locations.push({
              lat: startCoords.lat,
              lng: startCoords.lng,
              timestamp: segment.startTime || '',
              kind: 'transit',
            });
          }
          if (endCoords) {
            locations.push({
              lat: endCoords.lat,
              lng: endCoords.lng,
              timestamp: segment.endTime || segment.startTime || '',
              kind: 'transit',
            });
          }

          if (startCoords && endCoords && activityType !== 'FLYING') {
            maybeAddSegment(
              movementSegments,
              startCoords,
              endCoords,
              segment.startTime,
              segment.endTime,
              MAX_SEGMENT_DISTANCE_KM,
              MAX_TIMELINE_PATH_GAP_MS
            );
          }
        }
      }
    }

    // 2. rawSignals（端末エクスポートJSONに同梱される生GPSログ）
    if (data.rawSignals && Array.isArray(data.rawSignals)) {
      recognized = true;
      let prevSignal: { lat: number; lng: number; time?: string } | null = null;

      for (const signal of data.rawSignals) {
        const rawLatLng = signal.position?.LatLng || signal.position?.latLng;
        if (!rawLatLng) continue;

        const coords = parseLatLngString(rawLatLng);
        if (!coords) continue;

        const time = signal.position?.timestamp || '';
        locations.push({
          lat: coords.lat,
          lng: coords.lng,
          timestamp: time,
          kind: 'transit',
        });

        if (prevSignal) {
          maybeAddSegment(
            movementSegments,
            prevSignal,
            coords,
            prevSignal.time,
            time,
            MAX_RAW_SIGNAL_DISTANCE_KM,
            MAX_RAW_SIGNAL_GAP_MS
          );
        }
        prevSignal = { ...coords, time };
      }
    }

    if (recognized) {
      return { locations, movementSegments };
    }

    // 3. Records.json形式（古い端末エクスポート）
    if (data.locations && Array.isArray(data.locations)) {
      let prevRecord: { lat: number; lng: number; time?: string } | null = null;

      for (const record of data.locations) {
        if (record.latitudeE7 !== undefined && record.longitudeE7 !== undefined) {
          const lat = record.latitudeE7 / 1e7;
          const lng = record.longitudeE7 / 1e7;
          const timestamp = record.timestamp || record.timestampMs || '';

          locations.push({
            lat,
            lng,
            timestamp,
            kind: 'visit',
          });

          if (prevRecord) {
            maybeAddSegment(
              movementSegments,
              prevRecord,
              { lat, lng },
              prevRecord.time,
              timestamp,
              MAX_RAW_SIGNAL_DISTANCE_KM,
              MAX_RAW_SIGNAL_GAP_MS
            );
          }
          prevRecord = { lat, lng, time: timestamp };
        }
      }

      return { locations, movementSegments };
    }

    // 4. Semantic Location History形式（旧Google Takeout）
    const timelineData = data as TimelineData;
    if (!timelineData.timelineObjects || !Array.isArray(timelineData.timelineObjects)) {
      console.warn('未知のJSON形式です。データ構造:', JSON.stringify(Object.keys(data)));
      return { locations, movementSegments };
    }

    for (const obj of timelineData.timelineObjects) {
      if (obj.placeVisit?.location) {
        const { latitudeE7, longitudeE7 } = obj.placeVisit.location;
        const timestamp = obj.placeVisit.duration?.startTimestamp || '';

        locations.push({
          lat: latitudeE7 / 1e7,
          lng: longitudeE7 / 1e7,
          timestamp,
          kind: 'visit',
        });
      }

      if (obj.activitySegment) {
        const seg = obj.activitySegment;
        const startTs = seg.duration?.startTimestamp || '';
        const endTs = seg.duration?.endTimestamp || startTs;
        const pathPoints: Array<{ lat: number; lng: number; time: string }> = [];

        if (seg.startLocation) {
          const pt = {
            lat: seg.startLocation.latitudeE7 / 1e7,
            lng: seg.startLocation.longitudeE7 / 1e7,
            time: startTs,
          };
          locations.push({ ...pt, timestamp: pt.time, kind: 'transit' });
          pathPoints.push(pt);
        }

        if (seg.simplifiedRawPath?.points) {
          for (const p of seg.simplifiedRawPath.points) {
            if (p.latE7 !== undefined && p.lngE7 !== undefined) {
              const pt = {
                lat: p.latE7 / 1e7,
                lng: p.lngE7 / 1e7,
                time: p.timestamp || startTs,
              };
              locations.push({ ...pt, timestamp: pt.time, kind: 'transit' });
              pathPoints.push(pt);
            }
          }
        } else if (seg.waypointPath?.waypoints) {
          for (const wp of seg.waypointPath.waypoints) {
            if (wp.latE7 !== undefined && wp.lngE7 !== undefined) {
              const pt = {
                lat: wp.latE7 / 1e7,
                lng: wp.lngE7 / 1e7,
                time: startTs,
              };
              locations.push({ ...pt, timestamp: pt.time, kind: 'transit' });
              pathPoints.push(pt);
            }
          }
        }

        if (seg.endLocation) {
          const pt = {
            lat: seg.endLocation.latitudeE7 / 1e7,
            lng: seg.endLocation.longitudeE7 / 1e7,
            time: endTs,
          };
          locations.push({ ...pt, timestamp: pt.time, kind: 'transit' });
          pathPoints.push(pt);
        }

        if (seg.activityType !== 'FLYING') {
          for (let i = 1; i < pathPoints.length; i++) {
            maybeAddSegment(
              movementSegments,
              pathPoints[i - 1],
              pathPoints[i],
              pathPoints[i - 1].time,
              pathPoints[i].time,
              MAX_SEGMENT_DISTANCE_KM,
              MAX_TIMELINE_PATH_GAP_MS
            );
          }
        }
      }
    }

    return { locations, movementSegments };
  } catch (error) {
    console.error('Failed to parse Timeline JSON:', error);
    return { locations, movementSegments };
  }
}

export async function parseTimelineFiles(files: FileList): Promise<ParsedTimeline> {
  const allLocations: VisitedLocation[] = [];
  const allSegments: MovementSegment[] = [];

  for (let i = 0; i < files.length; i++) {
    const file = files[i];

    if (!file.name.endsWith('.json')) {
      continue;
    }

    try {
      const content = await file.text();
      const parsed = parseTimelineJSON(content);

      for (let j = 0; j < parsed.locations.length; j++) {
        allLocations.push(parsed.locations[j]);
      }
      for (let j = 0; j < parsed.movementSegments.length; j++) {
        allSegments.push(parsed.movementSegments[j]);
      }
    } catch (error) {
      console.error(`Failed to read file ${file.name}:`, error);
    }
  }

  return {
    locations: allLocations,
    movementSegments: allSegments,
  };
}
