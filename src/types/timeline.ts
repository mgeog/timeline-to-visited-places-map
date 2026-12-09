export interface Location {
  latitudeE7: number;
  longitudeE7: number;
  name?: string;
  address?: string;
  placeId?: string;
}

export interface Duration {
  startTimestamp: string;
  endTimestamp: string;
}

export interface PlaceVisit {
  location: Location;
  duration: Duration;
  placeConfidence?: string;
  visitConfidence?: number;
}

export interface ActivitySegment {
  startLocation: Location;
  endLocation: Location;
  duration: Duration;
  distance?: number;
  activityType?: string;
  confidence?: string;
  waypointPath?: {
    waypoints?: Array<{
      latE7?: number;
      lngE7?: number;
    }>;
  };
  simplifiedRawPath?: {
    points?: Array<{
      latE7?: number;
      lngE7?: number;
      timestamp?: string;
    }>;
  };
}

export interface TimelineObject {
  placeVisit?: PlaceVisit;
  activitySegment?: ActivitySegment;
}

export interface TimelineData {
  timelineObjects: TimelineObject[];
}

export type LocationKind = 'visit' | 'transit';

export interface VisitedLocation {
  lat: number;
  lng: number;
  timestamp: string;
  kind: LocationKind;
}

export interface MovementSegment {
  from: { lat: number; lng: number };
  to: { lat: number; lng: number };
  timestamp: string;
}

export interface ParsedTimeline {
  locations: VisitedLocation[];
  movementSegments: MovementSegment[];
}

export type ManualEditType = 'visited' | 'passed' | 'excluded';

export interface ManualBackupData {
  format: 'timeline-municipality-mapper-manual-v1';
  exportedAt: string;
  note: string;
  manualMunicipalities: Record<string, ManualEditType>;
  manualCountries: Record<string, ManualEditType>;
}
