import { useMemo } from 'react';
import {
  getMunicipalityStatus,
  type MunicipalityGeoJSON,
  type VisitedMunicipality,
} from '../utils/municipalityMatcher';
import type { ManualEditType } from '../types/timeline';
import './Statistics.css';

type DisplayMode = 'auto' | 'manual' | 'combined';

interface StatisticsProps {
  municipalityData: MunicipalityGeoJSON | null;
  visitedMunicipalities: Record<string, VisitedMunicipality>;
  manualMunicipalities: Record<string, ManualEditType>;
  displayMode: DisplayMode;
  totalLocations: number;
  showPassed: boolean;
}

interface EffectiveEntry {
  code: string;
  prefecture: string;
  name: string;
  status: 'visited' | 'passed';
  visitCount: number;
  transitCount: number;
  isManual: boolean;
}

export default function Statistics({
  municipalityData,
  visitedMunicipalities,
  manualMunicipalities,
  displayMode,
  totalLocations,
  showPassed,
}: StatisticsProps) {
  // GeoJSONから市区町村コード -> { prefecture, name } の辞書を構築
  const municipalityLookup = useMemo(() => {
    const map = new Map<string, { prefecture: string; name: string }>();
    if (!municipalityData) return map;

    for (const feature of municipalityData.features) {
      const code = feature.properties?.N03_007;
      if (!code || map.has(code)) continue;
      const prefecture = feature.properties.N03_001 || '';
      const city = feature.properties.N03_003 || '';
      const ward = feature.properties.N03_004 || '';
      const name = [city, ward].filter(Boolean).join(' ');
      map.set(code, { prefecture, name });
    }
    return map;
  }, [municipalityData]);

  const effectiveEntries = useMemo(() => {
    const codes = new Set<string>([
      ...Object.keys(visitedMunicipalities),
      ...Object.keys(manualMunicipalities),
    ]);

    const entries: EffectiveEntry[] = [];

    for (const code of codes) {
      const auto = visitedMunicipalities[code];
      const autoStatus = getMunicipalityStatus(auto);
      const manualStatus = manualMunicipalities[code];

      let status: 'visited' | 'passed' | null = null;
      let isManual = false;

      if (displayMode === 'auto') {
        status = autoStatus;
      } else if (displayMode === 'manual') {
        if (manualStatus === 'visited' || manualStatus === 'passed') {
          status = manualStatus;
          isManual = true;
        }
      } else {
        // combined
        if (manualStatus === 'excluded') {
          status = null;
        } else if (manualStatus === 'visited') {
          status = 'visited';
          isManual = true;
        } else if (autoStatus === 'visited') {
          status = 'visited';
        } else if (manualStatus === 'passed') {
          status = 'passed';
          isManual = true;
        } else if (autoStatus === 'passed') {
          status = 'passed';
        }
      }

      if (!status) continue;

      const meta = municipalityLookup.get(code);
      entries.push({
        code,
        prefecture: auto?.prefecture || meta?.prefecture || '',
        name: auto?.name || meta?.name || code,
        status,
        visitCount: auto?.visitCount || 0,
        transitCount: auto?.transitCount || 0,
        isManual,
      });
    }

    return entries;
  }, [visitedMunicipalities, manualMunicipalities, displayMode, municipalityLookup]);

  if (effectiveEntries.length === 0) {
    return null;
  }

  const visitedEntries = effectiveEntries.filter((e) => e.status === 'visited');
  const passedEntries = effectiveEntries.filter((e) => e.status === 'passed');
  const activeEntries = showPassed ? effectiveEntries : visitedEntries;

  const activePrefectures = new Set<string>();
  const visitedPrefectures = new Set<string>();
  visitedEntries.forEach((m) => {
    if (m.prefecture) visitedPrefectures.add(m.prefecture);
  });
  activeEntries.forEach((m) => {
    if (m.prefecture) activePrefectures.add(m.prefecture);
  });

  const sortedMunicipalities = [...activeEntries].sort((a, b) => {
    const aScore = (a.status === 'visited' ? 1000000 : 0) + a.visitCount * 1000 + a.transitCount;
    const bScore = (b.status === 'visited' ? 1000000 : 0) + b.visitCount * 1000 + b.transitCount;
    return bScore - aScore;
  });

  const topMunicipalities = sortedMunicipalities.slice(0, 10);

  return (
    <div className="statistics-container">
      <h2 className="statistics-title">
        統計情報
        <span style={{ fontSize: '13px', fontWeight: 'normal', color: '#666', marginLeft: '10px' }}>
          （{displayMode === 'auto' ? '自動のみ' : displayMode === 'manual' ? '手動のみ' : '自動+手動'}）
        </span>
      </h2>

      <div className="statistics-grid">
        <div className="stat-card stat-card-blue">
          <div className="stat-label">
            {showPassed ? '到達都道府県数（通過含む）' : '訪問都道府県数'}
          </div>
          <div className="stat-value stat-value-blue">
            {showPassed ? activePrefectures.size : visitedPrefectures.size}
          </div>
        </div>

        <div className="stat-card stat-card-green">
          <div className="stat-label">訪問市区町村数（滞在）</div>
          <div className="stat-value stat-value-green">
            {visitedEntries.length}
          </div>
        </div>

        <div className="stat-card stat-card-orange">
          <div className="stat-label">通過のみ市区町村数</div>
          <div className="stat-value stat-value-orange">
            {passedEntries.length}
          </div>
        </div>

        <div className="stat-card stat-card-purple">
          <div className="stat-label">
            {displayMode === 'manual' ? '手動登録数' : '解析地点数'}
          </div>
          <div className="stat-value stat-value-purple">
            {displayMode === 'manual'
              ? effectiveEntries.length.toLocaleString()
              : totalLocations.toLocaleString()}
          </div>
        </div>
      </div>

      <h3 className="top10-title">訪問・通過トップ10</h3>
      <div className="table-wrapper">
        <table className="statistics-table">
          <thead>
            <tr>
              <th>順位</th>
              <th>区分</th>
              <th>都道府県</th>
              <th>市区町村</th>
              <th className="align-right">滞在</th>
              <th className="align-right">通過</th>
            </tr>
          </thead>
          <tbody>
            {topMunicipalities.map((municipality, index) => {
              const isVisited = municipality.status === 'visited';
              return (
                <tr key={municipality.code}>
                  <td>{index + 1}</td>
                  <td>
                    <span
                      style={{
                        display: 'inline-block',
                        padding: '2px 8px',
                        borderRadius: '12px',
                        fontSize: '12px',
                        fontWeight: 'bold',
                        color: 'white',
                        backgroundColor: isVisited ? '#f44336' : '#ff9800',
                      }}
                    >
                      {municipality.isManual
                        ? isVisited
                          ? '滞在(手動)'
                          : '通過(手動)'
                        : isVisited
                        ? '滞在'
                        : '通過'}
                    </span>
                  </td>
                  <td>{municipality.prefecture}</td>
                  <td>{municipality.name}</td>
                  <td className="align-right">
                    {municipality.visitCount > 0
                      ? municipality.visitCount.toLocaleString()
                      : municipality.isManual && isVisited
                      ? '手動'
                      : '0'}
                  </td>
                  <td className="align-right">
                    {municipality.transitCount > 0
                      ? municipality.transitCount.toLocaleString()
                      : municipality.isManual && !isVisited
                      ? '手動'
                      : '0'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
