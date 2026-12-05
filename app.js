// === КОНФИГУРАЦИЯ СВОЙСТВ ===
const COLORS = [
  {
    id: 'red',
    name: 'Красный',
    hex: '#ff3b30',
    audio: 'assets/sounds/color_red.mp3'
  },
  {
    id: 'blue',
    name: 'Синий',
    hex: '#007aff',
    audio: 'assets/sounds/color_blue.mp3'
  },
  {
    id: 'yellow',
    name: 'Жёлтый',
    hex: '#ffcc00',
    audio: 'assets/sounds/color_yellow.mp3'
  }
];

const SHAPES = [
  {
    id: 'circle',
    name: 'Круг',
    audio: 'assets/sounds/shape_circle.mp3'
  },
  {
    id: 'square',
    name: 'Квадрат',
    audio: 'assets/sounds/shape_square.mp3'
  },
  {
    id: 'triangle',
    name: 'Треугольник',
    audio: 'assets/sounds/shape_triangle.mp3'
  }
];

const SIZES = [
  {
    id: 'large',
    name: 'Большой',
    px: 115,
    audio: 'assets/sounds/size_large.mp3'
  },
  {
    id: 'medium',
    name: 'Средний',
    px: 82,
    audio: 'assets/sounds/size_medium.mp3'
  },
  {
    id: 'small',
    name: 'Маленький',
    px: 54,
    audio: 'assets/sounds/size_small.mp3'
  }
];

const PRAISE_ITEMS = [
  { text: 'Умница! Всё правильно!', audio: 'assets/sounds/praise_1.mp3' },
  { text: 'Молодец! Здорово получилось!', audio: 'assets/sounds/praise_2.mp3' },
  { text: 'Ура! Ты справилась!', audio: 'assets/sounds/praise_3.mp3' },
  { text: 'Какая ты внимательная! Супер!', audio: 'assets/sounds/praise_4.mp3' },
  { text: 'Отлично! Так держать!', audio: 'assets/sounds/praise_5.mp3' }
];

// === СОСТОЯНИЕ ИГРЫ ===
let currentLevel = 1;
let score = 0;
let remainingItems = 0;
let hintTimer = null;
let audioCtx = null;

let selectedRuVoice = null;
let bgMusicAudio = null;
let activeAudioList = [];

// === ИНИЦИАЛИЗАЦИЯ ===
window.addEventListener('DOMContentLoaded', () => {
  setupParentButton();
  setupLevelModal();

  // Показываем заставку 3 секунды, затем стартуем игру
  setTimeout(() => {
    document.getElementById('splash-screen').classList.remove('active');
    document.getElementById('game-screen').classList.add('active');
    startRound();
  }, 3000);
});

