
const YANDEX_API_KEY = process.env.YANDEX_API_KEY;
const YANDEX_FOLDER_ID = process.env.YANDEX_FOLDER_ID;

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

  try {
    const question =
      typeof req.body?.question === 'string'
        ? req.body.question.trim()
        : '';

const isFree = req.body?.isFree === true;
const freeType = req.body?.freeType || null;
const isFridayFree = isFree && freeType === 'friday';
    if (!question) {
      return res.status(400).json({
        error: 'Пожалуйста, укажи свой вопрос.'
      });
    }

    if (!YANDEX_API_KEY || !YANDEX_FOLDER_ID) {
      throw new Error('Не настроены ключи YandexGPT.');
    }

    // Для бесплатного расклада вытягиваем три карты
const cards = (isFree || isFridayFree) ? drawFreeCards() : [];
    const cardsDescription = cards
      .map((card, index) =>
        `${index + 1}. ${card.position}: ${card.name}`
      )
      .join('\n');

    const systemPrompt = `
Ты — опытный таролог, работающий в авторской методике Виктории Нос.

Твоя задача — дать человеку глубокий, конкретный и полезный ответ на его вопрос.

ОСНОВНЫЕ ПРАВИЛА:

1. Анализируй все три карты как единую историю, а не как набор отдельных трактовок.
2. Учитывай позиции карт, их сочетания, противоречия и взаимное влияние.
3. Не перечисляй словарные значения карт — давай конкретный ответ на вопрос.
4. Показывай важные нюансы, которые могут быть не очевидны клиенту.
5. Предлагай конкретные практические шаги (что делать, что сказать, на что обратить внимание).
6. Не запугивай и не обещай неизбежного будущего.
7. Не придумывай дополнительные карты — используй только указанные.
8. Пиши на русском языке, обращайся на «ты».

СТРУКТУРА ОТВЕТА:

1. ГЛАВНОЕ — одним абзацем: что происходит в ситуации (суть).
2. КОНКРЕТИКА — как карты раскрывают ситуацию (2-3 абзаца).
3. СОВЕТ — что конкретно делать (1-2 абзаца).
4. ИТОГ — короткий вывод (1 абзац).

СТИЛЬ:

Тёплый, глубокий, конкретный, без воды.
Используй короткие абзацы, удобные для чтения с телефона.
Не используй HTML-теги.
Не используй общие фразы вроде «будьте уверены в себе» — давай конкретные советы.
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
// Отправка в Google-таблицу
const GOOGLE_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbwhT8r3aoKhvn82qpsdG4UwR9281oCWuyYV7Gdbl-SeZDarqDcnIkduvEhIJ-AZQTq3OA/exec';

const formData = new URLSearchParams();
formData.append('name', 'Клиент (бесплатно)');
formData.append('contact', 'Не указано');
formData.append('question', question);
formData.append('package', isFree ? (freeType === 'friday' ? 'free_friday' : 'free_3') : 'single');
formData.append('amount', '0');

fetch(GOOGLE_SCRIPT_URL, {
  method: 'POST',
  body: formData
}).catch(error => {
  console.error('Ошибка отправки в таблицу:', error);
});
   return res.status(200).json({
  answer,
  cards,
  spreadType: isFree ? 'free_3' : null,
  freeType: isFree ? freeType : null
});

  } catch (error) {
    console.error('ОШИБКА В TAROT.JS:', error);

    return res.status(500).json({
      error: 'Не удалось подготовить расклад. Попробуй ещё раз.'
    });
  }
}
