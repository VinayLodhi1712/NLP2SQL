import { CheckCircle, Circle, XCircle, Loader2 } from "lucide-react"

const AGENTS = [
  { key: "router", label: "Router Agent", desc: "Classifies domain" },
  { key: "filter_check", label: "Filter Check", desc: "Detects vague queries" },
  { key: "sql_generator", label: "SQL Generator", desc: "Generates SQL" },
  { key: "sql_validator", label: "SQL Validator", desc: "Fixes column names" },
  { key: "fuzzy_match", label: "Fuzzy Match", desc: "Fixes value typos" },
  { key: "sql_executor", label: "SQL Executor", desc: "Runs the query" },
]

export default function AgentPipeline({ 
  status, 
  completedAgents = [], 
  failedAgent = null 
}) {
  const getAgentStatus = (agentKey) => {
    if (failedAgent === agentKey) return "failed"
    if (completedAgents.includes(agentKey)) return "done"
    if (status === "running") return "running"
    return "idle"
  }

  const getStyles = (agentStatus) => {
    switch (agentStatus) {
      case "done":
        return "bg-green-900/40 text-green-400 border-green-800"
      case "failed":
        return "bg-red-900/40 text-red-400 border-red-800"
      case "running":
        return "bg-blue-900/40 text-blue-400 border-blue-800 animate-pulse"
      default:
        return "bg-gray-800 text-gray-500 border-gray-700"
    }
  }

  const getIcon = (agentStatus) => {
    switch (agentStatus) {
      case "done":
        return <CheckCircle className="w-3 h-3" />
      case "failed":
        return <XCircle className="w-3 h-3" />
      case "running":
        return <Loader2 className="w-3 h-3 animate-spin" />
      default:
        return <Circle className="w-3 h-3" />
    }
  }

  return (
    <div className="bg-gray-900 border border-gray-800 rounded-xl p-4">
      <p className="text-gray-400 text-xs uppercase tracking-wider mb-3">
        Agent Pipeline
      </p>
      <div className="flex items-center gap-1 flex-wrap">
        {AGENTS.map((agent, i) => {
          const agentStatus = getAgentStatus(agent.key)
          return (
            <div key={agent.key} className="flex items-center gap-1">
              <div
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-all ${getStyles(agentStatus)}`}
                title={agent.desc}
              >
                {getIcon(agentStatus)}
                {agent.label}
                {agentStatus === "failed" && (
                  <span className="ml-1 text-red-300">✗ failed here</span>
                )}
              </div>
              {i < AGENTS.length - 1 && (
                <span className="text-gray-700 text-xs">→</span>
              )}
            </div>
          )
        })}
      </div>

      {/* Failed agent explanation */}
      {failedAgent && (
        <div className="mt-3 px-3 py-2 bg-red-900/20 border border-red-900/50 rounded-lg">
          <p className="text-red-400 text-xs">
            ⚠️ Pipeline failed at <span className="font-semibold">
              {AGENTS.find(a => a.key === failedAgent)?.label}
            </span> — {AGENTS.find(a => a.key === failedAgent)?.desc}
          </p>
        </div>
      )}
    </div>
  )
}