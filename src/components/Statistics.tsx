import type { VisitedMunicipality } from '../utils/municipalityMatcher';
import './Statistics.css';

interface StatisticsProps {
  visitedMunicipalities: Record<string, VisitedMunicipality>;
  totalLocations: number;
}

export default function Statistics({ visitedMunicipalities, totalLocations }: StatisticsProps) {
  const municipalityCount = Object.keys(visitedMunicipalities).length;

  if (municipalityCount === 0) {
    return null;
  }

  const prefectures = new Set<string>();
  let totalVisits = 0;

  Object.values(visitedMunicipalities).forEach((municipality) => {
    prefectures.add(municipality.prefecture);
    totalVisits += municipality.visitCount;
  });

  const sortedMunicipalities = Object.values(visitedMunicipalities).sort(
    (a, b) => b.visitCount - a.visitCount
  );

  const topMunicipalities = sortedMunicipalities.slice(0, 10);

  return (
    <div className="statistics-container">
      <h2 className="statistics-title">統計情報</h2>

      <div className="statistics-grid">
        <div className="stat-card stat-card-blue">
          <div className="stat-label">訪問都道府県数</div>
          <div className="stat-value stat-value-blue">
            {prefectures.size}
          </div>
        </div>

        <div className="stat-card stat-card-green">
          <div className="stat-label">訪問市町村数</div>
          <div className="stat-value stat-value-green">
            {municipalityCount}
          </div>
        </div>

        <div className="stat-card stat-card-orange">
          <div className="stat-label">総訪問回数</div>
          <div className="stat-value stat-value-orange">
            {totalVisits.toLocaleString()}
          </div>
        </div>

        <div className="stat-card stat-card-purple">
          <div className="stat-label">解析地点数</div>
          <div className="stat-value stat-value-purple">
            {totalLocations.toLocaleString()}
          </div>
        </div>
      </div>

      <h3 className="top10-title">訪問回数トップ10</h3>
      <div className="table-wrapper">
        <table className="statistics-table">
          <thead>
            <tr>
              <th>順位</th>
              <th>都道府県</th>
              <th>市町村</th>
              <th className="align-right">訪問回数</th>
            </tr>
          </thead>
          <tbody>
            {topMunicipalities.map((municipality, index) => (
              <tr key={municipality.code}>
                <td>{index + 1}</td>
                <td>{municipality.prefecture}</td>
                <td>{municipality.name}</td>
                <td className="align-right">
                  {municipality.visitCount.toLocaleString()}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
