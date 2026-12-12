# Smart Tab Digest (v1.2.0)

A modern **Chrome Extension (Manifest V3)** built with pure Vanilla HTML5, CSS3, and ES6+ JavaScript that analyzes your open browser tabs with AI, groups them deterministically into real Chrome Tab Groups, and generates concise 2-sentence summaries for every tab.

> **Türkçe Özet:** **Smart Tab Digest**, açık tarayıcı sekmelerinizi yapay zeka ile analiz eden, sabit ve kararlı kategoriler altında gerçek Chrome sekme gruplarına ayıran ve her sekme için 2 cümlelik özet çıkaran modern bir **Chrome Eklentisidir (Manifest V3)**.

---

## Features / Özellikler

- **Workspaces (Save & Restore):** Save grouped tabs as named sessions (e.g., *"Tez Araştırması"*) to **Local Storage** (`chrome.storage.local`) or **Cloud** (`chrome.storage.sync`) and restore all tabs with their exact group names, colors, and fixed left-to-right order in one click.
- **Auto-Suspend (Tab Suspender):** Automatically discard idle background tabs (`chrome.tabs.discard`) after a configurable timeout (15m / 30m / 1h / 2h) while protecting active, pinned, and audible tabs, and display a live **"Uyuyor"** badge on suspended tab cards.
- **Keyboard Shortcuts (`commands` API):**
  - `Alt + Shift + D` — Open the Smart Tab Digest Side Panel.
  - `Alt + Shift + G` — Silently group all open tabs in the background without opening the Side Panel and show a desktop notification with the result (or notify if tabs are already grouped).
- **Chrome Side Panel UI (Dark Mode):** Clean, sectioned Settings view (**Yapay Zeka & API**, **Otomatik Uyku Modu**, **Kısayollar**), accordion group cards, document-style Markdown export icon, and loading skeletons.
- **5 Intent-Based Categories & Fixed Ordering:** Groups tabs deterministically from left to right in Chrome's tab bar in a fixed order: `Geliştirme & Teknoloji` → `Öğrenme & Araştırma` → `Finans & Alışveriş` → `Genel` → `Medya & Eğlence`.
- **Semantic Extraction & 2-Sentence Summaries:** Extracts structured page signals (`og:site_name`, `meta description`, `h1/h2`, `<main>/<article>`) with per-tab timeout protection and summarizes every tab in a single batch AI request.
- **Manual Override, One-Click Ungroup & Smart Sync:** Reassign any tab's category from its card (remembered for single-purpose domains), remove all extension-created Chrome tab groups in one click without closing tabs, and skip redundant regrouping when tabs are already synced.
- **Resilient AI Providers:** Clickable Gemini model selector (`gemini-3.5-flash-lite`, `gemini-3.6-flash`, `gemini-4-hydrogen`, `gemini-2.5-flash-lite`) with automatic retry & fallback on 503 spikes, plus Vertex AI Express and OpenAI-compatible support.
- **One-Click Markdown Export:** Copy all grouped tab links and summaries to your clipboard in clean Markdown format.

---

## Project Structure / Dosya Yapısı

```text
smart-tab-digest/
├── manifest.json       # Manifest V3 configuration, permissions & commands
├── engine.js           # Shared ES module: AI analysis, caching & tab grouping
├── background.js       # Service Worker (shortcuts, notifications & auto-suspend)
├── content.js          # Semantic page extractor (meta, headings & main text)
├── sidepanel.html      # Side Panel markup (Main, Workspaces & Settings)
├── sidepanel.css       # Dark Mode styles, accordions, badges & animations
├── sidepanel.js        # Side Panel UI, Workspaces & live tab state
├── icons/              # Extension icons (16x16, 48x48, 128x128 PNG + SVG)
├── .gitignore
└── README.md
```

---

## Installation / Kurulum (`chrome://extensions`)

### English
1. Clone or download this repository to your computer:
   ```bash
   git clone https://github.com/MCsearcher17/smart-tab-digest.git
   ```
2. Open Google Chrome and navigate to `chrome://extensions`.
3. Enable **Developer mode** using the toggle in the top-right corner.
4. Click **Load unpacked** in the top-left corner and select the `smart-tab-digest` folder.
5. Pin **Smart Tab Digest** from Chrome's Extensions (puzzle) menu and click its icon to open the Side Panel.

### Türkçe
1. Bu depoyu bilgisayarınıza klonlayın veya ZIP olarak indirin:
   ```bash
   git clone https://github.com/MCsearcher17/smart-tab-digest.git
   ```
2. Chrome adres çubuğuna `chrome://extensions` yazıp **Enter**'a basın.
3. Sağ üst köşedeki **Geliştirici modu (Developer mode)** anahtarını açın.
4. Sol üstteki **Paketlenmemiş öğe yükle (Load unpacked)** butonuna tıklayın ve `smart-tab-digest` klasörünü seçin.
5. Chrome'un sağ üstündeki uzantılar (yapboz) simgesinden **Smart Tab Digest**'i sabitleyip ikonuna tıklayarak yan paneli açın.

---

## Gemini API Key Setup / Gemini API Anahtarı Ayarı

### English
1. Visit [Google AI Studio](https://aistudio.google.com/apikey) and create a free API key.
2. Open the **Smart Tab Digest** Side Panel and click the **Settings (gear)** icon in the top-right corner.
3. Select **Gemini (Google AI Studio)** as the provider, paste your API key, choose a model (default: `gemini-3.5-flash-lite`), and click **Kaydet (Save)**.
4. Your API key is stored locally in `chrome.storage.local` and is never committed to source control or sent anywhere other than your selected AI provider.

### Türkçe
1. [Google AI Studio](https://aistudio.google.com/apikey) üzerinden ücretsiz bir API anahtarı oluşturun.
2. **Smart Tab Digest** yan panelini açıp sağ üstteki **Ayarlar (dişli)** simgesine tıklayın.
3. Sağlayıcı olarak **Gemini (Google AI Studio)** seçin, API anahtarınızı yapıştırın, modelinizi seçin (varsayılan: `gemini-3.5-flash-lite`) ve **Kaydet** butonuna basın.
4. API anahtarınız yalnızca tarayıcınızda `chrome.storage.local` üzerinde yerel olarak saklanır; hiçbir kaynak dosyada tutulmaz.

---

## License

MIT
