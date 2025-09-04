import { Circle, CheckCircle, XCircle } from 'lucide-react';

interface StatusItemProps {
    label: string;
    status: 'running' | 'success' | 'error';
    level: number;
    hasChildren?: boolean;
    isLastChild?: boolean;
}

const StatusItem = ({ label, status, level, hasChildren = false, isLastChild = false }: StatusItemProps) => {
    const getStatusIcon = () => {
        switch (status) {
            case 'running':
                return <Circle className="w-4 h-4 text-blue-500 animate-pulse" />;
            case 'success':
                return <CheckCircle className="w-4 h-4 text-green-500" />;
            case 'error':
                return <XCircle className="w-4 h-4 text-red-500" />;
        }
    };

    const getTreeLines = () => {
        if (level === 0) return null;

        return (
            <div className="flex items-center mr-2">
                {/* Vertical line for parent connection */}
                <div className={`w-px bg-gray-300 ${isLastChild ? 'h-3' : 'h-6'}`} />
                {/* Horizontal line to item */}
                <div className="w-3 h-px bg-gray-300" />
                {/* Vertical continuation line for non-last children */}
                {hasChildren && !isLastChild && (
                    <div className="w-px bg-gray-300 h-3 absolute ml-0 mt-6" />
                )}
            </div>
        );
    };

    return (
        <div className="flex items-center py-1">
            <div className="flex items-center" style={{ marginLeft: `${level * 20}px` }}>
                {getTreeLines()}
                <span className="text-sm font-medium text-gray-700 mr-auto flex-1">
                    {label}
                </span>
                <div className="ml-4">
                    {getStatusIcon()}
                </div>
            </div>
        </div>
    );
};

export default function StatusWidget() {
    return (
        <div className="bg-white border-r border-gray-200 shadow-sm p-4 w-80 h-full flex flex-col">
            <h1 className="text-lg font-semibold text-gray-800 mb-4 border-b border-gray-200 pb-2">
                Status
            </h1>

            <div className="space-y-1 flex-1 overflow-y-auto">
                {/* Unity with App Remoting sub-item */}
                <StatusItem
                    label="Unity"
                    status="running"
                    level={0}
                    hasChildren={true}
                />
                <StatusItem
                    label="App Remoting"
                    status="success"
                    level={1}
                    isLastChild={true}
                />

                {/* Visual Studio */}
                <StatusItem
                    label="Visual Studio"
                    status="success"
                    level={0}
                />
            </div>

            {/* Bottom Button */}
            <div className="mt-4 pt-4 border-t border-gray-200">
                <button className="w-full bg-blue-600 hover:bg-blue-700 text-white font-medium py-2 px-4 rounded-md transition-colors duration-200 text-sm">
                    Start
                </button>
            </div>
        </div>
    );
}