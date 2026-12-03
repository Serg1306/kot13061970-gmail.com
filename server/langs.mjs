// Языки интерфейса. Тексты сервера берутся по языку анкеты, а если перевода нет — английские.
// Украинский убран по решению владельца (03.12.2026); у кого он был сохранён, получают тексты по-русски.
export const LANGS = ['ru', 'en', 'kk', 'uz', 'de', 'es', 'fr'];
export const langOf = l => (LANGS.includes(l) ? l : 'ru');
export const textFor = (texts, l) => { if (l === 'uk') l = 'ru'; return texts[l] || (l && l !== 'ru' ? texts.en : null) || texts.ru; };
