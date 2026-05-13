import { handleContentMessage, handleUIMessage } from './router.js';
import { lookupDictionary } from './proxy/dictionary.js';
import { queryLLMRaw } from './proxy/llm.js';
import { getConfig, saveWord, searchWords } from '../storage/db.js';
import { extractJsonFromLLMResponse } from '@translation-plugin/llm-client';
import type { UserConfig, WordEntry, QuickPreview } from '@translation-plugin/shared-types';

function debugLog(config: UserConfig | undefined, ...args: unknown[]) {
  if (config?.debugMode) {
    console.log(...args);
  }
}

const DEFAULT_WORD_PROMPT = `你是一个专业的英语学习助手。请详细解释以下单词，所有内容用中文输出。

单词: {{word}}

请严格按以下 JSON 格式输出，不要包含 markdown 代码块标记，不要添加任何额外文字：

{
  "word": "单词原文",
  "phonetic": "音标（IPA格式）",
  "pronunciation": "发音描述（用中文描述如何读）",
  "meanings": [
    {
      "partOfSpeech": "词性（如：名词、动词、形容词）",
      "definitions": [
        {
          "definition": "中文释义",
          "example": "英文例句",
          "exampleTranslation": "例句的中文翻译"
        }
      ]
    }
  ],
  "etymology": {
    "root": "词根",
    "rootMeaning": "词根含义（中文）",
    "originLanguage": "来源语言",
    "cognates": ["同源词1", "同源词2"]
  },
  "collocations": ["常见搭配1", "常见搭配2"],
  "memoryTip": "记忆技巧（中文）"
}

要求：
1. 所有解释都用中文
2. 提供至少2个不同词性的释义（如果有）
3. 每个释义至少提供1个例句及其中文翻译
4. 如果无法确定某些信息，使用空字符串或空数组，不要编造
5. 必须返回有效的 JSON，不要添加任何额外的文字说明`;

const DEFAULT_SENTENCE_PROMPT = `你是一个专业的翻译助手。请将以下句子翻译成目标语言。

原文: {{text}}
源语言: {{sourceLang}}
目标语言: {{targetLang}}

请严格按以下 JSON 格式输出，不要包含 markdown 代码块标记，不要添加任何额外文字：

{
  "originalText": "原文",
  "translatedText": "翻译结果",
  "difficultWords": [
    {
      "word": "难词原文",
      "phonetic": "音标",
      "meaning": "中文释义（简短）"
    }
  ]
}

要求：
1. 翻译要准确自然
2. 找出3-5个稍微难的单词或短语
3. 难词列表按在原文中出现的顺序排列
4. 必须返回有效的 JSON，不要添加任何额外的文字说明`;

function safeDefaults<T extends Record<string, unknown>>(data: unknown, defaults: T): T {
  if (!data || typeof data !== 'object') return defaults;
  const obj = data as Record<string, unknown>;
  const result = { ...defaults } as Record<string, unknown>;
  for (const key of Object.keys(defaults)) {
    if (obj[key] !== undefined && obj[key] !== null) {
      result[key] = obj[key];
    }
  }
  return result as T;
}

