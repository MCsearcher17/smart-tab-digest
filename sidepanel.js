import {
  CANONICAL_CATEGORY_NAMES,
  CATEGORY_COLOR_MAP,
  DEFAULT_SETTINGS,
  SELECTABLE_GEMINI_MODELS,
  WORKSPACES_LOCAL_KEY,
  WORKSPACES_SYNC_KEY,
  analyzeTabsWithAI,
  applyChromeTabGroups,
  areChromeTabGroupsAlreadySynced,
  buildTabCacheKey,
  collectAnalyzableTabs,
  extractHostname,
  extractTabData,
  filterToExistingWindowTabs,
  getCategoryColor,
  groupClassifiedTabs,
  isAnalyzableUrl,
  isMultiPurposeHost,
  loadCustomDomainRules,
  loadDigestCache,
  normalizeColor,
  readStoredSettings,
  saveCustomDomainRule,
  saveDigestCache
} from './engine.js';

const FALLBACK_FAVICON_URI =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#64748b" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
      '<circle cx="12" cy="12" r="10"/>' +
      '<line x1="2" y1="12" x2="22" y2="12"/>' +
      '<path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>' +
    '</svg>'
  );

let currentSettings = { ...DEFAULT_SETTINGS };
let customDomainRules = {};
let currentGroups = [];
const extensionCreatedGroupIds = new Set();
let isAnalyzing = false;
let toastTimer = null;
let badgeTimer = null;
let statusTimer = null;
let workspaceStatusTimer = null;

const elements = {};

function cacheElements() {
  elements.settingsToggleBtn = document.getElementById('settings-toggle-btn');
  elements.settingsPanel = document.getElementById('settings-panel');
  elements.closeSettingsBtn = document.getElementById('close-settings-btn');

  elements.workspacesToggleBtn = document.getElementById('workspaces-toggle-btn');
  elements.workspacesPanel = document.getElementById('workspaces-panel');
  elements.closeWorkspacesBtn = document.getElementById('close-workspaces-btn');
  elements.workspaceNameInput = document.getElementById('workspace-name-input');
  elements.workspaceStorageSelect = document.getElementById('workspace-storage-select');
  elements.saveWorkspaceBtn = document.getElementById('save-workspace-btn');
  elements.workspaceStatus = document.getElementById('workspace-status');
  elements.workspacesList = document.getElementById('workspaces-list');

  elements.mainContent = document.getElementById('main-content');
  elements.providerSelect = document.getElementById('provider-select');
  elements.apiKeyInput = document.getElementById('api-key-input');
  elements.geminiFields = document.getElementById('gemini-fields');
  elements.geminiModelSelect = document.getElementById('gemini-model-select');
  elements.openaiFields = document.getElementById('openai-fields');
  elements.endpointInput = document.getElementById('endpoint-input');
  elements.modelInput = document.getElementById('model-input');
  elements.autoSuspendToggle = document.getElementById('auto-suspend-toggle');
  elements.autoSuspendMinutesField = document.getElementById('auto-suspend-minutes-field');
  elements.autoSuspendMinutes = document.getElementById('auto-suspend-minutes');
  elements.saveSettingsBtn = document.getElementById('save-settings-btn');
  elements.settingsStatus = document.getElementById('settings-status');

  elements.copyMarkdownBtn = document.getElementById('copy-markdown-btn');
  elements.ungroupAllBtn = document.getElementById('ungroup-all-btn');
  elements.analyzeBtn = document.getElementById('analyze-btn');
  elements.forceRefreshBtn = document.getElementById('force-refresh-btn');
  elements.tabCountBadge = document.getElementById('tab-count-badge');

  elements.alertBox = document.getElementById('alert-box');
  elements.alertMessage = document.getElementById('alert-message');
  elements.alertCloseBtn = document.getElementById('alert-close-btn');

  elements.loadingState = document.getElementById('loading-state');
  elements.loadingText = document.getElementById('loading-text');
  elements.emptyState = document.getElementById('empty-state');
  elements.resultsContainer = document.getElementById('results-container');
  elements.toast = document.getElementById('toast');
}

function showElement(el) {
  if (!el) return;
  el.hidden = false;
  el.classList.remove('hidden');
}

function hideElement(el) {
  if (!el) return;
  el.hidden = true;
  el.classList.add('hidden');
}

function isElementHidden(el) {
  if (!el) return true;
  return el.hidden || el.classList.contains('hidden') || getComputedStyle(el).display === 'none';
}

function showAlert(message, type = 'error') {
  if (!elements.alertBox || !elements.alertMessage) return;
  elements.alertBox.classList.remove('alert-error', 'alert-warning', 'alert-info');
  elements.alertBox.classList.add(`alert-${type}`);
  elements.alertMessage.textContent = message;
  showElement(elements.alertBox);
}

function hideAlert() {
  if (!elements.alertBox) return;
  hideElement(elements.alertBox);
  if (elements.alertMessage) {
    elements.alertMessage.textContent = '';
  }
}

function showToast(message) {
  if (!elements.toast) return;
  if (toastTimer) clearTimeout(toastTimer);
  elements.toast.textContent = message;
  showElement(elements.toast);
  elements.toast.classList.add('show');
  toastTimer = setTimeout(() => {
    elements.toast.classList.remove('show');
    hideElement(elements.toast);
    toastTimer = null;
  }, 3000);
}

