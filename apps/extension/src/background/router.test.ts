import { describe, it, expect, vi, beforeEach } from 'vitest';
import { handleContentMessage, handleUIMessage } from './router';
import { openDB } from '../storage/db';

describe('handleContentMessage', () => {
  beforeEach(async () => {
    const db = await openDB();
    db.close();
    indexedDB.deleteDatabase('TranslationPluginDB');
  });

  it('returns undefined for unknown word', async () => {
    const result = await handleContentMessage({ type: 'QUERY_WORD', word: 'unknownword123' });
    expect(result).toBeUndefined();
  });
});

describe('handleUIMessage', () => {
  it('returns undefined config initially', async () => {
    const result = await handleUIMessage({ type: 'GET_CONFIG' });
    expect(result).toBeUndefined();
  });
});
