import JSZip from 'jszip';
import type { WordEntry } from '@translation-plugin/shared-types';

function escapeHTML(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function escapeField(str: string): string {
  return str.replace(/\n/g, '<br>').replace(/"/g, '""');
}

export async function exportToAnki(entries: WordEntry[]): Promise<Blob> {
  const zip = new JSZip();
  // TODO: add media support when audio/images are integrated
  const media: string[] = [];

  const now = new Date();
  const dateStr = now.toISOString().split('T')[0];
  const deckName = `TranslationPlugin::Imported_${dateStr}`;
  const deckId = Math.floor(Date.now() / 1000);

  const models = [
    {
      modelId: 1607392319,
      modelName: 'TranslationPluginModel',
      fields: ['Front', 'Back'],
      templates: [
        {
          name: 'Card 1',
          qfmt: '{{Front}}',
          afmt: '{{FrontSide}}\n\n<hr id=answer>\n\n{{Back}}',
        },
      ],
      css: '.card { font-family: arial; font-size: 20px; text-align: center; color: black; background-color: white; }',
    },
  ];

  const notes = entries.filter((e) => !e.isDeleted).map((e) => {
    const front = `${e.word}\n${e.dictionary?.phonetic || ''}`;
    const meaningsStr = e.dictionary?.meanings
      ?.filter((m) => m.definitions && m.definitions.length > 0)
      ?.map((m) => `<b>${escapeHTML(m.partOfSpeech)}</b>: ${escapeHTML(m.definitions[0].definition)}`)
      ?.join('<br>') || '';
    const etymologyStr = e.etymology
      ? `<b>词根</b>: ${escapeHTML(e.etymology.root)} (${escapeHTML(e.etymology.rootMeaning)})`
      : '';
    const llmStr = e.llmAnalysis?.translatedText
      ? `<b>翻译</b>: ${escapeHTML(e.llmAnalysis.translatedText)}`
      : '';
    const noteStr = e.userNote ? `<b>笔记</b>: ${escapeHTML(e.userNote)}` : '';
    const backParts = [meaningsStr, etymologyStr, llmStr, noteStr].filter(Boolean);
    const back = backParts.join('<br><br>');
    return {
      guid: e.id,
      modelId: 1607392319,
      fields: [escapeField(front), escapeField(back)],
      tags: e.tags,
    };
  });

  const collection = {
    decks: {
      [deckId]: {
        id: deckId,
        name: deckName,
        desc: '',
      },
    },
    models,
    notes,
  };

  zip.file('collection.json', JSON.stringify(collection, null, 2));
  zip.file('media', JSON.stringify(media));

  return zip.generateAsync({ type: 'blob' });
}
