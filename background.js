import {
  analyzeTabsWithAI,
  applyChromeTabGroups,
  areChromeTabGroupsAlreadySynced,
  collectAnalyzableTabs,
  extractTabData,
  filterToExistingWindowTabs,
  isAnalyzableUrl,
  loadCustomDomainRules,
  readStoredSettings
} from './engine.js';

const AUTO_SUSPEND_ALARM = 'smartTabAutoSuspendAlarm';
const TAB_ACTIVITY_STORAGE_KEY = 'smartTabLastActiveMapV1';

let isSilentGrouping = false;

function configureSidePanelBehavior() {
  if (!chrome.sidePanel?.setPanelBehavior) return;
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(console.error);
}

function notifySidePanel(payload) {
  try {
    const promise = chrome.runtime.sendMessage(payload);
    if (promise && typeof promise.catch === 'function') {
      promise.catch(() => {});
    }
  } catch {
    // Ignore when side panel is closed
  }
}

function notifyTabsChanged() {
  notifySidePanel({ type: 'TABS_CHANGED' });
}

function showDesktopNotification(title, message) {
  if (!chrome.notifications?.create) return;
  const id = `std-${Date.now()}`;
  chrome.notifications.create(id, {
    type: 'basic',
    iconUrl: chrome.runtime.getURL('icons/icon128.png'),
    title,
    message
  });
}

async function readTabActivityMap() {
  try {
    const storageArea = chrome.storage.session || chrome.storage.local;
    const stored = await storageArea.get([TAB_ACTIVITY_STORAGE_KEY]);
    const raw = stored[TAB_ACTIVITY_STORAGE_KEY];
    return raw && typeof raw === 'object' ? { ...raw } : {};
  } catch {
    return {};
  }
}

async function writeTabActivityMap(map) {
  try {
    const storageArea = chrome.storage.session || chrome.storage.local;
    await storageArea.set({ [TAB_ACTIVITY_STORAGE_KEY]: map });
  } catch {
    // Ignore session storage errors
  }
}

async function touchTabActivity(tabId) {
  if (typeof tabId !== 'number' || tabId < 0) return;
  const map = await readTabActivityMap();
  map[String(tabId)] = Date.now();
  await writeTabActivityMap(map);
}

async function removeTabActivity(tabId) {
  if (typeof tabId !== 'number') return;
  const map = await readTabActivityMap();
  if (Object.prototype.hasOwnProperty.call(map, String(tabId))) {
    delete map[String(tabId)];
    await writeTabActivityMap(map);
  }
}

async function seedOpenTabsActivity() {
  try {
    const tabs = await chrome.tabs.query({});
    const map = await readTabActivityMap();
    const now = Date.now();
    let changed = false;

    for (const tab of tabs) {
      if (typeof tab.id !== 'number') continue;
      const key = String(tab.id);
      if (!map[key] || tab.active) {
        map[key] = now;
        changed = true;
      }
    }

    if (changed) {
      await writeTabActivityMap(map);
    }
  } catch {
    // Ignore startup seeding errors
  }
}

function ensureAutoSuspendAlarm() {
  if (!chrome.alarms?.create) return;
  chrome.alarms.create(AUTO_SUSPEND_ALARM, { periodInMinutes: 1 });
}

async function runAutoSuspendCheck() {
  const settings = await readStoredSettings();
  if (!settings.autoSuspendEnabled) return;

  const thresholdMs = (settings.autoSuspendMinutes || 30) * 60 * 1000;
  const now = Date.now();

  try {
    const [tabs, activityMap] = await Promise.all([chrome.tabs.query({}), readTabActivityMap()]);
    let discardedAny = false;
    let mapChanged = false;
    const liveIds = new Set();

    for (const tab of tabs) {
      if (typeof tab.id !== 'number') continue;
      const key = String(tab.id);
      liveIds.add(key);

      if (tab.active) {
        activityMap[key] = now;
        mapChanged = true;
        continue;
      }

      if (!activityMap[key]) {
        activityMap[key] = now;
        mapChanged = true;
        continue;
      }

      if (tab.pinned || tab.audible || tab.discarded || !isAnalyzableUrl(tab.url)) {
        continue;
      }

      if (now - activityMap[key] >= thresholdMs) {
        try {
          await chrome.tabs.discard(tab.id);
          discardedAny = true;
        } catch {
          // Some tabs cannot be discarded by Chrome
        }
      }
    }

    for (const key of Object.keys(activityMap)) {
      if (!liveIds.has(key)) {
        delete activityMap[key];
        mapChanged = true;
      }
    }

    if (mapChanged) {
      await writeTabActivityMap(activityMap);
    }
    if (discardedAny) {
      notifyTabsChanged();
    }
  } catch {
    // Ignore periodic suspend errors
  }
}