function setSettingsStatus(message, isError = false) {
  if (!elements.settingsStatus) return;
  if (statusTimer) {
    clearTimeout(statusTimer);
    statusTimer = null;
  }
  elements.settingsStatus.textContent = message;
  elements.settingsStatus.style.color = isError ? 'var(--danger)' : '';
  elements.settingsStatus.classList.toggle('error', isError);
  elements.settingsStatus.classList.toggle('success', !isError);

  if (message && !isError) {
    statusTimer = setTimeout(() => {
      elements.settingsStatus.textContent = '';
      elements.settingsStatus.style.color = '';
      elements.settingsStatus.classList.remove('success', 'error');
      statusTimer = null;
    }, 4000);
  }
}

function setWorkspaceStatus(message, isError = false) {
  if (!elements.workspaceStatus) return;
  if (workspaceStatusTimer) {
    clearTimeout(workspaceStatusTimer);
    workspaceStatusTimer = null;
  }
  elements.workspaceStatus.textContent = message;
  elements.workspaceStatus.style.color = isError ? 'var(--danger)' : '';

  if (message && !isError) {
    workspaceStatusTimer = setTimeout(() => {
      elements.workspaceStatus.textContent = '';
      elements.workspaceStatus.style.color = '';
      workspaceStatusTimer = null;
    }, 3500);
  }
}

function openSettingsPanel() {
  hideElement(elements.workspacesPanel);
  elements.workspacesToggleBtn?.setAttribute('aria-expanded', 'false');
  showElement(elements.settingsPanel);
  hideElement(elements.mainContent);
  elements.settingsToggleBtn?.setAttribute('aria-expanded', 'true');
}

function closeSettingsPanel() {
  hideElement(elements.settingsPanel);
  elements.settingsToggleBtn?.setAttribute('aria-expanded', 'false');
  if (isElementHidden(elements.workspacesPanel)) {
    showElement(elements.mainContent);
  }
}

function toggleSettingsPanel() {
  if (isElementHidden(elements.settingsPanel)) {
    openSettingsPanel();
  } else {
    closeSettingsPanel();
  }
}

async function openWorkspacesPanel() {
  hideElement(elements.settingsPanel);
  elements.settingsToggleBtn?.setAttribute('aria-expanded', 'false');
  showElement(elements.workspacesPanel);
  hideElement(elements.mainContent);
  elements.workspacesToggleBtn?.setAttribute('aria-expanded', 'true');
  await renderWorkspacesList();
}

function closeWorkspacesPanel() {
  hideElement(elements.workspacesPanel);
  elements.workspacesToggleBtn?.setAttribute('aria-expanded', 'false');
  if (isElementHidden(elements.settingsPanel)) {
    showElement(elements.mainContent);
  }
}

function toggleWorkspacesPanel() {
  if (isElementHidden(elements.workspacesPanel)) {
    openWorkspacesPanel();
  } else {
    closeWorkspacesPanel();
  }
}

function updateProviderFields() {
  if (!elements.providerSelect) return;
  const isOpenAI = elements.providerSelect.value === 'openai';
  if (isOpenAI) {
    showElement(elements.openaiFields);
    hideElement(elements.geminiFields);
  } else {
    hideElement(elements.openaiFields);
    showElement(elements.geminiFields);
  }
}

function updateAutoSuspendFields() {
  if (!elements.autoSuspendToggle || !elements.autoSuspendMinutesField) return;
  if (elements.autoSuspendToggle.checked) {
    showElement(elements.autoSuspendMinutesField);
  } else {
    hideElement(elements.autoSuspendMinutesField);
  }
}

async function loadSettings() {
  currentSettings = await readStoredSettings();

  if (elements.providerSelect) elements.providerSelect.value = currentSettings.provider;
  if (elements.apiKeyInput) elements.apiKeyInput.value = currentSettings.apiKey;
  if (elements.geminiModelSelect) elements.geminiModelSelect.value = currentSettings.geminiModel;
  if (elements.endpointInput) elements.endpointInput.value = currentSettings.endpoint;
  if (elements.modelInput) elements.modelInput.value = currentSettings.model;
  if (elements.autoSuspendToggle) elements.autoSuspendToggle.checked = currentSettings.autoSuspendEnabled;
  if (elements.autoSuspendMinutes) {
    elements.autoSuspendMinutes.value = String(currentSettings.autoSuspendMinutes);
  }

  updateProviderFields();
  updateAutoSuspendFields();

  if (!currentSettings.apiKey) {
    openSettingsPanel();
  } else {
    closeSettingsPanel();
  }
}

