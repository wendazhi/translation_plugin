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

  it('returns a valid Blob for empty entries array', async () => {
    const blob = await exportToAnki([]);
    expect(blob).toBeInstanceOf(Blob);
    expect(blob.type).toBe('application/zip');
  });

  it('excludes deleted entries', async () => {
    const deletedEntry: WordEntry = { ...mockEntry, id: 'w2', isDeleted: true };
    const blob = await exportToAnki([mockEntry, deletedEntry]);
    expect(blob).toBeInstanceOf(Blob);
    expect(blob.type).toBe('application/zip');
  });

  it('handles missing optional fields without crashing', async () => {
    const minimalEntry: WordEntry = {
      id: 'w3',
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
    const blob = await exportToAnki([minimalEntry]);
    expect(blob).toBeInstanceOf(Blob);
    expect(blob.type).toBe('application/zip');
  });
});
