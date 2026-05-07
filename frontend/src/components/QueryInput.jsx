import { useState } from "react"
import { Search, Loader2 } from "lucide-react"

const EXAMPLE_QUERIES = [
  "How many customers are from Sao Paulo?",
  "How many orders were delivered late?",
  "What is the total revenue per seller?",
  "How many products are in the electronics category?",
  "What is the average review score per product category?",
  "Show me top customers by revenue",
]

export default function QueryInput({ onSubmit, loading }) {
  const [query, setQuery] = useState("")

  const handleSubmit = (e) => {
    e.preventDefault()
    if (query.trim()) onSubmit(query)
  }

  const handleExample = (q) => {
    setQuery(q)
  }

  return (
    <div className="w-full space-y-4">
      {/* Example queries */}
      <div>
        <p className="text-gray-400 text-sm mb-2">Try an example:</p>
        <div className="flex flex-wrap gap-2">
          {EXAMPLE_QUERIES.map((q, i) => (
            <button
              key={i}
              onClick={() => handleExample(q)}
              className="text-xs bg-gray-800 hover:bg-gray-700 text-gray-300 px-3 py-1.5 rounded-full border border-gray-700 hover:border-blue-500 transition-all"
            >
              {q}
            </button>
          ))}
        </div>
      </div>

      {/* Input */}
      <form onSubmit={handleSubmit} className="flex gap-3">
        <div className="flex-1 relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 w-4 h-4" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Ask anything about the database in plain English..."
            className="w-full bg-gray-900 border border-gray-700 focus:border-blue-500 rounded-lg pl-10 pr-4 py-3 text-white placeholder-gray-500 outline-none transition-all"
          />
        </div>
        <button
          type="submit"
          disabled={loading || !query.trim()}
          className="bg-blue-600 hover:bg-blue-500 disabled:bg-gray-700 disabled:cursor-not-allowed text-white px-6 py-3 rounded-lg font-medium flex items-center gap-2 transition-all"
        >
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Running...
            </>
          ) : (
            "Run Query"
          )}
        </button>
      </form>
    </div>
  )
}