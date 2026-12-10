function configureSidePanelBehavior() {
  if (!chrome.sidePanel?.setPanelBehavior) return;
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(console.error);
}

function notifyTabsChanged() {
  try {
    const promise = chrome.runtime.sendMessage({ type: 'TABS_CHANGED' });
    if (promise && typeof promise.catch === 'function') {
      promise.catch(() => {});
    }
  } catch {
    // Ignore when no receiver is listening
  }
}

configureSidePanelBehavior();

chrome.runtime.onInstalled.addListener(configureSidePanelBehavior);
chrome.runtime.onStartup?.addListener(configureSidePanelBehavior);

chrome.tabs.onCreated.addListener(notifyTabsChanged);
chrome.tabs.onRemoved.addListener(notifyTabsChanged);
chrome.tabs.onUpdated.addListener(notifyTabsChanged);
chrome.tabs.onAttached?.addListener(notifyTabsChanged);
chrome.tabs.onDetached?.addListener(notifyTabsChanged);