function isValidHttpUrl(value) {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

async function saveSettings() {
  const rawProvider = elements.providerSelect?.value;
  const provider = ['gemini', 'vertex', 'openai'].includes(rawProvider) ? rawProvider : 'gemini';
  const apiKey = elements.apiKeyInput?.value.trim() || '';
  const rawGeminiModel = elements.geminiModelSelect?.value;
  const geminiModel = SELECTABLE_GEMINI_MODELS.includes(rawGeminiModel)
    ? rawGeminiModel
    : DEFAULT_SETTINGS.geminiModel;
  const endpoint = elements.endpointInput?.value.trim() || DEFAULT_SETTINGS.endpoint;
  const model = elements.modelInput?.value.trim() || DEFAULT_SETTINGS.model;
  const autoSuspendEnabled = Boolean(elements.autoSuspendToggle?.checked);
  const parsedMinutes = Number(elements.autoSuspendMinutes?.value);
  const autoSuspendMinutes = [15, 30, 60, 120].includes(parsedMinutes)
    ? parsedMinutes
    : DEFAULT_SETTINGS.autoSuspendMinutes;

  if (!apiKey) {
    setSettingsStatus('Lütfen geçerli bir API anahtarı girin.', true);
    elements.apiKeyInput?.focus();
    return;
  }

  if (provider === 'openai' && !isValidHttpUrl(endpoint)) {
    setSettingsStatus('Lütfen geçerli bir API uç noktası (http/https URL) girin.', true);
    elements.endpointInput?.focus();
    return;
  }

  const nextSettings = {
    provider,
    apiKey,
    geminiModel,
    endpoint,
    model,
    autoSuspendEnabled,
    autoSuspendMinutes
  };

  try {
    await chrome.storage.local.set(nextSettings);
    currentSettings = nextSettings;
    if (elements.geminiModelSelect) elements.geminiModelSelect.value = geminiModel;
    if (elements.endpointInput) elements.endpointInput.value = endpoint;
    if (elements.modelInput) elements.modelInput.value = model;
    setSettingsStatus('Ayarlar başarıyla kaydedildi.', false);
    hideAlert();
  } catch {
    setSettingsStatus('Ayarlar kaydedilirken bir hata oluştu.', true);
  }
}

async function loadAllWorkspaces() {
  const results = [];
  try {
    const localData = await chrome.storage.local.get([WORKSPACES_LOCAL_KEY]);
    if (Array.isArray(localData[WORKSPACES_LOCAL_KEY])) {
      for (const ws of localData[WORKSPACES_LOCAL_KEY]) {
        results.push({ ...ws, storage: 'local' });
      }
    }
  } catch {
    // Ignore local read errors
  }

  try {
    if (chrome.storage.sync) {
      const syncData = await chrome.storage.sync.get([WORKSPACES_SYNC_KEY]);
      if (Array.isArray(syncData[WORKSPACES_SYNC_KEY])) {
        for (const ws of syncData[WORKSPACES_SYNC_KEY]) {
          results.push({ ...ws, storage: 'sync' });
        }
      }
    }
  } catch {
    // Ignore sync read errors
  }

  return results.sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0));
}

async function buildLiveSnapshotGroups() {
  if (currentGroups.length > 0) {
    return currentGroups.map((group) => ({
      category: group.category,
      color: normalizeColor(group.color),
      tabs: group.tabs.map((tab) => ({
        title: tab.title || tab.url,
        url: tab.url,
        summary: tab.summary || ''
      }))
    }));
  }

  const [tabs, tabGroups] = await Promise.all([
    chrome.tabs.query({ currentWindow: true }),
    chrome.tabGroups?.query
      ? chrome.tabGroups.query({ windowId: chrome.windows.WINDOW_ID_CURRENT })
      : Promise.resolve([])
  ]);

  const groupMetaById = new Map(tabGroups.map((g) => [g.id, g]));
  const groupedMap = new Map();

  for (const tab of tabs) {
    if (!isAnalyzableUrl(tab.url)) continue;
    const meta = typeof tab.groupId === 'number' && tab.groupId >= 0 ? groupMetaById.get(tab.groupId) : null;
    const category = meta?.title?.trim() || 'Genel';
    const color = normalizeColor(meta?.color || getCategoryColor(category));

    if (!groupedMap.has(category)) {
      groupedMap.set(category, { category, color, tabs: [] });
    }
    groupedMap.get(category).tabs.push({
      title: tab.title || tab.url,
      url: tab.url,
      summary: ''
    });
  }

  return Array.from(groupedMap.values());
}

