/**
 * Lightweight production domain & anti-framing guard.
 * - Always permits local dev / preview (`localhost`, `127.0.0.1`, `[::1]`).
 * - When `VITE_ALLOWED_HOSTS` is set (comma-separated, e.g. on Vercel Environment Variables),
 *   strictly allows only those exact hostnames.
 * - Otherwise permits official `*.vercel.app` deployments while blocking `file://`,
 *   unauthorized cloned hostnames, and unauthorized iframe embeds.
 */
export function verifyAuthorizedOrigin() {
  if (import.meta.env.DEV) return true;

  const proto = window.location.protocol;
  const host = (window.location.hostname || '').toLowerCase();

  // Always allow local production preview (`vite preview`)
  const isLocal = host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
  if (isLocal) return true;

  // Reject offline scraped `file://` copies or empty hosts
  if (proto !== 'https:' && proto !== 'http:') return false;

  // Optional strict allowlist via Vercel Environment Variable:
  // VITE_ALLOWED_HOSTS=your-portfolio.vercel.app,yourcustomdomain.com
  const rawAllowed = (import.meta.env.VITE_ALLOWED_HOSTS || '').trim();
  if (rawAllowed) {
    const allowedList = rawAllowed
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    const matched = allowedList.some((rule) =>
      rule.startsWith('*.') ? host === rule.slice(2) || host.endsWith(rule.slice(1)) : host === rule
    );
    if (!matched) return false;
  } else {
    // Default production allowlist when env var isn't set yet: Vercel hosted URLs only
    const isVercel = host.endsWith('.vercel.app');
    if (!isVercel) return false;
  }

  // Defense-in-depth frame check (complements CSP frame-ancestors 'none' & X-Frame-Options)
  try {
    if (window.self !== window.top) return false;
  } catch {
    return false;
  }

  return true;
}

export function renderUnauthorizedFallback() {
  const preloader = document.querySelector('#preloader');
  if (preloader) preloader.remove();
  document.body.innerHTML = `
    <main style="min-height:100vh;display:grid;place-items:center;padding:24px;background:#0e2127;color:#f3ecdc;font-family:'Be Vietnam Pro',system-ui,sans-serif;text-align:center;">
      <div style="max-width:460px;padding:32px 28px;border:1px solid rgba(216,178,99,0.35);border-radius:4px;background:rgba(15,34,40,0.86);">
        <div style="font-size:11px;letter-spacing:0.2em;color:#d8b263;margin-bottom:10px;">TRÀNG AN · BINHLN1105</div>
        <h1 style="margin:0 0 12px;font-size:22px;font-weight:600;">Tên miền chưa được cấp phép</h1>
        <p style="margin:0 0 20px;font-size:14px;line-height:1.65;color:rgba(243,236,220,0.78);">
          Bản dựng 3D Portfolio này thuộc bản quyền của <strong>Lưu Nhật Bình (BinhLN1105)</strong> và không được phép nhúng hoặc nhân bản trái phép.
        </p>
        <a href="https://github.com/BinhLN1105" style="display:inline-block;padding:10px 20px;border:1px solid #d8b263;color:#d8b263;text-decoration:none;font-size:13px;letter-spacing:0.08em;">
          Truy cập hồ sơ chính thức →
        </a>
      </div>
    </main>
  `;
}
