import { describe, it, expect, beforeEach } from 'vitest';
import { openDB, saveWord, getWord, searchWords, setConfig, getConfig } from './db';
import type { WordEntry } from '@translation-plugin/shared-types';

describe('IndexedDB storage', () => {
  beforeEach(async () => {
    const db = await openDB();
    const tx = db.transaction(['words', 'config', 'syncQueue'], 'readwrite');
    tx.objectStore('words').clear();
    tx.objectStore('config').clear();
    tx.objectStore('syncQueue').clear();
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  });

  it('saves and retrieves a word', async () => {
    const entry: WordEntry = {
      id: 'test-1',
      word: 'test',
      sourceLang: 'en',
      timestamp: Date.now(),
      tags: [],
      proficiency: 0,
      isFavorite: false,
      deviceId: 'dev',
      localUpdatedAt: Date.now(),
      isDeleted: false,
    };
    await saveWord(entry);
    const found = await getWord('test-1');
    expect(found?.word).toBe('test');
  });

  it('searches words by query', async () => {
    const entry: WordEntry = {
      id: 'hello-1',
      word: 'hello',
      sourceLang: 'en',
      timestamp: Date.now(),
      tags: ['greeting'],
      proficiency: 1,
      isFavorite: false,
      deviceId: 'dev',
      localUpdatedAt: Date.now(),
      isDeleted: false,
    };
    await saveWord(entry);
    const results = await searchWords('hell');
    expect(results.length).toBe(1);
    expect(results[0].word).toBe('hello');
  });

  it('saves and retrieves config', async () => {
    const config = {
      theme: 'dark' as const,
      defaultTargetLang: 'zh',
      triggerMode: 'selection' as const,
      tooltipPosition: 'cursor' as const,
      dictionaryEnabled: true,
      llmEnabled: false,
      llmProviders: [],
      llmPromptTemplate: 'Translate {{word}}',
      syncEnabled: false,
    };
    await setConfig(config);
    const found = await getConfig();
    expect(found?.theme).toBe('dark');
  });
});
