
const YANDEX_API_KEY = process.env.YANDEX_API_KEY;
const YANDEX_FOLDER_ID = process.env.YANDEX_FOLDER_ID;

module.exports = async function handler(req, res) {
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
    const { personalCard, dailyCard } = req.body || {};

    if (
      typeof personalCard !== 'string' ||
      typeof dailyCard !== 'string' ||
      !personalCard.trim() ||
      !dailyCard.trim() ||
      personalCard.length > 100 ||
      dailyCard.length > 100
    ) {
      return res.status(400).json({
        error: 'Не удалось определить карты'
      });
    }

    if (!YANDEX_API_KEY || !YANDEX_FOLDER_ID) {
      console.error('Не заданы ключи YandexGPT');

      return res.status(500).json({
        error: 'Сервис временно недоступен'
      });
    }

    const messages = [
      {
        role: 'system',
        text: `Ты — авторский таролог-консультант проекта «Истина в Таро».

Твоя задача — создать красивое, глубокое и понятное послание на день, объединяя значения двух карт Таро.

Первая карта — персональный Аркан человека.
Вторая карта — карта сегодняшнего дня.

Не трактуй карты по отдельности как словарь значений. Раскрой именно их сочетание: как личные качества и внутренние задачи человека могут проявиться сегодня.

Структура ответа:

1. Общий смысл сочетания карт — 2–3 предложения.
2. На что сегодня стоит обратить внимание — 2–3 предложения.
3. Мягкая практическая рекомендация — 1–2 предложения.

Обращайся к человеку на «ты».
Пиши тепло, бережно, красиво и конкретно.
Не используй пугающие формулировки, категоричные предсказания и обещания неизбежных событий.
Не выдумывай обстоятельства жизни человека.
Не используй HTML-теги, заголовки в Markdown или списки с цифрами.
Разделяй смысловые части переносами строк.
Объём — примерно 120–170 слов.`
      },
      {
        role: 'user',
        text: `Персональный Аркан: ${personalCard.trim()}.
Карта дня: ${dailyCard.trim()}.

Создай единое послание из сочетания этих двух карт.`
      }
    ];

    console.log(
      '🧠 DAILY-COMBINATION: отправляю запрос к YandexGPT...'
    );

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
            maxTokens: 500
          },
          messages
        })
      }
    );

    if (!response.ok) {
      const errorData = await response.text();

      console.error('Ошибка YandexGPT:', errorData);

      return res.status(502).json({
        error: 'Не удалось подготовить послание'
      });
    }

    const data = await response.json();

    const answer =
      data?.result?.alternatives?.[0]?.message?.text;

    if (!answer) {
      throw new Error('YandexGPT вернул пустой ответ');
    }

    return res.status(200).json({ answer });

  } catch (error) {
    console.error(
      'Ошибка DAILY-COMBINATION:',
      error.message
    );

    return res.status(500).json({
      error: 'Не удалось подготовить послание. Попробуй ещё раз.'
    });
  }
};
