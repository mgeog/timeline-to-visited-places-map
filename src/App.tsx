import { useState, useEffect } from 'react';
import { toPng } from 'html-to-image';
import Map from './components/Map';
import FileUploader from './components/FileUploader';
import Statistics from './components/Statistics';
import './App.css';
import { parseTimelineFiles } from './utils/timelineParser';
import {
  loadMunicipalityData,
  analyzeVisitedMunicipalitiesAsync,
} from './utils/municipalityMatcher';
import {
  loadCountryData,
  analyzeVisitedCountriesAsync,
} from './utils/countryMatcher';
import type { MunicipalityGeoJSON, VisitedMunicipality } from './utils/municipalityMatcher';
import type { CountryGeoJSON, VisitedCountry } from './utils/countryMatcher';

type DisplayMode = 'auto' | 'manual' | 'combined';
type ViewMode = 'japan' | 'world';

function App() {
  // データ状態
  const [municipalityData, setMunicipalityData] = useState<MunicipalityGeoJSON | null>(null);
  const [countryData, setCountryData] = useState<CountryGeoJSON | null>(null);
  const [visitedMunicipalities, setVisitedMunicipalities] = useState<
    Record<string, VisitedMunicipality>
  >({});
  const [visitedCountries, setVisitedCountries] = useState<Record<string, VisitedCountry>>({});
  const [totalLocations, setTotalLocations] = useState(0);
  const [isProcessing, setIsProcessing] = useState(false);
  const [processingProgress, setProcessingProgress] = useState<{
    current: number;
    total: number;
    stage: string;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [displayMode, setDisplayMode] = useState<DisplayMode>('auto');
  const [viewMode, setViewMode] = useState<ViewMode>('japan');
  const [showPassed, setShowPassed] = useState(true);
  const [manuallyVisited, setManuallyVisited] = useState<Set<string>>(new Set());
  const [manuallyVisitedCountries, setManuallyVisitedCountries] = useState<Set<string>>(new Set());
  const [showStatistics, setShowStatistics] = useState(true);
  const [hasExistingData, setHasExistingData] = useState(() => {
    try {
      const savedMunicipalities = localStorage.getItem('visitedMunicipalities');
      const savedCountries = localStorage.getItem('visitedCountries');
      if (savedMunicipalities && Object.keys(JSON.parse(savedMunicipalities)).length > 0) {
        return true;
      }
      if (savedCountries && Object.keys(JSON.parse(savedCountries)).length > 0) {
        return true;
      }
    } catch (err) {
      console.error('Failed to check localStorage:', err);
    }
    return false;
  });

  // 地図データの読み込み
  useEffect(() => {
    Promise.all([
      loadMunicipalityData(),
      loadCountryData()
    ])
      .then(([municipalities, countries]) => {
        setMunicipalityData(municipalities);
        setCountryData(countries);
      })
      .catch((err) => {
        console.error('Failed to load geo data:', err);
        setError('地図データの読み込みに失敗しました');
      });
  }, []);

  // ローカルストレージから復元
  useEffect(() => {
    try {
      const savedMunicipalities = localStorage.getItem('visitedMunicipalities');
      const savedCountries = localStorage.getItem('visitedCountries');
      const savedManualMunicipalities = localStorage.getItem('manuallyVisited');
      const savedManualCountries = localStorage.getItem('manuallyVisitedCountries');
      const savedTotalLocations = localStorage.getItem('totalLocations');

      if (savedMunicipalities) {
        const parsed = JSON.parse(savedMunicipalities);
        setVisitedMunicipalities(parsed);
        if (Object.keys(parsed).length > 0) {
          setHasExistingData(true);
        }
      }
      if (savedCountries) {
        const parsed = JSON.parse(savedCountries);
        setVisitedCountries(parsed);
        if (Object.keys(parsed).length > 0) {
          setHasExistingData(true);
        }
      }
      if (savedManualMunicipalities) {
        setManuallyVisited(new Set(JSON.parse(savedManualMunicipalities)));
      }
      if (savedManualCountries) {
        setManuallyVisitedCountries(new Set(JSON.parse(savedManualCountries)));
      }
      if (savedTotalLocations) {
        const totalLocs = parseInt(savedTotalLocations, 10);
        if (totalLocs > 0) {
          setTotalLocations(totalLocs);
          setHasExistingData(true);
        }
      }
    } catch (err) {
      console.error('Failed to load from localStorage:', err);
    }
  }, []);

  const handleFilesSelected = async (files: FileList) => {
    setIsProcessing(true);
    setProcessingProgress(null);
    setError(null);

    try {
      // JSONファイルの解析
      setProcessingProgress({ current: 0, total: 1, stage: 'ファイルを解析中...' });
      const { locations, movementSegments } = await parseTimelineFiles(files);

      if (locations.length === 0 && movementSegments.length === 0) {
        setError('有効な位置情報が見つかりませんでした');
        setIsProcessing(false);
        setProcessingProgress(null);
        return;
      }

      setTotalLocations(locations.length);

      let visitedMunicipalitiesData: Record<string, VisitedMunicipality> = {};
      let visitedCountriesData: Record<string, VisitedCountry> = {};

      // 市区町村の解析（日本：滞在ポイント＋移動ライン通過判定）
      if (municipalityData) {
        const totalWork = locations.length + movementSegments.length;
        setProcessingProgress({ current: 0, total: totalWork, stage: '日本の市区町村を解析中（滞在＋移動ライン通過）...' });
        visitedMunicipalitiesData = await analyzeVisitedMunicipalitiesAsync(
          locations,
          movementSegments,
          municipalityData,
          (current, total) => {
            setProcessingProgress({ current, total, stage: '日本の市区町村を解析中（滞在＋移動ライン通過）...' });
          }
        );
        setVisitedMunicipalities(visitedMunicipalitiesData);
      }

      // 国の解析（世界：滞在ポイント＋移動ライン通過判定）
      if (countryData) {
        const totalWork = locations.length + movementSegments.length;
        setProcessingProgress({ current: 0, total: totalWork, stage: '世界の国を解析中（滞在＋移動ライン通過）...' });
        visitedCountriesData = await analyzeVisitedCountriesAsync(
          locations,
          movementSegments,
          countryData,
          (current, total) => {
            setProcessingProgress({ current, total, stage: '世界の国を解析中（滞在＋移動ライン通過）...' });
          }
        );
        setVisitedCountries(visitedCountriesData);
      }

      // ローカルストレージに保存
      setProcessingProgress({ current: 0, total: 1, stage: 'ローカルストレージに保存中...' });
      try {
        localStorage.setItem('visitedMunicipalities', JSON.stringify(visitedMunicipalitiesData));
        localStorage.setItem('visitedCountries', JSON.stringify(visitedCountriesData));
        localStorage.setItem('manuallyVisited', JSON.stringify(Array.from(manuallyVisited)));
        localStorage.setItem('manuallyVisitedCountries', JSON.stringify(Array.from(manuallyVisitedCountries)));
        localStorage.setItem('totalLocations', locations.length.toString());
        setHasExistingData(true);
      } catch (err) {
        console.error('Failed to save to localStorage:', err);
        setError('ローカルストレージへの保存に失敗しました');
      }

      setProcessingProgress({ current: 1, total: 1, stage: '完了' });
    } catch (err) {
      console.error('Error processing files:', err);
      setError('ファイルの処理中にエラーが発生しました');
    } finally {
      setIsProcessing(false);
      setTimeout(() => setProcessingProgress(null), 1000);
    }
  };

  const handleMunicipalityClick = (code: string) => {
    setManuallyVisited((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(code)) {
        newSet.delete(code);
      } else {
        newSet.add(code);
      }
      try {
        localStorage.setItem('manuallyVisited', JSON.stringify(Array.from(newSet)));
      } catch (err) {
        console.error('Failed to save manuallyVisited:', err);
      }
      return newSet;
    });
  };

  const handleCountryClick = (code: string) => {
    setManuallyVisitedCountries((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(code)) {
        newSet.delete(code);
      } else {
        newSet.add(code);
      }
      try {
        localStorage.setItem('manuallyVisitedCountries', JSON.stringify(Array.from(newSet)));
      } catch (err) {
        console.error('Failed to save manuallyVisitedCountries:', err);
      }
      return newSet;
    });
  };

  const handleExportImage = async () => {
    const mapElement = document.getElementById('map-container');
    if (!mapElement) return;

    try {
      const dataUrl = await toPng(mapElement, {
        cacheBust: true,
        pixelRatio: 2,
        backgroundColor: '#ffffff',
      });

      const link = document.createElement('a');
      link.download = `訪問市区町村マップ_${new Date().toLocaleDateString('ja-JP').replace(/\//g, '-')}.png`;
      link.href = dataUrl;
      link.click();
    } catch (err) {
      console.error('画像の出力に失敗しました:', err);
      setError('画像の出力に失敗しました');
    }
  };

  const handleModeChange = (mode: DisplayMode) => {
    setDisplayMode(mode);
  };

  const handleClearData = () => {
    if (displayMode === 'auto') {
      setVisitedMunicipalities({});
      setVisitedCountries({});
      setTotalLocations(0);
      localStorage.removeItem('visitedMunicipalities');
      localStorage.removeItem('visitedCountries');
      localStorage.removeItem('totalLocations');
    } else if (displayMode === 'manual') {
      setManuallyVisited(new Set());
      setManuallyVisitedCountries(new Set());
      localStorage.removeItem('manuallyVisited');
      localStorage.removeItem('manuallyVisitedCountries');
    } else {
      setVisitedMunicipalities({});
      setVisitedCountries({});
      setManuallyVisited(new Set());
      setManuallyVisitedCountries(new Set());
      setTotalLocations(0);
      for (const key of ['visitedMunicipalities', 'visitedCountries', 'manuallyVisited', 'manuallyVisitedCountries', 'totalLocations']) {
        localStorage.removeItem(key);
      }
    }
    setHasExistingData(false);
  };

  return (
    <div className="app-container">
      <header className="app-header">
        <div className="header-top">
          <div className="header-spacer" />
          <h1 className="header-title">訪問市区町村マップ</h1>
          <div className="header-buttons" />
        </div>
        <p className="header-subtitle">
          Timeline Municipality Mapper — Google Timeline から訪問した市区町村を地図上に可視化
        </p>
      </header>

      {error && (
        <div
          style={{
            padding: '16px',
            backgroundColor: '#ffebee',
            color: '#c62828',
            borderRadius: '4px',
            marginBottom: '24px',
            border: '1px solid #ef5350',
          }}
        >
          {error}
        </div>
      )}

      <FileUploader
        onFilesSelected={handleFilesSelected}
        isProcessing={isProcessing}
        hasExistingData={hasExistingData}
      />

      {/* 進捗表示 */}
      {processingProgress && (
        <div
          style={{
            padding: '16px',
            backgroundColor: '#e3f2fd',
            borderRadius: '8px',
            marginBottom: '24px',
            border: '1px solid #2196F3',
          }}
        >
          <div style={{ marginBottom: '8px', color: '#1976d2', fontWeight: 'bold' }}>
            {processingProgress.stage}
          </div>
          <div
            style={{
              width: '100%',
              height: '8px',
              backgroundColor: '#bbdefb',
              borderRadius: '4px',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                width: `${(processingProgress.current / processingProgress.total) * 100}%`,
                height: '100%',
                backgroundColor: '#2196F3',
                transition: 'width 0.3s ease',
              }}
            />
          </div>
          <div style={{ marginTop: '8px', color: '#666', fontSize: '14px' }}>
            {processingProgress.current} / {processingProgress.total} 件処理済み
          </div>
        </div>
      )}

      {showStatistics && (
        <Statistics
          visitedMunicipalities={visitedMunicipalities}
          totalLocations={totalLocations}
          showPassed={showPassed}
        />
      )}

      <div className="controls-container">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '12px' }}>
          <h2 style={{ margin: 0, color: '#333' }}>訪問市区町村マップ</h2>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <button
              onClick={handleClearData}
              className="btn-clear"
              style={{
                padding: '8px 16px',
                backgroundColor: '#ff9800',
                color: 'white',
                border: 'none',
                borderRadius: '4px',
                cursor: 'pointer',
                fontSize: '14px',
                fontWeight: 'bold',
              }}
            >
              クリア
            </button>
          </div>
        </div>
        <div className="controls-panel">
          <div className="btn-group" style={{ borderColor: '#666' }}>
            <button
              onClick={() => setViewMode('japan')}
              className={`btn-toggle ${viewMode === 'japan' ? 'active' : ''}`}
              style={{
                backgroundColor: viewMode === 'japan' ? '#666' : '#fff',
                color: viewMode === 'japan' ? '#fff' : '#666',
              }}
            >
              日本のみ
            </button>
            <button
              onClick={() => setViewMode('world')}
              className={`btn-toggle ${viewMode === 'world' ? 'active' : ''}`}
              style={{
                backgroundColor: viewMode === 'world' ? '#666' : '#fff',
                color: viewMode === 'world' ? '#fff' : '#666',
                borderLeft: '1px solid #666',
              }}
            >
              世界
            </button>
          </div>
          <button
            onClick={() => setShowPassed(!showPassed)}
            className="btn-secondary"
            style={{
              backgroundColor: showPassed ? '#ff9800' : '#fff',
              color: showPassed ? '#fff' : '#ef6c00',
              borderColor: '#ef6c00',
            }}
          >
            {showPassed ? '通過を表示中' : '通過を非表示'}
          </button>
          <button
            onClick={() => setShowStatistics(!showStatistics)}
            className="btn-secondary"
          >
            {showStatistics ? '統計を非表示' : '統計を表示'}
          </button>
          <div className="btn-group btn-group-red">
            <button
              onClick={() => handleModeChange('auto')}
              className={`btn-toggle-red ${displayMode === 'auto' ? 'active' : ''}`}
            >
              自動
            </button>
            <button
              onClick={() => handleModeChange('manual')}
              className={`btn-toggle-red ${displayMode === 'manual' ? 'active' : ''}`}
            >
              手動
            </button>
            <button
              onClick={() => handleModeChange('combined')}
              className={`btn-toggle-red ${displayMode === 'combined' ? 'active' : ''}`}
            >
              自動+手動
            </button>
          </div>
          <button
            onClick={handleExportImage}
            className="btn-primary"
          >
            画像出力
          </button>
        </div>
        <div id="map-container">
          <Map
            viewMode={viewMode}
            municipalityData={municipalityData}
            countryData={countryData}
            visitedMunicipalities={visitedMunicipalities}
            visitedCountries={visitedCountries}
            displayMode={displayMode}
            showPassed={showPassed}
            manuallyVisited={manuallyVisited}
            manuallyVisitedCountries={manuallyVisitedCountries}
            onMunicipalityClick={handleMunicipalityClick}
            onCountryClick={handleCountryClick}
          />

          <div
            style={{
              marginTop: '16px',
              display: 'flex',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '16px',
              fontSize: '14px',
              color: '#666',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <div
                style={{
                  width: '24px',
                  height: '24px',
                  backgroundColor: '#f44336',
                  border: '1px solid #c62828',
                }}
              />
              <span>訪問済み（滞在）</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <div
                style={{
                  width: '24px',
                  height: '24px',
                  backgroundColor: '#ff9800',
                  border: '1px solid #ef6c00',
                }}
              />
              <span>通過のみ（移動ライン）</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <div
                style={{
                  width: '24px',
                  height: '24px',
                  backgroundColor: '#e0e0e0',
                  border: '1px solid #999',
                }}
              />
              <span>未訪問</span>
            </div>
            <span style={{ marginLeft: 'auto' }}>
              {viewMode === 'japan' && displayMode === 'auto' && '※ 赤=滞在、オレンジ=移動ライン通過（回数が多いほど濃く表示）'}
              {viewMode === 'japan' && displayMode === 'manual' && '※ クリックで市町村を塗りつぶし切り替え'}
              {viewMode === 'japan' && displayMode === 'combined' && '※ Timeline + クリックで市町村を追加塗りつぶし'}
              {viewMode === 'world' && displayMode === 'auto' && '※ 赤=滞在、オレンジ=移動ライン通過（国レベル）'}
              {viewMode === 'world' && displayMode === 'manual' && '※ クリックで国を塗りつぶし切り替え'}
              {viewMode === 'world' && displayMode === 'combined' && '※ Timeline + クリックで国を追加塗りつぶし'}
            </span>
          </div>
        </div>
      </div>

      <footer
        style={{
          marginTop: '48px',
          paddingTop: '24px',
          borderTop: '1px solid #ddd',
          textAlign: 'center',
          color: '#999',
          fontSize: '14px',
        }}
      >
        <p>データソース: Google Timeline (Semantic Location History)</p>
        <p>地図データ: OpenStreetMap contributors</p>
        <p>
          市町村境界データ: 「国土数値情報（行政区域データ）」（国土交通省）を{' '}
          <a
            href="https://github.com/smartnews-smri/japan-topography"
            target="_blank"
            rel="noopener noreferrer"
            style={{ color: '#f44336' }}
          >
            SmartNews SMRIが加工・簡素化
          </a>
        </p>
      </footer>

      <style>
        {`
          @keyframes spin {
            0% { transform: rotate(0deg); }
            100% { transform: rotate(360deg); }
          }
        `}
      </style>
    </div>
  );
}

export default App;
