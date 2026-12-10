# Smart Tab Digest (v1.0.0)

A modern **Chrome Extension (Manifest V3)** built with pure Vanilla HTML5, CSS3, and ES6+ JavaScript that analyzes your open browser tabs with AI, groups them deterministically into real Chrome Tab Groups, and generates concise 2-sentence summaries for every tab.

> **Türkçe Özet:** **Smart Tab Digest**, açık tarayıcı sekmelerinizi yapay zeka ile analiz eden, sabit ve kararlı kategoriler altında gerçek Chrome sekme gruplarına ayıran ve her sekme için 2 cümlelik özet çıkaran modern bir **Chrome Eklentisidir (Manifest V3)**.

---

## Features / Özellikler

- **Chrome Side Panel UI (Dark Mode):** Opens directly in Chrome's native Side Panel with an eye-friendly dark theme, accordion group cards, live tab counter, and loading skeletons.
- **Deterministic AI Grouping:** Uses a canonical 8-category taxonomy with fixed Chrome tab group colors (`blue`, `red`, `green`, `purple`, `yellow`, `cyan`, `pink`, `grey`) and domain-level stability rules so repeated runs stay consistent.
- **2-Sentence Summaries:** Extracts clean page text (`content.js`) with per-tab timeout protection (handles sleeping/frozen tabs gracefully) and summarizes every tab in a single batch AI request.
- **Smart Caching & Group Reuse:** Caches unchanged `(URL, title)` results in `chrome.storage.local` to save API quota and reuses existing Chrome tab groups instead of creating duplicates. Includes a one-click **Force Refresh (`↻`)** button.
- **Flexible AI Providers:** Supports **Gemini (Google AI Studio)** (`gemini-3.5-flash-lite`, `gemini-3.6-flash`, `gemini-4-hydrogen`, etc.), **Vertex AI Express**, and **OpenAI-compatible** endpoints.
- **One-Click Markdown Export:** Copy all grouped tab links and summaries to your clipboard in clean Markdown format.

---

## Project Structure / Dosya Yapısı

```text
smart-tab-digest/
├── manifest.json       # Manifest V3 configuration & permissions
├── background.js       # Service Worker (Side Panel behavior & tab events)
├── content.js          # Clean page text extractor (first 1,500 chars)
├── sidepanel.html      # Side Panel markup
├── sidepanel.css       # Dark Mode styles, accordions & animations
├── sidepanel.js        # API calls, deterministic grouping, caching & DOM logic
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
