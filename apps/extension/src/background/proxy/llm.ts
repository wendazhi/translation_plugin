import { callLLM, streamLLMTranslation } from '@translation-plugin/llm-client';
import type { WordEntry, UserConfig } from '@translation-plugin/shared-types';

function getProvider(config: UserConfig) {
  const provider = config.llmProviders.find((p) => p.isDefault) || config.llmProviders[0];
  if (!provider) throw new Error('No LLM provider configured');
  return provider;
}

export async function queryLLMRaw(
  systemPrompt: string,
  userContent: string,
  config: UserConfig
): Promise<string> {
  const provider = getProvider(config);
  if (config.debugMode) {
    console.log('[LLM Proxy] Using provider:', provider.name, provider.baseURL, provider.model);
  }
  return callLLM(
    [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userContent },
    ],
    { baseURL: provider.baseURL, apiKey: provider.apiKey, model: provider.model },
    config.debugMode
  );
}

export async function translateWithLLM(
  word: string,
  config: UserConfig,
  onChunk: (chunk: string) => void
): Promise<WordEntry['llmAnalysis']> {
  const provider = getProvider(config);
  if (config.debugMode) {
    console.log('[LLM Proxy] Using provider:', provider.name, provider.baseURL, provider.model);
  }
  return streamLLMTranslation(
    word,
    { baseURL: provider.baseURL, apiKey: provider.apiKey, model: provider.model },
    config.llmPromptTemplate,
    onChunk,
    config.debugMode
  );
}
