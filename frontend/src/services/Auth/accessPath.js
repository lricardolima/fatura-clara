export const isAccessPath = pathname => /^\/(?:login|register|forgot-password|reset-password(?:\/[^/]+)?)\/?$/i.test(pathname);
