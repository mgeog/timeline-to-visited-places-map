import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { MunicipalityGeoJSON, VisitedMunicipality } from '../utils/municipalityMatcher';
import type { CountryGeoJSON, VisitedCountry } from '../utils/countryMatcher';

type DisplayMode = 'auto' | 'manual' | 'combined';
type ViewMode = 'japan' | 'world';

interface MapProps {
  viewMode: ViewMode;
  municipalityData: MunicipalityGeoJSON | null;
  countryData: CountryGeoJSON | null;
  visitedMunicipalities: Record<string, VisitedMunicipality>;
  visitedCountries: Record<string, VisitedCountry>;
  displayMode: DisplayMode;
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

function safeVisitCount(value: unknown): number {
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
  manuallyVisited,
  manuallyVisitedCountries,
  onMunicipalityClick,
  onCountryClick
}: MapProps) {
  const mapRef = useRef<L.Map | null>(null);
  const geoJsonLayerRef = useRef<L.GeoJSON | null>(null);

  useEffect(() => {
    if (!mapRef.current) {
      // 初期表示: 日本モードなら日本中心、世界モードなら世界中心
      const initialView: [number, number] = viewMode === 'japan' ? [36.5, 138] : [20, 0];
      const initialZoom = viewMode === 'japan' ? 5 : 2;
      const map = L.map('map').setView(initialView, initialZoom);

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© OpenStreetMap contributors',
        maxZoom: 18,
      }).addTo(map);

      mapRef.current = map;
    } else {
      // viewModeが変わったら地図の中心を変更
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

    // viewModeに応じて適切なデータを選択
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

        // 日本モードと世界モードで異なるコードを使用
        const code = viewMode === 'japan'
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

        // 表示モードに応じた訪問判定
        let isVisited = false;
        let visitCount = 0;
        let fillColor = '#f44336'; // デフォルトは赤色
        let borderColor = '#c62828';

        if (viewMode === 'japan') {
          const autoVisited = code in visitedMunicipalities;
          const manualVisited = manuallyVisited.has(code);

          if (displayMode === 'auto') {
            isVisited = autoVisited;
            visitCount = visitedMunicipalities[code]?.visitCount || 0;
          } else if (displayMode === 'manual') {
            isVisited = manualVisited;
            visitCount = 0;
            // 手動モード: 自動にない場所は赤色（追加+）、自動にある場所は青色（除外-）
            if (manualVisited && !autoVisited) {
              fillColor = '#f44336'; // 赤色（追加）
              borderColor = '#c62828';
            } else if (manualVisited && autoVisited) {
              fillColor = '#2196F3'; // 青色（除外）
              borderColor = '#1976d2';
            }
          } else if (displayMode === 'combined') {
            // 自動+手動モード: 手動で除外指示された地点は非表示
            if (autoVisited && manualVisited) {
              // 自動にあるが手動で除外指示 → 非表示
              isVisited = false;
            } else if (autoVisited && !manualVisited) {
              // 自動データのみ → 表示
              isVisited = true;
              visitCount = visitedMunicipalities[code]?.visitCount || 0;
            } else if (!autoVisited && manualVisited) {
              // 手動で追加 → 赤色で表示
              isVisited = true;
              fillColor = '#f44336';
              borderColor = '#c62828';
              visitCount = 0;
            }
          }
        } else {
          // 世界モード
          const autoVisited = code in visitedCountries;
          const manualVisited = manuallyVisitedCountries.has(code);

          if (displayMode === 'auto') {
            isVisited = autoVisited;
            visitCount = visitedCountries[code]?.visitCount || 0;
          } else if (displayMode === 'manual') {
            isVisited = manualVisited;
            visitCount = 0;
            // 手動モード: 自動にない場所は赤色（追加+）、自動にある場所は青色（除外-）
            if (manualVisited && !autoVisited) {
              fillColor = '#f44336'; // 赤色（追加）
              borderColor = '#c62828';
            } else if (manualVisited && autoVisited) {
              fillColor = '#2196F3'; // 青色（除外）
              borderColor = '#1976d2';
            }
          } else if (displayMode === 'combined') {
            // 自動+手動モード: 手動で除外指示された地点は非表示
            if (autoVisited && manualVisited) {
              // 自動にあるが手動で除外指示 → 非表示
              isVisited = false;
            } else if (autoVisited && !manualVisited) {
              // 自動データのみ → 表示
              isVisited = true;
              visitCount = visitedCountries[code]?.visitCount || 0;
            } else if (!autoVisited && manualVisited) {
              // 手動で追加 → 赤色で表示
              isVisited = true;
              fillColor = '#f44336';
              borderColor = '#c62828';
              visitCount = 0;
            }
          }
        }

        if (isVisited) {
          const opacity = displayMode === 'auto'
            ? Math.min(0.3 + (visitCount / 100) * 0.5, 0.8)
            : 0.6;

          return {
            fillColor: fillColor,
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

        if (viewMode === 'japan') {
          // 日本モード: 市町村情報を表示
          const { N03_001, N03_003, N03_004, N03_007 } = feature.properties;
          const prefecture = N03_001 || '';
          const city = N03_003 || '';
          const ward = N03_004 || '';
          const name = ward ? `${city} ${ward}` : city;
          const code = N03_007;

          if (!code) return;

          // 手動モードまたは自動+手動モードの場合はクリックで塗りつぶし切り替え
          if ((displayMode === 'manual' || displayMode === 'combined') && onMunicipalityClick) {
            layer.on('click', () => {
              onMunicipalityClick(code);
            });
          }

          // 訪問判定と表示内容
          const autoVisited = visitedMunicipalities[code];
          const visitCount = safeVisitCount(autoVisited?.visitCount);
          const manualVisited = manuallyVisited.has(code);
          const isVisited = displayMode === 'auto'
            ? !!autoVisited
            : displayMode === 'manual'
            ? manualVisited
            : (!!autoVisited || manualVisited);

          let popupContent = `<div style="font-family: sans-serif;">
            <strong>${escapeHtml(prefecture)} ${escapeHtml(name)}</strong>`;

          if (isVisited) {
            if (displayMode === 'auto' && autoVisited) {
              popupContent += `<br><span style="color: #f44336;">✓ 訪問済み (${visitCount}回)</span>`;
            } else if (displayMode === 'manual') {
              if (manualVisited && !autoVisited) {
                popupContent += `<br><span style="color: #f44336;">+ 追加 (手動)</span>`;
              } else if (manualVisited && autoVisited) {
                popupContent += `<br><span style="color: #2196F3;">- 除外指示 (自動データあり)</span>`;
              }
            } else if (displayMode === 'combined') {
              if (autoVisited && manualVisited) {
                popupContent += `<br><span style="color: #f44336;">✓ 訪問済み (Timeline: ${visitCount}回 + 手動追加)</span>`;
              } else if (autoVisited) {
                popupContent += `<br><span style="color: #f44336;">✓ 訪問済み (${visitCount}回)</span>`;
              } else if (manualVisited) {
                popupContent += `<br><span style="color: #f44336;">+ 追加 (手動)</span>`;
              }
            }
          } else {
            popupContent += `<br><span style="color: #999;">未訪問</span>`;
          }

          if (displayMode === 'manual' || displayMode === 'combined') {
            popupContent += `<br><span style="color: #666; font-size: 12px;">クリックで切り替え</span>`;
          }

          popupContent += `</div>`;
          layer.bindPopup(popupContent);
        } else {
          // 世界モード: 国情報を表示
          const { NAME, ISO_A3 } = feature.properties;
          const name = NAME || '';
          const code = ISO_A3;

          if (!code) return;

          // 手動モードまたは自動+手動モードの場合はクリックで塗りつぶし切り替え
          if ((displayMode === 'manual' || displayMode === 'combined') && onCountryClick) {
            layer.on('click', () => {
              onCountryClick(code);
            });
          }

          // 訪問判定と表示内容
          const autoVisited = visitedCountries[code];
          const visitCount = safeVisitCount(autoVisited?.visitCount);
          const manualVisited = manuallyVisitedCountries.has(code);
          const isVisited = displayMode === 'auto'
            ? !!autoVisited
            : displayMode === 'manual'
            ? manualVisited
            : (!!autoVisited || manualVisited);

          let popupContent = `<div style="font-family: sans-serif;">
            <strong>${escapeHtml(name)}</strong>`;

          if (isVisited) {
            if (displayMode === 'auto' && autoVisited) {
              popupContent += `<br><span style="color: #f44336;">✓ 訪問済み (${visitCount}回)</span>`;
            } else if (displayMode === 'manual') {
              if (manualVisited && !autoVisited) {
                popupContent += `<br><span style="color: #f44336;">+ 追加 (手動)</span>`;
              } else if (manualVisited && autoVisited) {
                popupContent += `<br><span style="color: #2196F3;">- 除外指示 (自動データあり)</span>`;
              }
            } else if (displayMode === 'combined') {
              if (autoVisited && manualVisited) {
                popupContent += `<br><span style="color: #f44336;">✓ 訪問済み (Timeline: ${visitCount}回 + 手動追加)</span>`;
              } else if (autoVisited) {
                popupContent += `<br><span style="color: #f44336;">✓ 訪問済み (${visitCount}回)</span>`;
              } else if (manualVisited) {
                popupContent += `<br><span style="color: #f44336;">+ 追加 (手動)</span>`;
              }
            }
          } else {
            popupContent += `<br><span style="color: #999;">未訪問</span>`;
          }

          if (displayMode === 'manual' || displayMode === 'combined') {
            popupContent += `<br><span style="color: #666; font-size: 12px;">クリックで切り替え</span>`;
          }

          popupContent += `</div>`;
          layer.bindPopup(popupContent);
        }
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
    manuallyVisited,
    manuallyVisitedCountries,
    onMunicipalityClick,
    onCountryClick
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
