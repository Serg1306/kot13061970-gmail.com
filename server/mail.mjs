// Отправка писем: маленький SMTP-клиент на node:net/node:tls (SMTPS 465 или STARTTLS 587, AUTH LOGIN)
// и тексты писем на русском и английском.
import crypto from 'node:crypto';
import net from 'node:net';
import os from 'node:os';
import tls from 'node:tls';
import { textFor } from './langs.mjs';

const TIMEOUT = 20000;
const b64 = s => Buffer.from(s, 'utf8').toString('base64');
const wrap76 = s => s.replace(/.{1,76}/g, '$&\r\n');
const encodeWord = s => (/^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${b64(s)}?=`);
export const addressOf = from => (/<([^>]+)>/.exec(from)?.[1] || from).trim();
const isLocalHost = h => ['localhost', '127.0.0.1', '::1'].includes(h);

// Чтение ответов SMTP-сервера, включая многострочные (250-…, 250 …).
function replyReader(sock) {
  let buf = '', lines = [], pending = null, error = null;
  const feed = () => {
    if (!pending) return;
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).replace(/\r$/, '');
      buf = buf.slice(i + 1);
      lines.push(line);
      if (/^\d{3}(?: |$)/.test(line)) {
        const reply = { code: Number(line.slice(0, 3)), text: lines.join('\n') };
        lines = [];
        const p = pending; pending = null;
        p.resolve(reply);
        return;
      }
    }
  };
  const onData = d => { buf += d.toString('utf8'); feed(); };
  const onEnd = e => {
    error = e || new Error('smtp: соединение закрыто');
    if (pending) { pending.reject(error); pending = null; }
  };
  sock.on('data', onData);
  sock.on('error', onEnd);
  sock.on('close', () => onEnd());
  return {
    read: () => new Promise((resolve, reject) => {
      if (error) return reject(error);
      pending = { resolve, reject };
      feed();
    }),
    detach: () => sock.removeListener('data', onData),
  };
}

function connect(opts) {
  return new Promise((resolve, reject) => {
    const sock = opts.secure
      ? tls.connect({ host: opts.host, port: opts.port, servername: opts.host })
      : net.connect({ host: opts.host, port: opts.port });
    sock.setTimeout(TIMEOUT, () => sock.destroy(new Error('smtp: таймаут')));
    sock.once(opts.secure ? 'secureConnect' : 'connect', () => resolve(sock));
    sock.once('error', reject);
  });
}

function upgrade(sock, host) {
  return new Promise((resolve, reject) => {
    const s = tls.connect({ socket: sock, servername: host });
    s.setTimeout(TIMEOUT, () => s.destroy(new Error('smtp: таймаут')));
    s.once('secureConnect', () => resolve(s));
    s.once('error', reject);
  });
}

export function buildMessage({ from, to, subject, text, html, replyTo }) {
  const boundary = 'lvc' + crypto.randomBytes(12).toString('hex');
  const m = /^(.*?)\s*<([^>]+)>$/.exec(from);
  const fromHeader = m && m[1] ? `${encodeWord(m[1].replace(/^"|"$/g, ''))} <${m[2]}>` : from;
  const domain = addressOf(from).split('@')[1] || 'localhost';
  const lines = [
    `From: ${fromHeader}`,
    `To: ${to}`,
    `Subject: ${encodeWord(subject)}`,
    `Date: ${new Date().toUTCString().replace('GMT', '+0000')}`,
    `Message-ID: <${crypto.randomBytes(12).toString('hex')}@${domain}>`,
    ...(replyTo ? [`Reply-To: ${replyTo}`] : []),
    // Письмо от робота: автоответчики на него не отвечают, почтовики видят, что это не рассылка от человека.
    'Auto-Submitted: auto-generated',
    'MIME-Version: 1.0',
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    '',
    `--${boundary}`,
    'Content-Type: text/plain; charset=utf-8',
    'Content-Transfer-Encoding: base64',
    '',
    wrap76(b64(text)),
    `--${boundary}`,
    'Content-Type: text/html; charset=utf-8',
    'Content-Transfer-Encoding: base64',
    '',
    wrap76(b64(html)),
    `--${boundary}--`,
    '',
  ];
  // Точка в начале строки удваивается (dot-stuffing), переводы строк — CRLF.
  return lines.join('\r\n').replace(/\r?\n/g, '\r\n').replace(/^\./gm, '..');
}

// Отправка одного письма. smtp = { host, port, user, pass, from }.
export async function sendSmtp(smtp, mail) {
  const secure = smtp.port === 465;
  let sock = await connect({ host: smtp.host, port: smtp.port, secure });
  let reader = replyReader(sock);
  // В текст ошибки (он попадает в журнал сервера) идёт только название шага, а не то, что мы отправили:
  // на шаге AUTH это логин и пароль в base64, в RCPT — почта получателя.
  const expect = async (codes, line, step = line ? line.split(/[ :]/)[0] : 'приветствие') => {
    if (line !== undefined) sock.write(line + '\r\n');
    const r = await reader.read();
    if (!codes.includes(r.code)) throw new Error(`smtp: ${step} → ${String(r.text).replace(/\s+/g, ' ').slice(0, 200)}`);
    return r;
  };
  try {
    await expect([220]);
    const helo = `EHLO ${os.hostname().replace(/[^\w.-]/g, '') || 'localhost'}`;
    let ehlo = await expect([250], helo);
    if (!secure) {
      if (/STARTTLS/i.test(ehlo.text)) {
        await expect([220], 'STARTTLS');
        reader.detach();
        sock = await upgrade(sock, smtp.host);
        reader = replyReader(sock);
        ehlo = await expect([250], helo);
      } else if (!isLocalHost(smtp.host)) {
        throw new Error('smtp: сервер не поддерживает STARTTLS, пароль не отправлен');
      }
    }
    if (smtp.user) {
      // AUTH LOGIN (Яндекс Почта) или AUTH PLAIN, если сервер объявил только его.
      const mechs = /^250[ -]AUTH[ =](.*)$/im.exec(ehlo.text)?.[1].toUpperCase().split(/\s+/) || [];
      if (mechs.includes('PLAIN') && !mechs.includes('LOGIN')) {
        await expect([235], `AUTH PLAIN ${b64(`\0${smtp.user}\0${smtp.pass}`)}`, 'AUTH (логин и пароль)');
      } else {
        await expect([334], 'AUTH LOGIN');
        await expect([334], b64(smtp.user), 'AUTH (логин)');
        await expect([235], b64(smtp.pass), 'AUTH (пароль)');
      }
    }
    await expect([250], `MAIL FROM:<${addressOf(smtp.from)}>`);
    await expect([250, 251], `RCPT TO:<${mail.to}>`, 'RCPT TO');
    await expect([354], 'DATA');
    await expect([250], buildMessage({ replyTo: smtp.replyTo, ...mail, from: smtp.from }) + '\r\n.', 'текст письма');
    sock.write('QUIT\r\n');
  } finally {
    sock.end();
  }
}

// ---------- Тексты писем ----------

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const TEXTS = {
  ru: {
    brand: 'Любовь в цифрах',
    code: v => ({
      subject: `Код для входа: ${v.code}`,
      lines: [`Ваш код для входа на сайт «Любовь в цифрах»: ${v.code}`, 'Код действует 10 минут. Если вы не запрашивали код, просто проигнорируйте это письмо.'],
      big: v.code,
    }),
    report: v => ({
      subject: v.title && !v.pair && !v.life && v.title !== 'Разбор по дате рождения' ? `Ваш разбор: ${v.title}` : v.pair ? 'Ваш полный разбор пары' : v.life ? 'Ваш разбор: деньги, быт и удачные периоды' : 'Ваш разбор по дате рождения',
      lines: [v.title && !v.pair && !v.life && v.title !== 'Разбор по дате рождения' ? `Спасибо за покупку! Ваш разбор «${v.title}» готов.` : v.pair ? 'Спасибо за покупку! Ваш полный разбор пары готов.' : v.life ? 'Спасибо за покупку! Ваш разбор «Деньги, быт и удачные периоды» готов.' : 'Спасибо за покупку! Ваш разбор по дате рождения готов.', 'Ссылка личная: по ней разбор откроется на любом устройстве, вход на сайт не нужен.'],
      link: { url: v.url, label: 'Открыть разбор' },
    }),
    match: v => ({
      subject: `Взаимная симпатия: ${v.name}`,
      lines: [`${v.name} тоже отметил(а) вашу анкету. Это взаимная симпатия — можно начинать переписку.`],
      link: { url: v.url, label: 'Открыть сайт' },
    }),
    message: v => ({
      subject: `Новое сообщение от ${v.name}`,
      lines: [`${v.name} написал(а) вам на сайте «Любовь в цифрах».`],
      link: { url: v.url, label: 'Прочитать' },
    }),
    footer: 'Уведомления можно отключить в настройках анкеты.',
  },
  en: {
    brand: 'Love in Numbers',
    code: v => ({
      subject: `Your sign-in code: ${v.code}`,
      lines: [`Your sign-in code for Love in Numbers: ${v.code}`, 'The code is valid for 10 minutes. If you did not request it, just ignore this email.'],
      big: v.code,
    }),
    match: v => ({
      subject: `It's a match: ${v.name}`,
      lines: [`${v.name} liked you back. It's a match — say hello!`],
      link: { url: v.url, label: 'Open the site' },
    }),
    message: v => ({
      subject: `New message from ${v.name}`,
      lines: [`${v.name} sent you a message on Love in Numbers.`],
      link: { url: v.url, label: 'Read it' },
    }),
    footer: 'You can turn off notifications in your profile settings.',
  },
  kk: {
    brand: 'Махаббат сандарда',
    code: v => ({
      subject: `Кіру коды: ${v.code}`,
      lines: [`«Махаббат сандарда» сайтына кіру кодыңыз: ${v.code}`, 'Код 10 минут жарамды. Егер код сұрамаған болсаңыз, бұл хатты елемеңіз.'],
      big: v.code,
    }),
    match: v => ({
      subject: `Өзара ұнату: ${v.name}`,
      lines: [`${v.name} да сіздің анкетаңызды белгіледі. Бұл өзара ұнату — хат алмасуды бастауға болады.`],
      link: { url: v.url, label: 'Сайтты ашу' },
    }),
    message: v => ({
      subject: `Жаңа хабар, жіберуші: ${v.name}`,
      lines: [`${v.name} сізге «Махаббат сандарда» сайтында жазды.`],
      link: { url: v.url, label: 'Оқу' },
    }),
    footer: 'Хабарламаларды анкета баптауларында өшіруге болады.',
  },
  uz: {
    brand: 'Sevgi raqamlarda',
    code: v => ({
      subject: `Kirish kodi: ${v.code}`,
      lines: [`«Sevgi raqamlarda» saytiga kirish kodingiz: ${v.code}`, 'Kod 10 daqiqa amal qiladi. Agar kod soʻramagan boʻlsangiz, bu xatga eʼtibor bermang.'],
      big: v.code,
    }),
    match: v => ({
      subject: `Oʻzaro yoqtirish: ${v.name}`,
      lines: [`${v.name} ham anketangizni belgiladi. Bu oʻzaro yoqtirish — yozishmani boshlash mumkin.`],
      link: { url: v.url, label: 'Saytni ochish' },
    }),
    message: v => ({
      subject: `Yangi xabar: ${v.name}`,
      lines: [`${v.name} sizga «Sevgi raqamlarda» saytida yozdi.`],
      link: { url: v.url, label: 'Oʻqish' },
    }),
    footer: 'Bildirishnomalarni anketa sozlamalarida oʻchirish mumkin.',
  },
  de: {
    brand: 'Liebe in Zahlen',
    code: v => ({
      subject: `Dein Anmeldecode: ${v.code}`,
      lines: [`Dein Anmeldecode für „Liebe in Zahlen“: ${v.code}`, 'Der Code ist 10 Minuten gültig. Wenn du ihn nicht angefordert hast, ignoriere diese E-Mail einfach.'],
      big: v.code,
    }),
    match: v => ({
      subject: `Ein Match: ${v.name}`,
      lines: [`${v.name} mag dich auch. Ein Match — schreib einfach los!`],
      link: { url: v.url, label: 'Seite öffnen' },
    }),
    message: v => ({
      subject: `Neue Nachricht von ${v.name}`,
      lines: [`${v.name} hat dir bei „Liebe in Zahlen“ geschrieben.`],
      link: { url: v.url, label: 'Lesen' },
    }),
    footer: 'Benachrichtigungen kannst du in den Profileinstellungen ausschalten.',
  },
  es: {
    brand: 'Amor en Números',
    code: v => ({
      subject: `Tu código de acceso: ${v.code}`,
      lines: [`Tu código de acceso a «Amor en Números»: ${v.code}`, 'El código es válido durante 10 minutos. Si no lo has pedido, ignora este correo.'],
      big: v.code,
    }),
    match: v => ({
      subject: `Es un match: ${v.name}`,
      lines: [`${v.name} también te ha dado me gusta. ¡Es un match, salúdale!`],
      link: { url: v.url, label: 'Abrir el sitio' },
    }),
    message: v => ({
      subject: `Nuevo mensaje de ${v.name}`,
      lines: [`${v.name} te ha escrito en «Amor en Números».`],
      link: { url: v.url, label: 'Leer' },
    }),
    footer: 'Puedes desactivar las notificaciones en los ajustes del perfil.',
  },
  fr: {
    brand: "L'Amour en Chiffres",
    code: v => ({
      subject: `Votre code de connexion : ${v.code}`,
      lines: [`Votre code de connexion à « L'Amour en Chiffres » : ${v.code}`, "Le code est valable 10 minutes. Si vous ne l'avez pas demandé, ignorez simplement cet e-mail."],
      big: v.code,
    }),
    match: v => ({
      subject: `C'est un match : ${v.name}`,
      lines: [`${v.name} vous a aussi aimé. C'est un match : dites bonjour !`],
      link: { url: v.url, label: 'Ouvrir le site' },
    }),
    message: v => ({
      subject: `Nouveau message de ${v.name}`,
      lines: [`${v.name} vous a écrit sur « L'Amour en Chiffres ».`],
      link: { url: v.url, label: 'Lire' },
    }),
    footer: 'Vous pouvez désactiver les notifications dans les paramètres du profil.',
  },
};

