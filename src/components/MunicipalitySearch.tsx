import { useMemo, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import {
  getMunicipalityStatus,
  type MunicipalityGeoJSON,
  type VisitedMunicipality,
} from '../utils/municipalityMatcher';
import type { ManualEditType } from '../types/timeline';

interface MunicipalitySearchProps {
  municipalityData: MunicipalityGeoJSON | null;
  visitedMunicipalities: Record<string, VisitedMunicipality>;
  manualMunicipalities: Record<string, ManualEditType>;
  onSetManualStatus: (code: string, status: ManualEditType | null) => void;
  onExportManual: () => void;
  onImportManual: (file: File) => Promise<void>;
}

interface MunicipalityOption {
  code: string;
  prefecture: string;
  name: string;
  fullName: string;
}

export default function MunicipalitySearch({
  municipalityData,
  visitedMunicipalities,
  manualMunicipalities,
  onSetManualStatus,
  onExportManual,
  onImportManual,
}: MunicipalitySearchProps) {
  const [query, setQuery] = useState('');
  const [selectedPrefecture, setSelectedPrefecture] = useState('');
  const [showManualListOnly, setShowManualListOnly] = useState(false);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  // GeoJSONからユニークな市区町村一覧と都道府県一覧を生成
  const { municipalities, prefectures } = useMemo(() => {
    if (!municipalityData) {
      return { municipalities: [] as MunicipalityOption[], prefectures: [] as string[] };
    }

    const byCode = new Map<string, MunicipalityOption>();
    const prefSet = new Set<string>();

    for (const feature of municipalityData.features) {
      const code = feature.properties?.N03_007;
      if (!code || byCode.has(code)) continue;

      const prefecture = feature.properties.N03_001 || '';
      const city = feature.properties.N03_003 || '';
      const ward = feature.properties.N03_004 || '';
      const name = [city, ward].filter(Boolean).join(' ');
      if (!prefecture && !name) continue;

      if (prefecture) prefSet.add(prefecture);
      byCode.set(code, {
        code,
        prefecture,
        name,
        fullName: `${prefecture} ${name}`.trim(),
      });
    }

    const list = Array.from(byCode.values()).sort((a, b) => a.code.localeCompare(b.code));
    return {
      municipalities: list,
      prefectures: Array.from(prefSet),
    };
  }, [municipalityData]);

  const manualCount = Object.keys(manualMunicipalities).length;

  const filtered = useMemo(() => {
    const trimmed = query.trim().toLowerCase();

    if (showManualListOnly) {
      return municipalities.filter((m) => {
        if (!(m.code in manualMunicipalities)) return false;
        if (selectedPrefecture && m.prefecture !== selectedPrefecture) return false;
        if (trimmed && !m.fullName.toLowerCase().includes(trimmed)) return false;
        return true;
      });
    }

    if (!trimmed && !selectedPrefecture) {
      return [];
    }

    return municipalities
      .filter((m) => {
        if (selectedPrefecture && m.prefecture !== selectedPrefecture) return false;
        if (trimmed && !m.fullName.toLowerCase().includes(trimmed)) return false;
        return true;
      })
      .slice(0, 80);
  }, [municipalities, manualMunicipalities, query, selectedPrefecture, showManualListOnly]);

  const handleImportChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      await onImportManual(file);
    }
    event.target.value = '';
  };

  return (
    <div
      style={{
        padding: '20px',
        backgroundColor: '#fafafa',
        border: '1px solid #e0e0e0',
        borderRadius: '8px',
        marginBottom: '20px',
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '12px',
          marginBottom: '12px',
        }}
      >
        <div>
          <h3 style={{ margin: 0, color: '#333', fontSize: '16px' }}>
            市区町村を検索して手動追加（タイムライン未記録の訪問地）
          </h3>
          <p style={{ margin: '4px 0 0', fontSize: '13px', color: '#666' }}>
            名前検索・都道府県選択からワンクリックで「滞在」「通過」「除外」を設定できます（地図クリックでも編集可能）
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => setShowManualListOnly((prev) => !prev)}
            style={{
              padding: '6px 12px',
              backgroundColor: showManualListOnly ? '#1976d2' : '#fff',
              color: showManualListOnly ? '#fff' : '#1976d2',
              border: '1px solid #1976d2',
              borderRadius: '4px',
              cursor: 'pointer',
              fontSize: '13px',
              fontWeight: 'bold',
            }}
          >
            手動登録一覧 ({manualCount})
          </button>
          <button
            type="button"
            onClick={onExportManual}
            disabled={manualCount === 0}
            title="手動登録した市区町村・国コードのみをJSONで保存します（タイムラインデータは含まれません）"
            style={{
              padding: '6px 12px',
              backgroundColor: '#fff',
              color: manualCount === 0 ? '#aaa' : '#333',
              border: '1px solid #ccc',
              borderRadius: '4px',
              cursor: manualCount === 0 ? 'not-allowed' : 'pointer',
              fontSize: '13px',
            }}
          >
            手動リスト書き出し
          </button>
          <button
            type="button"
            onClick={() => importInputRef.current?.click()}
            style={{
              padding: '6px 12px',
              backgroundColor: '#fff',
              color: '#333',
              border: '1px solid #ccc',
              borderRadius: '4px',
              cursor: 'pointer',
              fontSize: '13px',
            }}
          >
            手動リスト読み込み
          </button>
          <input
            ref={importInputRef}
            type="file"
            accept=".json"
            onChange={handleImportChange}
            style={{ display: 'none' }}
          />
        </div>
      </div>

      <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginBottom: '10px' }}>
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="市区町村名で検索（例: 函館、渋谷、軽井沢、那覇）"
          style={{
            flex: '1 1 260px',
            padding: '10px 12px',
            border: '1px solid #ccc',
            borderRadius: '4px',
            fontSize: '14px',
          }}
        />
        <select
          value={selectedPrefecture}
          onChange={(e) => setSelectedPrefecture(e.target.value)}
          style={{
            flex: '0 1 180px',
            padding: '10px 12px',
            border: '1px solid #ccc',
            borderRadius: '4px',
            fontSize: '14px',
            backgroundColor: '#fff',
          }}
        >
          <option value="">すべての都道府県</option>
          {prefectures.map((pref) => (
            <option key={pref} value={pref}>
              {pref}
            </option>
          ))}
        </select>
        {(query || selectedPrefecture || showManualListOnly) && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setSelectedPrefecture('');
              setShowManualListOnly(false);
            }}
            style={{
              padding: '8px 12px',
              backgroundColor: '#eee',
              color: '#333',
              border: '1px solid #ccc',
              borderRadius: '4px',
              cursor: 'pointer',
              fontSize: '13px',
            }}
          >
            条件クリア
          </button>
        )}
      </div>

      {filtered.length > 0 && (
        <div
          style={{
            maxHeight: '260px',
            overflowY: 'auto',
            border: '1px solid #e0e0e0',
            borderRadius: '6px',
            backgroundColor: '#fff',
          }}
        >
          {filtered.map((m) => {
            const autoStatus = getMunicipalityStatus(visitedMunicipalities[m.code]);
            const manualStatus = manualMunicipalities[m.code];

            return (
              <div
                key={m.code}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '8px 12px',
                  borderBottom: '1px solid #f0f0f0',
                  gap: '8px',
                  flexWrap: 'wrap',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <span style={{ fontWeight: 600, color: '#333', fontSize: '14px' }}>
                    {m.fullName}
                  </span>
                  {autoStatus && (
                    <span
                      style={{
                        fontSize: '11px',
                        padding: '2px 6px',
                        borderRadius: '10px',
                        backgroundColor: autoStatus === 'visited' ? '#ffebee' : '#fff3e0',
                        color: autoStatus === 'visited' ? '#c62828' : '#e65100',
                        border: `1px solid ${autoStatus === 'visited' ? '#ef9a9a' : '#ffcc80'}`,
                      }}
                    >
                      自動: {autoStatus === 'visited' ? '滞在' : '通過'}
                    </span>
                  )}
                  {manualStatus && (
                    <span
                      style={{
                        fontSize: '11px',
                        padding: '2px 6px',
                        borderRadius: '10px',
                        backgroundColor:
                          manualStatus === 'visited'
                            ? '#f44336'
                            : manualStatus === 'passed'
                            ? '#ff9800'
                            : '#2196F3',
                        color: '#fff',
                        fontWeight: 'bold',
                      }}
                    >
                      手動: {manualStatus === 'visited' ? '滞在' : manualStatus === 'passed' ? '通過' : '除外'}
                    </span>
                  )}
                </div>

                <div style={{ display: 'flex', gap: '6px' }}>
                  <button
                    type="button"
                    onClick={() =>
                      onSetManualStatus(m.code, manualStatus === 'visited' ? null : 'visited')
                    }
                    style={{
                      padding: '4px 10px',
                      fontSize: '12px',
                      borderRadius: '4px',
                      cursor: 'pointer',
                      border: '1px solid #c62828',
                      backgroundColor: manualStatus === 'visited' ? '#f44336' : '#fff',
                      color: manualStatus === 'visited' ? '#fff' : '#c62828',
                      fontWeight: 'bold',
                    }}
                  >
                    滞在
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onSetManualStatus(m.code, manualStatus === 'passed' ? null : 'passed')
                    }
                    style={{
                      padding: '4px 10px',
                      fontSize: '12px',
                      borderRadius: '4px',
                      cursor: 'pointer',
                      border: '1px solid #ef6c00',
                      backgroundColor: manualStatus === 'passed' ? '#ff9800' : '#fff',
                      color: manualStatus === 'passed' ? '#fff' : '#ef6c00',
                      fontWeight: 'bold',
                    }}
                  >
                    通過
                  </button>
                  {autoStatus && (
                    <button
                      type="button"
                      onClick={() =>
                        onSetManualStatus(m.code, manualStatus === 'excluded' ? null : 'excluded')
                      }
                      style={{
                        padding: '4px 10px',
                        fontSize: '12px',
                        borderRadius: '4px',
                        cursor: 'pointer',
                        border: '1px solid #1976d2',
                        backgroundColor: manualStatus === 'excluded' ? '#2196F3' : '#fff',
                        color: manualStatus === 'excluded' ? '#fff' : '#1976d2',
                        fontWeight: 'bold',
                      }}
                    >
                      除外
                    </button>
                  )}
                  {manualStatus && (
                    <button
                      type="button"
                      onClick={() => onSetManualStatus(m.code, null)}
                      style={{
                        padding: '4px 8px',
                        fontSize: '12px',
                        borderRadius: '4px',
                        cursor: 'pointer',
                        border: '1px solid #999',
                        backgroundColor: '#f5f5f5',
                        color: '#555',
                      }}
                    >
                      解除
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {(query.trim() || selectedPrefecture || showManualListOnly) && filtered.length === 0 && (
        <p style={{ margin: '8px 0 0', fontSize: '13px', color: '#888' }}>
          該当する市区町村が見つかりませんでした。
        </p>
      )}

      <p style={{ margin: '10px 0 0', fontSize: '12px', color: '#777' }}>
        ※「手動リスト書き出し」にはタイムラインデータや位置情報は一切含まれず、手動登録した市区町村・国コードのみがローカルに保存されます。
      </p>
    </div>
  );
}
