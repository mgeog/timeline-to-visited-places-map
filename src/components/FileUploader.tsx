import { useState, useEffect, useRef } from 'react';
import type { ChangeEvent } from 'react';

interface FileUploaderProps {
  onFilesSelected: (files: FileList) => Promise<void>;
  isProcessing: boolean;
  hasExistingData?: boolean;
}

export default function FileUploader({ onFilesSelected, isProcessing, hasExistingData = false }: FileUploaderProps) {
  const [selectedCount, setSelectedCount] = useState(0);
  const [isExpanded, setIsExpanded] = useState(!hasExistingData); // 既存データがある場合は折りたたむ
  const [hasUploaded, setHasUploaded] = useState(hasExistingData); // 既存データがある場合はhasUploadedをtrue
  const wasProcessing = useRef(false);

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const files = event.target.files;
    if (files && files.length > 0) {
      setSelectedCount(files.length);
      setHasUploaded(true);
      try {
        await onFilesSelected(files);
      } finally {
        // Fileオブジェクト（元のTimeline JSON）へのDOM参照を処理後に解放する。
        input.value = '';
      }
    }
  };

  // hasExistingDataが変更されたら状態を更新
  useEffect(() => {
    if (hasExistingData) {
      setHasUploaded(true);
      setIsExpanded(false);
    }
  }, [hasExistingData]);

  // 処理が完了したら自動的に折りたたむ
  useEffect(() => {
    if (wasProcessing.current && !isProcessing && hasUploaded) {
      // 処理完了後、2秒待ってから折りたたむ
      setTimeout(() => {
        setIsExpanded(false);
      }, 2000);
    }
    wasProcessing.current = isProcessing;
  }, [isProcessing, hasUploaded]);

  // 一度アップロードしたら自動的に折りたたむ
  if (hasUploaded && !isExpanded) {
    return (
      <div
        style={{
          padding: '16px',
          backgroundColor: '#f5f5f5',
          borderRadius: '8px',
          marginBottom: '24px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
        }}
      >
        <span style={{ color: '#666' }}>
          {selectedCount > 0
            ? `✓ ${selectedCount} ファイル取り込み済み`
            : '✓ データ読み込み済み'}
        </span>
        <button
          onClick={() => setIsExpanded(true)}
          style={{
            padding: '8px 16px',
            backgroundColor: '#4CAF50',
            color: 'white',
            border: 'none',
            borderRadius: '4px',
            cursor: 'pointer',
            fontSize: '14px',
          }}
        >
          詳細を表示
        </button>
      </div>
    );
  }

  return (
    <div
      style={{
        padding: '32px',
        backgroundColor: '#f5f5f5',
        borderRadius: '8px',
        marginBottom: '24px',
        textAlign: 'center',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
        <h2 style={{ margin: 0, color: '#333' }}>Google Timeline データをアップロード</h2>
        {hasUploaded && (
          <button
            onClick={() => setIsExpanded(false)}
            style={{
              padding: '8px 16px',
              backgroundColor: '#666',
              color: 'white',
              border: 'none',
              borderRadius: '4px',
              cursor: 'pointer',
              fontSize: '14px',
            }}
          >
            折りたたむ
          </button>
        )}
      </div>
      <p style={{ color: '#666', marginBottom: '24px' }}>
        スマートフォンからエクスポートした
        <br />
        Timeline データのJSONファイルを選択してください
        <br />
        <small>(複数ファイル選択可能)</small>
      </p>

      <div style={{ maxWidth: '600px', margin: '0 auto 20px', padding: '12px', textAlign: 'left', backgroundColor: '#e8f5e9', border: '1px solid #a5d6a7', borderRadius: '6px', color: '#2e7d32', fontSize: '14px', lineHeight: 1.6 }}>
        元のJSONと緯度経度はブラウザ内だけで解析され、外部サーバーへは一切送信されません。
        解析結果（市町村・国・訪問回数など）はこのブラウザのローカルストレージにのみ保存されます。
      </div>

      <input
        type="file"
        accept=".json"
        multiple
        onChange={handleFileChange}
        disabled={isProcessing}
        style={{
          padding: '12px',
          fontSize: '16px',
          border: '2px dashed #4CAF50',
          borderRadius: '4px',
          backgroundColor: 'white',
          cursor: isProcessing ? 'not-allowed' : 'pointer',
          width: '100%',
          maxWidth: '500px',
        }}
      />

      {selectedCount > 0 && (
        <p style={{ marginTop: '16px', color: '#4CAF50', fontWeight: 'bold' }}>
          {selectedCount} ファイル選択済み
        </p>
      )}

      {isProcessing && (
        <div style={{ marginTop: '16px' }}>
          <div
            style={{
              display: 'inline-block',
              width: '40px',
              height: '40px',
              border: '4px solid #f3f3f3',
              borderTop: '4px solid #4CAF50',
              borderRadius: '50%',
              animation: 'spin 1s linear infinite',
            }}
          />
          <p style={{ color: '#666', marginTop: '8px' }}>処理中...</p>
        </div>
      )}

      <div style={{ marginTop: '24px', textAlign: 'left', maxWidth: '600px', margin: '24px auto 0' }}>
        <h3 style={{ fontSize: '18px', color: '#333' }}>データのエクスポート方法:</h3>
        <ol style={{ color: '#666', lineHeight: '1.8' }}>
          <li>スマートフォンで Google マップアプリを開く</li>
          <li>プロフィール写真をタップ → 「タイムライン」を選択</li>
          <li>右上の「…」メニュー → 「設定とプライバシー」</li>
          <li>「位置情報データをダウンロード」を選択してJSONをエクスポート</li>
          <li>エクスポートしたJSONファイルを上記でアップロード</li>
        </ol>
        <p style={{ color: '#e65100', fontSize: '14px', marginTop: '12px' }}>
          ⚠️ 注意: Google Takeout（Web）では最新データが取得できません
        </p>
      </div>
    </div>
  );
}
