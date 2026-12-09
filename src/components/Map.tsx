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
  manuallyVisited: Set<string>;
  manuallyVisitedCountries: Set<string>;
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
        const status =
          viewMode === 'japan'
            ? getMunicipalityStatus(visitedMunicipalities[code])
            : getCountryStatus(visitedCountries[code]);

        const autoVisited = status === 'visited';
        const autoPassed = status === 'passed' && showPassed;
        const autoActive = autoVisited || autoPassed;
        const manualVisited =
          viewMode === 'japan'
            ? manuallyVisited.has(code)
            : manuallyVisitedCountries.has(code);

        let isColored = false;
        let fillColor = '#f44336'; // 滞在: 赤
        let borderColor = '#c62828';
        let intensityCount = 0;
        let isPassedStyle = false;

        if (displayMode === 'auto') {
          if (autoVisited) {
            isColored = true;
            intensityCount = safeCount(record?.visitCount);
          } else if (autoPassed) {
            isColored = true;
            isPassedStyle = true;
            fillColor = '#ff9800'; // 通過のみ: オレンジ
            borderColor = '#ef6c00';
            intensityCount = safeCount(record?.transitCount);
          }
        } else if (displayMode === 'manual') {
          isColored = manualVisited;
          if (manualVisited && !autoActive) {
            fillColor = '#f44336'; // 追加
            borderColor = '#c62828';
          } else if (manualVisited && autoActive) {
            fillColor = '#2196F3'; // 除外
            borderColor = '#1976d2';
          }
        } else if (displayMode === 'combined') {
          if (autoActive && manualVisited) {
            // 自動にあるが手動で除外指示 → 非表示
            isColored = false;
          } else if (autoVisited && !manualVisited) {
            isColored = true;
            intensityCount = safeCount(record?.visitCount);
          } else if (autoPassed && !manualVisited) {
            isColored = true;
            isPassedStyle = true;
            fillColor = '#ff9800';
            borderColor = '#ef6c00';
            intensityCount = safeCount(record?.transitCount);
          } else if (!autoActive && manualVisited) {
            isColored = true;
            fillColor = '#f44336';
            borderColor = '#c62828';
          }
        }

        if (isColored) {
          const opacity =
            displayMode === 'auto' || (displayMode === 'combined' && autoActive && !manualVisited)
              ? isPassedStyle
                ? Math.min(0.35 + (intensityCount / 50) * 0.35, 0.7)
                : Math.min(0.35 + (intensityCount / 100) * 0.45, 0.8)
              : 0.6;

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
        const status = isJapan
          ? getMunicipalityStatus(visitedMunicipalities[code])
          : getCountryStatus(visitedCountries[code]);

        const visitCount = safeCount(record?.visitCount);
        const transitCount = safeCount(record?.transitCount);
        const autoVisited = status === 'visited';
        const autoPassed = status === 'passed' && showPassed;
        const autoActive = autoVisited || autoPassed;
        const manualVisited = isJapan
          ? manuallyVisited.has(code)
          : manuallyVisitedCountries.has(code);

        let popupContent = `<div style="font-family: sans-serif;">
          <strong>${escapeHtml(label)}</strong>`;

        if (displayMode === 'manual') {
          if (manualVisited && !autoActive) {
            popupContent += `<br><span style="color: #f44336;">+ 追加 (手動)</span>`;
          } else if (manualVisited && autoActive) {
            popupContent += `<br><span style="color: #2196F3;">- 除外指示 (自動データあり)</span>`;
          } else {
            popupContent += `<br><span style="color: #999;">未訪問</span>`;
          }
        } else if (displayMode === 'combined' && autoActive && manualVisited) {
          popupContent += `<br><span style="color: #2196F3;">- 手動除外済み</span>`;
        } else if (autoVisited) {
          const detail =
            transitCount > 0
              ? `滞在 ${visitCount}回 / 通過 ${transitCount}回`
              : `滞在 ${visitCount}回`;
          popupContent += `<br><span style="color: #f44336;">✓ 訪問済み (${detail})</span>`;
        } else if (autoPassed) {
          popupContent += `<br><span style="color: #ef6c00;">→ 通過済み (通過 ${transitCount}回)</span>`;
        } else if (displayMode === 'combined' && manualVisited) {
          popupContent += `<br><span style="color: #f44336;">+ 追加 (手動)</span>`;
        } else {
          popupContent += `<br><span style="color: #999;">未訪問</span>`;
        }

        if (displayMode === 'manual' || displayMode === 'combined') {
          popupContent += `<br><span style="color: #666; font-size: 12px;">クリックで切り替え</span>`;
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
