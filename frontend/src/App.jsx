import { useState, useEffect } from "react"
import { Database, Upload, Zap } from "lucide-react"
import QueryInput from "./components/QueryInput"
import AgentPipeline from "./components/AgentPipeline"
import ResultsTable from "./components/ResultsTable"
import FileUpload from "./components/FileUpload"
import SchemaExplorer from "./components/SchemaExplorer"

export default function App() {
  const [activeTab, setActiveTab] = useState("main")
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState(null)
  const [pipelineStatus, setPipelineStatus] = useState(null)
  const [history, setHistory] = useState([])
  const [currentQuery, setCurrentQuery] = useState("")
  const [page, setPage] = useState(1)
  const [copied, setCopied] = useState(false)

  const [sessionId, setSessionId] = useState(null)
  const [uploadedFile, setUploadedFile] = useState(null)
  const [schema, setSchema] = useState(null)
  const [suggestedQueries, setSuggestedQueries] = useState([])
  const [uploadLoading, setUploadLoading] = useState(false)
  const [uploadHistory, setUploadHistory] = useState([])
  const [currentUploadQuery, setCurrentUploadQuery] = useState("")
  const [uploadPage, setUploadPage] = useState(1)

  const createSession = async () => {
    try {
      const response = await fetch("http://localhost:8000/create-session", {
        method: "POST",
      })
      const data = await response.json()
      setSessionId(data.session_id)
      return data.session_id
    } catch (err) {
      console.error("Error creating session:", err)
      return null
    }
  }

  useEffect(() => {
    createSession()
  }, [])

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

  const handleFileUpload = async (file) => {
    let sid = sessionId
    if (!sid) {
      alert("Creating session... please try again after a moment")
      sid = await createSession()
      if (!sid) {
        alert("Unable to create upload session")
        return
      }
    }

    setUploadLoading(true)
    const formData = new FormData()
    formData.append("file", file)

    try {
      const response = await fetch(
        `http://localhost:8000/upload-file?session_id=${sid}`,
        {
          method: "POST",
          body: formData,
        }
      )
      const data = await response.json()

      if (data.success) {
        setUploadedFile({
          name: data.table_name,
          rowCount: data.row_count,
          columns: data.columns,
        })
        setSchema({
          columns: data.columns,
          columnTypes: data.column_types,
          rowCount: data.row_count,
        })
        setSuggestedQueries(data.suggested_queries || [])
        setUploadHistory([])
      } else {
        alert("Error uploading file: " + data.error)
      }
    } catch (err) {
      alert("Error uploading file: " + err.message)
    } finally {
      setUploadLoading(false)
    }
  }

  const handleUploadQuery = async (query) => {
    if (!sessionId || !uploadedFile) {
      alert("Please upload a file first")
      return
    }

    setCurrentUploadQuery(query)
    setUploadPage(1)
    setUploadLoading(true)

    try {
      const response = await fetch("http://localhost:8000/query-upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          session_id: sessionId,
          query,
          table_name: uploadedFile.name,
          page: 1,
          page_size: 10,
        }),
      })
      const data = await response.json()
      setResult(data)

      if (data.success) {
        setUploadHistory((prev) => [
          { query, success: true },
          ...prev.slice(0, 9),
        ])
      }
    } catch (err) {
      setResult({ error: err.message, success: false })
    } finally {
      setUploadLoading(false)
    }
  }

  const handleUploadPageChange = async (newPage) => {
    setUploadPage(newPage)
    try {
      const response = await fetch("http://localhost:8000/query-upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          session_id: sessionId,
          query: currentUploadQuery,
          table_name: uploadedFile.name,
          page: newPage,
          page_size: 10,
        }),
      })
      const data = await response.json()
      setResult(data)
    } catch (err) {
      console.error("Error:", err)
    }
  }

  return (
    <div className="min-h-screen bg-gray-950 text-white flex">
      <div className="w-64 bg-gray-900 border-r border-gray-800 p-4 flex flex-col gap-4 shrink-0 h-screen sticky top-0 overflow-y-auto">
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

        <div>
          <p className="text-gray-500 text-xs uppercase tracking-wider mb-2">
            {activeTab === "main" ? "Main Database" : "Upload"} History
          </p>
          {(activeTab === "main" ? history : uploadHistory).length === 0 ? (
            <p className="text-gray-600 text-xs px-1">No queries yet</p>
          ) : (
            <div className="space-y-1">
              {(activeTab === "main" ? history : uploadHistory).map((h, i) => (
                <div
                  key={i}
                  onClick={() =>
                    activeTab === "main"
                      ? handleQuery(h.query)
                      : handleUploadQuery(h.query)
                  }
                  className="px-2 py-2 rounded-lg bg-gray-800/50 hover:bg-gray-800 cursor-pointer transition-all"
                >
                  <p className="text-xs text-gray-300 truncate">{h.query}</p>
                  <div className="flex items-center gap-1 mt-0.5">
                    <span className={`text-xs ${h.success ? "text-green-500" : "text-red-500"}`}>
                      {h.success ? "✓" : "✗"}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="flex-1 flex flex-col min-h-screen">
        <div className="border-b border-gray-800 px-8 py-4 flex items-center justify-between sticky top-0 bg-gray-950 z-10">
          <div className="flex items-center gap-8">
            <div>
              <h1 className="text-lg font-semibold">Query Interface</h1>
              <p className="text-gray-500 text-xs">Ask questions in plain English — AI converts to SQL</p>
            </div>

            <div className="flex gap-2 ml-4">
              <button
                onClick={() => setActiveTab("main")}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                  activeTab === "main"
                    ? "bg-blue-600 text-white"
                    : "bg-gray-800 text-gray-400 hover:text-white"
                }`}
              >
                <Database className="w-4 h-4 inline mr-2" />
                Main Database
              </button>
              <button
                onClick={() => setActiveTab("upload")}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                  activeTab === "upload"
                    ? "bg-blue-600 text-white"
                    : "bg-gray-800 text-gray-400 hover:text-white"
                }`}
              >
                <Upload className="w-4 h-4 inline mr-2" />
                Upload Excel
              </button>
            </div>
          </div>
          <div className="flex items-center gap-1.5 text-xs text-green-400 bg-green-900/20 px-3 py-1.5 rounded-full border border-green-900">
            <Zap className="w-3 h-3" />
            API Connected
          </div>
        </div>

        <div className="flex-1 p-8 space-y-6 overflow-y-auto">
          {activeTab === "main" ? (
            <>
              <QueryInput onSubmit={handleQuery} loading={loading} />
              {pipelineStatus && (
                <AgentPipeline
                  status={pipelineStatus}
                  completedAgents={result?.completed_agents || []}
                  failedAgent={result?.failed_agent || null}
                />
              )}
              {result && (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="bg-gray-900 rounded-lg p-4 border border-gray-800">
                      <p className="text-gray-500 text-xs uppercase tracking-wider mb-1">Domain</p>
                      <p className="text-lg font-semibold">{result.domain?.toUpperCase()}</p>
                    </div>
                    <div className="bg-gray-900 rounded-lg p-4 border border-gray-800">
                      <p className="text-gray-500 text-xs uppercase tracking-wider mb-1">Status</p>
                      <p className="text-lg font-semibold">{result.success ? "✅ Success" : "❌ Failed"}</p>
                    </div>
                  </div>
                  {result.sql_query && (
                    <div className="bg-gray-900 rounded-lg p-4 border border-gray-800">
                      <div className="flex items-center justify-between mb-2">
                        <p className="text-gray-500 text-xs uppercase tracking-wider">Generated SQL</p>
                        <button
                          onClick={handleCopySQL}
                          className="text-xs px-2 py-1 bg-gray-800 hover:bg-gray-700 rounded"
                        >
                          {copied ? "Copied!" : "Copy"}
                        </button>
                      </div>
                      <code className="text-sm text-green-400 block overflow-x-auto p-2 bg-black rounded">
                        {result.sql_query}
                      </code>
                    </div>
                  )}
                  {result.success && result.rows && result.rows.length > 0 && (
                    <ResultsTable
                      columns={result.columns}
                      rows={result.rows}
                      totalRows={result.total_rows}
                      currentPage={page}
                      pageSize={result.page_size}
                      totalPages={result.total_pages}
                      onPageChange={handlePageChange}
                    />
                  )}
                  {result.error && (
                    <div className="bg-red-900/20 border border-red-900 rounded-lg p-4">
                      <p className="text-red-400 text-sm">{result.error}</p>
                    </div>
                  )}
                </div>
              )}
            </>
          ) : (
            <>
              {!uploadedFile ? (
                <FileUpload onFileSelect={handleFileUpload} loading={uploadLoading} />
              ) : (
                <>
                  <div className="bg-blue-900/20 border border-blue-900 rounded-lg p-4">
                    <p className="text-blue-300 text-sm">
                      📄 Loaded: <strong>{uploadedFile.name}</strong> ({uploadedFile.rowCount} rows)
                    </p>
                    <button
                      onClick={() => {
                        setUploadedFile(null)
                        setSchema(null)
                        setSuggestedQueries([])
                        setResult(null)
                      }}
                      className="text-xs mt-2 px-2 py-1 bg-blue-800 hover:bg-blue-700 rounded"
                    >
                      Upload Different File
                    </button>
                  </div>

                  <SchemaExplorer schema={schema} />

                  {suggestedQueries.length > 0 && (
                    <div className="bg-gray-900 rounded-lg p-4 border border-gray-800">
                      <p className="text-gray-500 text-xs uppercase tracking-wider mb-3">Suggested Queries</p>
                      <div className="space-y-2">
                        {suggestedQueries.map((query, i) => (
                          <button
                            key={i}
                            onClick={() => handleUploadQuery(query)}
                            className="w-full text-left px-3 py-2 bg-gray-800 hover:bg-gray-700 rounded text-sm text-gray-300 transition-all"
                          >
                            {query}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <QueryInput
                    onSubmit={handleUploadQuery}
                    loading={uploadLoading}
                    placeholder="Ask questions about your uploaded data..."
                  />

                  {result && (
                    <div className="space-y-4">
                      {result.sql_query && (
                        <div className="bg-gray-900 rounded-lg p-4 border border-gray-800">
                          <p className="text-gray-500 text-xs uppercase tracking-wider mb-2">Generated SQL</p>
                          <code className="text-sm text-green-400 block overflow-x-auto p-2 bg-black rounded">
                            {result.sql_query}
                          </code>
                        </div>
                      )}

                      {result.success && result.rows && result.rows.length > 0 && (
                        <ResultsTable
                          columns={result.columns}
                          rows={result.rows}
                          totalRows={result.total_rows}
                          currentPage={uploadPage}
                          pageSize={result.page_size}
                          totalPages={result.total_pages}
                          onPageChange={handleUploadPageChange}
                        />
                      )}

                      {result.error && (
                        <div className="bg-red-900/20 border border-red-900 rounded-lg p-4">
                          <p className="text-red-400 text-sm">{result.error}</p>
                        </div>
                      )}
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
import { useState, useEffect } from "react"
import { Database, Upload, Zap } from "lucide-react"
import QueryInput from "./components/QueryInput"
import AgentPipeline from "./components/AgentPipeline"
import ResultsTable from "./components/ResultsTable"
import FileUpload from "./components/FileUpload"
import SchemaExplorer from "./components/SchemaExplorer"

export default function App() {
  const [activeTab, setActiveTab] = useState("main")
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState(null)
  const [pipelineStatus, setPipelineStatus] = useState(null)
  const [history, setHistory] = useState([])
  const [currentQuery, setCurrentQuery] = useState("")
  const [page, setPage] = useState(1)
  const [copied, setCopied] = useState(false)

  const [sessionId, setSessionId] = useState(null)
  const [uploadedFile, setUploadedFile] = useState(null)
  const [schema, setSchema] = useState(null)
  const [suggestedQueries, setSuggestedQueries] = useState([])
  const [uploadLoading, setUploadLoading] = useState(false)
  const [uploadHistory, setUploadHistory] = useState([])
  const [currentUploadQuery, setCurrentUploadQuery] = useState("")
  const [uploadPage, setUploadPage] = useState(1)

  const createSession = async () => {
    try {
      const response = await fetch("http://localhost:8000/create-session", {
        method: "POST",
      })
      const data = await response.json()
      setSessionId(data.session_id)
      return data.session_id
    } catch (err) {
      console.error("Error creating session:", err)
      return null
    }
  }

  useEffect(() => {
    createSession()
  }, [])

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

  const handleFileUpload = async (file) => {
    let sid = sessionId
    if (!sid) {
      alert("Creating session... please try again after a moment")
      sid = await createSession()
      if (!sid) {
        alert("Unable to create upload session")
        return
      }
    }

    setUploadLoading(true)
    const formData = new FormData()
    formData.append("file", file)

    try {
      const response = await fetch(
        `http://localhost:8000/upload-file?session_id=${sid}`,
        {
          method: "POST",
          body: formData,
        }
      )
      const data = await response.json()

      if (data.success) {
        setUploadedFile({
          name: data.table_name,
          rowCount: data.row_count,
          columns: data.columns,
        })
        setSchema({
          columns: data.columns,
          columnTypes: data.column_types,
          rowCount: data.row_count,
        })
        setSuggestedQueries(data.suggested_queries || [])
        setUploadHistory([])
      } else {
        alert("Error uploading file: " + data.error)
      }
    } catch (err) {
      alert("Error uploading file: " + err.message)
    } finally {
      setUploadLoading(false)
    }
  }

  const handleUploadQuery = async (query) => {
    if (!sessionId || !uploadedFile) {
      alert("Please upload a file first")
      return
    }

    setCurrentUploadQuery(query)
    setUploadPage(1)
    setUploadLoading(true)

    try {
      const response = await fetch("http://localhost:8000/query-upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          session_id: sessionId,
          query,
          table_name: uploadedFile.name,
          page: 1,
          page_size: 10,
        }),
      })
      const data = await response.json()
      setResult(data)

      if (data.success) {
        setUploadHistory((prev) => [
          { query, success: true },
          ...prev.slice(0, 9),
        ])
      }
    } catch (err) {
      setResult({ error: err.message, success: false })
    } finally {
      setUploadLoading(false)
    }
  }

  const handleUploadPageChange = async (newPage) => {
    setUploadPage(newPage)
    try {
      const response = await fetch("http://localhost:8000/query-upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          session_id: sessionId,
          query: currentUploadQuery,
          table_name: uploadedFile.name,
          page: newPage,
          page_size: 10,
        }),
      })
      const data = await response.json()
      setResult(data)
    } catch (err) {
      console.error("Error:", err)
    }
  }

  return (
    <div className="min-h-screen bg-gray-950 text-white flex">
      {/* Sidebar */}
      <div className="w-64 bg-gray-900 border-r border-gray-800 p-4 flex flex-col gap-4 shrink-0 h-screen sticky top-0 overflow-y-auto">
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

        <div>
          <p className="text-gray-500 text-xs uppercase tracking-wider mb-2">
            {activeTab === "main" ? "Main Database" : "Upload"} History
          </p>
          {(activeTab === "main" ? history : uploadHistory).length === 0 ? (
            <p className="text-gray-600 text-xs px-1">No queries yet</p>
          ) : (
            <div className="space-y-1">
              {(activeTab === "main" ? history : uploadHistory).map((h, i) => (
                <div
                  key={i}
                  onClick={() =>
                    activeTab === "main"
                      ? handleQuery(h.query)
                      : handleUploadQuery(h.query)
                  }
                  className="px-2 py-2 rounded-lg bg-gray-800/50 hover:bg-gray-800 cursor-pointer transition-all"
                >
                  <p className="text-xs text-gray-300 truncate">{h.query}</p>
                  <div className="flex items-center gap-1 mt-0.5">
                    <span className={`text-xs ${h.success ? "text-green-500" : "text-red-500"}`}>
                      {h.success ? "✓" : "✗"}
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
        <div className="border-b border-gray-800 px-8 py-4 flex items-center justify-between sticky top-0 bg-gray-950 z-10">
          <div className="flex items-center gap-8">
            <div>
              <h1 className="text-lg font-semibold">Query Interface</h1>
              <p className="text-gray-500 text-xs">
                Ask questions in plain English — AI converts to SQL
              </p>
            </div>

            <div className="flex gap-2 ml-4">
              <button
                onClick={() => setActiveTab("main")}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                  activeTab === "main"
                    ? "bg-blue-600 text-white"
                    : "bg-gray-800 text-gray-400 hover:text-white"
                }`}
              >
                <Database className="w-4 h-4 inline mr-2" />
                Main Database
              </button>
              <button
                onClick={() => setActiveTab("upload")}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                  activeTab === "upload"
                    ? "bg-blue-600 text-white"
                    : "bg-gray-800 text-gray-400 hover:text-white"
                }`}
              >
                <Upload className="w-4 h-4 inline mr-2" />
                Upload Excel
              </button>
            </div>
          </div>
          <div className="flex items-center gap-1.5 text-xs text-green-400 bg-green-900/20 px-3 py-1.5 rounded-full border border-green-900">
            <Zap className="w-3 h-3" />
            API Connected
          </div>
        </div>

        <div className="flex-1 p-8 space-y-6 overflow-y-auto">
          {activeTab === "main" ? (
            <>
              <QueryInput onSubmit={handleQuery} loading={loading} />

              {pipelineStatus && (
                <AgentPipeline
                  status={pipelineStatus}
                  completedAgents={result?.completed_agents || []}
                  failedAgent={result?.failed_agent || null}
                />
              )}

              {result && (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="bg-gray-900 rounded-lg p-4 border border-gray-800">
                      <p className="text-gray-500 text-xs uppercase tracking-wider mb-1">
                        Domain
                      </p>
                      <p className="text-lg font-semibold">{result.domain?.toUpperCase()}</p>
                    </div>
                    <div className="bg-gray-900 rounded-lg p-4 border border-gray-800">
                      <p className="text-gray-500 text-xs uppercase tracking-wider mb-1">
                        Status
                      </p>
                      <p className="text-lg font-semibold">
                        {result.success ? "✅ Success" : "❌ Failed"}
                      </p>
                    </div>
                  </div>

                  {result.sql_query && (
                    <div className="bg-gray-900 rounded-lg p-4 border border-gray-800">
                      <div className="flex items-center justify-between mb-2">
                        <p className="text-gray-500 text-xs uppercase tracking-wider">
                          Generated SQL
                        </p>
                        <button
                          onClick={handleCopySQL}
                          className="text-xs px-2 py-1 bg-gray-800 hover:bg-gray-700 rounded"
                        >
                          {copied ? "Copied!" : "Copy"}
                        </button>
                      </div>
                      <code className="text-sm text-green-400 block overflow-x-auto p-2 bg-black rounded">
                        {result.sql_query}
                      </code>
                    </div>
                  )}

                  {result.success && result.rows && result.rows.length > 0 && (
                    <ResultsTable
                      columns={result.columns}
                      rows={result.rows}
                      totalRows={result.total_rows}
                      currentPage={page}
                      pageSize={result.page_size}
                      totalPages={result.total_pages}
                      onPageChange={handlePageChange}
                    />
                  )}

                  {result.error && (
                    <div className="bg-red-900/20 border border-red-900 rounded-lg p-4">
                      <p className="text-red-400 text-sm">{result.error}</p>
                    </div>
                  )}
                </div>
              )}
            </>
          ) : (
            <>
              {!uploadedFile ? (
                <FileUpload onFileSelect={handleFileUpload} loading={uploadLoading} />
              ) : (
                <>
                  <div className="bg-blue-900/20 border border-blue-900 rounded-lg p-4">
                    <p className="text-blue-300 text-sm">
                      📄 Loaded: <strong>{uploadedFile.name}</strong> ({uploadedFile.rowCount} rows)
                    </p>
                    <button
                      onClick={() => {
                        setUploadedFile(null)
                        setSchema(null)
                        setSuggestedQueries([])
                        setResult(null)
                      }}
                      className="text-xs mt-2 px-2 py-1 bg-blue-800 hover:bg-blue-700 rounded"
                    >
                      Upload Different File
                    </button>
                  </div>

                  <SchemaExplorer schema={schema} />

                  {suggestedQueries.length > 0 && (
                    <div className="bg-gray-900 rounded-lg p-4 border border-gray-800">
                      <p className="text-gray-500 text-xs uppercase tracking-wider mb-3">
                        Suggested Queries
                      </p>
                      <div className="space-y-2">
                        {suggestedQueries.map((query, i) => (
                          <button
                            key={i}
                            onClick={() => handleUploadQuery(query)}
                            className="w-full text-left px-3 py-2 bg-gray-800 hover:bg-gray-700 rounded text-sm text-gray-300 transition-all"
                          >
                            {query}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <QueryInput
                    onSubmit={handleUploadQuery}
                    loading={uploadLoading}
                    placeholder="Ask questions about your uploaded data..."
                  />

                  {result && (
                    <div className="space-y-4">
                      {result.sql_query && (
                        <div className="bg-gray-900 rounded-lg p-4 border border-gray-800">
                          <p className="text-gray-500 text-xs uppercase tracking-wider mb-2">
                            Generated SQL
                          </p>
                          <code className="text-sm text-green-400 block overflow-x-auto p-2 bg-black rounded">
                            {result.sql_query}
                          </code>
                        </div>
                      )}

                      {result.success && result.rows && result.rows.length > 0 && (
                        <ResultsTable
                          columns={result.columns}
                          rows={result.rows}
                          totalRows={result.total_rows}
                          currentPage={uploadPage}
                          pageSize={result.page_size}
                          totalPages={result.total_pages}
                          onPageChange={handleUploadPageChange}
                        />
                      )}

                      {result.error && (
                        <div className="bg-red-900/20 border border-red-900 rounded-lg p-4">
                          <p className="text-red-400 text-sm">{result.error}</p>
                        </div>
                      )}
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
import { useState, useEffect } from "react"
import { Database, Upload, Zap } from "lucide-react"
import QueryInput from "./components/QueryInput"
import AgentPipeline from "./components/AgentPipeline"
import ResultsTable from "./components/ResultsTable"
import FileUpload from "./components/FileUpload"
import SchemaExplorer from "./components/SchemaExplorer"

export default function App() {
  const [activeTab, setActiveTab] = useState("main") // "main" or "upload"
  
  // Main database state
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState(null)
  const [pipelineStatus, setPipelineStatus] = useState(null)
  const [history, setHistory] = useState([])
  const [currentQuery, setCurrentQuery] = useState("")
  const [page, setPage] = useState(1)
  const [copied, setCopied] = useState(false)

  // Upload database state
  const [sessionId, setSessionId] = useState(null)
  const [uploadedFile, setUploadedFile] = useState(null)
  const [schema, setSchema] = useState(null)
  const [suggestedQueries, setSuggestedQueries] = useState([])
  const [uploadLoading, setUploadLoading] = useState(false)
  const [uploadHistory, setUploadHistory] = useState([])
  const [currentUploadQuery, setCurrentUploadQuery] = useState("")
  const [uploadPage, setUploadPage] = useState(1)

  // Create session on mount
  const createSession = async () => {
    try {
      const response = await fetch("http://localhost:8000/create-session", {
        method: "POST",
      })
      const data = await response.json()
      setSessionId(data.session_id)
      return data.session_id
    } catch (err) {
      console.error("Error creating session:", err)
      return null
    }
  }

  useEffect(() => {
    createSession()
  }, [])

  // MAIN DATABASE HANDLERS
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

  // UPLOAD DATABASE HANDLERS
  const handleFileUpload = async (file) => {
    let sid = sessionId
    if (!sid) {
      alert("Creating session... please try again after a moment")
      sid = await createSession()
      if (!sid) {
        alert("Unable to create upload session")
        return
      }
    }

    setUploadLoading(true)
    const formData = new FormData()
    formData.append("file", file)

    try {
      const response = await fetch(
        `http://localhost:8000/upload-file?session_id=${sid}`,
        {
          method: "POST",
          body: formData,
        }
      )
      const data = await response.json()

      if (data.success) {
        setUploadedFile({
          name: data.table_name,
          rowCount: data.row_count,
          columns: data.columns,
        })
        setSchema({
          columns: data.columns,
          columnTypes: data.column_types,
          rowCount: data.row_count,
        })
        setSuggestedQueries(data.suggested_queries || [])
        setUploadHistory([])
      } else {
        alert("Error uploading file: " + data.error)
      }
    } catch (err) {
      alert("Error uploading file: " + err.message)
    } finally {
      setUploadLoading(false)
    }
  }

  const handleUploadQuery = async (query) => {
    if (!sessionId || !uploadedFile) {
      alert("Please upload a file first")
      return
    }

    setCurrentUploadQuery(query)
    setUploadPage(1)
    setUploadLoading(true)

    try {
      const response = await fetch("http://localhost:8000/query-upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          session_id: sessionId,
          query,
          table_name: uploadedFile.name,
          page: 1,
          page_size: 10,
        }),
      })
      const data = await response.json()
      setResult(data)

      if (data.success) {
        setUploadHistory((prev) => [
          { query, success: true },
          ...prev.slice(0, 9),
        ])
      }
    } catch (err) {
      setResult({ error: err.message, success: false })
    } finally {
      setUploadLoading(false)
    }
  }

  const handleUploadPageChange = async (newPage) => {
    setUploadPage(newPage)
    // Similar to handlePageChange but for uploaded data
    try {
      const response = await fetch("http://localhost:8000/query-upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          session_id: sessionId,
          query: currentUploadQuery,
          table_name: uploadedFile.name,
          page: newPage,
          page_size: 10,
        }),
      })
      const data = await response.json()
      setResult(data)
    } catch (err) {
      console.error("Error:", err)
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
            {activeTab === "main" ? "Main Database" : "Upload"} History
          </p>
          {(activeTab === "main" ? history : uploadHistory).length === 0 ? (
            <p className="text-gray-600 text-xs px-1">No queries yet</p>
          ) : (
            <div className="space-y-1">
              {(activeTab === "main" ? history : uploadHistory).map((h, i) => (
                <div
                  key={i}
                  onClick={() =>
                    activeTab === "main"
                      ? handleQuery(h.query)
                      : handleUploadQuery(h.query)
                  }
                  className="px-2 py-2 rounded-lg bg-gray-800/50 hover:bg-gray-800 cursor-pointer transition-all"
                >
                  <p className="text-xs text-gray-300 truncate">{h.query}</p>
                  <div className="flex items-center gap-1 mt-0.5">
                    <span className={`text-xs ${h.success ? "text-green-500" : "text-red-500"}`}>
                      {h.success ? "✓" : "✗"}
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
        {/* Header with Tabs */}
        <div className="border-b border-gray-800 px-8 py-4 flex items-center justify-between sticky top-0 bg-gray-950 z-10">
          <div className="flex items-center gap-8">
            <div>
              <h1 className="text-lg font-semibold">Query Interface</h1>
              <p className="text-gray-500 text-xs">
                Ask questions in plain English — AI converts to SQL
              </p>
            </div>
            
            {/* Tabs */}
            <div className="flex gap-2 ml-4">
              <button
                onClick={() => setActiveTab("main")}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                  activeTab === "main"
                    ? "bg-blue-600 text-white"
                    : "bg-gray-800 text-gray-400 hover:text-white"
                }`}
              >
                <Database className="w-4 h-4 inline mr-2" />
                Main Database
              </button>
              <button
                onClick={() => setActiveTab("upload")}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                  activeTab === "upload"
                    ? "bg-blue-600 text-white"
                    : "bg-gray-800 text-gray-400 hover:text-white"
                }`}
              >
                <Upload className="w-4 h-4 inline mr-2" />
                Upload Excel
              </button>
            </div>
          </div>
          <div className="flex items-center gap-1.5 text-xs text-green-400 bg-green-900/20 px-3 py-1.5 rounded-full border border-green-900">
            <Zap className="w-3 h-3" />
            API Connected
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 p-8 space-y-6 overflow-y-auto">
          {activeTab === "main" ? (
            // MAIN DATABASE TAB
            <>
              <QueryInput onSubmit={handleQuery} loading={loading} />

              {pipelineStatus && (
                <AgentPipeline
                  status={pipelineStatus}
                  completedAgents={result?.completed_agents || []}
                  failedAgent={result?.failed_agent || null}
                />
              )}

              {result && (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="bg-gray-900 rounded-lg p-4 border border-gray-800">
                      <p className="text-gray-500 text-xs uppercase tracking-wider mb-1">
                        Domain
                      </p>
                      <p className="text-lg font-semibold">{result.domain?.toUpperCase()}</p>
                    </div>
                    <div className="bg-gray-900 rounded-lg p-4 border border-gray-800">
                      <p className="text-gray-500 text-xs uppercase tracking-wider mb-1">
                        Status
                      </p>
                      <p className="text-lg font-semibold">
                        {result.success ? "✅ Success" : "❌ Failed"}
                      </p>
                    </div>
                  </div>

                  {result.sql_query && (
                    <div className="bg-gray-900 rounded-lg p-4 border border-gray-800">
                      <div className="flex items-center justify-between mb-2">
                        <p className="text-gray-500 text-xs uppercase tracking-wider">
                          Generated SQL
                        </p>
                        <button
                          onClick={handleCopySQL}
                          className="text-xs px-2 py-1 bg-gray-800 hover:bg-gray-700 rounded"
                        >
                          {copied ? "Copied!" : "Copy"}
                        </button>
                      </div>
                      <code className="text-sm text-green-400 block overflow-x-auto p-2 bg-black rounded">
                        {result.sql_query}
                      </code>
                    </div>
                  )}

                  {result.success && result.rows && result.rows.length > 0 && (
                    <>
                      <ResultsTable
                        columns={result.columns}
                        rows={result.rows}
                        totalRows={result.total_rows}
                        currentPage={page}
                        pageSize={result.page_size}
                        totalPages={result.total_pages}
                        onPageChange={handlePageChange}
                      />
                    </>
                  )}

                  {result.error && (
                    <div className="bg-red-900/20 border border-red-900 rounded-lg p-4">
                      <p className="text-red-400 text-sm">{result.error}</p>
                    </div>
                  )}
                </div>
              )}
            </>
          ) : (
            // UPLOAD EXCEL TAB
            <>
              {!uploadedFile ? (
                <FileUpload onFileSelect={handleFileUpload} loading={uploadLoading} />
              ) : (
                <>
                  <div className="bg-blue-900/20 border border-blue-900 rounded-lg p-4">
                    <p className="text-blue-300 text-sm">
                      📄 Loaded: <strong>{uploadedFile.name}</strong> ({uploadedFile.rowCount} rows)
                    </p>
                    <button
                      onClick={() => {
                        setUploadedFile(null)
                        setSchema(null)
                        setSuggestedQueries([])
                        setResult(null)
                      }}
                      className="text-xs mt-2 px-2 py-1 bg-blue-800 hover:bg-blue-700 rounded"
                    >
                      Upload Different File
                    </button>
                  </div>

                  <SchemaExplorer schema={schema} />

                  {suggestedQueries.length > 0 && (
                    <div className="bg-gray-900 rounded-lg p-4 border border-gray-800">
                      <p className="text-gray-500 text-xs uppercase tracking-wider mb-3">
                        Suggested Queries
                      </p>
                      <div className="space-y-2">
                        {suggestedQueries.map((query, i) => (
                          <button
                            key={i}
                            onClick={() => handleUploadQuery(query)}
                            className="w-full text-left px-3 py-2 bg-gray-800 hover:bg-gray-700 rounded text-sm text-gray-300 transition-all"
                          >
                            {query}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <QueryInput
                    onSubmit={handleUploadQuery}
                    loading={uploadLoading}
                    placeholder="Ask questions about your uploaded data..."
                  />

                  {result && (
                    <div className="space-y-4">
                      {result.sql_query && (
                        <div className="bg-gray-900 rounded-lg p-4 border border-gray-800">
                          <p className="text-gray-500 text-xs uppercase tracking-wider mb-2">
                            Generated SQL
                          </p>
                          <code className="text-sm text-green-400 block overflow-x-auto p-2 bg-black rounded">
                            {result.sql_query}
                          </code>
                        </div>
                      )}

                      {result.success && result.rows && result.rows.length > 0 && (
                        <ResultsTable
                          columns={result.columns}
                          rows={result.rows}
                          totalRows={result.total_rows}
                          currentPage={uploadPage}
                          pageSize={result.page_size}
                          totalPages={result.total_pages}
                          onPageChange={handleUploadPageChange}
                        />
                      )}

                      {result.error && (
                        <div className="bg-red-900/20 border border-red-900 rounded-lg p-4">
                          <p className="text-red-400 text-sm">{result.error}</p>
                        </div>
                      )}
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