// === ПОДБОР ЛУЧШЕГО РУССКОГО ГОЛОСА (ЗАПАСНОЙ ВАРИАНТ) ===
function pickBestRussianVoice() {
  if (!('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices() || [];
  const ruVoices = voices.filter(v => v.lang && v.lang.toLowerCase().startsWith('ru'));
  if (ruVoices.length === 0) return null;

  const preferredKeywords = [
    'google',
    'natural',
    'neural',
    'premium',
    'enhanced',
    'irina',
    'milena',
    'svetlana',
    'elena'
  ];

  for (const kw of preferredKeywords) {
    const match = ruVoices.find(v => v.name.toLowerCase().includes(kw));
    if (match) return match;
  }

  return ruVoices[0];
}

if ('speechSynthesis' in window) {
  selectedRuVoice = pickBestRussianVoice();
  window.speechSynthesis.onvoiceschanged = () => {
    selectedRuVoice = pickBestRussianVoice();
  };
}

function setMusicDucked(ducked) {
  if (!bgMusicAudio) return;
  bgMusicAudio.volume = ducked ? 0.22 : 0.7;
}

function stopCurrentVoice() {
  activeAudioList.forEach(a => {
    try {
      a.pause();
    } catch (e) {}
  });
  activeAudioList = [];
  if ('speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

// === СИНТЕЗАТОР РЕЧИ (ЕСЛИ ФАЙЛ НЕ НАЙДЕН) ===
function speak(text, onDone = null) {
  if (!('speechSynthesis' in window)) {
    if (onDone) onDone();
    return;
  }

  if (!selectedRuVoice) {
    selectedRuVoice = pickBestRussianVoice();
  }

  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'ru-RU';
  if (selectedRuVoice) {
    utterance.voice = selectedRuVoice;
  }
  utterance.rate = 0.92;
  utterance.pitch = 1.0;

  utterance.onend = () => {
    if (onDone) onDone();
  };
  utterance.onerror = () => {
    if (onDone) onDone();
  };

  window.speechSynthesis.speak(utterance);
}

// === ПРОИГРЫВАНИЕ ОДНОГО ФРАГМЕНТА (ФАЙЛ -> СИНТЕЗАТОР) ===
function playSegment(segment, onDone = null) {
  if (!segment.audio) {
    speak(segment.text, onDone);
    return;
  }

  const audio = new Audio(segment.audio);
  activeAudioList.push(audio);

  let finished = false;
  const done = () => {
    if (finished) return;
    finished = true;
    if (onDone) onDone();
  };

  audio.onended = done;
  audio.onerror = () => {
    speak(segment.text, done);
  };

  audio.play().catch(() => {
    speak(segment.text, done);
  });
}

// === ПРОИГРЫВАНИЕ ЦЕПОЧКИ СЛОВ ИЛИ ФРАЗЫ ===
// segments — массив объектов вида [{ text: 'Большой', audio: 'assets/sounds/size_large.mp3' }, ...]
function playSequence(segments, { duckMusic = false } = {}) {
  stopCurrentVoice();

  if (duckMusic) {
    setMusicDucked(true);
  }

  let index = 0;
  const next = () => {
    if (index >= segments.length) {
      if (duckMusic) {
        setMusicDucked(false);
      }
      return;
    }
    const current = segments[index++];
    playSegment(current, next);
  };

  next();
}

// === ПРОСТЫЕ ЗВУКОВЫЕ ЭФФЕКТЫ ===
function playTone(freq, type = 'sine', duration = 0.15) {
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    gain.gain.setValueAtTime(0.15, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + duration);
  } catch (e) {}
}

function playSuccessMelody() {
  // Если захочешь фоновую музыку при победе — раскомментируй:
  // if (!bgMusicAudio) {
  //   bgMusicAudio = new Audio('assets/sounds/win_music.mp3');
  //   bgMusicAudio.loop = true;
  // }
  // bgMusicAudio.currentTime = 0;
  // bgMusicAudio.volume = 0.7;
  // bgMusicAudio.play().catch(() => {});

  const notes = [523.25, 659.25, 783.99, 1046.50];
  notes.forEach((freq, i) => {
    setTimeout(() => playTone(freq, 'triangle', 0.25), i * 110);
  });
}

// === ОТРИСОВКА SVG-ФИГУРЫ ===
function createShapeSVG(colorHex, shapeId, sizePx) {
  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('width', sizePx);
  svg.setAttribute('height', sizePx);
  svg.setAttribute('viewBox', '0 0 100 100');

  let el;
  if (shapeId === 'circle') {
    el = document.createElementNS(svgNS, 'circle');
    el.setAttribute('cx', '50');
    el.setAttribute('cy', '50');
    el.setAttribute('r', '44');
  } else if (shapeId === 'square') {
    el = document.createElementNS(svgNS, 'rect');
    el.setAttribute('x', '10');
    el.setAttribute('y', '10');
    el.setAttribute('width', '80');
    el.setAttribute('height', '80');
    el.setAttribute('rx', '14');
  } else if (shapeId === 'triangle') {
    el = document.createElementNS(svgNS, 'polygon');
    el.setAttribute('points', '50,8 92,88 8,88');
    el.setAttribute('stroke-linejoin', 'round');
  }

  el.setAttribute('fill', colorHex);
  el.setAttribute('stroke', '#ffffff');
  el.setAttribute('stroke-width', '4');
  svg.appendChild(el);
  return svg;
}

// === ГЕНЕРАЦИЯ РАУНДА ПО УРОВНЮ ===
function startRound() {
  clearTimeout(hintTimer);
  const basketsEl = document.getElementById('baskets-container');
  const itemsEl = document.getElementById('items-container');
  const bannerEl = document.getElementById('task-banner');

  basketsEl.innerHTML = '';
  itemsEl.innerHTML = '';

  let baskets = [];
  let items = [];

  if (currentLevel === 1) {
    bannerEl.textContent = 'Разложи по цветам';
    baskets = COLORS.map(c => ({
      matchKey: c.id,
      borderColor: c.hex,
      label: c.name,
      icon: createShapeSVG(c.hex, 'circle', 60)
    }));

    items = COLORS.map(c => {
      const randShape = SHAPES[Math.floor(Math.random() * SHAPES.length)];
      return {
        matchKey: c.id,
        color: c,
        shape: randShape,
        size: SIZES[1],
        speechSegments: [
          { text: c.name, audio: c.audio },
          { text: randShape.name, audio: randShape.audio }
        ]
      };
    });

  } else if (currentLevel === 2) {
    bannerEl.textContent = 'Разложи по формам';
    baskets = SHAPES.map(s => ({
      matchKey: s.id,
      borderColor: '#78909c',
      label: s.name,
      icon: createShapeSVG('#90a4ae', s.id, 60)
    }));

    items = SHAPES.map(s => {
      const randColor = COLORS[Math.floor(Math.random() * COLORS.length)];
      return {
        matchKey: s.id,
        color: randColor,
        shape: s,
        size: SIZES[1],
        speechSegments: [
          { text: randColor.name, audio: randColor.audio },
          { text: s.name, audio: s.audio }
        ]
      };
    });

  } else if (currentLevel === 3) {
    bannerEl.textContent = 'Разложи по размеру';
    const baseShape = SHAPES[Math.floor(Math.random() * SHAPES.length)];
    baskets = SIZES.map(sz => ({
      matchKey: sz.id,
      borderColor: '#8d6e63',
      label: sz.name,
      icon: createShapeSVG('#bcaaa4', baseShape.id, sz.px * 0.65)
    }));

    items = SIZES.map(sz => {
      const randColor = COLORS[Math.floor(Math.random() * COLORS.length)];
      return {
        matchKey: sz.id,
        color: randColor,
        shape: baseShape,
        size: sz,
        speechSegments: [
          { text: sz.name, audio: sz.audio },
          { text: randColor.name, audio: randColor.audio },
          { text: baseShape.name, audio: baseShape.audio }
        ]
      };
    });

  } else if (currentLevel === 4) {
    bannerEl.textContent = 'Подбери цвет и форму';
    const combos = shuffleArray(
      COLORS.flatMap(c => SHAPES.map(s => ({ c, s })))
    ).slice(0, 3);

    baskets = combos.map(({ c, s }) => ({
      matchKey: `${c.id}_${s.id}`,
      borderColor: c.hex,
      label: `${c.name} ${s.name.toLowerCase()}`,
      icon: createShapeSVG(c.hex, s.id, 64)
    }));

    items = combos.map(({ c, s }) => {
      const randSize = SIZES[Math.floor(Math.random() * 2)];
      return {
        matchKey: `${c.id}_${s.id}`,
        color: c,
        shape: s,
        size: randSize,
        speechSegments: [
          { text: c.name, audio: c.audio },
          { text: s.name, audio: s.audio }
        ]
      };
    });

  } else {
    bannerEl.textContent = 'Цвет, форма и размер!';
    const combos = shuffleArray(
      COLORS.flatMap(c => SHAPES.flatMap(s => SIZES.map(sz => ({ c, s, sz }))))
    ).slice(0, 3);

    baskets = combos.map(({ c, s, sz }) => ({
      matchKey: `${c.id}_${s.id}_${sz.id}`,
      borderColor: c.hex,
      label: `${sz.name} ${c.name.toLowerCase()}`,
      icon: createShapeSVG(c.hex, s.id, sz.px * 0.68)
    }));

    items = combos.map(({ c, s, sz }) => ({
      matchKey: `${c.id}_${s.id}_${sz.id}`,
      color: c,
      shape: s,
      size: sz,
      speechSegments: [
        { text: sz.name, audio: sz.audio },
        { text: c.name, audio: c.audio },
        { text: s.name, audio: s.audio }
      ]
    }));
  }

  baskets.forEach(b => {
    const div = document.createElement('div');
    div.className = 'basket';
    div.dataset.matchKey = b.matchKey;
    div.style.borderColor = b.borderColor;
    div.appendChild(b.icon);

    const lbl = document.createElement('div');
    lbl.className = 'basket-label';
    lbl.textContent = b.label;
    div.appendChild(lbl);

    basketsEl.appendChild(div);
  });

  const shuffledItems = shuffleArray(items);
  remainingItems = shuffledItems.length;

  shuffledItems.forEach(item => {
    const slot = document.createElement('div');
    slot.className = 'shape-slot';

    const shapeDiv = document.createElement('div');
    shapeDiv.className = 'draggable-shape';
    shapeDiv.dataset.matchKey = item.matchKey;
    shapeDiv.dataset.speechSegments = JSON.stringify(item.speechSegments);
    shapeDiv.appendChild(createShapeSVG(item.color.hex, item.shape.id, item.size.px));

    enableDrag(shapeDiv);
    slot.appendChild(shapeDiv);
    itemsEl.appendChild(slot);
  });

  resetHintTimer();
}

// === ЛОГИКА ПЕРЕТАСКИВАНИЯ ПАЛЬЦЕМ (POINTER EVENTS) ===
function enableDrag(el) {
  let startX = 0, startY = 0;
  let isDragging = false;

  el.addEventListener('pointerdown', (e) => {
    isDragging = true;
    el.setPointerCapture(e.pointerId);
    el.classList.add('dragging');
    startX = e.clientX;
    startY = e.clientY;

    playTone(440, 'sine', 0.08);
    const segments = JSON.parse(el.dataset.speechSegments || '[]');
    playSequence(segments);
    resetHintTimer();
  });

  el.addEventListener('pointermove', (e) => {
    if (!isDragging) return;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;
    el.style.transform = `translate(${dx}px, ${dy}px) scale(1.15)`;

    const targetBasket = getBasketUnderPoint(e.clientX, e.clientY);
    document.querySelectorAll('.basket').forEach(b => b.classList.remove('highlight'));
    if (targetBasket) targetBasket.classList.add('highlight');
  });

  el.addEventListener('pointerup', (e) => {
    if (!isDragging) return;
    isDragging = false;
    el.classList.remove('dragging');
    document.querySelectorAll('.basket').forEach(b => b.classList.remove('highlight'));

    const targetBasket = getBasketUnderPoint(e.clientX, e.clientY);

    if (targetBasket && targetBasket.dataset.matchKey === el.dataset.matchKey) {
      playSuccessDrop();
      el.style.visibility = 'hidden';
      remainingItems--;
      resetHintTimer();

      if (remainingItems === 0) {
        onRoundComplete();
      }
    } else {
      playTone(220, 'sine', 0.12);
      el.style.transform = 'translate(0px, 0px) scale(1)';
    }
  });
}

function playSuccessDrop() {
  playTone(587.33, 'sine', 0.1);
  setTimeout(() => playTone(880, 'sine', 0.15), 80);
}

function getBasketUnderPoint(x, y) {
  const baskets = document.querySelectorAll('.basket');
  for (const basket of baskets) {
    const rect = basket.getBoundingClientRect();
    if (
      x >= rect.left - 15 &&
      x <= rect.right + 15 &&
      y >= rect.top - 15 &&
      y <= rect.bottom + 15
    ) {
      return basket;
    }
  }
  return null;
}

// === УМНАЯ ПОДСКАЗКА ПРИ ЗАВИСАНИИ (6 СЕК) ===
function resetHintTimer() {
  clearTimeout(hintTimer);
  document.querySelectorAll('.basket').forEach(b => b.classList.remove('hint-pulse'));

  hintTimer = setTimeout(() => {
    const activeShapes = Array.from(document.querySelectorAll('.draggable-shape'))
      .filter(el => el.style.visibility !== 'hidden');
    if (activeShapes.length === 0) return;

    const targetKey = activeShapes[0].dataset.matchKey;
    const matchingBasket = document.querySelector(`.basket[data-match-key="${targetKey}"]`);
    if (matchingBasket) {
      matchingBasket.classList.add('hint-pulse');
    }
  }, 6000);
}

// === ЗАВЕРШЕНИЕ РАУНДА И ПОХВАЛА ===
function onRoundComplete() {
  clearTimeout(hintTimer);
  score++;
  document.getElementById('score-val').textContent = score;

  const praise = PRAISE_ITEMS[Math.floor(Math.random() * PRAISE_ITEMS.length)];
  document.getElementById('praise-text').textContent = praise.text;
  document.getElementById('celebration-overlay').classList.remove('hidden');

  playSuccessMelody();
  setTimeout(() => {
    playSequence([praise], { duckMusic: true });
  }, 350);

  setTimeout(() => {
    if (bgMusicAudio) {
      bgMusicAudio.pause();
    }
    document.getElementById('celebration-overlay').classList.add('hidden');
    startRound();
  }, 2800);
}

// === РОДИТЕЛЬСКАЯ КНОПКА С УДЕРЖАНИЕМ 1.5 СЕК ===
function setupParentButton() {
  const btn = document.getElementById('parent-btn');
  const circle = document.querySelector('.progress-ring__circle');
  const circumference = 144.5;
  let holdInterval = null;
  let progress = 0;

  const startHold = (e) => {
    e.preventDefault();
    progress = 0;
    holdInterval = setInterval(() => {
      progress += 5;
      const offset = circumference - (progress / 100) * circumference;
      circle.style.strokeDashoffset = offset;
      if (progress >= 100) {
        clearInterval(holdInterval);
        circle.style.strokeDashoffset = circumference;
        openLevelModal();
      }
    }, 75);
  };

  const cancelHold = () => {
    clearInterval(holdInterval);
    circle.style.strokeDashoffset = circumference;
  };

  btn.addEventListener('pointerdown', startHold);
  btn.addEventListener('pointerup', cancelHold);
  btn.addEventListener('pointerleave', cancelHold);
}

function setupLevelModal() {
  const modal = document.getElementById('parent-modal');
  const buttons = document.querySelectorAll('.lvl-btn');

  buttons.forEach(btn => {
    btn.addEventListener('click', () => {
      currentLevel = Number(btn.dataset.level);
      buttons.forEach(b => b.classList.remove('active-lvl'));
      btn.classList.add('active-lvl');
      modal.classList.add('hidden');
      startRound();
    });
  });

  document.getElementById('close-modal-btn').addEventListener('click', () => {
    modal.classList.add('hidden');
  });
}

function openLevelModal() {
  document.querySelectorAll('.lvl-btn').forEach(b => {
    b.classList.toggle('active-lvl', Number(b.dataset.level) === currentLevel);
  });
  document.getElementById('parent-modal').classList.remove('hidden');
}

function shuffleArray(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
