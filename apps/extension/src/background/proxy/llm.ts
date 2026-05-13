import { streamLLMTranslation } from '@translation-plugin/llm-client';
import type { WordEntry, UserConfig } from '@translation-plugin/shared-types';

export async function translateWithLLM(
  word: string,
  config: UserConfig,
  onChunk: (chunk: string) => void
): Promise<WordEntry['llmAnalysis']> {
  const provider = config.llmProviders.find((p) => p.isDefault) || config.llmProviders[0];
  if (!provider) throw new Error('No LLM provider configured');
  return streamLLMTranslation(
    word,
    { baseURL: provider.baseURL, apiKey: provider.apiKey, model: provider.model },
    config.llmPromptTemplate,
    onChunk
  );
}
