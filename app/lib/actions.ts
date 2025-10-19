// @ts-nocheck

'use server';

import { Pool } from 'pg';
import { GoogleGenAI } from '@google/genai';
import { revalidatePath } from 'next/cache';

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL environment variable is not set.");
}

const pool = new Pool({
  connectionString,
  ssl: {
    rejectUnauthorized: false
  }
});

const apiKey = process.env.GEMINI_API_KEY;
if (!apiKey) {
  throw new Error("GEMINI_API_KEY environment variable is not set.");
}
const ai = new GoogleGenAI({ apiKey });

type GeneratedModule = {
  title: string;
};

export type ModuleItem = {
  module_id: number;
  log_id: number;
  title: string;
  content_body: string | null;
  created_at: Date;
};

// FIXED FUNCTION: List available models
export async function listAvailableModels() {
  try {
    console.log('API Key exists:', !!apiKey);
    console.log('Calling ai.models.list()...');
    
    const pager = await ai.models.list();
    console.log('Got pager:', pager);
    
    const models: any[] = [];
    for await (const model of pager) {
      console.log('Found model:', model);
      models.push({
        name: model.name,
        displayName: model.displayName,
        description: (model as any).description,
      });
    }
    
    console.log(`Total models: ${models.length}`);
    return models;
  } catch (error) {
    console.error('Error in listAvailableModels:', error);
    return [];
  }
}

export async function getInitialPrompt(): Promise<string> {
  let client;
  try {
    client = await pool.connect();
    const result = await client.query<{ prompt_text: string }>(
      `SELECT prompt_text FROM public.gemini_log ORDER BY created_at DESC LIMIT 1`
    );

    return result.rows.length > 0
      ? result.rows[0].prompt_text
      : "Generate 5 compelling, concise, and professional module titles for a content pipeline project management training course.";

  } catch (error) {
    console.error("Database Error (getInitialPrompt):", error);
    return "Generate 5 module titles for a project management course.";
  } finally {
    if (client) client.release();
  }
}

export async function getLatestModules(): Promise<ModuleItem[]> {
  let client;
  try {
    client = await pool.connect();
    const result = await client.query<ModuleItem>(
      `SELECT module_id, log_id, title, content_body, created_at FROM public.modules ORDER BY created_at ASC`
    );
    return result.rows;
  } catch (error) {
    console.error("Database Error (getLatestModules):", error);
    return [];
  } finally {
    if (client) client.release();
  }
}

export async function generateAndPersistContentAction(formData: FormData): Promise<{ success: boolean; message: string }> {
  const promptText = formData.get('promptText')?.toString() || '';

  if (!promptText) {
    return { success: false, message: 'Prompt text cannot be empty.' };
  }

  let client;
  try {
    client = await pool.connect();
    await client.query('BEGIN');

    console.log('Calling Gemini API...');
    
    // 1. GENERATE CONTENT VIA GEMINI API - Try different model names
    // Let's use a model that's more likely to work
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-pro', // More likely to work
      contents: promptText,
    });

    console.log('Gemini API response received');

    const text = response.text;
    if (!text) {
      throw new Error("AI generation failed to return valid content.");
    }

    // Parse the response - handle both JSON array and text responses
    let generatedModules: GeneratedModule[];
    
    try {
      // Try to parse as JSON first
      const parsed = JSON.parse(text);
      generatedModules = Array.isArray(parsed) ? parsed : [];
    } catch (parseError) {
      // If JSON parsing fails, try to extract titles from text
      console.log('JSON parse failed, trying to extract from text:', text);
      const lines = text.split('\n')
        .filter(line => line.trim().length > 0)
        .map(line => line.replace(/^\d+\.\s*/, '').trim()) // Remove numbers like "1. "
        .filter(line => line.length > 0 && line.length < 100); // Filter reasonable titles
      
      generatedModules = lines.map(title => ({ title }));
    }

    if (generatedModules.length === 0) {
      // Fallback: create a single module with the response text
      generatedModules = [{ title: text.substring(0, 100) + '...' }];
    }

    console.log(`Parsed ${generatedModules.length} modules`);

    // 2. LOG the request
    const logResult = await client.query<{ id: number }>(
      `INSERT INTO public.gemini_log (prompt_text, raw_response) VALUES ($1, $2) RETURNING id`,
      [promptText, text]
    );
    const logId = logResult.rows[0].id;

    // 3. INSERT modules using parameterized queries
    for (const module of generatedModules) {
      await client.query(
        `INSERT INTO public.modules (log_id, title, content_body) VALUES ($1, $2, $3)`,
        [logId, module.title, null]
      );
    }

    await client.query('COMMIT');
    revalidatePath('/');

    return { 
      success: true, 
      message: `Successfully generated and persisted ${generatedModules.length} modules.` 
    };

  } catch (error) {
    if (client) await client.query('ROLLBACK'); 
    console.error("Full Transaction Error:", error);
    return { 
      success: false, 
      message: `Failed: ${error instanceof Error ? error.message : 'Unknown error'}` 
    };
  } finally {
    if (client) client.release();
  }
}

export async function clearModulesTableAction(): Promise<{ success: boolean; message: string }> {
  let client;
  try {
    client = await pool.connect();
    
    // Delete all modules
    await client.query('DELETE FROM public.modules');
    
    // Reset the sequence to start from 1 again
    await client.query('ALTER SEQUENCE public.modules_module_id_seq RESTART WITH 1');
    
    revalidatePath('/');
    
    return { success: true, message: 'Modules table cleared and IDs reset to 1.' };
  } catch (error) {
    console.error("Database Error (clearModulesTableAction):", error);
    return { success: false, message: 'Failed to clear modules table.' };
  } finally {
    if (client) client.release();
  }
}