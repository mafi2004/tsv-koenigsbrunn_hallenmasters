function applyViewerHeader(settings) {
  const title = document.getElementById('viewerTitle');
  const date = document.getElementById('viewerDate');
  if (typeof settings.viewerTitle === 'string') {
    document.title = settings.viewerTitle;
    if (title) title.textContent = settings.viewerTitle;
  }
  if (date && typeof settings.viewerDate === 'string') date.textContent = settings.viewerDate;
}

async function loadViewerHeader() {
  try {
    const response = await fetch('/api/meta');
    if (!response.ok) throw new Error('HTTP ' + response.status);
    applyViewerHeader(await response.json());
  } catch (error) {
    console.error('Viewer-Kopfdaten konnten nicht geladen werden:', error);
  }
}
