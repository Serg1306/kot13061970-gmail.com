// Фото анкет: только реальные люди. Лицо ищем на нашем сервере (server/face), без внешних сервисов.
import fs from 'node:fs';
import path from 'node:path';
import { hasFace, isDrawnFile } from './face/index.mjs';

// true — лицо есть (или проверка выключена), false — лица нет или файл не проверить.
export const faceOk = (app, buf) => !app.config.faceCheck || hasFace(buf) === true;

// Отметка для новой записи: 0 — готовая аватарка (принята, но в подборах идёт после фото с лицом), 1 — лицо, null — не проверяли.
export const faceMark = (app, buf) => (app.config.faceCheck ? (isDrawnFile(buf) ? 0 : 1) : null);

// Уже загруженные фото проверяем в фоне по одному, чтобы не задерживать запросы. Фото без лица
// возвращаются в «Новые фото» админки с пометкой «лицо не найдено» (с сайта сами не убираются).
export function scanFaces(app, { pause = 300 } = {}) {
  const { db, config } = app;
  if (!config.faceCheck) return { done: Promise.resolve(), stop() {} };
  let stopped = false, timer;
  const done = new Promise(resolve => {
    const step = () => {
      if (stopped) return resolve();
      const ph = db.get("SELECT id, file FROM photos WHERE face IS NULL AND status = 'approved' ORDER BY id LIMIT 1");
      if (!ph) {
        // Фото, принятые до 23.12.2026: один раз ищем среди них готовые аватарки (drawn пустой — ещё не смотрели).
        const old = db.get("SELECT id, file FROM photos WHERE face = 1 AND drawn IS NULL AND status = 'approved' ORDER BY id LIMIT 1");
        if (!old) return resolve();
        let drawn = false;
        try { drawn = isDrawnFile(fs.readFileSync(path.join(config.uploadsDir, old.file))); } catch { /* файла нет */ }
        db.run(drawn ? 'UPDATE photos SET drawn = 1, face = 0 WHERE id = ?' : 'UPDATE photos SET drawn = 0 WHERE id = ?', old.id);
        timer = setTimeout(step, pause); timer.unref?.();
        return;
      }
      let face = 0;
      try { face = hasFace(fs.readFileSync(path.join(config.uploadsDir, ph.file))) ? 1 : 0; } catch { face = 0; }
      db.run(face ? 'UPDATE photos SET face = 1 WHERE id = ?' : 'UPDATE photos SET face = 0, checked = NULL WHERE id = ?', ph.id);
      timer = setTimeout(step, pause); timer.unref?.();
    };
    timer = setTimeout(step, pause); timer.unref?.();
  });
  return { done, stop() { stopped = true; clearTimeout(timer); } };
}
