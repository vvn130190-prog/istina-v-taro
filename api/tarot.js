
import { Redis } from '@upstash/redis';
import { randomUUID } from 'crypto';

const redis = new Redis({
  url: process.env.KV_REST_API_URL,
  token: process.env.KV_REST_API_TOKEN,
});

const YANDEX_API_KEY = process.env.YANDEX_API_KEY;
const YANDEX_FOLDER_ID = process.env.YANDEX_FOLDER_ID;
function getCurrentFridayKeyMoscow() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Moscow',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(new Date());

  const values = {};
  parts.forEach(part => {
    values[part.type] = part.value;
  });

  const date = new Date(Date.UTC(
    Number(values.year),
    Number(values.month) - 1,
    Number(values.day)
  ));

  const daysSinceFriday = (date.getUTCDay() - 5 + 7) % 7;
  date.setUTCDate(date.getUTCDate() - daysSinceFriday);

  return [
    date.getUTCFullYear(),
    String(date.getUTCMonth() + 1).padStart(2, '0'),
    String(date.getUTCDate()).padStart(2, '0')
  ].join('-');
}

// Полная колода из 78 карт
const DECK = [
  'Шут', 'Маг', 'Верховная Жрица', 'Императрица', 'Император',
  'Иерофант', 'Влюбленные', 'Колесница', 'Сила', 'Отшельник',
  'Колесо Фортуны', 'Справедливость', 'Повешенный', 'Смерть',
  'Умеренность', 'Дьявол', 'Башня', 'Звезда', 'Луна', 'Солнце',
  'Суд', 'Мир',

  'Туз Кубков', 'Двойка Кубков', 'Тройка Кубков', 'Четверка Кубков',
  'Пятерка Кубков', 'Шестерка Кубков', 'Семерка Кубков',
  'Восьмерка Кубков', 'Девятка Кубков', 'Десятка Кубков',
  'Паж Кубков', 'Рыцарь Кубков', 'Королева Кубков', 'Король Кубков',

  'Туз Пентаклей', 'Двойка Пентаклей', 'Тройка Пентаклей',
  'Четверка Пентаклей', 'Пятерка Пентаклей', 'Шестерка Пентаклей',
  'Семерка Пентаклей', 'Восьмерка Пентаклей', 'Девятка Пентаклей',
  'Десятка Пентаклей', 'Паж Пентаклей', 'Рыцарь Пентаклей',
  'Королева Пентаклей', 'Король Пентаклей',

  'Туз Мечей', 'Двойка Мечей', 'Тройка Мечей', 'Четверка Мечей',
  'Пятерка Мечей', 'Шестерка Мечей', 'Семерка Мечей',
  'Восьмерка Мечей', 'Девятка Мечей', 'Десятка Мечей',
  'Паж Мечей', 'Рыцарь Мечей', 'Королева Мечей', 'Король Мечей',

  'Туз Жезлов', 'Двойка Жезлов', 'Тройка Жезлов', 'Четверка Жезлов',
  'Пятерка Жезлов', 'Шестерка Жезлов', 'Семерка Жезлов',
  'Восьмерка Жезлов', 'Девятка Жезлов', 'Десятка Жезлов',
  'Паж Жезлов', 'Рыцарь Жезлов', 'Королева Жезлов', 'Король Жезлов'
];

const FREE_POSITIONS = [
  'Суть ситуации',
  'Что важно понять',
  'Совет и возможное направление развития'
];

// Перемешивание и вытягивание трёх разных карт
function drawFreeCards() {
  const deck = [...DECK];

  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }

  return FREE_POSITIONS.map((position, index) => ({
    position,
    name: deck[index]
  }));
}

