import type { ContentMessage, UIMessage, BackgroundMessage, WordEntry } from '@translation-plugin/shared-types';
import { getWord, saveWord, searchWords, getConfig, setConfig } from '../storage/db';

export async function handleContentMessage(msg: ContentMessage): Promise<BackgroundMessage | undefined> {
  if (msg.type === 'QUERY_WORD') {
    const results = await searchWords(msg.word);
    const existing = results.find((r) => r.word.toLowerCase() === msg.word.toLowerCase());
    if (existing) {
      return {
        type: 'QUICK_RESULT',
        wordId: existing.id,
        preview: {
          word: existing.word,
          phonetic: existing.dictionary?.phonetic,
          meanings: existing.dictionary?.meanings.slice(0, 2).map((m) => m.definitions[0]?.definition).filter(Boolean) || [],
          wordId: existing.id,
        },
      };
    }
    return undefined;
  }
  if (msg.type === 'OPEN_SIDEPANEL') {
    const word = await getWord(msg.wordId);
    if (!word) return undefined;
    return { type: 'SIDE_PANEL_READY', wordId: word.id, data: word };
  }
  return undefined;
}

export async function handleUIMessage(msg: UIMessage): Promise<unknown> {
  switch (msg.type) {
    case 'GET_WORD':
      return getWord(msg.id);
    case 'SAVE_WORD': {
      const entry: WordEntry = {
        ...msg.entry,
        localUpdatedAt: Date.now(),
      };
      await saveWord(entry);
      return { success: true };
    }
    case 'DELETE_WORD': {
      const existing = await getWord(msg.id);
      if (existing) {
        existing.isDeleted = true;
        existing.localUpdatedAt = Date.now();
        await saveWord(existing);
      }
      return { success: true };
    }
    case 'SEARCH_WORDS':
      return searchWords(msg.query, msg.tags);
    case 'GET_CONFIG':
      return getConfig();
    case 'SET_CONFIG': {
      const current = (await getConfig()) || {};
      const next = { ...current, ...msg.config } as any;
      await setConfig(next);
      return { success: true };
    }
    case 'TEST_LLM_PROVIDER': {
      const cfg = await getConfig();
      const provider = cfg?.llmProviders.find((p) => p.id === msg.providerId);
      if (!provider) return { success: false, error: 'Provider not found' };
      try {
        const { streamLLMTranslation } = await import('@translation-plugin/llm-client');
        await streamLLMTranslation(
          'hello',
          { baseURL: provider.baseURL, apiKey: provider.apiKey, model: provider.model },
          'Translate {{word}}',
          () => {}
        );
        return { success: true };
      } catch (err: any) {
        return { success: false, error: err.message };
      }
    }
    default:
      return undefined;
  }
}
