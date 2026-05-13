import { getSelectedText, getSelectionCoords } from './selection';
import { createTooltip, removeTooltip, updateTooltipPosition } from './tooltip';

let lastWord = '';
let lastWordId = '';

document.addEventListener('mouseup', async () => {
  const text = getSelectedText();
  if (!text || text.split(/\s+/).length > 5) {
    removeTooltip();
    return;
  }
  const word = text.toLowerCase().replace(/[^a-z]/g, '');
  if (!word) {
    removeTooltip();
    return;
  }
  lastWord = word;
  const coords = getSelectionCoords();
  if (!coords) return;

  chrome.runtime.sendMessage({ type: 'QUERY_WORD', word }, (response) => {
    if (chrome.runtime.lastError) {
      console.error(chrome.runtime.lastError);
      return;
    }
    if (response?.type === 'QUICK_RESULT') {
      lastWordId = response.wordId;
      createTooltip(coords.x, coords.y, response.preview, () => {
        chrome.runtime.sendMessage({ type: 'OPEN_SIDEPANEL', wordId: lastWordId });
        chrome.sidePanel?.open({ windowId: chrome.windows.WINDOW_ID_CURRENT });
      });
    } else {
      createTooltip(coords.x, coords.y, { word: lastWord, meanings: ['(new word)'], wordId: '' }, () => {
        chrome.sidePanel?.open({ windowId: chrome.windows.WINDOW_ID_CURRENT });
      });
    }
  });
});

document.addEventListener('scroll', () => {
  removeTooltip();
});
