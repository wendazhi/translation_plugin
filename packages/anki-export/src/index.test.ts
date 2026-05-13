import { describe, it, expect } from 'vitest';
import { exportToAnki } from './index';
import type { WordEntry } from '@translation-plugin/shared-types';

const mockEntry: WordEntry = {
  id: 'w1',
  word: 'hello',
  sourceLang: 'en',
  timestamp: Date.now(),
  dictionary: {
    phonetic: '/həˈloʊ/',
    meanings: [
      {
        partOfSpeech: 'exclamation',
        definitions: [{ definition: 'greeting', example: '', synonyms: [], antonyms: [] }],
      },
    ],
  },
  tags: ['greeting'],
  proficiency: 1,
  isFavorite: false,
  deviceId: 'dev',
  localUpdatedAt: Date.now(),
  isDeleted: false,
};

describe('exportToAnki', () => {
  it('returns a Blob', async () => {
    const blob = await exportToAnki([mockEntry]);
    expect(blob).toBeInstanceOf(Blob);
    expect(blob.type).toBe('application/zip');
  });
});