async function processQueryWord(word: string, config: UserConfig | undefined): Promise<{ entry: WordEntry; preview: QuickPreview }> {
  // Check for existing entry
  const existingResults = await searchWords(word);
  const existing = existingResults.find(
    (e) => !e.isDeleted && e.word.toLowerCase() === word.toLowerCase()
  );
  if (existing) {
    existing.queryCount = (existing.queryCount || 1) + 1;
    existing.timestamp = Date.now();
    existing.localUpdatedAt = Date.now();
    await saveWord(existing);
    chrome.runtime.sendMessage({ type: 'ENTRY_SAVED', entry: existing }).catch(() => {});

    const meanings: string[] = [];
    if (existing.llmWordAnalysis?.meanings) {
      for (const m of existing.llmWordAnalysis.meanings) {
        if (m.definitions?.[0]?.definition) {
          meanings.push(`${m.partOfSpeech}: ${m.definitions[0].definition}`);
        }
      }
    }
    if (meanings.length === 0 && existing.dictionary?.meanings) {
      for (const m of existing.dictionary.meanings.slice(0, 2)) {
        if (m.definitions?.[0]?.definition) {
          meanings.push(m.definitions[0].definition);
        }
      }
    }

    return {
      entry: existing,
      preview: {
        word: existing.word,
        phonetic: existing.llmWordAnalysis?.phonetic || existing.dictionary?.phonetic,
        meanings: meanings.length > 0 ? meanings : ['(no result)'],
        wordId: existing.id,
        mode: 'word',
      },
    };
  }

  const id = crypto.randomUUID();
  const entry: WordEntry = {
    id,
    word: word.toLowerCase(),
    sourceLang: 'en',
    timestamp: Date.now(),
    tags: [],
    proficiency: 0,
    isFavorite: false,
    deviceId: 'dev',
    localUpdatedAt: Date.now(),
    isDeleted: false,
    queryCount: 1,
  };

  let llmSuccess = false;

  if (config?.llmEnabled && config.llmProviders.length > 0) {
    try {
      debugLog(config, '[Background] Starting LLM word query...');
      const prompt = (config.llmWordPromptTemplate || DEFAULT_WORD_PROMPT).replace(/\{\{word\}\}/g, word);
      const raw = await queryLLMRaw(prompt, word, config);
      console.log('[Background] LLM raw response (word):', raw);
      const { data, rawText } = extractJsonFromLLMResponse(raw);
      console.log('[Background] LLM extracted data (word):', data);

      if (data && typeof data === 'object') {
        const d = data as Record<string, unknown>;
        entry.llmWordAnalysis = safeDefaults(d, {
          word: word,
          phonetic: '',
          pronunciation: '',
          meanings: [],
          etymology: { root: '', rootMeaning: '', originLanguage: '', cognates: [] },
          collocations: [],
          memoryTip: '',
        });
        llmSuccess = true;
        debugLog(config, '[Background] LLM word analysis parsed successfully');
      } else if (rawText.trim()) {
        console.warn('[Background] LLM word response did not contain valid JSON, using raw text');
        entry.llmAnalysis = {
          provider: config.llmProviders[0]?.baseURL || '',
          model: config.llmProviders[0]?.model || '',
          translatedText: rawText.trim(),
          nuancedExplanation: rawText.trim(),
          exampleSentences: [],
          collocations: [],
          rawResponse: rawText.trim(),
        };
        llmSuccess = true;
      } else {
        debugLog(config, '[Background] LLM response did not contain valid JSON');
      }
    } catch (err) {
      console.error('[Background] LLM word query failed:', err);
    }
  }

  if (!llmSuccess && config?.dictionaryEnabled !== false) {
    try {
      entry.dictionary = await lookupDictionary(word);
      debugLog(config, '[Background] Dictionary fallback result:', entry.dictionary ? 'found' : 'not found');
    } catch (err) {
      console.error('[Background] Dictionary lookup failed:', err);
    }
  }

  await saveWord(entry);
  chrome.runtime.sendMessage({ type: 'ENTRY_SAVED', entry }).catch(() => {});
  debugLog(config, '[Background] Word saved, id:', entry.id);

  const meanings: string[] = [];
  if (entry.llmWordAnalysis?.meanings) {
    for (const m of entry.llmWordAnalysis.meanings) {
      if (m.definitions?.[0]?.definition) {
        meanings.push(`${m.partOfSpeech}: ${m.definitions[0].definition}`);
      }
    }
  }
  if (meanings.length === 0 && entry.dictionary?.meanings) {
    for (const m of entry.dictionary.meanings.slice(0, 2)) {
      if (m.definitions?.[0]?.definition) {
        meanings.push(m.definitions[0].definition);
      }
    }
  }

  return {
    entry,
    preview: {
      word: entry.word,
      phonetic: entry.llmWordAnalysis?.phonetic || entry.dictionary?.phonetic,
      meanings: meanings.length > 0 ? meanings : ['(no result)'],
      wordId: entry.id,
      mode: 'word',
    },
  };
}

