import { useState, useEffect } from "react"
import { Database, Upload, Zap, History, ChevronRight } from "lucide-react"
import QueryInput from "./components/QueryInput"
import AgentPipeline from "./components/AgentPipeline"
import ResultsTable from "./components/ResultsTable"
import FileUpload from "./components/FileUpload"
import SchemaExplorer from "./components/SchemaExplorer"

const API = import.meta.env.VITE_API_URL || "http://localhost:8000"

const parseApiError = (data) => {
  if (!data) return "Unknown API error"
  if (typeof data === "string") return data
  if (data.error) return data.error
  if (typeof data.detail === "string") return data.detail
  if (Array.isArray(data.detail)) {
    return data.detail
      .map((item) => {
        if (typeof item === "string") return item
        if (item?.msg) return item.msg
        return JSON.stringify(item)
      })
      .join("; ")
  }
  return JSON.stringify(data)
}

const ConfidenceBadge = ({ confidence }) => {
  if (!confidence) return null
  const map = {
    high:   "bg-green-900/40 text-green-400 border-green-800",
    medium: "bg-yellow-900/40 text-yellow-400 border-yellow-800",
    low:    "bg-red-900/40 text-red-400 border-red-800",
  }
  return (
    <span className={`text-xs px-2 py-0.5 rounded-full border font-medium ${map[confidence] ?? map.medium}`}>
      {confidence.toUpperCase()} confidence
    </span>
  )
}

