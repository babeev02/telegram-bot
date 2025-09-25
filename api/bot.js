const TelegramBot = require('node-telegram-bot-api');
const express = require('express');

const app = express();
app.use(express.json());

const TOKEN = '7545126038:AAHWD4Bh3D6Y2CNoEZIWzb4qsnMLQ_StHY0';
const VERCEL_TOKEN = process.env.VERCEL_TOKEN || 'default-token'; // Берем из переменных окружения

const bot = new TelegramBot(TOKEN, { polling: false });

// Простая проверка авторизации
app.use('/api/bot', (req, res, next) => {
  // Пропускаем все запросы от Telegram (у них нет авторизации)
  if (req.method === 'POST' && req.body) {
    return next();
  }
  res.status(401).send('Unauthorized');
});

// Храним состояния в памяти
const userStates = new Map();

function getUserState(chatId) {
  if (!userStates.has(chatId)) {
    userStates.set(chatId, {
      state: 'main',
      categories: [],
      date: '',
      audience: '',
      essence: '',
      kb_link: ''
    });
  }
  return userStates.get(chatId);
}

function getMainKeyboard() {
  return {
    inline_keyboard: [
      [{ text: "📝 Создать новость", callback_data: "create_news" }],
      [{ text: "📊 Статистика", callback_data: "show_stats" }]
    ]
  };
}

function getCategoriesKeyboard(selectedCategories = []) {
  const categories = ["Маркетинг", "Продажи", "IT", "HR", "Финансы", "Производство", "Логистика", "Юристы", "Безопасность", "Другое"];
  
  const keyboard = [];
  for (let i = 0; i < categories.length; i += 2) {
    const row = [];
    if (categories[i]) {
      const isSelected = selectedCategories.includes(categories[i]);
      row.push({ 
        text: `${isSelected ? "✅ " : ""}${categories[i]}`, 
        callback_data: `toggle_category:${categories[i]}`
      });
    }
    if (categories[i + 1]) {
      const isSelected = selectedCategories.includes(categories[i + 1]);
      row.push({ 
        text: `${isSelected ? "✅ " : ""}${categories[i + 1]}`, 
        callback_data: `toggle_category:${categories[i + 1]}`
      });
    }
    keyboard.push(row);
  }
  
  keyboard.push([
    { text: "✅ Готово", callback_data: "categories_done" },
    { text: "🔙 Назад", callback_data: "back_to_main" }
  ]);
  
  return { inline_keyboard: keyboard };
}

function getBackKeyboard() {
  return {
    inline_keyboard: [
      [{ text: "🔙 Назад", callback_data: "back_to_main" }]
    ]
  };
}

function buildPreview(state) {
  let text = "<b>📰 Драфт новости</b>\n\n";
  if (state.categories.length > 0) text += `🏷️ <b>Категории:</b> ${state.categories.join(', ')}\n`;
  if (state.date) text += `📅 <b>Дата запуска:</b> ${state.date}\n`;
  if (state.audience) text += `👥 <b>Аудитория:</b> ${state.audience}\n`;
  if (state.essence) text += `💡 <b>Суть:</b> ${state.essence}\n`;
  if (state.kb_link) text += `🔗 <b>База знаний:</b> ${state.kb_link}\n`;
  return text;
}

// Обработка команд
bot.onText(/\/start/, (msg) => {
  const chatId = msg.chat.id;
  userStates.delete(chatId);
  
  const text = "Привет! Выберите действие:";
  bot.sendMessage(chatId, text, {
    parse_mode: 'HTML',
    reply_markup: getMainKeyboard()
  });
});

