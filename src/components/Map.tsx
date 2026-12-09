import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  getMunicipalityStatus,
  type MunicipalityGeoJSON,
  type VisitedMunicipality,
} from '../utils/municipalityMatcher';
import {
  getCountryStatus,
  type CountryGeoJSON,
  type VisitedCountry,
} from '../utils/countryMatcher';
import type { ManualEditType } from '../types/timeline';

type DisplayMode = 'auto' | 'manual' | 'combined';
type ViewMode = 'japan' | 'world';

interface MapProps {
  viewMode: ViewMode;
  municipalityData: MunicipalityGeoJSON | null;
  countryData: CountryGeoJSON | null;
  visitedMunicipalities: Record<string, VisitedMunicipality>;
  visitedCountries: Record<string, VisitedCountry>;
  displayMode: DisplayMode;
  showPassed: boolean;
  manuallyVisited: Record<string, ManualEditType>;
  manuallyVisitedCountries: Record<string, ManualEditType>;
  onMunicipalityClick?: (code: string) => void;
  onCountryClick?: (code: string) => void;
}

function escapeHtml(value: unknown): string {
  return String(value ?? '').replace(/[&<>'"]/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    "'": '&#39;',
    '"': '&quot;',
  })[character] as string);
}

function safeCount(value: unknown): number {
  const count = Number(value);
  return Number.isFinite(count) && count >= 0 ? Math.floor(count) : 0;
}

