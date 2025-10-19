"use client"; // MUST be at the very top

import React, { useState, useEffect } from 'react';
import { useFormStatus } from 'react-dom';
import { 
    generateAndPersistContentAction, 
    clearModulesTableAction,
} from './lib/actions';
import {
    Sparkles,
    RefreshCcw,
    List,
    MessageSquare,
    Loader,
    XCircle,
    CheckCircle,
} from 'lucide-react';

// --- TYPE DEFINITIONS ---
export type ModuleItem = {
    module_id: number;
    log_id: number;
    title: string;
    content_body: string | null;
    created_at: Date;
};

interface PageProps {
    initialPromptText: string;
    initialModules: ModuleItem[];
}

interface StatusMessage {
    type: 'success' | 'error' | '';
    text: string;
}

// --- Sub-components ---
function useModuleList(initialModules: ModuleItem[]) {
    const [modules, setModules] = useState<ModuleItem[]>(initialModules);
    
    useEffect(() => {
        setModules(initialModules);
    }, [initialModules]);

    return { modules, isModulesPresent: modules && modules.length > 0 };
}

function SubmitButton({ isGenerating }: { isGenerating: boolean }) {
    const { pending } = useFormStatus();
    const showSpinner = pending || isGenerating;
    
    return (
        <button
            type="submit"
            disabled={showSpinner}
            className={`
                w-full sm:w-auto px-6 py-3 text-white font-semibold rounded-xl transition-colors duration-200 shadow-lg
                ${showSpinner 
                    ? 'bg-gray-500 cursor-not-allowed' 
                    : 'bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800'
                }
            `}
        >
            <div className="flex items-center justify-center">
                {showSpinner ? (
                    <>
                        <Loader className="w-5 h-5 mr-2 animate-spin" />
                        Generating...
                    </>
                ) : (
                    <>
                        <Sparkles className="w-5 h-5 mr-2" />
                        Generate & Persist Modules
                    </>
                )}
            </div>
        </button>
    );
}

function ResetButton({ isModulesPresent, isGenerating }: { isModulesPresent: boolean, isGenerating: boolean }) {
    const [isPending, setIsPending] = useState(false);
    const isDisabled = !isModulesPresent || isPending || isGenerating;

    const handleReset = async () => {
        if (isDisabled) return;

        if (window.confirm("Are you sure you want to clear ALL generated content from the 'modules' table? This action is permanent.")) {
            setIsPending(true);
            try {
                await clearModulesTableAction();
            } catch (e) {
                console.error("Reset failed:", e);
            }
            setIsPending(false);
        }
    };

    return (
        <button
            type="button"
            onClick={handleReset}
            disabled={isDisabled}
            className={`
                w-full sm:w-auto px-6 py-3 font-semibold rounded-xl transition-colors duration-200 shadow-lg border
                ${isDisabled
                    ? 'bg-white text-gray-400 border-gray-300 cursor-not-allowed'
                    : 'bg-red-50 border-red-500 text-red-600 hover:bg-red-100 active:bg-red-200'
                }
            `}
        >
            <div className="flex items-center justify-center">
                {(isPending || isGenerating) ? (
                    <>
                        <Loader className="w-5 h-5 mr-2 animate-spin" />
                        Resetting...
                    </>
                ) : (
                    <>
                        <RefreshCcw className="w-5 h-5 mr-2" />
                        RESET Modules Table
                    </>
                )}
            </div>
        </button>
    );
}

