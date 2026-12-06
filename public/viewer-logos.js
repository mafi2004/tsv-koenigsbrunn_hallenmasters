function createTeamLogo(teamName) {
  const name = typeof teamName === 'string' ? teamName.trim() : '';
  if (!name) return null;

  const filename = value => value.normalize('NFC').toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '_').replace(/^_+|_+$/g, '');
  const fullName = filename(name);
  const clubName = filename(name.replace(/\s+\d+$/, ''));
  if (!fullName) return null;

  const candidates = [...new Set([fullName, clubName].flatMap(value =>
    ['png', 'svg', 'jpg', 'jpeg'].flatMap(extension =>
      [value, value.normalize('NFD')].map(variant => '/logos/' + encodeURIComponent(variant) + '.' + extension)
    )
  ))];
  let candidateIndex = 0;
  const image = document.createElement('img');
  image.className = 'teamLogo';
  image.alt = '';
  image.addEventListener('error', () => {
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
