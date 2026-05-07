import { useState } from "react"
import { Database, Zap } from "lucide-react"
import QueryInput from "./components/QueryInput"
import AgentPipeline from "./components/AgentPipeline"
import ResultsTable from "./components/ResultsTable"

export default function App() {
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState(null)
  const [pipelineStatus, setPipelineStatus] = useState(null)
  const [history, setHistory] = useState([])
  const [currentQuery, setCurrentQuery] = useState("")
  const [page, setPage] = useState(1)
  const [copied, setCopied] = useState(false)

  const fetchPage = async (query, pageNum) => {
    setLoading(true)
    try {
      const response = await fetch("http://localhost:8000/query", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query, page: pageNum, page_size: 10 }),
      })
      const data = await response.json()
      setResult(data)
      setPipelineStatus(data.success ? "done" : "error")
      return data
    } catch (err) {
      setResult({ error: "Could not connect to API", success: false })
      setPipelineStatus("error")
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
      setHistory((prev) => [
        { query, domain: data.domain, success: data.success },
        ...prev.slice(0, 9),
      ])
    }
  }

  const handlePageChange = async (newPage) => {
    setPage(newPage)
    await fetchPage(currentQuery, newPage)
  }

  const handleCopySQL = () => {
    if (result?.sql_query) {
      navigator.clipboard.writeText(result.sql_query)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    }
  }

  return (
    <div className="min-h-screen bg-gray-950 text-white flex">

      {/* Sidebar */}
      <div className="w-64 bg-gray-900 border-r border-gray-800 p-4 flex flex-col gap-4 shrink-0 h-screen sticky top-0 overflow-y-auto">
        {/* Logo */}
        <div className="flex items-center gap-2 px-1 py-2">
          <div className="bg-blue-600 p-1.5 rounded-lg">
            <Database className="w-4 h-4 text-white" />
          </div>
          <div>
            <p className="text-sm font-semibold">NL2SQL</p>
            <p className="text-xs text-gray-500">Multi-Agent System</p>
          </div>
        </div>

        <div className="border-t border-gray-800" />

        {/* Query History */}
        <div>
          <p className="text-gray-500 text-xs uppercase tracking-wider mb-2">
            Query History
          </p>
          {history.length === 0 ? (
            <p className="text-gray-600 text-xs px-1">No queries yet</p>
          ) : (
            <div className="space-y-1">
              {history.map((h, i) => (
                <div
                  key={i}
                  onClick={() => handleQuery(h.query)}
                  className="px-2 py-2 rounded-lg bg-gray-800/50 hover:bg-gray-800 cursor-pointer transition-all"
                >
                  <p className="text-xs text-gray-300 truncate">{h.query}</p>
                  <div className="flex items-center gap-1 mt-0.5">
                    <span className="text-xs text-gray-500">{h.domain}</span>
                    <span className={`text-xs ${h.success ? "text-green-500" : "text-red-500"}`}>
                      • {h.success ? "success" : "failed"}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Main content */}
      <div className="flex-1 flex flex-col min-h-screen">

        {/* Header */}
        <div className="border-b border-gray-800 px-8 py-4 flex items-center justify-between sticky top-0 bg-gray-950 z-10">
          <div>
            <h1 className="text-lg font-semibold">Query Interface</h1>
            <p className="text-gray-500 text-xs">
              Ask questions in plain English — AI converts to SQL
            </p>
          </div>
          <div className="flex items-center gap-1.5 text-xs text-green-400 bg-green-900/20 px-3 py-1.5 rounded-full border border-green-900">
            <Zap className="w-3 h-3" />
            API Connected
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 p-8 space-y-6 overflow-y-auto">

          {/* Query input */}
          <QueryInput onSubmit={handleQuery} loading={loading} />

          {/* Agent pipeline */}
          {pipelineStatus && (
  <AgentPipeline
    status={pipelineStatus}
    completedAgents={result?.completed_agents || []}
    failedAgent={result?.failed_agent || null}
  />
)}

          {/* Result */}
          {result && (
            <div className="space-y-4">

              {/* Domain + Status */}
              <div className="grid grid-cols-2 gap-4">
                <div className="bg-gray-900 border border-gray-800 rounded-xl p-4">
                  <p className="text-gray-500 text-xs uppercase tracking-wider mb-1">
                    Domain
                  </p>
                  <p className="text-blue-400 font-semibold text-lg uppercase">
                    {result.domain}
                  </p>
                </div>
                <div className="bg-gray-900 border border-gray-800 rounded-xl p-4">
                  <p className="text-gray-500 text-xs uppercase tracking-wider mb-1">
                    Status
                  </p>
                  <p className={`font-semibold text-lg ${result.success ? "text-green-400" : "text-red-400"}`}>
                    {result.success ? "✅ Success" : "❌ Failed"}
                  </p>
                </div>
              </div>

              {/* SQL + Copy button */}
              <div className="bg-gray-900 border border-gray-800 rounded-xl p-4">
                <div className="flex items-center justify-between mb-3">
                  <p className="text-gray-500 text-xs uppercase tracking-wider">
                    Generated SQL
                  </p>
                  <button
                    onClick={handleCopySQL}
                    className="text-xs px-3 py-1 rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-400 hover:text-white border border-gray-700 transition-all"
                  >
                    {copied ? "✅ Copied!" : "Copy SQL"}
                  </button>
                </div>
                <pre className="text-green-400 text-sm font-mono overflow-x-auto whitespace-pre-wrap">
                  {result.sql_query}
                </pre>
              </div>

              {/* Error */}
              {result.error && (
                <div className="bg-red-900/20 border border-red-800 rounded-xl p-4">
                  <p className="text-red-400 text-sm">{result.error}</p>
                </div>
              )}

              {/* Table with pagination */}
              {result.success && (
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
            </div>
          )}
        </div>
      </div>
    </div>
  )
}