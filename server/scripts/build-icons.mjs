// สร้าง SVG sprite จาก lucide-static (รันใหม่เมื่อเพิ่มไอคอน: node scripts/build-icons.mjs)
import { readFileSync, writeFileSync } from 'node:fs';
const names = ['layout-dashboard', 'house', 'list-checks', 'wallet', 'map', 'chart-column', 'users', 'settings', 'scroll-text', 'search', 'plus', 'scan-line', 'qr-code', 'camera', 'printer', 'log-out', 'chevron-right', 'chevron-left', 'chevron-down', 'check', 'x', 'circle-check', 'circle-alert', 'map-pin', 'phone', 'user', 'link', 'unlink', 'store', 'receipt', 'banknote', 'clock', 'calendar', 'filter', 'download', 'menu', 'moon', 'sun', 'info', 'arrow-left', 'refresh-cw', 'shield-check', 'hand-coins', 'building-2', 'locate-fixed', 'external-link', 'smartphone', 'user-check', 'inbox', 'trash-2', 'pencil', 'ellipsis', 'trending-up', 'trending-down', 'copy', 'send'];
const out = ['<svg xmlns="http://www.w3.org/2000/svg" style="display:none">'];
for (const n of names) {
  const svg = readFileSync(new URL(`../node_modules/lucide-static/icons/${n}.svg`, import.meta.url), 'utf8');
  const inner = svg.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '').trim();
  out.push(`<symbol id="i-${n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${inner}</symbol>`);
}
out.push('</svg>');
writeFileSync(new URL('../public/assets/icons.svg', import.meta.url), out.join('\n'));
console.log(`icons: ${names.length}`);