async function handleSaveWorkspace() {
  const name = elements.workspaceNameInput?.value.trim() || '';
  const storageType = elements.workspaceStorageSelect?.value === 'sync' ? 'sync' : 'local';

  if (!name) {
    setWorkspaceStatus('Lütfen bir çalışma alanı adı girin.', true);
    elements.workspaceNameInput?.focus();
    return;
  }

  const snapshotGroups = await buildLiveSnapshotGroups();
  const totalTabs = snapshotGroups.reduce((acc, g) => acc + g.tabs.length, 0);

  if (totalTabs === 0) {
    setWorkspaceStatus('Kaydedilecek açık web sekmesi bulunamadı.', true);
    return;
  }

  const workspace = {
    id: `ws-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name,
    savedAt: Date.now(),
    storage: storageType,
    groups:
      storageType === 'sync'
        ? snapshotGroups.map((g) => ({
            category: g.category,
            color: g.color,
            tabs: g.tabs.map((t) => ({ title: t.title.slice(0, 120), url: t.url, summary: '' }))
          }))
        : snapshotGroups
  };

  const storageArea = storageType === 'sync' ? chrome.storage.sync : chrome.storage.local;
  const storageKey = storageType === 'sync' ? WORKSPACES_SYNC_KEY : WORKSPACES_LOCAL_KEY;

  try {
    const existing = await storageArea.get([storageKey]);
    const list = Array.isArray(existing[storageKey]) ? existing[storageKey] : [];
    const nextList = [workspace, ...list.filter((item) => item.name !== name)];
    await storageArea.set({ [storageKey]: nextList });
    if (elements.workspaceNameInput) elements.workspaceNameInput.value = '';
    setWorkspaceStatus(`"${name}" kaydedildi (${totalTabs} sekme).`, false);
    await renderWorkspacesList();
  } catch {
    setWorkspaceStatus(
      storageType === 'sync'
        ? 'Bulut (Sync) kota sınırı aşıldı. Yerel Hafıza seçeneğini deneyin.'
        : 'Çalışma alanı kaydedilirken bir hata oluştu.',
      true
    );
  }
}

async function handleRestoreWorkspace(workspace) {
  if (!workspace || !Array.isArray(workspace.groups) || workspace.groups.length === 0) return;

  try {
    const restoredGroups = [];

    for (const group of workspace.groups) {
      const createdTabs = [];
      for (const tab of group.tabs) {
        if (!isAnalyzableUrl(tab.url)) continue;
        try {
          const created = await chrome.tabs.create({ url: tab.url, active: false });
          createdTabs.push({
            tabId: created.id,
            title: tab.title || tab.url,
            url: tab.url,
            favIconUrl: created.favIconUrl || '',
            pinned: false,
            discarded: false,
            summary:
              tab.summary ||
              `"${workspace.name}" çalışma alanından geri yüklendi. Sayfa içeriği hazır olduğunda inceleyebilirsiniz.`
          });
        } catch {
          // Skip invalid URLs
        }
      }

      if (createdTabs.length > 0) {
        restoredGroups.push({
          category: group.category,
          color: normalizeColor(group.color || getCategoryColor(group.category)),
          tabs: createdTabs
        });
      }
    }

    if (restoredGroups.length === 0) {
      setWorkspaceStatus('Geri yüklenecek geçerli sekme bulunamadı.', true);
      return;
    }

    const result = await applyChromeTabGroups(restoredGroups, {
      trackGroupId: (id) => extensionCreatedGroupIds.add(id)
    });

    currentGroups = restoredGroups;
    renderGroups(currentGroups);
    closeWorkspacesPanel();
    scheduleTabCountUpdate();
    showToast(`"${workspace.name}" geri yüklendi (${result.groupedTabCount} sekme, ${result.groupCount} grup).`);
  } catch {
    setWorkspaceStatus('Çalışma alanı geri yüklenirken bir hata oluştu.', true);
  }
}

async function handleDeleteWorkspace(workspace) {
  const storageArea = workspace.storage === 'sync' ? chrome.storage.sync : chrome.storage.local;
  const storageKey = workspace.storage === 'sync' ? WORKSPACES_SYNC_KEY : WORKSPACES_LOCAL_KEY;

  try {
    const existing = await storageArea.get([storageKey]);
    const list = Array.isArray(existing[storageKey]) ? existing[storageKey] : [];
    const filtered = list.filter((item) => item.id !== workspace.id);
    await storageArea.set({ [storageKey]: filtered });
    setWorkspaceStatus(`"${workspace.name}" silindi.`, false);
    await renderWorkspacesList();
  } catch {
    setWorkspaceStatus('Çalışma alanı silinemedi.', true);
  }
}

async function renderWorkspacesList() {
  if (!elements.workspacesList) return;
  elements.workspacesList.replaceChildren();

  const workspaces = await loadAllWorkspaces();
  if (workspaces.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'workspaces-empty';
    empty.textContent = 'Henüz kayıtlı çalışma alanı yok. Yukarıdan mevcut sekmelerinizi kaydedebilirsiniz.';
    elements.workspacesList.appendChild(empty);
    return;
  }

  const fragment = document.createDocumentFragment();
  for (const ws of workspaces) {
    const card = document.createElement('article');
    card.className = 'workspace-card';

    const top = document.createElement('div');
    top.className = 'workspace-card-top';

    const nameEl = document.createElement('span');
    nameEl.className = 'workspace-name';
    nameEl.textContent = ws.name;
    nameEl.title = ws.name;

    const badge = document.createElement('span');
    badge.className = `workspace-storage-badge ${ws.storage === 'sync' ? 'is-sync' : 'is-local'}`;
    badge.textContent = ws.storage === 'sync' ? 'Bulut' : 'Yerel';

    top.appendChild(nameEl);
    top.appendChild(badge);

    const groupCount = Array.isArray(ws.groups) ? ws.groups.length : 0;
    const tabCount = Array.isArray(ws.groups)
      ? ws.groups.reduce((sum, g) => sum + (Array.isArray(g.tabs) ? g.tabs.length : 0), 0)
      : 0;
    const dateStr = ws.savedAt
      ? new Date(ws.savedAt).toLocaleString('tr-TR', { dateStyle: 'short', timeStyle: 'short' })
      : '';

    const meta = document.createElement('div');
    meta.className = 'workspace-meta';
    meta.textContent = `${groupCount} grup • ${tabCount} sekme${dateStr ? ` • ${dateStr}` : ''}`;

    const actions = document.createElement('div');
    actions.className = 'workspace-actions';

    const restoreBtn = document.createElement('button');
    restoreBtn.type = 'button';
    restoreBtn.className = 'workspace-restore-btn';
    restoreBtn.textContent = 'Geri Yükle';
    restoreBtn.addEventListener('click', () => handleRestoreWorkspace(ws));

    const deleteBtn = document.createElement('button');
    deleteBtn.type = 'button';
    deleteBtn.className = 'workspace-delete-btn';
    deleteBtn.textContent = 'Sil';
    deleteBtn.addEventListener('click', () => handleDeleteWorkspace(ws));

    actions.appendChild(restoreBtn);
    actions.appendChild(deleteBtn);

    card.appendChild(top);
    card.appendChild(meta);
    card.appendChild(actions);
    fragment.appendChild(card);
  }

  elements.workspacesList.appendChild(fragment);
}

async function updateTabCountBadge() {
  if (!elements.tabCountBadge) return;
  try {
    const tabs = await chrome.tabs.query({ currentWindow: true });
    const analyzableCount = tabs.filter((tab) => isAnalyzableUrl(tab.url)).length;

    if (tabs.length === 0) {
      elements.tabCountBadge.textContent = 'Açık sekme bulunamadı';
    } else if (analyzableCount === tabs.length) {
      elements.tabCountBadge.textContent = `${tabs.length} açık sekme analiz için hazır`;
    } else if (analyzableCount > 0) {
      elements.tabCountBadge.textContent = `${tabs.length} açık sekme (${analyzableCount} analiz edilebilir)`;
    } else {
      elements.tabCountBadge.textContent = `${tabs.length} açık sekme (analiz edilebilir sekme yok)`;
    }
  } catch {
    elements.tabCountBadge.textContent = 'Sekme sayısı alınamadı';
  }
}

function scheduleTabCountUpdate() {
  if (badgeTimer) clearTimeout(badgeTimer);
  badgeTimer = setTimeout(() => {
    badgeTimer = null;
    updateTabCountBadge();
  }, 60);
}

function getSafeFaviconSrc(favIconUrl) {
  if (!favIconUrl || typeof favIconUrl !== 'string') return FALLBACK_FAVICON_URI;
  const trimmed = favIconUrl.trim();
  if (!trimmed) return FALLBACK_FAVICON_URI;

  try {
    const parsed = new URL(trimmed);
    if (
      parsed.protocol === 'http:' ||
      parsed.protocol === 'https:' ||
      parsed.protocol === 'data:' ||
      parsed.protocol === 'chrome-extension:'
    ) {
      return trimmed;
    }
  } catch {
    // Use fallback SVG
  }
  return FALLBACK_FAVICON_URI;
}

function createSleepBadge() {
  const badge = document.createElement('span');
  badge.className = 'tab-sleep-badge';
  badge.title = 'RAM tasarrufu için uyku modunda';
  badge.textContent = 'Uyuyor';
  return badge;
}

function createTabCard(tab, currentCategory) {
  const card = document.createElement('article');
  card.className = 'tab-card';
  if (tab.discarded) {
    card.classList.add('is-discarded');
  }
  card.dataset.tabId = String(tab.tabId);

  const header = document.createElement('div');
  header.className = 'tab-card-header';

  const favicon = document.createElement('img');
  favicon.className = 'tab-favicon';
  favicon.alt = '';
  favicon.src = getSafeFaviconSrc(tab.favIconUrl);
  favicon.onerror = () => {
    favicon.onerror = null;
    favicon.src = FALLBACK_FAVICON_URI;
  };

  const titleBtn = document.createElement('button');
  titleBtn.type = 'button';
  titleBtn.className = 'tab-title';
  titleBtn.textContent = tab.title || tab.url;
  titleBtn.title = `Sekmeye git: ${tab.title || tab.url}`;
  titleBtn.addEventListener('click', () => focusTab(tab.tabId));

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'tab-close-btn';
  closeBtn.textContent = '×';
  closeBtn.title = 'Sekmeyi kapat';
  closeBtn.setAttribute('aria-label', 'Sekmeyi kapat');
  closeBtn.addEventListener('click', () => closeTab(tab.tabId));

  header.appendChild(favicon);
  header.appendChild(titleBtn);
  header.appendChild(closeBtn);

  const summary = document.createElement('p');
  summary.className = 'tab-summary';
  summary.textContent = tab.summary;

  const footer = document.createElement('div');
  footer.className = 'tab-card-footer';

  if (tab.discarded) {
    footer.appendChild(createSleepBadge());
  }

  const categorySelect = document.createElement('select');
  categorySelect.className = 'tab-category-select';
  categorySelect.title = 'Bu sekmenin kategorisini değiştir';
  categorySelect.setAttribute('aria-label', 'Kategori değiştir');

  for (const catName of CANONICAL_CATEGORY_NAMES) {
    const option = document.createElement('option');
    option.value = catName;
    option.textContent = catName;
    if (catName === currentCategory) {
      option.selected = true;
    }
    categorySelect.appendChild(option);
  }

  categorySelect.addEventListener('change', (event) => {
    const nextCategory = event.target.value;
    if (nextCategory && nextCategory !== currentCategory) {
      handleManualCategoryChange(tab.tabId, nextCategory);
    }
  });

  footer.appendChild(categorySelect);

  card.appendChild(header);
  card.appendChild(summary);
  card.appendChild(footer);

  return card;
}

function createChevronSvg() {
  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('class', 'group-chevron');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', '15');
  svg.setAttribute('height', '15');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');

  const polyline = document.createElementNS(svgNS, 'polyline');
  polyline.setAttribute('points', '6 9 12 15 18 9');
  svg.appendChild(polyline);

  return svg;
}

function createGroupCard(group) {
  const card = document.createElement('section');
  card.className = 'group-card';
  card.dataset.color = normalizeColor(group.color);

  const header = document.createElement('button');
  header.type = 'button';
  header.className = 'group-header';
  header.setAttribute('aria-expanded', 'true');

  const colorDot = document.createElement('span');
  colorDot.className = 'group-color-dot';

  const title = document.createElement('span');
  title.className = 'group-title';
  title.textContent = group.category;

  const count = document.createElement('span');
  count.className = 'group-count';
  count.textContent = `${group.tabs.length} sekme`;

  const chevron = createChevronSvg();

  header.appendChild(colorDot);
  header.appendChild(title);
  header.appendChild(count);
  header.appendChild(chevron);

  header.addEventListener('click', () => {
    const collapsed = card.classList.toggle('collapsed');
    header.setAttribute('aria-expanded', String(!collapsed));
  });

  const body = document.createElement('div');
  body.className = 'group-body';

  for (const tab of group.tabs) {
    body.appendChild(createTabCard(tab, group.category));
  }

  card.appendChild(header);
  card.appendChild(body);

  return card;
}

function renderGroups(groups) {
  if (!elements.resultsContainer) return;
  elements.resultsContainer.replaceChildren();

  const fragment = document.createDocumentFragment();
  for (const group of groups) {
    fragment.appendChild(createGroupCard(group));
  }
  elements.resultsContainer.appendChild(fragment);
  updateEmptyAndExportState();
}

function updateEmptyAndExportState() {
  const hasResults = currentGroups.length > 0;

  if (elements.copyMarkdownBtn) {
    elements.copyMarkdownBtn.disabled = isAnalyzing || !hasResults;
  }

  if (isAnalyzing) return;

  if (hasResults) {
    hideElement(elements.emptyState);
    showElement(elements.resultsContainer);
  } else {
    hideElement(elements.resultsContainer);
    showElement(elements.emptyState);
  }
}

function updateTabSleepBadgeInDom(tabId, discarded) {
  for (const group of currentGroups) {
    const target = group.tabs.find((t) => t.tabId === tabId);
    if (target) {
      target.discarded = discarded;
    }
  }

  if (!elements.resultsContainer) return;
  const escapedId = typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(String(tabId)) : String(tabId);
  const cardEl = elements.resultsContainer.querySelector(`.tab-card[data-tab-id="${escapedId}"]`);
  if (!cardEl) return;

  cardEl.classList.toggle('is-discarded', discarded);
  const footer = cardEl.querySelector('.tab-card-footer');
  if (!footer) return;

  const existingBadge = footer.querySelector('.tab-sleep-badge');
  if (discarded && !existingBadge) {
    footer.prepend(createSleepBadge());
  } else if (!discarded && existingBadge) {
    existingBadge.remove();
  }
}

function removeTabFromStateAndDom(tabId) {
  let changed = false;

  currentGroups = currentGroups
    .map((group) => {
      const filteredTabs = group.tabs.filter((tab) => tab.tabId !== tabId);
      if (filteredTabs.length !== group.tabs.length) {
        changed = true;
      }
      return { ...group, tabs: filteredTabs };
    })
    .filter((group) => group.tabs.length > 0);

  if (!changed || !elements.resultsContainer) return;

  const escapedId = typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(String(tabId)) : String(tabId);
  const cardEl = elements.resultsContainer.querySelector(`.tab-card[data-tab-id="${escapedId}"]`);
  if (cardEl) {
    const groupEl = cardEl.closest('.group-card');
    cardEl.remove();

    if (groupEl) {
      const remainingCards = groupEl.querySelectorAll('.tab-card').length;
      if (remainingCards === 0) {
        groupEl.remove();
      } else {
        const countEl = groupEl.querySelector('.group-count');
        if (countEl) {
          countEl.textContent = `${remainingCards} sekme`;
        }
      }
    }
  }

  updateEmptyAndExportState();
}

async function handleManualCategoryChange(tabId, newCategory) {
  if (!CATEGORY_COLOR_MAP.has(newCategory)) return;

  let movedTab = null;
  for (const group of currentGroups) {
    const found = group.tabs.find((t) => t.tabId === tabId);
    if (found) {
      movedTab = found;
      break;
    }
  }
  if (!movedTab) return;

  const flatTabs = currentGroups.flatMap((group) =>
    group.tabs.map((tab) => ({
      ...tab,
      category: tab.tabId === tabId ? newCategory : group.category
    }))
  );

  const hostname = extractHostname(movedTab.url);
  const rememberedDomain = Boolean(hostname && !isMultiPurposeHost(hostname));
  if (rememberedDomain) {
    customDomainRules = await saveCustomDomainRule(hostname, newCategory, customDomainRules);
  }

  const cache = await loadDigestCache();
  cache[buildTabCacheKey(movedTab)] = {
    category: newCategory,
    summary: movedTab.summary,
    cachedAt: Date.now()
  };
  await saveDigestCache(cache);

  const rebuiltGroups = groupClassifiedTabs(flatTabs, customDomainRules);
  const activeGroups = await filterToExistingWindowTabs(rebuiltGroups);
  await applyChromeTabGroups(activeGroups, {
    trackGroupId: (id) => extensionCreatedGroupIds.add(id)
  });

  currentGroups = activeGroups;
  renderGroups(currentGroups);

  showToast(
    rememberedDomain
      ? `Sekme "${newCategory}" grubuna taşındı ve ${hostname} için hatırlandı.`
      : `Sekme "${newCategory}" grubuna taşındı.`
  );
}

async function focusTab(tabId) {
  try {
    const tab = await chrome.tabs.update(tabId, { active: true });
    if (tab && typeof tab.windowId === 'number') {
      await chrome.windows.update(tab.windowId, { focused: true });
    }
  } catch {
    removeTabFromStateAndDom(tabId);
    scheduleTabCountUpdate();
    showAlert('Bu sekme artık açık değil ve listeden kaldırıldı.', 'info');
  }
}

async function closeTab(tabId) {
  try {
    await chrome.tabs.remove(tabId);
  } catch {
    // Tab might already be closed
  }
  removeTabFromStateAndDom(tabId);
  scheduleTabCountUpdate();
}

function setLoading(loading, message = '') {
  isAnalyzing = loading;

  if (elements.analyzeBtn) elements.analyzeBtn.disabled = loading;
  if (elements.forceRefreshBtn) elements.forceRefreshBtn.disabled = loading;
  if (elements.copyMarkdownBtn) elements.copyMarkdownBtn.disabled = loading || currentGroups.length === 0;
  if (elements.ungroupAllBtn) elements.ungroupAllBtn.disabled = loading;

  if (loading) {
    if (elements.loadingText) elements.loadingText.textContent = message;
    hideElement(elements.emptyState);
    hideElement(elements.resultsContainer);
    showElement(elements.loadingState);
  } else {
    hideElement(elements.loadingState);
    updateEmptyAndExportState();
  }
}

async function handleAnalyze(forceRefresh = false) {
  if (isAnalyzing) return;
  hideAlert();

  if (!currentSettings.apiKey) {
    openSettingsPanel();
    const unsavedKey = elements.apiKeyInput?.value.trim();
    setSettingsStatus(
      unsavedKey
        ? 'Lütfen girdiğiniz ayarları önce Kaydet butonuna basarak kaydedin.'
        : 'Lütfen analiz başlatmadan önce API anahtarınızı girin ve kaydedin.',
      true
    );
    elements.apiKeyInput?.focus();
    return;
  }

  setLoading(true, 'Açık sekmeler taranıyor...');

  try {
    const { totalTabs, eligibleTabs } = await collectAnalyzableTabs();

    if (totalTabs === 0) {
      showAlert('Geçerli pencerede açık sekme bulunamadı.', 'info');
      return;
    }

    if (eligibleTabs.length === 0) {
      showAlert(
        'Analiz edilebilir web sekmesi bulunamadı. Sistem ve mağaza sekmeleri (chrome://, edge:// vb.) güvenlik nedeniyle atlanır.',
        'warning'
      );
      return;
    }

    setLoading(true, 'Sekme içerikleri çıkarılıyor...');
    const extractedTabs = await Promise.all(eligibleTabs.map((tab) => extractTabData(tab)));

    setLoading(
      true,
      forceRefresh
        ? 'Tüm sekmeler sıfırdan analiz ediliyor...'
        : 'Yapay zeka sekmeleri gruplayıp özetliyor...'
    );
    const { groups: analyzedGroups, usedCacheOnly } = await analyzeTabsWithAI(
      extractedTabs,
      currentSettings,
      {
        forceRefresh,
        customDomainRules,
        onStatus: (msg) => setLoading(true, msg)
      }
    );

    setLoading(true, 'Chrome sekme grupları oluşturuluyor...');
    const activeGroups = await filterToExistingWindowTabs(analyzedGroups);

    if (activeGroups.length === 0) {
      currentGroups = [];
      renderGroups([]);
      showAlert('Analiz edilen sekmelerin tümü işlem sırasında kapatıldı.', 'info');
      return;
    }

    const alreadySynced =
      !forceRefresh && usedCacheOnly && (await areChromeTabGroupsAlreadySynced(activeGroups));

    if (alreadySynced) {
      currentGroups = activeGroups;
      renderGroups(currentGroups);
      scheduleTabCountUpdate();
      showAlert('Tüm açık sekmeler zaten güncel kategorilerine göre gruplandı.', 'info');
      return;
    }

    const result = await applyChromeTabGroups(activeGroups, {
      trackGroupId: (id) => extensionCreatedGroupIds.add(id)
    });
    currentGroups = activeGroups;
    renderGroups(currentGroups);
    scheduleTabCountUpdate();

    if (!result.succeeded) {
      showAlert(
        'Sekmeler başarıyla özetlendi, ancak bazı Chrome sekme grupları oluşturulamadı.',
        'warning'
      );
    } else if (usedCacheOnly) {
      showToast('Sekmeler önbellekten yeniden gruplandı.');
    }
  } catch (error) {
    showAlert(error?.message || 'Sekmeler analiz edilirken beklenmeyen bir hata oluştu.', 'error');
  } finally {
    setLoading(false);
  }
}

function escapeMarkdownLabel(text) {
  return String(text || '')
    .replace(/\r?\n/g, ' ')
    .replace(/\[/g, '\\[')
    .replace(/\]/g, '\\]');
}

function sanitizeMarkdownUrl(url) {
  return String(url || '')
    .trim()
    .replace(/\s+/g, '%20')
    .replace(/\(/g, '%28')
    .replace(/\)/g, '%29');
}

function generateMarkdown(groups) {
  const formattedDate = new Date().toLocaleString('tr-TR', {
    dateStyle: 'long',
    timeStyle: 'short'
  });

  const lines = ['# Smart Tab Digest', '', `*Oluşturulma Tarihi: ${formattedDate}*`, ''];

  for (const group of groups) {
    lines.push(`## ${group.category}`, '');
    for (const tab of group.tabs) {
      const label = escapeMarkdownLabel(tab.title || tab.url);
      const url = sanitizeMarkdownUrl(tab.url);
      lines.push(`- **[${label}](${url})**`);
      lines.push(`  ${tab.summary}`, '');
    }
  }

  return lines.join('\n').trimEnd() + '\n';
}

