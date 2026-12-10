(() => {
  'use strict';

  const title = document.title || '';
  const url = window.location.href || '';
  const rawText = document.body && typeof document.body.innerText === 'string'
    ? document.body.innerText
    : '';
  const content = rawText.replace(/\s+/g, ' ').trim().slice(0, 1500);

  return { title, url, content };
})();
