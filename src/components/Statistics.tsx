import {
  getMunicipalityStatus,
  type VisitedMunicipality,
} from '../utils/municipalityMatcher';
import './Statistics.css';

interface StatisticsProps {
  visitedMunicipalities: Record<string, VisitedMunicipality>;
  totalLocations: number;
  showPassed: boolean;
}

export default function Statistics({
  visitedMunicipalities,
  totalLocations,
  showPassed,
}: StatisticsProps) {
  const allEntries = Object.values(visitedMunicipalities);
  if (allEntries.length === 0) {
    return null;
  }

  const visitedEntries = allEntries.filter((m) => getMunicipalityStatus(m) === 'visited');
  const passedEntries = allEntries.filter((m) => getMunicipalityStatus(m) === 'passed');

  const activeEntries = showPassed ? allEntries : visitedEntries;
  const activePrefectures = new Set<string>();
  const visitedPrefectures = new Set<string>();

  visitedEntries.forEach((m) => visitedPrefectures.add(m.prefecture));
  activeEntries.forEach((m) => activePrefectures.add(m.prefecture));

  const sortedMunicipalities = [...activeEntries].sort((a, b) => {
    const aScore = a.visitCount * 10000 + (a.transitCount || 0);
    const bScore = b.visitCount * 10000 + (b.transitCount || 0);
    return bScore - aScore;
  });

  const topMunicipalities = sortedMunicipalities.slice(0, 10);

  return (
    <div className="statistics-container">
      <h2 className="statistics-title">統計情報</h2>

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
          <div className="stat-label">解析地点数</div>
          <div className="stat-value stat-value-purple">
            {totalLocations.toLocaleString()}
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
              const isVisited = getMunicipalityStatus(municipality) === 'visited';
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
                      {isVisited ? '滞在' : '通過'}
                    </span>
                  </td>
                  <td>{municipality.prefecture}</td>
                  <td>{municipality.name}</td>
                  <td className="align-right">
                    {municipality.visitCount.toLocaleString()}
                  </td>
                  <td className="align-right">
                    {(municipality.transitCount || 0).toLocaleString()}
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
