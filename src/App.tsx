import { useState } from "react"
import StatusWidget from "./components/StatusWidget"
import FilePicker from "./components/FilePicker"
import STLVisualizer from "./components/STLVisualizer"

interface SelectedFile {
  name: string
  path: string
  size?: number
}

function App() {
  const [selectedFiles, setSelectedFiles] = useState<SelectedFile[]>([])

  return (
    <div className="flex h-screen">
      {/* Left Panel - Status Widget */}
      <StatusWidget />

      {/* Main Content Area */}
      <div className="flex-1 bg-gray-50 p-6 flex flex-col">
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-gray-800">Models</h1>
          <p className="text-gray-600 mt-2">Load a single multi-part, colored model</p>
        </div>

        {/* 3D Cube Visualizer */}
        <STLVisualizer selectedFiles={selectedFiles} />

        {/* File Picker */}
        <div className="mt-5"></div>
        <FilePicker selectedFiles={selectedFiles} setSelectedFiles={setSelectedFiles} />
      </div>
    </div>
  )
}

export default App