export default function App() {
  const [activeTab, setActiveTab]         = useState("main")
  const [loading, setLoading]             = useState(false)
  const [result, setResult]               = useState(null)
  const [pipelineStatus, setPipelineStatus] = useState(null)
  const [history, setHistory]             = useState([])
  const [currentQuery, setCurrentQuery]   = useState("")
  const [page, setPage]                   = useState(1)
  const [copied, setCopied]               = useState(false)

  // Upload / session state
  const [sessionId, setSessionId]               = useState(null)
  const [uploadedFile, setUploadedFile]         = useState(null)
  const [tableName, setTableName]               = useState(null)
  const [schema, setSchema]                     = useState(null)
  const [suggestedQueries, setSuggestedQueries] = useState([])
  const [uploadLoading, setUploadLoading]       = useState(false)
  const [uploadHistory, setUploadHistory]       = useState([])
  const [currentUploadQuery, setCurrentUploadQuery] = useState("")
  const [uploadPage, setUploadPage]             = useState(1)
  const [uploadResult, setUploadResult]         = useState(null)

  // Create session on mount
  useEffect(() => {
    fetch(`${API}/create-session`, { method: "POST" })
      .then(r => r.json())
      .then(d => setSessionId(d.session_id))
      .catch(console.error)
  }, [])

  // ── Main DB query ──────────────────────────────────────────────────────
  const fetchPage = async (query, pageNum) => {
    setLoading(true)
    try {
      const res = await fetch(`${API}/query`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ user_query: query, page: pageNum, page_size: 10 }),
      })
      const data = await res.json()
      const errorMessage = !res.ok || !data.success ? parseApiError(data) : data.error
      const payload = {
        ...data,
        success: Boolean(data.success),
        error: errorMessage,
      }
      setResult(payload)
      setPipelineStatus(payload.success ? "done" : "error")
      return payload
    } catch {
      const payload = { error: "Could not connect to API", success: false }
      setResult(payload)
      setPipelineStatus("error")
      return payload
    } finally {
      setLoading(false)
    }
  }

  const handleQuery = async (query) => {
    setCurrentQuery(query)
    setPage(1)
    setPipelineStatus("running")
    setResult(null)
    setCopied(false)
    const data = await fetchPage(query, 1)
    if (data) {
      setHistory(prev => [{ query, domain: data.domain, success: data.success }, ...prev.slice(0, 9)])
    }
  }

  const handlePageChange = (newPage) => {
    setPage(newPage)
    fetchPage(currentQuery, newPage)
  }

  const handleCopySQL = () => {
    const sql = result?.sql_query
    if (sql) {
      navigator.clipboard.writeText(sql)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    }
  }

  // ── Upload flow ────────────────────────────────────────────────────────
  const handleFileUpload = async (file) => {
    let sid = sessionId
    if (!sid) {
      try {
        const res = await fetch(`${API}/create-session`, { method: "POST" })
        const d = await res.json()
        sid = d.session_id
        setSessionId(sid)
      } catch {
        alert("Unable to create session. Is the backend running?")
        return
      }
    }

    setUploadLoading(true)
    const formData = new FormData()
    formData.append("file", file)

    try {
      const res = await fetch(`${API}/upload-file?session_id=${sid}`, {
        method: "POST",
        body: formData,
      })
      const data = await res.json()
      const errorMessage = !res.ok || !data.success ? parseApiError(data) : null

      if (res.ok && data.success) {
        setUploadedFile({ name: file.name, rowCount: data.row_count ?? "?" })
        setTableName(data.table_name)
        setSchema(data.schema)
        setSuggestedQueries(data.suggested_queries ?? [])
        setUploadHistory([])
        setUploadResult(null)
      } else {
        setUploadResult({ success: false, error: errorMessage, ...data })
        alert("Upload failed: " + errorMessage)
      }
    } catch (err) {
      alert("Upload error: " + err.message)
    } finally {
      setUploadLoading(false)
    }
  }

  const fetchUploadPage = async (query, pageNum) => {
    if (!sessionId) return
    setUploadLoading(true)
    try {
      const res = await fetch(`${API}/query-session`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ session_id: sessionId, user_query: query, page: pageNum, page_size: 10 }),
      })
      const data = await res.json()
      const errorMessage = !res.ok || !data.success ? parseApiError(data) : data.error
      const payload = {
        ...data,
        success: Boolean(data.success),
        error: errorMessage,
      }
      setUploadResult(payload)
      return payload
    } catch (err) {
      setUploadResult({ error: err.message, success: false })
    } finally {
      setUploadLoading(false)
    }
  }

  const handleUploadQuery = async (query) => {
    if (!sessionId || !uploadedFile) { alert("Please upload a file first"); return }
    setCurrentUploadQuery(query)
    setUploadPage(1)
    const data = await fetchUploadPage(query, 1)
    if (data?.success) {
      setUploadHistory(prev => [{ query, success: true }, ...prev.slice(0, 9)])
    }
  }

  const handleUploadPageChange = (newPage) => {
    setUploadPage(newPage)
    fetchUploadPage(currentUploadQuery, newPage)
  }

  // ── Helpers ────────────────────────────────────────────────────────────
  const activeHistory = activeTab === "main" ? history : uploadHistory

  const SQLBlock = ({ sql, onCopy, copied }) => (
    <div className="bg-gray-900 rounded-xl p-4 border border-gray-800">
      <div className="flex items-center justify-between mb-2">
        <p className="text-gray-400 text-xs uppercase tracking-wider">Generated SQL</p>
        <button
          onClick={onCopy}
          className="text-xs px-3 py-1 bg-gray-800 hover:bg-gray-700 rounded-lg transition-all border border-gray-700"
        >
          {copied ? "✓ Copied" : "Copy"}
        </button>
      </div>
      <pre className="text-sm text-green-400 overflow-x-auto bg-black/50 rounded-lg p-3 whitespace-pre-wrap break-all">
        {sql}
      </pre>
    </div>
  )

  const ExplanationBlock = ({ explanation, confidence }) => (
    explanation ? (
      <div className="bg-blue-950/30 border border-blue-900/40 rounded-xl p-4 flex items-start gap-3">
        <span className="text-blue-400 text-lg">💡</span>
        <div className="flex-1">
          <div className="flex items-center gap-2 mb-1">
            <p className="text-blue-300 text-sm font-medium">Plain English</p>
            <ConfidenceBadge confidence={confidence} />
          </div>
          <p className="text-gray-300 text-sm">{explanation}</p>
        </div>
      </div>
    ) : null
  )

  const ErrorBlock = ({ error }) => (
    error ? (
      <div className="bg-red-900/20 border border-red-900/50 rounded-xl p-4">
        <p className="text-red-400 text-sm">⚠️ {error}</p>
      </div>
    ) : null
  )

  return (
    <div className="min-h-screen bg-gray-950 text-white flex">
      {/* ── Sidebar ── */}
      <div className="w-60 bg-gray-900 border-r border-gray-800 p-4 flex flex-col gap-4 shrink-0 h-screen sticky top-0 overflow-y-auto">
        <div className="flex items-center gap-2 px-1 py-2">
          <div className="bg-gradient-to-br from-blue-500 to-indigo-600 p-1.5 rounded-lg shadow-lg shadow-blue-900/30">
            <Database className="w-4 h-4 text-white" />
          </div>
          <div>
            <p className="text-sm font-semibold tracking-tight">NL2SQL</p>
            <p className="text-xs text-gray-500">Multi-Agent System</p>
          </div>
        </div>

        <div className="border-t border-gray-800" />

        <div className="flex-1">
          <div className="flex items-center gap-1.5 text-gray-500 text-xs uppercase tracking-wider mb-2">
            <History className="w-3 h-3" />
            {activeTab === "main" ? "DB" : "Upload"} History
          </div>
          {activeHistory.length === 0 ? (
            <p className="text-gray-600 text-xs px-1">No queries yet</p>
          ) : (
            <div className="space-y-1">
              {activeHistory.map((h, i) => (
                <div
                  key={i}
                  onClick={() => activeTab === "main" ? handleQuery(h.query) : handleUploadQuery(h.query)}
                  className="px-2 py-2 rounded-lg bg-gray-800/50 hover:bg-gray-800 cursor-pointer transition-all group"
                >
                  <p className="text-xs text-gray-300 truncate">{h.query}</p>
                  <div className="flex items-center gap-1 mt-0.5">
                    <span className={`text-xs ${h.success ? "text-green-500" : "text-red-500"}`}>
                      {h.success ? "✓" : "✗"}
                    </span>
                    {h.domain && <span className="text-xs text-gray-600">{h.domain}</span>}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* ── Main content ── */}
      <div className="flex-1 flex flex-col min-h-screen">
        {/* Header */}
        <div className="border-b border-gray-800 px-8 py-4 flex items-center justify-between sticky top-0 bg-gray-950/95 backdrop-blur z-10">
          <div className="flex items-center gap-6">
            <div>
              <h1 className="text-lg font-semibold">Query Interface</h1>
              <p className="text-gray-500 text-xs">Ask questions in plain English — AI converts to SQL</p>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => { setActiveTab("main"); setResult(null) }}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition-all flex items-center gap-1.5 ${
                  activeTab === "main" ? "bg-blue-600 text-white shadow-lg shadow-blue-900/30" : "bg-gray-800 text-gray-400 hover:text-white"
                }`}
              >
                <Database className="w-3.5 h-3.5" /> Main DB
              </button>
              <button
                onClick={() => { setActiveTab("upload"); setResult(null) }}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition-all flex items-center gap-1.5 ${
                  activeTab === "upload" ? "bg-blue-600 text-white shadow-lg shadow-blue-900/30" : "bg-gray-800 text-gray-400 hover:text-white"
                }`}
              >
                <Upload className="w-3.5 h-3.5" /> Upload DB
              </button>
            </div>
          </div>
          <div className="flex items-center gap-1.5 text-xs text-green-400 bg-green-900/20 px-3 py-1.5 rounded-full border border-green-900/50">
            <Zap className="w-3 h-3" /> API Connected
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 p-8 space-y-5 overflow-y-auto">
          {/* ── Main DB Tab ── */}
          {activeTab === "main" && (
            <>
              <QueryInput onSubmit={handleQuery} loading={loading} />

              {pipelineStatus && (
                <AgentPipeline
                  status={pipelineStatus}
                  retryCount={result?.retry_count ?? 0}
                  completedAgents={result?.completed_agents ?? []}
                  failedAgent={result?.failed_agent}
                  error={result?.error}
                />
              )}

              {result && (
                <div className="space-y-4">
                  {/* Stats row */}
                  <div className="grid grid-cols-3 gap-3">
                    <div className="bg-gray-900 rounded-xl p-3 border border-gray-800">
                      <p className="text-gray-500 text-xs uppercase tracking-wider mb-1">Domain</p>
                      <p className="font-semibold text-sm">{result.domain?.toUpperCase() ?? "—"}</p>
                    </div>
                    <div className="bg-gray-900 rounded-xl p-3 border border-gray-800">
                      <p className="text-gray-500 text-xs uppercase tracking-wider mb-1">Status</p>
                      <p className="font-semibold text-sm">{result.success ? "✅ Success" : "❌ Failed"}</p>
                    </div>
                    <div className="bg-gray-900 rounded-xl p-3 border border-gray-800">
                      <p className="text-gray-500 text-xs uppercase tracking-wider mb-1">Rows</p>
                      <p className="font-semibold text-sm">{result.total_rows ?? 0}</p>
                    </div>
                  </div>

                  <ExplanationBlock explanation={result.explanation} confidence={result.confidence} />
                  {result.sql_query && <SQLBlock sql={result.sql_query} onCopy={handleCopySQL} copied={copied} />}
                  {result.success && result.rows?.length > 0 && (
                    <ResultsTable
                      columns={result.columns}
                      rows={result.rows}
                      totalRows={result.total_rows}
                      page={page}
                      pageSize={result.page_size}
                      totalPages={result.total_pages}
                      onPageChange={handlePageChange}
                    />
                  )}
                  <ErrorBlock error={result.error} />
                </div>
              )}
            </>
          )}

          {/* ── Upload Tab ── */}
          {activeTab === "upload" && (
            <>
              {!uploadedFile ? (
                <FileUpload onFileSelect={handleFileUpload} loading={uploadLoading} />
              ) : (
                <>
                  {/* File info banner */}
                  <div className="bg-blue-950/30 border border-blue-900/40 rounded-xl p-4 flex items-center justify-between">
                    <p className="text-blue-300 text-sm">
                      📂 Loaded: <strong>{uploadedFile.name}</strong>
                      {uploadedFile.rowCount !== "?" && ` (${uploadedFile.rowCount} rows)`}
                    </p>
                    <button
                      onClick={() => { setUploadedFile(null); setTableName(null); setSchema(null); setSuggestedQueries([]); setUploadResult(null) }}
                      className="text-xs px-3 py-1 bg-blue-900/40 hover:bg-blue-900/70 rounded-lg border border-blue-800 transition-all"
                    >
                      Change File
                    </button>
                  </div>

                  <SchemaExplorer schema={schema} />

                  {suggestedQueries.length > 0 && (
                    <div className="bg-gray-900 rounded-xl p-4 border border-gray-800">
                      <p className="text-gray-400 text-xs uppercase tracking-wider mb-3">Suggested Queries</p>
                      <div className="space-y-2">
                        {suggestedQueries.map((q, i) => (
                          <button
                            key={i}
                            onClick={() => handleUploadQuery(q)}
                            className="w-full text-left px-3 py-2 bg-gray-800 hover:bg-gray-700 rounded-lg text-sm text-gray-300 transition-all flex items-center gap-2 group"
                          >
                            <ChevronRight className="w-3.5 h-3.5 text-gray-600 group-hover:text-blue-400 transition-colors shrink-0" />
                            {q}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <QueryInput
                    onSubmit={handleUploadQuery}
                    loading={uploadLoading}
                    placeholder="Ask questions about your uploaded data..."
                    showExamples={false}
                  />

                  {uploadResult && (
                    <div className="space-y-4">
                      <div className="grid grid-cols-3 gap-3">
                        <div className="bg-gray-900 rounded-xl p-3 border border-gray-800">
                          <p className="text-gray-500 text-xs uppercase tracking-wider mb-1">Status</p>
                          <p className="font-semibold text-sm">{uploadResult.success ? "✅ Success" : "❌ Failed"}</p>
                        </div>
                        <div className="bg-gray-900 rounded-xl p-3 border border-gray-800">
                          <p className="text-gray-500 text-xs uppercase tracking-wider mb-1">Rows</p>
                          <p className="font-semibold text-sm">{uploadResult.total_rows ?? 0}</p>
                        </div>
                        <div className="bg-gray-900 rounded-xl p-3 border border-gray-800">
                          <p className="text-gray-500 text-xs uppercase tracking-wider mb-1">Retries</p>
                          <p className="font-semibold text-sm">{uploadResult.retry_count ?? 0}</p>
                        </div>
                      </div>
                      <ExplanationBlock explanation={uploadResult.explanation} confidence={uploadResult.confidence} />
                      {uploadResult.sql_query && <SQLBlock sql={uploadResult.sql_query} onCopy={() => { navigator.clipboard.writeText(uploadResult.sql_query) }} copied={false} />}
                      {uploadResult.success && uploadResult.rows?.length > 0 && (
                        <ResultsTable
                          columns={uploadResult.columns}
                          rows={uploadResult.rows}
                          totalRows={uploadResult.total_rows}
                          page={uploadPage}
                          pageSize={uploadResult.page_size}
                          totalPages={uploadResult.total_pages}
                          onPageChange={handleUploadPageChange}
                        />
                      )}
                      <ErrorBlock error={uploadResult.error} />
                    </div>
                  )}
                </>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
