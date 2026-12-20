// One-time closing levels, as reported on the corresponding Upstox index pages.
export const indexCloseDate = '2026-12-18';
export const indexCloses = {
  NIFTY: { spot: 25728.55, change: 68.30, changePercent: 0.27 },
  BANKNIFTY: { spot: 63909.60, change: 329.85, changePercent: 0.52 },
  SENSEX: { spot: 83654.40, change: 67.85, changePercent: 0.08 },
};
export const indexSources = {
  NIFTY: 'https://upstox.com/indices/nifty-50-share-price/',
  BANKNIFTY: 'https://upstox.com/indices/nifty-bank-share-price/',
  SENSEX: 'https://upstox.com/indices/sensex-share-price/',
};
