module.exports = function createOriginPolicy(trustProxy) {
  const extra = new Set((process.env.ALLOWED_ORIGINS || '').split(',').map(value => value.trim()).filter(Boolean));
  for (const origin of extra) {
    const parsed = new URL(origin);
    if (!['http:', 'https:'].includes(parsed.protocol) || parsed.origin !== origin) {
      throw new Error(`Ungültiger Eintrag in ALLOWED_ORIGINS: ${origin}`);
    }
  }

  return function isAllowed(req) {
    const origin = req.headers.origin;
    if (!origin) return true;
    const forwarded = trustProxy ? String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() : '';
    const protocol = forwarded || (req.socket.encrypted ? 'https' : 'http');
    return origin === `${protocol}://${req.headers.host}` || extra.has(origin);
  };
};
