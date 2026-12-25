import { Redis } from '@upstash/redis';

const redis = new Redis({
  url: process.env.KV_REST_API_URL,
  token: process.env.KV_REST_API_TOKEN,
});

const SPREAD_PRICES = {
  single: 99,
  love_pack: 99,
  money_pack: 99,
  my_path_pack: 99,
  choices_pack: 99,
  followup: 99,
  compatibility: 199,
  life_code: 199,
  leave_2026: 299,
  wallpaper_love: 299,
  wallpaper_money: 299,
  life_navigator: 349,
  year_2027: 399,
  club_month: 390,
    arcana_detail: 99,
};

const SPREAD_NAMES = {
  single: 'Персональный расклад Таро',
  love_pack: 'Расклад: Любовь и отношения',
  money_pack: 'Расклад: Деньги и реализация',
  my_path_pack: 'Расклад: Мой новый этап',
  choices_pack: 'Расклад: Выбор пути',
  followup: 'Уточняющий вопрос по раскладу',
  compatibility: 'Совместимость по датам рождения',
  life_code: 'Твой жизненный код',
  leave_2026: 'Что оставить в 2026 году',
  wallpaper_love: 'Персональная арт-заставка: Гармония в любви',
  wallpaper_money: 'Персональная арт-заставка: Магнит финансов',
  life_navigator: 'Твой навигатор по жизни',
  year_2027: 'Большой прогноз на 2027 год (7 сфер)',
  club_month: 'Подписка: Клуб Истина в Таро (30 дней)',
    arcana_detail: 'Подробный разбор твоего Аркана'
};

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const {
  spreadType = 'single',
  question = '',
  questions = [],
  birthDate = '',
  partnerBirthDate = '',
  userEmail = '',
  arcanName = ''
} = req.body;

    const amount = SPREAD_PRICES[spreadType];
    if (!amount) {
      return res.status(400).json({ error: 'Неизвестный тип услуги' });
    }

    const orderId = `tarot_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
    const description = SPREAD_NAMES[spreadType] || 'Информационная услуга Истина в Таро';

    const authString = Buffer.from(
      `${process.env.YOOKASSA_SHOP_ID}:${process.env.YOOKASSA_SECRET_KEY}`
    ).toString('base64');

    const paymentPayload = {
      amount: {
        value: amount.toFixed(2),
        currency: 'RUB'
      },
      confirmation: {
        type: 'embedded'
      },
      capture: true,
      description: `${description} (${orderId})`,
      metadata: {
        orderId,
        spreadType,
        userEmail
      }
    };

    if (userEmail) {
      paymentPayload.receipt = {
        customer: { email: userEmail },
        items: [
          {
            description: description.substring(0, 128),
            quantity: '1.00',
            amount: {
              value: amount.toFixed(2),
              currency: 'RUB'
            },
            vat_code: 1,
            payment_mode: 'full_payment',
            payment_subject: 'service'
          }
        ]
      };
    }

    const ykResponse = await fetch('https://api.yookassa.ru/v3/payments', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Idempotence-Key': orderId,
        'Authorization': `Basic ${authString}`
      },
      body: JSON.stringify(paymentPayload)
    });

    const paymentData = await ykResponse.json();

    if (!ykResponse.ok) {
      console.error('YooKassa error:', paymentData);
      return res.status(500).json({ error: 'Ошибка создания платежа в ЮKassa' });
    }

   await redis.set(
  `order:${orderId}`,
  JSON.stringify({
    orderId,
    paymentId: paymentData.id,
    status: 'pending',
    spreadType,
    amount,
    question,
    questions: Array.isArray(questions) ? questions : [],
    birthDate,
    birthDate1: birthDate,
    birthDate2: partnerBirthDate,
    partnerBirthDate,
    userEmail,
    arcanName,
    createdAt: new Date().toISOString()
  }),
  { ex: 60 * 60 * 24 * 7 }
);

    return res.status(200).json({
      orderId,
      paymentId: paymentData.id,
      confirmation_token: paymentData.confirmation?.confirmation_token,
      amount
    });
  } catch (err) {
    console.error('Create payment error:', err);
    return res.status(500).json({ error: 'Внутренняя ошибка сервера при создании платежа' });
  }
}