async function processTranslateSentence(
  text: string,
  sourceLang: 'zh' | 'en',
  config: UserConfig | undefined
): Promise<{ entry: WordEntry; preview: QuickPreview; debugInfo: Record<string, unknown> }> {
  // Check for existing entry
  const allResults = await searchWords('');
  const existing = allResults.find(
    (e) => !e.isDeleted && e.sentenceTranslation?.originalText === text
  );
  if (existing) {
    existing.queryCount = (existing.queryCount || 1) + 1;
    existing.timestamp = Date.now();
    existing.localUpdatedAt = Date.now();
    await saveWord(existing);
    chrome.runtime.sendMessage({ type: 'ENTRY_SAVED', entry: existing }).catch(() => {});

    return {
      entry: existing,
      preview: {
        word: existing.word,
        meanings: [],
        wordId: existing.id,
        mode: 'sentence',
        translatedText: existing.sentenceTranslation?.translatedText || '(翻译失败)',
        difficultWords: existing.sentenceTranslation?.difficultWords || [],
      },
      debugInfo: { fromCache: true, queryCount: existing.queryCount },
    };
  }

  const debugInfo: Record<string, unknown> = {
    llmEnabled: config?.llmEnabled,
    providerCount: config?.llmProviders?.length,
  };

  const id = crypto.randomUUID();
  const entry: WordEntry = {
    id,
    word: text.slice(0, 50).toLowerCase().replace(/[^a-z一-鿿]/g, ''),
    sourceLang,
    timestamp: Date.now(),
    tags: [],
    proficiency: 0,
    isFavorite: false,
    deviceId: 'dev',
    localUpdatedAt: Date.now(),
    isDeleted: false,
    queryCount: 1,
  };

  if (config?.llmEnabled && config.llmProviders.length > 0) {
    try {
      const targetLang = sourceLang === 'zh' ? '英文' : '中文';
      const prompt = (config.llmSentencePromptTemplate || DEFAULT_SENTENCE_PROMPT)
        .replace(/\{\{text\}\}/g, text)
        .replace(/\{\{sourceLang\}\}/g, sourceLang === 'zh' ? '中文' : '英文')
        .replace(/\{\{targetLang\}\}/g, targetLang);
      const raw = await queryLLMRaw(prompt, text, config);
      debugInfo.rawResponse = raw;
      const { data, rawText } = extractJsonFromLLMResponse(raw);
      debugInfo.extractedData = data;

      if (data && typeof data === 'object') {
        const d = data as Record<string, unknown>;
        debugInfo.parsedFields = {
          originalText: d.originalText,
          translatedText: d.translatedText,
          difficultWords: d.difficultWords,
        };
        entry.sentenceTranslation = safeDefaults(d, {
          originalText: text,
          translatedText: '',
          difficultWords: [],
        });
      } else if (rawText.trim()) {
        debugInfo.fallbackToRaw = true;
        entry.sentenceTranslation = {
          originalText: text,
          translatedText: rawText.trim(),
          difficultWords: [],
        };
      } else {
        debugInfo.emptyResponse = true;
      }
    } catch (err: any) {
      debugInfo.error = err.message || String(err);
    }
  } else {
    debugInfo.skipped = true;
  }

  await saveWord(entry);
  chrome.runtime.sendMessage({ type: 'ENTRY_SAVED', entry }).catch(() => {});

  return {
    entry,
    preview: {
      word: entry.word,
      meanings: [],
      wordId: entry.id,
      mode: 'sentence',
      translatedText: entry.sentenceTranslation?.translatedText || '(翻译失败)',
      difficultWords: entry.sentenceTranslation?.difficultWords || [],
    },
    debugInfo,
  };
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  (async () => {
    if (message.type === 'QUERY_WORD') {
      if (typeof message.word !== 'string' || !message.word.trim()) {
        throw new Error('Invalid or missing word');
      }
      const config = await getConfig();
      debugLog(config, '[Background] QUERY_WORD received:', message.word);
      const { entry, preview } = await processQueryWord(message.word, config);
      return {
        type: 'QUICK_RESULT',
        wordId: entry.id,
        preview,
        entry,
      };
    }

    if (message.type === 'TRANSLATE_SENTENCE') {
      if (typeof message.text !== 'string' || !message.text.trim()) {
        throw new Error('Invalid or missing text');
      }
      const config = await getConfig();
      const { entry, preview, debugInfo } = await processTranslateSentence(message.text, message.sourceLang, config);
      return {
        type: 'QUICK_RESULT',
        wordId: entry.id,
        preview,
        entry,
        debugInfo,
      };
    }

    if (message.type === 'OPEN_SIDEPANEL') {
      if (sender.tab?.windowId) {
        await chrome.sidePanel.open({ windowId: sender.tab.windowId });
      }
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

// Open sidepanel when clicking the extension icon
chrome.action.onClicked.addListener(async (tab) => {
  if (tab.windowId) {
    await chrome.sidePanel.open({ windowId: tab.windowId });
  }
});

// Create context menu on install
chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: 'translate-selection',
    title: '翻译 "%s"',
    contexts: ['selection'],
  });
});

// Handle context menu click
chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId !== 'translate-selection' || !info.selectionText) return;

  const text = info.selectionText.trim();
  if (!text) return;

  const isChinese = /[一-鿿]/.test(text);
  const isSingleWord = /^[a-zA-Z]+$/.test(text);

  const config = await getConfig();

  let entry: WordEntry;

  if (isSingleWord) {
    const result = await processQueryWord(text.toLowerCase(), config);
    entry = result.entry;
  } else {
    const sourceLang = isChinese ? 'zh' : 'en';
    const result = await processTranslateSentence(text, sourceLang, config);
    entry = result.entry;
  }

  if (tab?.windowId) {
    await chrome.sidePanel.open({ windowId: tab.windowId });
  }

  // Give sidepanel time to open before sending message
  setTimeout(() => {
    chrome.runtime.sendMessage({ type: 'SIDE_PANEL_READY', wordId: entry.id, data: entry }).catch(() => {});
  }, 200);
});
