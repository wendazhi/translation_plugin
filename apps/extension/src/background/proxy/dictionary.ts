import { fetchFreeDictionary, fetchWordsAPI } from '@translation-plugin/dictionary-client';
import type { WordEntry } from '@translation-plugin/shared-types';

export async function lookupDictionary(word: string): Promise<WordEntry['dictionary']> {
  return fetchFreeDictionary(word);
}

export async function lookupEtymology(word: string, apiKey: string): Promise<WordEntry['etymology']> {
  if (!apiKey) throw new Error('WordsAPI key is required');
  // TODO: WordsAPI is not wired up in manifest host_permissions yet.
  return fetchWordsAPI(word, apiKey);
}
