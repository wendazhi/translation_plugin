import { handleContentMessage, handleUIMessage } from './router.js';
import { lookupDictionary, lookupEtymology } from './proxy/dictionary.js';
import { translateWithLLM } from './proxy/llm.js';
import { getConfig } from '../storage/db.js';
function randomUUID(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}
import type { WordEntry } from '@translation-plugin/shared-types';

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  Promise.resolve()
    .then(async () => {
      if (message.type === 'QUERY_WORD') {
        const config = await getConfig();
        const id = randomUUID();
        const entry: WordEntry = {
          id,
          word: message.word.toLowerCase(),
          sourceLang: 'en',
          timestamp: Date.now(),
          tags: [],
          proficiency: 0,
          isFavorite: false,
          deviceId: 'dev',
          localUpdatedAt: Date.now(),
          isDeleted: false,
        };

        if (config?.dictionaryEnabled !== false) {
          try {
            entry.dictionary = await lookupDictionary(message.word);
          } catch {
            // non-fatal
          }
        }

        if (config?.llmEnabled && config.llmProviders.length > 0) {
          try {
            entry.llmAnalysis = await translateWithLLM(message.word, config, () => {});
          } catch {
            // non-fatal
          }
        }

        await chrome.runtime.sendMessage({ type: 'SAVE_WORD', entry });

        return {
          type: 'QUICK_RESULT',
          wordId: entry.id,
          preview: {
            word: entry.word,
            phonetic: entry.dictionary?.phonetic,
            meanings: entry.dictionary?.meanings.slice(0, 2).map((m) => m.definitions[0]?.definition).filter(Boolean) || [],
            wordId: entry.id,
          },
        };
      }

      if (message.type === 'OPEN_SIDEPANEL') {
        return handleContentMessage(message);
      }

      if (message.type === 'EXPORT') {
        const { format, filter } = message;
        const { searchWords } = await import('../storage/db.js');
        const all = await searchWords('');
        const { filterEntries, exportToJSON, exportToCSV } = await import('../shared/export.js');
        const filtered = filterEntries(all, filter);
        if (format === 'json') return exportToJSON(filtered);
        if (format === 'csv') return exportToCSV(filtered);
        return { error: 'Unsupported format' };
      }

      return handleUIMessage(message);
    })
    .then((result) => sendResponse(result))
    .catch((err) => sendResponse({ error: err.message }));
  return true;
});
