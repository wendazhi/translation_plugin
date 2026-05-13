import type { WordEntry } from '@translation-plugin/shared-types';

const BASE_URL = 'https://api.dictionaryapi.dev/api/v2/entries/en';

export async function fetchFreeDictionary(word: string): Promise<WordEntry['dictionary']> {
  const res = await fetch(`${BASE_URL}/${encodeURIComponent(word)}`);
  if (!res.ok) {
    if (res.status === 404) return undefined;
    throw new Error(`Free Dictionary API error: ${res.status}`);
  }
  const data = await res.json();
  if (!Array.isArray(data) || data.length === 0) return undefined;
  const entry = data[0];
  return {
    phonetic: entry.phonetic,
    phonetics: entry.phonetics?.map((p: any) => ({
      text: p.text,
      audio: p.audio,
    })),
    meanings: entry.meanings?.map((m: any) => ({
      partOfSpeech: m.partOfSpeech,
      definitions: m.definitions?.map((d: any) => ({
        definition: d.definition,
        example: d.example,
        synonyms: d.synonyms || [],
        antonyms: d.antonyms || [],
      })) || [],
    })) || [],
  };
}
