import { handleContentMessage, handleUIMessage } from './router';

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  Promise.resolve()
    .then(async () => {
      if (message.type === 'QUERY_WORD' || message.type === 'OPEN_SIDEPANEL') {
        return handleContentMessage(message);
      }
      return handleUIMessage(message);
    })
    .then((result) => sendResponse(result))
    .catch((err) => sendResponse({ error: err.message }));
  return true;
});