// «Сообщим, когда появится ваш человек»: число новых анкет от 85% и ссылка отписки (server/matchAlert.mjs).
const MATCH_ALERT = {
  ru: v => ({ subject: `Новые анкеты с совместимостью от 85%: ${v.n}`, lines: [`На сайте появились новые анкеты, совместимые с вами от 85%: ${v.n}${v.city ? `, из них в вашем городе: ${v.city}` : ''}. Лучшее совпадение — ${v.best}%.`, 'Посмотрите их и напишите первым — переписка бесплатна.', `Больше не присылать такие письма: ${v.off}`], link: { url: v.url, label: 'Посмотреть анкеты' } }),
  en: v => ({ subject: `New profiles with 85%+ compatibility: ${v.n}`, lines: [`New profiles 85%+ compatible with you: ${v.n}${v.city ? `, ${v.city} in your city` : ''}. Best match: ${v.best}%.`, 'Take a look and write first — messaging is free.', `Stop these emails: ${v.off}`], link: { url: v.url, label: 'See profiles' } }),
  kk: v => ({ subject: `85%-дан жоғары үйлесімді жаңа анкеталар: ${v.n}`, lines: [`Сізбен 85%-дан жоғары үйлесетін жаңа анкеталар: ${v.n}${v.city ? `, оның ішінде сіздің қалаңызда: ${v.city}` : ''}. Ең жақсы сәйкестік — ${v.best}%.`, 'Қарап шығып, бірінші жазыңыз — хат алмасу тегін.', `Мұндай хаттарды енді жібермеу: ${v.off}`], link: { url: v.url, label: 'Анкеталарды көру' } }),
  uz: v => ({ subject: `85% dan yuqori mos yangi anketalar: ${v.n}`, lines: [`Siz bilan 85% dan yuqori mos yangi anketalar: ${v.n}${v.city ? `, shundan shahringizda: ${v.city}` : ''}. Eng yaxshi moslik — ${v.best}%.`, 'Koʻring va birinchi boʻlib yozing — yozishmalar bepul.', `Bunday xatlarni boshqa yubormaslik: ${v.off}`], link: { url: v.url, label: 'Anketalarni koʻrish' } }),
  de: v => ({ subject: `Neue Profile mit 85 %+ Kompatibilität: ${v.n}`, lines: [`Neue Profile, die zu 85 % oder mehr zu dir passen: ${v.n}${v.city ? `, davon in deiner Stadt: ${v.city}` : ''}. Bester Wert: ${v.best} %.`, 'Schau sie dir an und schreib zuerst — Nachrichten sind kostenlos.', `Diese E-Mails abbestellen: ${v.off}`], link: { url: v.url, label: 'Profile ansehen' } }),
  es: v => ({ subject: `Nuevos perfiles con 85 %+ de compatibilidad: ${v.n}`, lines: [`Nuevos perfiles compatibles contigo al 85 % o más: ${v.n}${v.city ? `, ${v.city} en tu ciudad` : ''}. Mejor coincidencia: ${v.best} %.`, 'Échales un vistazo y escribe primero: los mensajes son gratis.', `Dejar de recibir estos correos: ${v.off}`], link: { url: v.url, label: 'Ver perfiles' } }),
  fr: v => ({ subject: `Nouveaux profils compatibles à 85 %+ : ${v.n}`, lines: [`Nouveaux profils compatibles avec vous à 85 % ou plus : ${v.n}${v.city ? `, dont ${v.city} dans votre ville` : ''}. Meilleure compatibilité : ${v.best} %.`, 'Regardez-les et écrivez en premier : la messagerie est gratuite.', `Ne plus recevoir ces e-mails : ${v.off}`], link: { url: v.url, label: 'Voir les profils' } }),
};
for (const [l, f] of Object.entries(MATCH_ALERT)) TEXTS[l].matchAlert = f;
// «Пара недели» (server/weekly.mjs): только процент, без имени и фото другого человека.
const WEEKLY = {
  ru: v => ({ subject: `Ваша пара недели готова: ${v.pct}%`, lines: [`Мы подобрали вам одного человека на эту неделю. Совместимость по датам рождения — ${v.pct}%.`, 'Этому человеку мы показали вас. Посмотрите анкету и напишите первым — переписка бесплатна.', `Больше не участвовать: ${v.off}`], link: { url: v.url, label: 'Посмотреть, кто это' } }),
  en: v => ({ subject: `Your match of the week is ready: ${v.pct}%`, lines: [`We picked one person for you this week. Birth-date compatibility: ${v.pct}%.`, 'We showed you to them too. Open the profile and write first — messaging is free.', `Stop taking part: ${v.off}`], link: { url: v.url, label: 'See who it is' } }),
  kk: v => ({ subject: `Аптаның жұбы дайын: ${v.pct}%`, lines: [`Осы аптаға сізге бір адам таңдадық. Туған күн бойынша үйлесімділік — ${v.pct}%.`, 'Ол адамға сізді көрсеттік. Анкетасын қарап, бірінші жазыңыз — хат алмасу тегін.', `Енді қатыспау: ${v.off}`], link: { url: v.url, label: 'Кім екенін көру' } }),
  uz: v => ({ subject: `Hafta juftligingiz tayyor: ${v.pct}%`, lines: [`Shu hafta uchun sizga bir kishini tanladik. Tugʻilgan sana boʻyicha moslik — ${v.pct}%.`, 'Unga sizni koʻrsatdik. Anketani koʻring va birinchi boʻlib yozing — yozishmalar bepul.', `Boshqa qatnashmaslik: ${v.off}`], link: { url: v.url, label: 'Kim ekanini koʻrish' } }),
  de: v => ({ subject: `Dein Match der Woche ist da: ${v.pct} %`, lines: [`Wir haben für diese Woche eine Person für dich ausgesucht. Kompatibilität nach Geburtsdatum: ${v.pct} %.`, 'Dieser Person haben wir dich gezeigt. Sieh dir das Profil an und schreib zuerst — Nachrichten sind kostenlos.', `Nicht mehr teilnehmen: ${v.off}`], link: { url: v.url, label: 'Ansehen, wer es ist' } }),
  es: v => ({ subject: `Tu pareja de la semana está lista: ${v.pct} %`, lines: [`Hemos elegido a una persona para ti esta semana. Compatibilidad por fecha de nacimiento: ${v.pct} %.`, 'A esa persona le hemos mostrado tu perfil. Mira el suyo y escribe primero: los mensajes son gratis.', `Dejar de participar: ${v.off}`], link: { url: v.url, label: 'Ver quién es' } }),
  fr: v => ({ subject: `Votre match de la semaine est prêt : ${v.pct} %`, lines: [`Nous avons choisi une personne pour vous cette semaine. Compatibilité par date de naissance : ${v.pct} %.`, 'Nous lui avons montré votre profil. Regardez le sien et écrivez en premier : la messagerie est gratuite.', `Ne plus participer : ${v.off}`], link: { url: v.url, label: 'Voir qui c’est' } }),
};
for (const [l, f] of Object.entries(WEEKLY)) TEXTS[l].weekly = f;
// Одно письмо тем, кто зарегистрировался без фото (server/photoLetter.mjs).
const PHOTO_LETTER = {
  ru: v => ({ subject: `Осталось добавить фото`, lines: [`Здравствуйте, ${v.name}!`, `Вы зарегистрировались на сайте «Любовь в цифрах», но фото в анкете пока нет.`, `По средам в 17:00 по Москве мы выбираем участникам «Пары недели» по одному человеку, самому совместимому по дате рождения. Анкеты без фото подбор пропускает.`, `Добавьте фото и нажмите «Участвовать» в разделе «Поиск». Это бесплатно.`, `Не присылать письма от сайта: ${v.off}`], link: { url: v.url, label: `Добавить фото` } }),
  en: v => ({ subject: `One thing left: add a photo`, lines: [`Hello ${v.name}!`, `You signed up for “Love in Numbers”, but your profile has no photo yet.`, `Every Wednesday at 17:00 Moscow time we pick one person for everyone taking part in “Match of the week”, the most compatible by birth date. Profiles without a photo are skipped.`, `Add a photo and press “Take part” in Search. It is free.`, `Stop emails from the site: ${v.off}`], link: { url: v.url, label: `Add a photo` } }),
  kk: v => ({ subject: `Сурет қосу ғана қалды`, lines: [`Сәлеметсіз бе, ${v.name}!`, `Сіз «Сандардағы махаббат» сайтына тіркелдіңіз, бірақ анкетаңызда әзірге сурет жоқ.`, `Әр сәрсенбіде Мәскеу уақытымен 17:00-де «Аптаның жұбына» қатысушыларға туған күні бойынша ең үйлесімді бір адамды таңдаймыз. Суретсіз анкеталар таңдауға кірмейді.`, `Сурет қосып, «Іздеу» бөлімінде «Қатысу» түймесін басыңыз. Бұл тегін.`, `Сайттан хат жібермеу: ${v.off}`], link: { url: v.url, label: `Сурет қосу` } }),
  uz: v => ({ subject: `Faqat rasm qoʻshish qoldi`, lines: [`Assalomu alaykum, ${v.name}!`, `Siz saytimizda roʻyxatdan oʻtdingiz, lekin anketangizda hali rasm yoʻq.`, `Har chorshanba Moskva vaqti bilan 17:00 da «Hafta juftligi» ishtirokchilariga tugʻilgan sanasi boʻyicha eng mos bir kishini tanlaymiz. Rasmsiz anketalar tanlovga kirmaydi.`, `Rasm qoʻshing va «Qidiruv» boʻlimida «Qatnashish» tugmasini bosing. Bu bepul.`, `Saytdan xat yubormaslik: ${v.off}`], link: { url: v.url, label: `Rasm qoʻshish` } }),
  de: v => ({ subject: `Es fehlt nur noch ein Foto`, lines: [`Hallo ${v.name}!`, `Du hast dich bei „Liebe in Zahlen“ angemeldet, aber dein Profil hat noch kein Foto.`, `Jeden Mittwoch um 17:00 Uhr Moskauer Zeit suchen wir allen, die beim „Match der Woche“ mitmachen, eine Person aus, die nach dem Geburtsdatum am besten passt. Profile ohne Foto werden übersprungen.`, `Füge ein Foto hinzu und klicke in der Suche auf „Mitmachen“. Das ist kostenlos.`, `Keine E-Mails mehr von der Seite: ${v.off}`], link: { url: v.url, label: `Foto hinzufügen` } }),
  es: v => ({ subject: `Solo falta tu foto`, lines: [`¡Hola, ${v.name}!`, `Te registraste en «Amor en Números», pero tu perfil aún no tiene foto.`, `Cada miércoles a las 17:00, hora de Moscú, elegimos para quienes participan en «Pareja de la semana» a una persona, la más compatible por fecha de nacimiento. Los perfiles sin foto no entran.`, `Añade una foto y pulsa «Participar» en la búsqueda. Es gratis.`, `No recibir más correos del sitio: ${v.off}`], link: { url: v.url, label: `Añadir foto` } }),
  fr: v => ({ subject: `Il ne manque que votre photo`, lines: [`Bonjour ${v.name} !`, `Vous vous êtes inscrit sur « L'Amour en Chiffres », mais votre profil n’a pas encore de photo.`, `Chaque mercredi à 17 h, heure de Moscou, nous choisissons pour chaque participant au « Match de la semaine » une personne, la plus compatible selon la date de naissance. Les profils sans photo sont ignorés.`, `Ajoutez une photo et cliquez sur « Participer » dans la recherche. C’est gratuit.`, `Ne plus recevoir d’e-mails du site: ${v.off}`], link: { url: v.url, label: `Ajouter une photo` } }),
};
for (const [l, f] of Object.entries(PHOTO_LETTER)) TEXTS[l].photoLetter = f;
// Подарочный сертификат: письмо покупателю с кодом и ссылкой на открытку (server/gifts.mjs).
TEXTS.ru.gift = v => ({ subject: `Ваш подарочный сертификат: ${v.title}`, lines: [`Спасибо за покупку! Сертификат «${v.title}» готов. Код: ${v.code}.`, 'Отправьте ссылку тому, кому дарите, или распечатайте открытку. Получатель откроет ссылку и активирует подарок. Сертификат действует 1 год.'], link: { url: v.url, label: 'Открыть сертификат' } });
TEXTS.en.gift = v => ({ subject: `Your gift certificate: ${v.title}`, lines: [`Thank you! Your certificate "${v.title}" is ready. Code: ${v.code}.`, 'Send the link to the person you are giving it to, or print the card. It is valid for 1 year.'], link: { url: v.url, label: 'Open certificate' } });

