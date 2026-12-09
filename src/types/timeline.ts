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
}

export interface TimelineObject {
  placeVisit?: PlaceVisit;
  activitySegment?: ActivitySegment;
}

export interface TimelineData {
  timelineObjects: TimelineObject[];
}

export interface VisitedLocation {
  lat: number;
  lng: number;
  timestamp: string;
}
