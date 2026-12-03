const { verifyToken, isConfigured } = require('../auth/token');

// Protects a route. Expects "Authorization: Bearer <token>" and puts the user id on req.userId.
function requireAuth(req, res, next) {
  if (!isConfigured()) {
    return res.status(503).json({ status: 'error', message: 'Login is not configured' });
  }

  const [scheme, token] = (req.get('Authorization') || '').split(' ');
  const userId = scheme === 'Bearer' && token ? verifyToken(token) : null;
  if (!userId) {
    return res.status(401).json({ status: 'error', message: 'Sign in required' });
  }

  req.userId = userId;
  return next();
}

// For public routes that show extra detail to a signed-in user (the leaderboard's `me` row).
// No Authorization header: continue with req.userId = null. A header that is present but
// bad or expired still gets 401, the same as requireAuth, so the app knows to sign in again.
function optionalAuth(req, res, next) {
  if (!req.get('Authorization')) {
    req.userId = null;
    return next();
  }
  return requireAuth(req, res, next);
}

module.exports = { requireAuth, optionalAuth };