async function copyTextWithFallback(text) {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall back to execCommand below
    }
  }

  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();

  try {
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    textarea.remove();
  }
}

async function handleCopyMarkdown() {
  if (currentGroups.length === 0) {
    showAlert('Kopyalanacak analiz sonucu bulunamadı.', 'warning');
    return;
  }

  const markdown = generateMarkdown(currentGroups);
  const copied = await copyTextWithFallback(markdown);

  if (copied) {
    showToast('Özet Markdown olarak panoya kopyalandı!');
  } else {
    showAlert('Özet panoya kopyalanamadı. Lütfen tekrar deneyin.', 'error');
  }
}

async function handleUngroupAll() {
  if (isAnalyzing) return;
  hideAlert();

  if (!chrome.tabs?.ungroup || !chrome.tabGroups?.query) {
    showAlert('Bu tarayıcı sürümünde sekme gruplarını kaldırma özelliği desteklenmiyor.', 'error');
    return;
  }

  try {
    const [tabGroups, currentWindowTabs] = await Promise.all([
      chrome.tabGroups.query({ windowId: chrome.windows.WINDOW_ID_CURRENT }),
      chrome.tabs.query({ currentWindow: true })
    ]);

    const matchedGroupIds = new Set(
      tabGroups
        .filter((g) => extensionCreatedGroupIds.has(g.id) || CATEGORY_COLOR_MAP.has(g.title))
        .map((g) => g.id)
    );

    const tabIdsToUngroup = currentWindowTabs
      .filter((tab) => typeof tab.id === 'number' && matchedGroupIds.has(tab.groupId))
      .map((tab) => tab.id);

    if (matchedGroupIds.size === 0 || tabIdsToUngroup.length === 0) {
      currentGroups = [];
      renderGroups([]);
      showToast('Kaldırılacak eklenti sekme grubu bulunamadı.');
      return;
    }

    await chrome.tabs.ungroup(tabIdsToUngroup);
    extensionCreatedGroupIds.clear();
    currentGroups = [];
    renderGroups([]);
    showToast(`${matchedGroupIds.size} sekme grubu kaldırıldı.`);
  } catch (error) {
    showAlert(error?.message || 'Sekme grupları kaldırılırken bir hata oluştu.', 'error');
  }
}