// Безопасное освобождение блокировки
async function releaseLock(lockKey, lockToken) {
  if (!lockKey || !lockToken) return;

  await redis.eval(
    `if redis.call("get", KEYS[1]) == ARGV[1]
     then return redis.call("del", KEYS[1])
     else return 0 end`,
    [lockKey],
    [lockToken]
  );
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({
      error: 'Method not allowed'
    });
  }

  let lockKey = null;
  let lockToken = null;

  try {
    const question =
      typeof req.body?.question === 'string'
        ? req.body.question.trim()
        : '';

    const isFree = req.body?.isFree === true;

    if (!question) {
      return res.status(400).json({
        error: 'Пожалуйста, укажи свой вопрос.'
      });
    }

    if (!YANDEX_API_KEY || !YANDEX_FOLDER_ID) {
      throw new Error('Не настроены ключи YandexGPT.');
    }

    // Защита бесплатного вопроса
    if (isFree) {
      const forwardedFor = req.headers['x-forwarded-for'];

      const ip = (
        typeof forwardedFor === 'string'
          ? forwardedFor.split(',')[0].trim()
          : req.socket.remoteAddress || 'unknown'
      );

const fridayKey = getCurrentFridayKeyMoscow();
const freeKey = `free_trial:${ip}:${fridayKey}`;
      const hasUsedFree = await redis.get(freeKey);

      if (hasUsedFree) {
        return res.status(403).json({
          error: 'Вы уже использовали бесплатный вопрос.'
        });
      }

      // Не допускаем одновременную генерацию нескольких бесплатных ответов
lockKey = `free_trial_lock:${ip}:${fridayKey}`;
      lockToken = randomUUID();

      const lock = await redis.set(
        lockKey,
        lockToken,
        { nx: true, ex: 300 }
      );

      if (!lock) {
        lockKey = null;
        lockToken = null;

        return res.status(429).json({
          error: 'Бесплатный расклад уже готовится. Подожди немного.'
        });
      }
    }

    // Для бесплатного расклада вытягиваем три карты
    const cards = isFree ? drawFreeCards() : [];

    const cardsDescription = cards
      .map((card, index) =>
        `${index + 1}. ${card.position}: ${card.name}`
      )
      .join('\n');

    const systemPrompt = `
Ты — чуткий и мудрый таролог-консультант,
работающий в авторской методике Виктории Нос.

Твоя задача — дать человеку глубокий, бережный
и конкретный ответ на его вопрос.

ОБЯЗАТЕЛЬНЫЕ ПРАВИЛА:

1. Используй только те карты, которые указаны в запросе.
2. Рассматривай все три карты как единую историю.
3. Учитывай позиции карт, их сочетания и взаимное влияние.
4. Не перечисляй отдельные словарные значения карт.
5. Не повторяй одну мысль разными словами.
6. Отвечай именно на заданный вопрос.
7. Не запугивай и не обещай неизбежного будущего.
8. Не придумывай дополнительные карты.
9. Пиши на русском языке.
10. Обращайся к человеку на «ты».

СТИЛЬ:

Тёплый, глубокий, красивый и естественный.
Без шаблонных вступлений.
Без HTML-тегов.
Используй короткие абзацы, удобные для телефона.

СТРУКТУРА:

Сначала раскрой главную суть ситуации.
Затем объясни важные нюансы и взаимосвязи карт.
В конце дай цельный вывод и практический совет.
`;

    const userPrompt = isFree
      ? `
Вопрос человека:
${question}

Три выпавшие карты:
${cardsDescription}

Составь единое толкование по сочетанию этих трёх карт.
Каждая карта должна быть рассмотрена в своей позиции.
Дай содержательный ответ именно на вопрос человека.
`
      : `
Вопрос человека:
${question}

Дай содержательный и бережный ответ на вопрос.
`;

    console.log('TAROT.JS: отправляю запрос к YandexGPT');

    const response = await fetch(
      'https://llm.api.cloud.yandex.net/foundationModels/v1/completion',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Api-Key ${YANDEX_API_KEY}`
        },
        body: JSON.stringify({
          modelUri: `gpt://${YANDEX_FOLDER_ID}/yandexgpt/latest`,
          completionOptions: {
            stream: false,
            temperature: 0.7,
            maxTokens: isFree ? 900 : 800
          },
          messages: [
            {
              role: 'system',
              text: systemPrompt
            },
            {
              role: 'user',
              text: userPrompt
            }
          ]
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      console.error('Ошибка YandexGPT:', data);

      return res.status(502).json({
        error: 'Не удалось получить толкование. Попробуй ещё раз.'
      });
    }

    const answer =
      data.result?.alternatives?.[0]?.message?.text;

    if (!answer) {
      throw new Error('YandexGPT вернул пустой ответ.');
    }

    // Засчитываем бесплатный вопрос только после успешной генерации
    if (isFree) {
      const forwardedFor = req.headers['x-forwarded-for'];

      const ip = (
        typeof forwardedFor === 'string'
          ? forwardedFor.split(',')[0].trim()
          : req.socket.remoteAddress || 'unknown'
      );

     await redis.set(
  `free_trial:${ip}:${getCurrentFridayKeyMoscow()}`,
  'true',
  { ex: 691200 }
);
    }

    return res.status(200).json({
      answer,
      cards,
      spreadType: isFree ? 'free_3' : null
    });

  } catch (error) {
    console.error('ОШИБКА В TAROT.JS:', error);

    return res.status(500).json({
      error: 'Не удалось подготовить расклад. Попробуй ещё раз.'
    });

  } finally {
    if (lockKey && lockToken) {
      try {
        await releaseLock(lockKey, lockToken);
      } catch (error) {
        console.error('Не удалось освободить блокировку:', error);
      }
    }
  }
}
