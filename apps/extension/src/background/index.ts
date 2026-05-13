import { handleContentMessage, handleUIMessage } from './router.js';
import { lookupDictionary, lookupEtymology } from './proxy/dictionary.js';
import { translateWithLLM } from './proxy/llm.js';
import { getConfig, saveWord } from '../storage/db.js';
import type { WordEntry } from '@translation-plugin/shared-types';

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  (async () => {
    if (message.type === 'QUERY_WORD') {
      if (typeof message.word !== 'string' || !message.word.trim()) {
        throw new Error('Invalid or missing word');
      }

      const config = await getConfig();
      const id = crypto.randomUUID();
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
        } catch (err) {
          console.error('Dictionary lookup failed:', err);
        }
      }

      if (config?.llmEnabled && config.llmProviders.length > 0) {
        try {
          entry.llmAnalysis = await translateWithLLM(message.word, config, () => {});
        } catch (err) {
          console.error('LLM translation failed:', err);
        }
      }

      await saveWord(entry);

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
      if (format === 'anki') {
        const { exportToAnki } = await import('@translation-plugin/anki-export');
        const blob = await exportToAnki(filtered);
        const arrayBuffer = await blob.arrayBuffer();
        return { content: Array.from(new Uint8Array(arrayBuffer)), mime: 'application/zip', format: 'anki' };
      }
      return { error: 'Unsupported format' };
    }

    return handleUIMessage(message);
  })()
    .then((result) => sendResponse(result))
    .catch((err) => sendResponse({ error: err.message }));
  return true;
});
