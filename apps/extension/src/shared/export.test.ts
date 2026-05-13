import { describe, it, expect } from 'vitest';
import { exportToJSON, exportToCSV, filterEntries } from './export';
import type { WordEntry } from '@translation-plugin/shared-types';

const mockEntry: WordEntry = {
  id: '1',
  word: 'hello',
  sourceLang: 'en',
  timestamp: 1000,
  dictionary: {
    phonetic: '/həˈloʊ/',
    meanings: [
      {
        partOfSpeech: 'exclamation',
        definitions: [{ definition: 'used as a greeting', example: 'Hello there!', synonyms: [], antonyms: [] }],
      },
    ],
  },
  tags: ['greeting'],
  proficiency: 2,
  isFavorite: false,
  deviceId: 'dev',
  localUpdatedAt: 1000,
  isDeleted: false,
};

describe('exportToJSON', () => {
  it('returns JSON string', () => {
    const result = exportToJSON([mockEntry]);
    expect(result.mime).toBe('application/json');
    const parsed = JSON.parse(result.content);
    expect(parsed[0].word).toBe('hello');
  });
});

describe('exportToCSV', () => {
  it('returns CSV with BOM header', () => {
    const result = exportToCSV([mockEntry]);
    expect(result.mime).toBe('text/csv; charset=utf-8');
    expect(result.content.startsWith('﻿')).toBe(true);
    expect(result.content).toContain('hello');
  });
});

describe('filterEntries', () => {
  it('filters by tag', () => {
    const result = filterEntries([mockEntry], { tags: ['greeting'] });
    expect(result.length).toBe(1);
  });

  it('excludes deleted entries implicitly', () => {
    const deleted = { ...mockEntry, isDeleted: true };
    const result = exportToJSON([deleted]);
    expect(result.content).toBe('[]');
  });
});
