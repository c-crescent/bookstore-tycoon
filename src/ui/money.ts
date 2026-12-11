const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const usd0 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
export const money = (cents: number) => usd.format(cents / 100);
export const money0 = (cents: number) => usd0.format(cents / 100);
export const pct = (x: number) => `${x >= 0 ? '+' : ''}${Math.round(x * 100)}%`;
