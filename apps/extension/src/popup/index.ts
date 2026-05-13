const searchInput = document.getElementById('search') as HTMLInputElement;
const historyList = document.getElementById('history') as HTMLUListElement;

searchInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && searchInput.value.trim()) {
    chrome.runtime.sendMessage({ type: 'QUERY_WORD', word: searchInput.value.trim() });
    window.close();
  }
});

async function loadHistory() {
  const res = await chrome.runtime.sendMessage({ type: 'SEARCH_WORDS', query: '' });
  if (!res || !Array.isArray(res)) return;
  const recent = res.slice(0, 5);
  historyList.innerHTML = recent.map((w: any) => `<li data-id="${w.id}">${w.word}</li>`).join('');
  historyList.querySelectorAll('li').forEach((li) => {
    li.addEventListener('click', () => {
      chrome.runtime.sendMessage({ type: 'OPEN_SIDEPANEL', wordId: li.dataset.id });
      chrome.sidePanel.open({ windowId: chrome.windows.WINDOW_ID_CURRENT });
    });
  });
}

loadHistory();