function bindEvents() {
  elements.settingsToggleBtn?.addEventListener('click', toggleSettingsPanel);
  elements.closeSettingsBtn?.addEventListener('click', closeSettingsPanel);
  elements.workspacesToggleBtn?.addEventListener('click', toggleWorkspacesPanel);
  elements.closeWorkspacesBtn?.addEventListener('click', closeWorkspacesPanel);
  elements.saveWorkspaceBtn?.addEventListener('click', handleSaveWorkspace);
  elements.workspaceNameInput?.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      handleSaveWorkspace();
    }
  });

  elements.providerSelect?.addEventListener('change', updateProviderFields);
  elements.autoSuspendToggle?.addEventListener('change', updateAutoSuspendFields);
  elements.saveSettingsBtn?.addEventListener('click', saveSettings);

  const settingsInputs = [elements.apiKeyInput, elements.endpointInput, elements.modelInput];
  for (const input of settingsInputs) {
    input?.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        saveSettings();
      }
    });
  }

  elements.alertCloseBtn?.addEventListener('click', hideAlert);
  elements.analyzeBtn?.addEventListener('click', () => handleAnalyze(false));
  elements.forceRefreshBtn?.addEventListener('click', () => handleAnalyze(true));
  elements.ungroupAllBtn?.addEventListener('click', handleUngroupAll);
  elements.copyMarkdownBtn?.addEventListener('click', handleCopyMarkdown);

  chrome.tabs.onRemoved.addListener((tabId) => {
    removeTabFromStateAndDom(tabId);
    scheduleTabCountUpdate();
  });

  chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
    if (changeInfo.discarded !== undefined) {
      updateTabSleepBadgeInDom(tabId, Boolean(changeInfo.discarded));
    }
  });

  chrome.runtime.onMessage.addListener((message) => {
    if (message?.type === 'TABS_CHANGED') {
      scheduleTabCountUpdate();
    } else if (message?.type === 'TAB_DISCARD_CHANGED' && typeof message.tabId === 'number') {
      updateTabSleepBadgeInDom(message.tabId, Boolean(message.discarded));
    } else if (message?.type === 'DIGEST_UPDATED' && Array.isArray(message.groups)) {
      currentGroups = message.groups;
      renderGroups(currentGroups);
      scheduleTabCountUpdate();
    }
  });
}

async function init() {
  cacheElements();
  bindEvents();
  updateEmptyAndExportState();
  const [, loadedRules] = await Promise.all([
    loadSettings(),
    loadCustomDomainRules(),
    updateTabCountBadge()
  ]);
  customDomainRules = loadedRules;
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
