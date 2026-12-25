// One-time closing levels, as reported on the corresponding Upstox index pages.
export const indexCloseDate = '2026-12-24';
export const indexCloses = {
  NIFTY: { spot: 25280.40, change: -245.60, changePercent: -0.96 },
  BANKNIFTY: { spot: 62977.10, change: -13.40, changePercent: -0.02 },
  SENSEX: { spot: 82179.20, change: -786.13, changePercent: -0.95 },
};
export const indexSources = {
  NIFTY: 'https://upstox.com/indices/nifty-50-share-price/',
  BANKNIFTY: 'https://upstox.com/indices/nifty-bank-share-price/',
  SENSEX: 'https://upstox.com/indices/sensex-share-price/',
};
