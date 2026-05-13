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
  historyList.innerHTML = '';
  recent.forEach((w: any) => {
    const li = document.createElement('li');
    li.dataset.id = w.id;
    li.textContent = w.word;
    li.addEventListener('click', () => {
      chrome.runtime.sendMessage({ type: 'OPEN_SIDEPANEL', wordId: li.dataset.id });
      chrome.sidePanel.open({ windowId: chrome.windows.WINDOW_ID_CURRENT });
    });
    historyList.appendChild(li);
  });
}

loadHistory();
