import React, { useState } from 'react'
import { Upload, X } from 'lucide-react'

interface SelectedFile {
    name: string
    path: string
    size?: number
}

interface FilePickerProps {
    selectedFiles: SelectedFile[]
    setSelectedFiles: React.Dispatch<React.SetStateAction<SelectedFile[]>>
}

const FilePicker: React.FC<FilePickerProps> = ({ selectedFiles, setSelectedFiles }) => {
    const [isLoading, setIsLoading] = useState(false)

    const openFileDialog = async () => {
        setIsLoading(true)
        try {
            // Use the exposed ipcRenderer API to open file dialog
            const filePaths = await window.ipcRenderer.invoke('open-file-dialog')

            if (filePaths && filePaths.length > 0) {
                const newFiles: SelectedFile[] = filePaths.map((filePath: string) => ({
                    name: filePath.split('/').pop() || filePath.split('\\').pop() || 'Unknown',
                    path: filePath
                }))

                setSelectedFiles(prev => [...prev, ...newFiles])
            }
        } catch (error) {
            console.error('Error opening file dialog:', error)
        } finally {
            setIsLoading(false)
        }
    }

    const removeFile = (index: number) => {
        setSelectedFiles(prev => prev.filter((_, i) => i !== index))
    }

    const clearAllFiles = () => {
        setSelectedFiles([])
    }

    return (
        <div className="bg-white rounded-lg border border-gray-200 p-4">
            <div className="mb-3">
                <h3 className="text-base font-medium text-gray-800">STL Files</h3>
            </div>

            {/* File Selection Button */}
            <button
                onClick={openFileDialog}
                disabled={isLoading}
                className="w-full mb-3 flex items-center justify-center gap-2 px-3 py-2 border border-gray-300 rounded-md hover:bg-gray-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed text-sm"
            >
                <Upload className="w-4 h-4 text-gray-500" />
                <span className="text-gray-700">
                    {isLoading ? 'Opening...' : 'Browse Files'}
                </span>
            </button>

            {/* Selected Files List */}
            {selectedFiles.length > 0 && (
                <div>
                    <div className="flex items-center justify-between mb-2">
                        <span className="text-xs font-medium text-gray-600">
                            {selectedFiles.length} file{selectedFiles.length !== 1 ? 's' : ''}
                        </span>
                        <button
                            onClick={clearAllFiles}
                            className="text-xs text-red-600 hover:text-red-800"
                        >
                            Clear
                        </button>
                    </div>

                    <ul className="space-y-1 max-h-32 overflow-y-auto text-sm">
                        {selectedFiles.map((file, index) => (
                            <li
                                key={`${file.path}-${index}`}
                                className="flex items-center justify-between py-1 px-2 bg-gray-50 rounded border-l-2 border-blue-400"
                            >
                                <span className="text-gray-800 truncate flex-1 mr-2">
                                    {file.name}
                                </span>
                                <button
                                    onClick={() => removeFile(index)}
                                    className="text-gray-400 hover:text-red-600 transition-colors"
                                    title="Remove"
                                >
                                    <X className="w-3 h-3" />
                                </button>
                            </li>
                        ))}
                    </ul>
                </div>
            )}
        </div>
    )
}

export default FilePicker
