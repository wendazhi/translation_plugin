import { getSelectedText, getSelectionCoords } from './selection';
import { createTooltip, createSentenceTooltip, createTriggerIcon, createLoadingTooltip, removeTooltip } from './tooltip';
import type { WordEntry } from '@translation-plugin/shared-types';

let lastWord = '';
let lastCoords: { x: number; y: number } | null = null;

function isChinese(text: string): boolean {
  return /[一-鿿]/.test(text);
}

function isSingleWord(text: string): boolean {
  const trimmed = text.trim();
  if (trimmed.split(/\s+/).length !== 1) return false;
  return /^[a-zA-Z]+$/.test(trimmed);
}

document.addEventListener('mouseup', (e) => {
  const target = e.target as HTMLElement | null;
  if (target?.id === 'translation-plugin-tooltip-host') {
    return;
  }

  const text = getSelectedText();
  if (!text) {
    removeTooltip();
    return;
  }
  const trimmed = text.trim();
  if (!trimmed) {
    removeTooltip();
    return;
  }
  lastWord = trimmed;

  const selectionCoords = getSelectionCoords();
  const mouseCoords = { x: e.clientX + window.scrollX, y: e.clientY + window.scrollY };
  const coords = selectionCoords || mouseCoords;
  lastCoords = coords;

  const wordMode = isSingleWord(trimmed);
  const chinese = isChinese(trimmed);

  createTriggerIcon(coords.x, coords.y, () => {
    const tooltipCoords = lastCoords || coords;
    createLoadingTooltip(tooltipCoords.x, tooltipCoords.y);

    if (wordMode) {
      const word = trimmed.toLowerCase().replace(/[^a-z]/g, '');
      chrome.runtime.sendMessage({ type: 'QUERY_WORD', word }, (response) => {
        if (chrome.runtime.lastError) {
          console.error('[Content] QUERY_WORD error:', chrome.runtime.lastError);
          return;
        }
        if (response?.type === 'QUICK_RESULT' && response.entry) {
          createTooltip(tooltipCoords.x, tooltipCoords.y, response.entry as WordEntry);
        }
      });
    } else {
      const sourceLang = chinese ? 'zh' : 'en';
      chrome.runtime.sendMessage({ type: 'TRANSLATE_SENTENCE', text: trimmed, sourceLang }, (response) => {
        if (chrome.runtime.lastError) {
          console.error('[Content] TRANSLATE_SENTENCE error:', chrome.runtime.lastError);
          return;
        }
        const entry = response.entry as WordEntry;
        if (response?.type === 'QUICK_RESULT' && response.entry) {
          createSentenceTooltip(tooltipCoords.x, tooltipCoords.y, entry, {
            onWordClick: (word: string) => {
              console.log('[Content] Difficult word clicked:', word);
              removeTooltip();
              createLoadingTooltip(tooltipCoords.x, tooltipCoords.y);
              chrome.runtime.sendMessage({ type: 'QUERY_WORD', word }, (wordResponse) => {
                if (chrome.runtime.lastError) {
                  console.error('[Content] QUERY_WORD error:', chrome.runtime.lastError);
                  removeTooltip();
                  return;
                }
                if (wordResponse?.type === 'QUICK_RESULT' && wordResponse.entry) {
                  createTooltip(tooltipCoords.x, tooltipCoords.y, wordResponse.entry as WordEntry);
                } else {
                  removeTooltip();
                }
              });
            },
          });
        }
      });
    }
  });
});

// Close tooltip when clicking outside
document.addEventListener('mousedown', (e) => {
  const host = document.getElementById('translation-plugin-tooltip-host');
  if (!host) return;
  const path = e.composedPath();
  if (path.includes(host)) return;
  removeTooltip();
});
