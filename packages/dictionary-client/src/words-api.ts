import type { WordEntry } from '@translation-plugin/shared-types';

const BASE_URL = 'https://wordsapiv1.p.rapidapi.com/words';

export async function fetchWordsAPI(word: string, apiKey: string): Promise<WordEntry['etymology']> {
  const res = await fetch(`${BASE_URL}/${encodeURIComponent(word)}/etymology`, {
    headers: {
      'X-RapidAPI-Key': apiKey,
    },
  });
  if (!res.ok) {
    if (res.status === 404) return undefined;
    throw new Error(`WordsAPI error: ${res.status}`);
  }
  const data = await res.json();
  return {
    root: data.root || '',
    rootMeaning: data.rootMeaning || '',
    originLanguage: data.originLanguage || '',
    cognates: data.cognates || [],
    etymologyText: data.etymologyText || '',
  };
}
