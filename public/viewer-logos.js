const logoTransparency = new Map();

function createTeamLogo(teamName) {
  const name = typeof teamName === 'string' ? teamName.trim() : '';
  if (!name) return null;

  const filename = value => value.normalize('NFC').toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '_').replace(/^_+|_+$/g, '');
  const fullName = filename(name);
  const clubName = filename(name.replace(/\s+(?:\d+|[IVXLCDM]+|[ivxlcdm]+)$/, ''));
  if (!fullName) return null;

  const candidates = [...new Set([fullName, clubName].flatMap(value =>
    ['png', 'svg', 'jpg', 'jpeg', 'webp'].flatMap(extension =>
      [value, value.normalize('NFD')].map(variant => '/logos/' + encodeURIComponent(variant) + '.' + extension)
    )
  ))];
  let candidateIndex = 0;
  const image = document.createElement('img');
  image.className = 'teamLogo';
  image.alt = '';
  image.addEventListener('load', () => {
    const url = image.currentSrc || image.src;
    if (!logoTransparency.has(url)) {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = image.naturalWidth;
        canvas.height = image.naturalHeight;
        const context = canvas.getContext('2d', { willReadFrequently: true });
        if (!context) throw new Error('Canvas-Kontext nicht verfügbar');
        context.drawImage(image, 0, 0);
        const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
        let transparent = false;
        for (let i = 3; i < pixels.length; i += 4) {
          if (pixels[i] < 255) {
            transparent = true;
            break;
          }
        }
        logoTransparency.set(url, transparent);
      } catch (error) {
        console.error('Transparenz des Logos konnte nicht geprüft werden:', url, error);
        return;
      }
    }
    image.classList.toggle('hasTransparency', logoTransparency.get(url));
  });
  image.addEventListener('error', () => {
    image.classList.remove('hasTransparency');
    candidateIndex += 1;
    if (candidateIndex < candidates.length) {
      image.src = candidates[candidateIndex];
    } else {
      image.hidden = true;
    }
  });
  image.src = candidates[candidateIndex];
  return image;
}
