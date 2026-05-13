import type { WordEntry, ExportFilter } from '@translation-plugin/shared-types';

export function exportToJSON(entries: WordEntry[]): { content: string; mime: string } {
  const data = entries.filter((e) => !e.isDeleted);
  return {
    content: JSON.stringify(data, null, 2),
    mime: 'application/json',
  };
}

function escapeCSVCell(value: string): string {
  let str = String(value).replace(/"/g, '""');
  if (/^[\t\r=+@-]/.test(str)) {
    str = "'" + str;
  }
  str = str.replace(/\r?\n/g, ' ');
  return `"${str}"`;
}

export function exportToCSV(entries: WordEntry[]): { content: string; mime: string } {
  const data = entries.filter((e) => !e.isDeleted);
  const headers = ['word', 'phonetic', 'meanings', 'root', 'originLanguage', 'translatedText', 'tags', 'proficiency', 'isFavorite', 'userNote'];
  const rows = data.map((e) => [
    e.word,
    e.dictionary?.phonetic || '',
    e.dictionary?.meanings.map((m) => `${m.partOfSpeech}: ${m.definitions[0]?.definition}`).join('; ') || '',
    e.etymology?.root || '',
    e.etymology?.originLanguage || '',
    e.llmAnalysis?.translatedText || '',
    e.tags.join(', '),
    String(e.proficiency),
    String(e.isFavorite),
    e.userNote || '',
  ]);
  const csv = [headers.join(','), ...rows.map((r) => r.map((c) => escapeCSVCell(c)).join(','))].join('\n');
  return {
    content: '﻿' + csv,
    mime: 'text/csv; charset=utf-8',
  };
}

export function filterEntries(entries: WordEntry[], filter?: ExportFilter): WordEntry[] {
  if (!filter) return entries;
  return entries.filter((e) => {
    if (filter.from && e.timestamp < filter.from) return false;
    if (filter.to && e.timestamp > filter.to) return false;
    if (filter.tags && filter.tags.length > 0 && !filter.tags.some((t) => e.tags.includes(t))) return false;
    if (filter.minProficiency !== undefined && e.proficiency < filter.minProficiency) return false;
    if (filter.maxProficiency !== undefined && e.proficiency > filter.maxProficiency) return false;
    return true;
  });
}