// Обработка callback кнопок
bot.on('callback_query', (callbackQuery) => {
  const chatId = callbackQuery.message.chat.id;
  const messageId = callbackQuery.message.message_id;
  const data = callbackQuery.data;
  const state = getUserState(chatId);

  bot.answerCallbackQuery(callbackQuery.id);

  if (data === 'create_news') {
    state.state = 'selecting_categories';
    const text = buildPreview(state) + "\n📝 <b>Создание новости</b>\n\nВыберите категории (можно несколько):";
    bot.editMessageText(text, {
      chat_id: chatId,
      message_id: messageId,
      parse_mode: 'HTML',
      reply_markup: getCategoriesKeyboard(state.categories)
    });
  }
  else if (data === 'show_stats') {
    const text = "📊 <b>Статистика</b>\n\nСтатистика временно недоступна.";
    bot.editMessageText(text, {
      chat_id: chatId,
      message_id: messageId,
      parse_mode: 'HTML',
      reply_markup: getMainKeyboard()
    });
  }
  else if (data === 'back_to_main') {
    state.state = 'main';
    const text = buildPreview(state) + "\n🤖 <b>Выберите действие:</b>";
    bot.editMessageText(text, {
      chat_id: chatId,
      message_id: messageId,
      parse_mode: 'HTML',
      reply_markup: getMainKeyboard()
    });
  }
  else if (data.startsWith('toggle_category:')) {
    const category = data.split(':')[1];
    const index = state.categories.indexOf(category);
    
    if (index > -1) {
      state.categories.splice(index, 1);
    } else {
      state.categories.push(category);
    }
    
    const text = buildPreview(state) + "\n📝 <b>Создание новости</b>\n\nВыберите категории (можно несколько):";
    bot.editMessageText(text, {
      chat_id: chatId,
      message_id: messageId,
      parse_mode: 'HTML',
      reply_markup: getCategoriesKeyboard(state.categories)
    });
  }
  else if (data === 'categories_done') {
    if (state.categories.length === 0) {
      const text = buildPreview(state) + "\n❌ <b>Выберите хотя бы одну категорию!</b>\n\nВыберите категории (можно несколько):";
      bot.editMessageText(text, {
        chat_id: chatId,
        message_id: messageId,
        parse_mode: 'HTML',
        reply_markup: getCategoriesKeyboard(state.categories)
      });
      return;
    }
    
    state.state = 'waiting_date';
    const text = buildPreview(state) + "\n📅 Введите дату запуска:";
    bot.editMessageText(text, {
      chat_id: chatId,
      message_id: messageId,
      parse_mode: 'HTML',
      reply_markup: getBackKeyboard()
    });
  }
});

// Обработка текстовых сообщений
bot.on('message', (msg) => {
  if (msg.text?.startsWith('/')) return;
  
  const chatId = msg.chat.id;
  const state = getUserState(chatId);
  
  switch (state.state) {
    case 'waiting_date':
      state.date = msg.text;
      state.state = 'waiting_audience';
      bot.sendMessage(chatId, buildPreview(state) + "\n👥 Введите целевую аудиторию:", {
        parse_mode: 'HTML',
        reply_markup: getBackKeyboard()
      });
      break;
      
    case 'waiting_audience':
      state.audience = msg.text;
      state.state = 'waiting_essence';
      bot.sendMessage(chatId, buildPreview(state) + "\n💡 Введите суть новости:", {
        parse_mode: 'HTML',
        reply_markup: getBackKeyboard()
      });
      break;
      
    case 'waiting_essence':
      state.essence = msg.text;
      state.state = 'waiting_kb_link';
      bot.sendMessage(chatId, buildPreview(state) + "\n🔗 Введите ссылку на базу знаний:", {
        parse_mode: 'HTML',
        reply_markup: getBackKeyboard()
      });
      break;
      
    case 'waiting_kb_link':
      state.kb_link = msg.text;
      state.state = 'main';
      bot.sendMessage(chatId, buildPreview(state) + "\n✅ <b>Новость успешно создана!</b>\n\nВыберите следующее действие:", {
        parse_mode: 'HTML',
        reply_markup: getMainKeyboard()
      });
      break;
  }
});

// Вебхук для Vercel
app.post('/api/bot', (req, res) => {
  console.log('Received update:', JSON.stringify(req.body));
  bot.processUpdate(req.body);
  res.status(200).send('OK');
});

app.get('/', (req, res) => {
  res.send('Telegram Bot is running!');
});

// Обработка ошибок
app.use((err, req, res, next) => {
  console.error('Error:', err);
  res.status(500).send('Internal Server Error');
});

module.exports = app;