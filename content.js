(() => {
  'use strict';

  const cleanText = (value) =>
    typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';

  const getMeta = (selectors) => {
    for (const selector of selectors) {
      const el = document.querySelector(selector);
      const content = cleanText(el?.getAttribute('content') || '');
      if (content) return content;
    }
    return '';
  };

  const title = cleanText(document.title || '');
  const url = window.location.href || '';
  const siteName = getMeta([
    'meta[property="og:site_name"]',
    'meta[name="application-name"]',
    'meta[name="twitter:site"]'
  ]);
  const pageType = getMeta(['meta[property="og:type"]']);
  const description = getMeta([
    'meta[name="description"]',
    'meta[property="og:description"]',
    'meta[name="twitter:description"]'
  ]).slice(0, 320);

  const headingNodes = Array.from(document.querySelectorAll('h1, h2'));
  const headings = [];
  for (const node of headingNodes) {
    const text = cleanText(node.innerText || node.textContent || '');
    if (text && text.length >= 3 && !headings.includes(text)) {
      headings.push(text.slice(0, 140));
      if (headings.length >= 3) break;
    }
  }

  const primaryContainer =
    document.querySelector('main') ||
    document.querySelector('article') ||
    document.querySelector('[role="main"]') ||
    document.body;

  let rawText = cleanText(primaryContainer?.innerText || '');
  if (rawText.length < 180 && document.body && primaryContainer !== document.body) {
    rawText = cleanText(document.body.innerText || '');
  }

  const content = rawText.slice(0, 1500);

  return {
    title,
    url,
    siteName,
    pageType,
    description,
    headings,
    content
  };
})();
