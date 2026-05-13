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

  it('returns empty array for empty entries', () => {
    const result = exportToJSON([]);
    expect(result.content).toBe('[]');
  });

  it('excludes deleted entries', () => {
    const deleted = { ...mockEntry, isDeleted: true };
    const result = exportToJSON([deleted]);
    expect(result.content).toBe('[]');
  });
});

describe('exportToCSV', () => {
  it('returns CSV with BOM header', () => {
    const result = exportToCSV([mockEntry]);
    expect(result.mime).toBe('text/csv; charset=utf-8');
    expect(result.content.startsWith('﻿')).toBe(true);
    expect(result.content).toContain('hello');
  });

  it('returns headers-only CSV for empty entries', () => {
    const result = exportToCSV([]);
    const lines = result.content.replace(/^﻿/, '').split('\n');
    expect(lines.length).toBe(1);
    expect(lines[0]).toBe('word,phonetic,meanings,root,originLanguage,translatedText,tags,proficiency,isFavorite,userNote');
  });

  it('excludes deleted entries from CSV export', () => {
    const deleted = { ...mockEntry, isDeleted: true };
    const result = exportToCSV([deleted]);
    const lines = result.content.replace(/^﻿/, '').split('\n');
    expect(lines.length).toBe(1);
    expect(lines[0]).toContain('word');
  });

  it('escapes fields containing commas, quotes, and newlines correctly', () => {
    const entry: WordEntry = {
      ...mockEntry,
      word: 'hello, world',
      dictionary: {
        phonetic: '/həˈloʊ/',
        meanings: [
          {
            partOfSpeech: 'exclamation',
            definitions: [{ definition: 'say "hello"', example: '', synonyms: [], antonyms: [] }],
          },
        ],
      },
      userNote: 'Line1\nLine2\r\nLine3',
    };
    const result = exportToCSV([entry]);
    expect(result.content).toContain('"hello, world"');
    expect(result.content).toContain('say ""hello""');
    expect(result.content).toContain('"Line1 Line2 Line3"');
  });

  it('prefixes formula-triggering characters with single quote', () => {
    const entry: WordEntry = {
      ...mockEntry,
      word: '=cmd',
      userNote: '+add',
    };
    const result = exportToCSV([entry]);
    expect(result.content).toContain("'=cmd");
    expect(result.content).toContain("'+add");
  });

  it('handles missing optional fields without breaking CSV', () => {
    const entry: WordEntry = {
      ...mockEntry,
      dictionary: undefined,
      etymology: undefined,
      llmAnalysis: undefined,
      userNote: undefined,
    };
    const result = exportToCSV([entry]);
    expect(result.content).toContain('hello');
    const lines = result.content.replace(/^﻿/, '').split('\n');
    expect(lines.length).toBe(2);
  });

  it('exports multiple entries correctly', () => {
    const entry2: WordEntry = { ...mockEntry, id: '2', word: 'world', proficiency: 3 };
    const result = exportToCSV([mockEntry, entry2]);
    const lines = result.content.replace(/^﻿/, '').split('\n');
    expect(lines.length).toBe(3);
    expect(lines[1]).toContain('hello');
    expect(lines[2]).toContain('world');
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

  it('filters by from timestamp', () => {
    const result = filterEntries([mockEntry], { from: 1500 });
    expect(result.length).toBe(0);
  });

  it('filters by to timestamp', () => {
    const result = filterEntries([mockEntry], { to: 500 });
    expect(result.length).toBe(0);
  });

  it('filters by minProficiency', () => {
    const result = filterEntries([mockEntry], { minProficiency: 3 });
    expect(result.length).toBe(0);
  });

  it('filters by maxProficiency', () => {
    const result = filterEntries([mockEntry], { maxProficiency: 1 });
    expect(result.length).toBe(0);
  });

  it('returns all entries when no filter is provided', () => {
    const result = filterEntries([mockEntry]);
    expect(result.length).toBe(1);
  });
});