export function renderMail(kind, lang, vars) {
  const t = textFor(TEXTS, lang);
  const m = t[kind](vars);
  const withFooter = kind !== 'code';
  const text = [...m.lines, ...(m.link?.url ? [m.link.url] : []), ...(withFooter ? ['', t.footer] : []), '', `— ${t.brand}`].join('\n');
  const html = `<!doctype html><html><body style="margin:0;background:#f1e1f6;font-family:Arial,sans-serif;color:#23163a">
<div style="max-width:520px;margin:0 auto;padding:24px">
<div style="font-family:Georgia,serif;font-size:22px;margin-bottom:16px">${esc(t.brand)}</div>
<div style="background:#fff;border-radius:16px;padding:20px 22px;line-height:1.55">
${m.lines.map(l => `<p style="margin:0 0 12px">${esc(l)}</p>`).join('')}
${m.big ? `<p style="font-size:32px;letter-spacing:6px;font-weight:bold;margin:8px 0 4px;color:#d93a63">${esc(m.big)}</p>` : ''}
${m.link?.url ? `<p style="margin:16px 0 0"><a href="${esc(m.link.url)}" style="display:inline-block;background:#d93a63;color:#fff;text-decoration:none;padding:10px 18px;border-radius:999px">${esc(m.link.label)}</a></p>` : ''}
</div>
${withFooter ? `<p style="color:#6d6380;font-size:13px;margin-top:14px">${esc(t.footer)}</p>` : ''}
</div></body></html>`;
  return { subject: m.subject, text, html };
}

// Почтальон приложения. Если SMTP не настроен, письма пишутся в журнал (и в outbox для тестов).
export function createMailer(config, log) {
  const outbox = [];
  async function send(to, kind, lang, vars) {
    const mail = { to, ...renderMail(kind, lang, vars) };
    if (!config.smtp) {
      outbox.push({ to, kind, ...vars });
      if (outbox.length > 100) outbox.shift();
      log.info(`[почта не настроена] ${to}: ${mail.subject}`);
      return;
    }
    await sendSmtp(config.smtp, mail);
  }
  return { configured: Boolean(config.smtp), send, outbox };
}