async function handleSilentGroupCommand() {
  if (isSilentGrouping) {
    showDesktopNotification('Smart Tab Digest', 'Sekmeler şu an gruplanıyor, lütfen bekleyin.');
    return;
  }

  isSilentGrouping = true;

  try {
    const [settings, customDomainRules, focusedWindow] = await Promise.all([
      readStoredSettings(),
      loadCustomDomainRules(),
      chrome.windows.getLastFocused()
    ]);

    if (!settings.apiKey) {
      showDesktopNotification(
        'Smart Tab Digest',
        'Lütfen önce yan paneldeki Ayarlar bölümünden API anahtarınızı kaydedin.'
      );
      return;
    }

    const windowId = focusedWindow?.id;
    const { eligibleTabs } = await collectAnalyzableTabs(windowId);

    if (eligibleTabs.length === 0) {
      showDesktopNotification('Smart Tab Digest', 'Gruplanacak uygun sekme bulunamadı.');
      return;
    }

    const extractedTabs = await Promise.all(eligibleTabs.map((tab) => extractTabData(tab)));
    const { groups: analyzedGroups, usedCacheOnly } = await analyzeTabsWithAI(extractedTabs, settings, {
      forceRefresh: false,
      customDomainRules
    });

    const activeGroups = await filterToExistingWindowTabs(analyzedGroups, windowId);
    if (activeGroups.length === 0) {
      showDesktopNotification('Smart Tab Digest', 'Gruplanacak uygun sekme bulunamadı.');
      return;
    }

    const alreadySynced = usedCacheOnly && (await areChromeTabGroupsAlreadySynced(activeGroups, windowId));
    if (alreadySynced) {
      notifySidePanel({ type: 'DIGEST_UPDATED', groups: activeGroups });
      showDesktopNotification(
        'Smart Tab Digest',
        'Gruplanacak yeni sekme yok. Tüm sekmeler zaten güncel gruplarında.'
      );
      return;
    }

    const result = await applyChromeTabGroups(activeGroups, { windowId });
    notifySidePanel({ type: 'DIGEST_UPDATED', groups: activeGroups });

    if (!result.succeeded || result.groupCount === 0) {
      showDesktopNotification(
        'Smart Tab Digest',
        'Sekmeler analiz edildi ancak bazı Chrome grupları oluşturulamadı.'
      );
      return;
    }

    showDesktopNotification(
      'Smart Tab Digest',
      `${result.groupedTabCount} sekme ${result.groupCount} gruba ayrıldı.`
    );
  } catch (error) {
    showDesktopNotification(
      'Smart Tab Digest',
      error?.message || 'Sekmeler arka planda gruplanırken bir hata oluştu.'
    );
  } finally {
    isSilentGrouping = false;
  }
}

configureSidePanelBehavior();
ensureAutoSuspendAlarm();
seedOpenTabsActivity();

chrome.runtime.onInstalled.addListener(() => {
  configureSidePanelBehavior();
  ensureAutoSuspendAlarm();
  seedOpenTabsActivity();
});

chrome.runtime.onStartup?.addListener(() => {
  configureSidePanelBehavior();
  ensureAutoSuspendAlarm();
  seedOpenTabsActivity();
});

chrome.alarms?.onAlarm.addListener((alarm) => {
  if (alarm?.name === AUTO_SUSPEND_ALARM) {
    runAutoSuspendCheck();
  }
});

chrome.commands?.onCommand.addListener((command) => {
  if (command === 'silent-group-tabs') {
    handleSilentGroupCommand();
  }
});

chrome.tabs.onActivated.addListener(({ tabId }) => {
  touchTabActivity(tabId);
});

chrome.tabs.onCreated.addListener((tab) => {
  if (typeof tab?.id === 'number') {
    touchTabActivity(tab.id);
  }
  notifyTabsChanged();
});

chrome.tabs.onRemoved.addListener((tabId) => {
  removeTabActivity(tabId);
  notifyTabsChanged();
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (tab?.active) {
    touchTabActivity(tabId);
  }
  if (changeInfo.discarded !== undefined) {
    notifySidePanel({ type: 'TAB_DISCARD_CHANGED', tabId, discarded: Boolean(changeInfo.discarded) });
  }
  notifyTabsChanged();
});

chrome.tabs.onAttached?.addListener(notifyTabsChanged);
chrome.tabs.onDetached?.addListener(notifyTabsChanged);
