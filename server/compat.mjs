// Совместимость по датам рождения на сервере: тот же расчёт, что на сайте (site/.../compat.js),
// загружается из файла сайта, чтобы формула была одна.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { SITE_DIR } from './config.mjs';

let LVC = null;
function load() {
  if (LVC) return LVC;
  const box = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(SITE_DIR, 'compat.js'), 'utf8'), box, { filename: 'compat.js' });
  LVC = box.window.LVC;
  return LVC;
}

// Все функции расчёта сайта (parse, lifePath, zodiac, eastern, compat…).
export const lvc = () => load();

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// Разбор пары, когда человек скрыл возраст: проценты остаются, а то, по чему можно вычислить дату рождения
// (число судьбы, восточный год, аркан), не отдаём.
export function maskedCompat(birthA, birthB) {
  if (!DATE_RE.test(birthA || '') || !DATE_RE.test(birthB || '')) return null;
  const r = load().compat(birthA, birthB);
  return { total: r.total, parts: r.parts.map(p => ({ ...p, why: p.key === 'zod' ? p.why : '' })), pairArcanum: null, arc: null };
}
export const zodiacIndex = birth => (DATE_RE.test(birth || '') ? load().zodiac(load().parse(birth)).i : 0);

// Процент совместимости 0–100 или null, если у кого-то нет даты рождения.
export function compatPct(birthA, birthB) {
  if (!DATE_RE.test(birthA || '') || !DATE_RE.test(birthB || '')) return null;
  return load().compat(birthA, birthB).total;
}
