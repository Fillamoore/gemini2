import React from 'react';
import { 
    getInitialPrompt, 
    getLatestModules,
    ModuleItem
} from './lib/actions';
import ContentGenerator from './ContentGenerator';

// This is the Server Component that fetches data
export default async function Page() {
    const initialPromptText = await getInitialPrompt();
    const initialModules = await getLatestModules();

    return (
        <ContentGenerator 
            initialPromptText={initialPromptText} 
            initialModules={initialModules} 
        />
    );
}