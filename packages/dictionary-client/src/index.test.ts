import { describe, it, expect, vi } from 'vitest';
import { fetchFreeDictionary, fetchWordsAPI } from './index';

describe('fetchFreeDictionary', () => {
  it('returns undefined on 404', async () => {
    global.fetch = vi.fn(() => Promise.resolve({ ok: false, status: 404 } as Response));
    const result = await fetchFreeDictionary('xyzxyz');
    expect(result).toBeUndefined();
  });

  it('parses valid response', async () => {
    global.fetch = vi.fn(() =>
      Promise.resolve({
        ok: true,
        status: 200,
        json: () =>
          Promise.resolve([
            {
              phonetic: '/test/',
              phonetics: [{ text: '/test/', audio: 'https://example.com/audio.mp3' }],
              meanings: [
                {
                  partOfSpeech: 'noun',
                  definitions: [{ definition: 'a test', example: 'this is a test', synonyms: [], antonyms: [] }],
                },
              ],
            },
          ]),
      } as Response)
    );
    const result = await fetchFreeDictionary('test');
    expect(result?.phonetic).toBe('/test/');
    expect(result?.meanings[0].partOfSpeech).toBe('noun');
  });
});

describe('fetchWordsAPI', () => {
  it('returns undefined on 404', async () => {
    global.fetch = vi.fn(() => Promise.resolve({ ok: false, status: 404 } as Response));
    const result = await fetchWordsAPI('xyzxyz', 'key');
    expect(result).toBeUndefined();
  });
});