// --- Main Client Component ---
export default function ContentGenerator({ initialPromptText, initialModules }: PageProps) {
    const [promptText, setPromptText] = useState(initialPromptText);
    const [statusMessage, setStatusMessage] = useState<StatusMessage>({ type: '', text: '' });
    const [isGenerating, setIsGenerating] = useState(false);
    
    const { modules, isModulesPresent } = useModuleList(initialModules);

    const handleAction = async (formData: FormData) => {
        setIsGenerating(true);
        setStatusMessage({ type: '', text: '' });
        
        const result = await generateAndPersistContentAction(formData);

        if (result.success) {
            setStatusMessage({ type: 'success', text: result.message });
            const newPrompt = formData.get('promptText')?.toString() || '';
            setPromptText(newPrompt);
        } else {
            setStatusMessage({ type: 'error', text: result.message });
        }
        setIsGenerating(false);
    };

    return (
        <div className="min-h-screen bg-gray-50 p-4 sm:p-8 font-sans antialiased">
            <div className="max-w-4xl mx-auto">
                <header className="mb-8 p-4 bg-white rounded-2xl shadow-lg border-t-4 border-indigo-600">
                    <h1 className="text-4xl font-extrabold text-gray-900 flex items-center">
                        <Sparkles className="w-8 h-8 text-indigo-600 mr-3" />
                        Gemini Content Pipeline POC
                    </h1>
                    <p className="text-gray-500 mt-2">
                        Demonstrates structured AI generation, immediate persistence to **Aiven PostgreSQL**, and database iteration using Next.js **Server Actions**.
                    </p>
                </header>

                {statusMessage.text && (
                    <div className={`p-4 mb-6 rounded-xl shadow-md flex items-center ${
                        statusMessage.type === 'success' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'
                    }`}>
                        {statusMessage.type === 'success' ? <CheckCircle className="w-5 h-5 mr-2" /> : <XCircle className="w-5 h-5 mr-2" />}
                        <span className="font-medium">{statusMessage.text}</span>
                    </div>
                )}
                
                <div className="bg-white p-6 rounded-2xl shadow-xl mb-8">
                    <h2 className="text-xl font-bold text-gray-800 mb-4 flex items-center border-b pb-2">
                        <MessageSquare className="w-5 h-5 mr-2 text-indigo-600" />
                        AI Generation Prompt & Actions
                    </h2>
                    <form action={handleAction} className="space-y-4">
                        <textarea
                            id="promptText"
                            name="promptText"
                            rows={5}
                            value={promptText}
                            onChange={(e) => setPromptText(e.target.value)}
                            className="w-full p-4 border border-gray-300 rounded-xl focus:ring-indigo-500 focus:border-indigo-500 transition-shadow resize-none shadow-inner text-sm"
                            placeholder="Enter the prompt for Gemini..."
                            required
                            disabled={isGenerating}
                        ></textarea>

                        <div className="flex flex-col sm:flex-row gap-4 pt-2">
                            <SubmitButton isGenerating={isGenerating} />
                            <ResetButton
                                isModulesPresent={isModulesPresent}
                                isGenerating={isGenerating}
                            />
                        </div>
                    </form>
                </div>

                <div className="bg-white p-6 rounded-2xl shadow-xl">
                    <h2 className="text-xl font-bold text-gray-800 mb-4 flex items-center border-b pb-2">
                        <List className="w-5 h-5 mr-2 text-indigo-600" />
                        Active Content Modules ({modules.length})
                    </h2>
                    
                    {modules.length === 0 ? (
                        <div className="p-6 text-center text-gray-500 bg-gray-50 rounded-lg border border-dashed border-gray-300">
                            <p className="font-semibold">No modules found.</p>
                            <p className="text-sm mt-1">
                                The **`modules`** table is currently empty. Use the Generator above to create and persist new content.
                            </p>
                        </div>
                    ) : (
                        <ul className="space-y-3">
                            {modules.map((module, index) => (
                                <li 
                                    key={module.module_id || index}
                                    className="p-4 bg-indigo-50 border-l-4 border-indigo-600 rounded-lg shadow-sm text-gray-800"
                                >
                                    <h3 className="font-bold text-base text-indigo-800">
                                        {index + 1}. {module.title}
                                    </h3>
                                    <p className="text-xs text-gray-500 mt-1"> 
                                        DB ID: {module.module_id} | Log ID: {module.log_id}
                                    </p>
                                    <p className="mt-2 text-sm text-gray-700 whitespace-pre-wrap">
                                        {module.content_body || "No detailed content available."}
                                    </p>
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
            </div>
        </div>
    );
}