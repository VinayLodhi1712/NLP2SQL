import { Upload, File } from "lucide-react"
import { useState, useRef } from "react"

export default function FileUpload({ onFileSelect, loading }) {
  const [dragActive, setDragActive] = useState(false)
  const fileInputRef = useRef(null)

  const handleDrag = (e) => {
    e.preventDefault()
    e.stopPropagation()
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true)
    } else if (e.type === "dragleave") {
      setDragActive(false)
    }
  }

  const handleDrop = (e) => {
    e.preventDefault()
    e.stopPropagation()
    setDragActive(false)

    const files = e.dataTransfer.files
    if (files && files[0]) {
      const file = files[0]
      if (file.name.endsWith(".csv") || file.name.endsWith(".xlsx") || file.name.endsWith(".xls")) {
        onFileSelect(file)
      } else {
        alert("Please upload a CSV or Excel file")
      }
    }
  }

  const handleFileInput = (e) => {
    if (e.target.files && e.target.files[0]) {
      onFileSelect(e.target.files[0])
    }
  }

  return (
    <div
      onDragEnter={handleDrag}
      onDragLeave={handleDrag}
      onDragOver={handleDrag}
      onDrop={handleDrop}
      className={`border-2 border-dashed rounded-lg p-12 text-center transition-all ${
        dragActive
          ? "border-blue-500 bg-blue-900/10"
          : "border-gray-700 hover:border-gray-600"
      }`}
    >
      <div className="flex flex-col items-center gap-4">
        <div className="bg-gray-800 p-4 rounded-lg">
          <Upload className="w-8 h-8 text-blue-400" />
        </div>

        <div>
          <h3 className="text-lg font-semibold mb-1">Upload Excel or CSV File</h3>
          <p className="text-gray-400 text-sm">
            Drag and drop your file here, or click to browse
          </p>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".csv,.xlsx,.xls"
          onChange={handleFileInput}
          disabled={loading}
          className="hidden"
          id="file-input"
        />

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={loading}
          className="px-6 py-2 bg-blue-600 hover:bg-blue-700 rounded-lg font-medium transition-all disabled:opacity-50"
        >
          {loading ? "Uploading..." : "Select File"}
        </button>

        <p className="text-gray-500 text-xs mt-4">
          Supported formats: CSV, XLSX, XLS (max 50MB)
        </p>
      </div>
    </div>
  )
}
