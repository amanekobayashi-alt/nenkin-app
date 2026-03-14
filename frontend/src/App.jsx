import { useState } from 'react'
import './App.css'

const API_URL = 'http://localhost:8000/api/search'

function App() {
  const [text, setText] = useState('')
  const [results, setResults] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const parseNumbers = (raw) => {
    // 改行・カンマ・スペース・タブで分割し、数字以外を除去して13桁のものだけ抽出
    return raw
      .split(/[\n,\s\t]+/)
      .map((s) => s.replace(/[^0-9]/g, ''))
      .filter((s) => s.length === 13)
  }

  const validCount = parseNumbers(text).length

  const handleSearch = async () => {
    const numbers = [...new Set(parseNumbers(text))]
    if (numbers.length === 0) {
      setError('13桁の法人番号を1つ以上入力してください')
      return
    }

    setError('')
    setLoading(true)
    setResults(null)

    try {
      const res = await fetch(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ numbers }),
      })

      if (!res.ok) {
        const data = await res.json().catch(() => null)
        throw new Error(data?.detail || `エラーが発生しました (${res.status})`)
      }

      const data = await res.json()
      setResults(data.results)
    } catch (err) {
      setError(err.message || '通信エラーが発生しました')
    } finally {
      setLoading(false)
    }
  }

  const HEADERS = ['法人番号', '事業所名称', '所在地', '状態', '年金事務所', '適用年月日', '被保険者数']

  const toRow = (r) => [
    r.corporate_number,
    r.name,
    r.address,
    r.status,
    r.pension_office,
    r.applied_date,
    r.insured_count,
  ]

  const downloadCSV = () => {
    if (!results || results.length === 0) return

    const BOM = '\uFEFF'
    const rows = results.map((r) =>
      toRow(r).map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')
    )

    const csv = BOM + [HEADERS.join(','), ...rows].join('\r\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `nenkin_search_${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const [copied, setCopied] = useState(false)

  const copyTable = () => {
    if (!results || results.length === 0) return
    const tsv = [HEADERS.join('\t'), ...results.map((r) => toRow(r).join('\t'))].join('\n')
    navigator.clipboard.writeText(tsv).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    })
  }

  return (
    <>
      <div className="header">
        <h1>社会保険加入者数 検索</h1>
        <p>法人番号を入力して、年金機構の被保険者数を検索します</p>
      </div>

      {error && <div className="error-message">{error}</div>}

      <div className="input-section">
        <textarea
          className="input-textarea"
          placeholder={"法人番号を入力（1行に1つ、またはカンマ区切り）\n例:\n1234567890123\n9876543210987"}
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={6}
        />
        <div className="input-footer">
          <span className="input-count">
            {text.trim() ? `${validCount}件の法人番号を検出` : ''}
          </span>
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleSearch}
            disabled={loading}
          >
            {loading ? '検索中...' : '検索'}
          </button>
        </div>
      </div>

      {loading && (
        <div className="loading">
          <div className="spinner" />
          <p>年金機構のデータを取得しています...</p>
          <p style={{ fontSize: '0.8rem', color: '#999' }}>
            1件あたり数秒かかります
          </p>
        </div>
      )}

      {results && results.length > 0 && (
        <div className="results-section">
          <div className="results-header">
            <div>
              <h2>検索結果</h2>
              <span className="results-count">{results.length}件</span>
            </div>
            <div className="results-actions">
              <button type="button" className="btn btn-copy" onClick={copyTable}>
                {copied ? 'コピーしました!' : 'コピー'}
              </button>
              <button type="button" className="btn btn-csv" onClick={downloadCSV}>
                CSV ダウンロード
              </button>
            </div>
          </div>
          <div className="results-table-wrapper">
            <table className="results-table">
              <thead>
                <tr>
                  <th>法人番号</th>
                  <th>事業所名称</th>
                  <th>所在地</th>
                  <th>状態</th>
                  <th>被保険者数</th>
                  <th>適用年月日</th>
                  <th>年金事務所</th>
                </tr>
              </thead>
              <tbody>
                {results.map((r, i) => (
                  <tr key={i}>
                    <td className="col-number">{r.corporate_number}</td>
                    <td className={r.name === '該当なし' ? 'col-na' : 'col-name'}>
                      {r.name}
                    </td>
                    <td>{r.address}</td>
                    <td
                      className={
                        r.status === '現存'
                          ? 'col-status-active'
                          : r.status
                          ? 'col-status-closed'
                          : ''
                      }
                    >
                      {r.status || '-'}
                    </td>
                    <td className="col-count">
                      {r.name === '該当なし' ? '-' : r.insured_count.toLocaleString() + '人'}
                    </td>
                    <td>{r.applied_date || '-'}</td>
                    <td>{r.pension_office || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {results && results.length === 0 && (
        <div className="loading">
          <p>該当する事業所が見つかりませんでした</p>
        </div>
      )}
    </>
  )
}

export default App