export default function Map({
  viewMode,
  municipalityData,
  countryData,
  visitedMunicipalities,
  visitedCountries,
  displayMode,
  showPassed,
  manuallyVisited,
  manuallyVisitedCountries,
  onMunicipalityClick,
  onCountryClick,
}: MapProps) {
  const mapRef = useRef<L.Map | null>(null);
  const geoJsonLayerRef = useRef<L.GeoJSON | null>(null);

  useEffect(() => {
    if (!mapRef.current) {
      const initialView: [number, number] = viewMode === 'japan' ? [36.5, 138] : [20, 0];
      const initialZoom = viewMode === 'japan' ? 5 : 2;
      const map = L.map('map').setView(initialView, initialZoom);

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© OpenStreetMap contributors',
        maxZoom: 18,
      }).addTo(map);

      mapRef.current = map;
    } else {
      const newView: [number, number] = viewMode === 'japan' ? [36.5, 138] : [20, 0];
      const newZoom = viewMode === 'japan' ? 5 : 2;
      mapRef.current.setView(newView, newZoom);
    }

    return () => {
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, [viewMode]);

  useEffect(() => {
    if (!mapRef.current) {
      return;
    }

    const geoData = viewMode === 'japan' ? municipalityData : countryData;
    if (!geoData) {
      return;
    }

    if (geoJsonLayerRef.current) {
      geoJsonLayerRef.current.remove();
    }

    const geoJsonLayer = L.geoJSON(geoData, {
      style: (feature) => {
        if (!feature?.properties) {
          return {
            fillColor: '#e0e0e0',
            fillOpacity: 0.3,
            color: '#999',
            weight: 1,
          };
        }

        const code =
          viewMode === 'japan'
            ? feature.properties.N03_007
            : feature.properties.ISO_A3;

        if (!code) {
          return {
            fillColor: '#e0e0e0',
            fillOpacity: 0.3,
            color: '#999',
            weight: 1,
          };
        }

        const record =
          viewMode === 'japan'
            ? visitedMunicipalities[code]
            : visitedCountries[code];
        const autoStatus =
          viewMode === 'japan'
            ? getMunicipalityStatus(visitedMunicipalities[code])
            : getCountryStatus(visitedCountries[code]);

        const manualStatus =
          viewMode === 'japan'
            ? manuallyVisited[code]
            : manuallyVisitedCountries[code];

        let isColored = false;
        let fillColor = '#f44336'; // 滞在: 赤
        let borderColor = '#c62828';
        let opacity = 0.6;

        if (displayMode === 'auto') {
          if (autoStatus === 'visited') {
            isColored = true;
            opacity = Math.min(0.35 + (safeCount(record?.visitCount) / 100) * 0.45, 0.8);
          } else if (autoStatus === 'passed' && showPassed) {
            isColored = true;
            fillColor = '#ff9800';
            borderColor = '#ef6c00';
            opacity = Math.min(0.35 + (safeCount(record?.transitCount) / 50) * 0.35, 0.7);
          }
        } else if (displayMode === 'manual') {
          if (manualStatus === 'visited') {
            isColored = true;
            fillColor = '#f44336';
            borderColor = '#c62828';
            opacity = 0.65;
          } else if (manualStatus === 'passed' && showPassed) {
            isColored = true;
            fillColor = '#ff9800';
            borderColor = '#ef6c00';
            opacity = 0.6;
          } else if (manualStatus === 'excluded') {
            isColored = true;
            fillColor = '#2196F3';
            borderColor = '#1976d2';
            opacity = 0.6;
          }
        } else if (displayMode === 'combined') {
          if (manualStatus === 'excluded') {
            isColored = false;
          } else if (manualStatus === 'visited') {
            isColored = true;
            fillColor = '#f44336';
            borderColor = '#c62828';
            opacity = autoStatus === 'visited'
              ? Math.min(0.35 + (safeCount(record?.visitCount) / 100) * 0.45, 0.8)
              : 0.65;
          } else if (autoStatus === 'visited') {
            isColored = true;
            fillColor = '#f44336';
            borderColor = '#c62828';
            opacity = Math.min(0.35 + (safeCount(record?.visitCount) / 100) * 0.45, 0.8);
          } else if ((manualStatus === 'passed' || autoStatus === 'passed') && showPassed) {
            isColored = true;
            fillColor = '#ff9800';
            borderColor = '#ef6c00';
            opacity = autoStatus === 'passed'
              ? Math.min(0.35 + (safeCount(record?.transitCount) / 50) * 0.35, 0.7)
              : 0.6;
          }
        }

        if (isColored) {
          return {
            fillColor,
            fillOpacity: opacity,
            color: borderColor,
            weight: viewMode === 'japan' ? 1.5 : 1,
          };
        }

        return {
          fillColor: '#e0e0e0',
          fillOpacity: 0.2,
          color: '#999',
          weight: viewMode === 'japan' ? 0.5 : 1,
        };
      },
      onEachFeature: (feature, layer) => {
        if (!feature.properties) return;

        const isJapan = viewMode === 'japan';
        const code = isJapan ? feature.properties.N03_007 : feature.properties.ISO_A3;
        if (!code) return;

        const label = isJapan
          ? (() => {
              const prefecture = feature.properties.N03_001 || '';
              const city = feature.properties.N03_003 || '';
              const ward = feature.properties.N03_004 || '';
              const name = [city, ward].filter(Boolean).join(' ');
              return `${prefecture} ${name}`.trim();
            })()
          : feature.properties.NAME || '';

        const onClick = isJapan ? onMunicipalityClick : onCountryClick;
        if ((displayMode === 'manual' || displayMode === 'combined') && onClick) {
          layer.on('click', () => {
            onClick(code);
          });
        }

        const record = isJapan ? visitedMunicipalities[code] : visitedCountries[code];
        const autoStatus = isJapan
          ? getMunicipalityStatus(visitedMunicipalities[code])
          : getCountryStatus(visitedCountries[code]);
        const manualStatus = isJapan
          ? manuallyVisited[code]
          : manuallyVisitedCountries[code];

        const visitCount = safeCount(record?.visitCount);
        const transitCount = safeCount(record?.transitCount);

        let popupContent = `<div style="font-family: sans-serif;">
          <strong>${escapeHtml(label)}</strong>`;

        if (displayMode === 'manual') {
          if (manualStatus === 'visited') {
            popupContent += `<br><span style="color: #f44336;">+ 手動追加 (滞在)</span>`;
          } else if (manualStatus === 'passed') {
            popupContent += `<br><span style="color: #ef6c00;">+ 手動追加 (通過)</span>`;
          } else if (manualStatus === 'excluded') {
            popupContent += `<br><span style="color: #2196F3;">- 手動除外</span>`;
          } else {
            popupContent += `<br><span style="color: #999;">未登録</span>`;
          }
        } else if (displayMode === 'combined' && manualStatus === 'excluded') {
          popupContent += `<br><span style="color: #2196F3;">- 手動除外済み</span>`;
        } else if (
          autoStatus === 'visited' ||
          (displayMode === 'combined' && manualStatus === 'visited')
        ) {
          const parts: string[] = [];
          if (autoStatus === 'visited') {
            parts.push(`滞在 ${visitCount}回`);
          }
          if (transitCount > 0) {
            parts.push(`通過 ${transitCount}回`);
          }
          if (displayMode === 'combined' && manualStatus === 'visited') {
            parts.push('手動滞在');
          }
          popupContent += `<br><span style="color: #f44336;">✓ 訪問済み (${parts.join(' / ')})</span>`;
        } else if (
          showPassed &&
          (autoStatus === 'passed' || (displayMode === 'combined' && manualStatus === 'passed'))
        ) {
          const parts: string[] = [];
          if (autoStatus === 'passed') {
            parts.push(`通過 ${transitCount}回`);
          }
          if (displayMode === 'combined' && manualStatus === 'passed') {
            parts.push('手動通過');
          }
          popupContent += `<br><span style="color: #ef6c00;">→ 通過済み (${parts.join(' / ')})</span>`;
        } else {
          popupContent += `<br><span style="color: #999;">未訪問</span>`;
        }

        if (displayMode === 'manual' || displayMode === 'combined') {
          popupContent += `<br><span style="color: #666; font-size: 12px;">クリックで手動ステータスを変更</span>`;
        }

        popupContent += `</div>`;
        layer.bindPopup(popupContent);
      },
    }).addTo(mapRef.current);

    geoJsonLayerRef.current = geoJsonLayer;
  }, [
    viewMode,
    municipalityData,
    countryData,
    visitedMunicipalities,
    visitedCountries,
    displayMode,
    showPassed,
    manuallyVisited,
    manuallyVisitedCountries,
    onMunicipalityClick,
    onCountryClick,
  ]);

  return (
    <div
      id="map"
      style={{
        width: '100%',
        height: '600px',
        border: '2px solid #ddd',
        borderRadius: '8px',
      }}
    />
  );
}
