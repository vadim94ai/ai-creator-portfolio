export interface ProjectItem {
  id: number;
  title: string;
  category: string;
  year: string;
  description: string;
  videoSrc: string;
  poster: string;
  tags: [string, string, string];
}

// Existing user videos from the portfolio (4 unique 16:9 streams)
export const USER_VIDEOS = [
  {
    src: "https://videos.pexels.com/video-files/3129957/3129957-uhd_2560_1440_25fps.mp4",
    poster: "https://images.pexels.com/photos/3129957/pexels-photo-3129957.jpeg?auto=compress&cs=tinysrgb&w=800",
  },
  {
    src: "https://videos.pexels.com/video-files/853889/853889-hd_1920_1080_25fps.mp4",
    poster: "https://images.pexels.com/photos/853889/pexels-photo-853889.jpeg?auto=compress&cs=tinysrgb&w=800",
  },
  {
    src: "https://videos.pexels.com/video-files/3163534/3163534-uhd_2560_1440_30fps.mp4",
    poster: "https://images.pexels.com/photos/3163534/pexels-photo-3163534.jpeg?auto=compress&cs=tinysrgb&w=800",
  },
  {
    src: "https://videos.pexels.com/video-files/3129671/3129671-uhd_2560_1440_30fps.mp4",
    poster: "https://images.pexels.com/photos/3129671/pexels-photo-3129671.jpeg?auto=compress&cs=tinysrgb&w=800",
  },
] as const;

const RAW_ITEMS: Array<{
  title: string;
  category: string;
  year: string;
  description: string;
  vIdx: number;
}> = [
  {
    title: "Aura Fashion",
    category: "AI Generation",
    year: "2026",
    description: "Генеративный фэшн-ролик и визуальная история для бренда на стыке искусства и нейросетей.",
    vIdx: 0,
  },
  {
    title: "Neuroscape",
    category: "Environment",
    year: "2026",
    description: "Серия генеративных пространств и цифровых миров с кинематографичным светом и физикой движения.",
    vIdx: 1,
  },
  {
    title: "Solar Pulse",
    category: "Motion & Video",
    year: "2026",
    description: "Оживление статики и настройка световой динамики с помощью генеративных моделей.",
    vIdx: 2,
  },
  {
    title: "Kinetic Flow",
    category: "Creative Code",
    year: "2026",
    description: "Экспериментальный моушн-этюд, объединяющий генеративный арт и интерактивную графику.",
    vIdx: 3,
  },
  {
    title: "Aura Fashion — Reel II",
    category: "AI Generation",
    year: "2026",
    description: "Вторая часть визуальной кампании с глубокой детализацией текстур и цветокоррекцией.",
    vIdx: 0,
  },
  {
    title: "Neuroscape — Horizon",
    category: "Environment",
    year: "2025",
    description: "Исследование атмосферных ландшафтов будущего для цифровых брендов.",
    vIdx: 1,
  },
  {
    title: "Lumen Study",
    category: "Motion & Video",
    year: "2026",
    description: "Промпт-инжиниринг и постановка виртуального света в генеративном видео.",
    vIdx: 2,
  },
  {
    title: "Chromatic Shift",
    category: "Postproduction",
    year: "2026",
    description: "Финальная сборка, визуальные эффекты и кинематографичная цветокоррекция.",
    vIdx: 3,
  },
  {
    title: "Velvet Synth",
    category: "AI Generation",
    year: "2026",
    description: "Генеративный арт-дирекшн для запуска нового визуального языка бренда.",
    vIdx: 0,
  },
  {
    title: "Deep Orbit",
    category: "Environment",
    year: "2026",
    description: "Иммерсивная 3D-среда и генеративная анимация пространства.",
    vIdx: 1,
  },
  {
    title: "Prism Motion",
    category: "Motion & Video",
    year: "2026",
    description: "Динамическая композиция с плавными переходами и физически точными отражениями.",
    vIdx: 2,
  },
  {
    title: "Form & Light",
    category: "Creative Code",
    year: "2026",
    description: "Смесь 3D, генеративного арта и классического графического дизайна.",
    vIdx: 3,
  },
  {
    title: "Aura Editorial",
    category: "AI Generation",
    year: "2026",
    description: "Эдиториал-кампания, созданная полностью в генеративном пайплайне.",
    vIdx: 0,
  },
  {
    title: "Silent Field",
    category: "Environment",
    year: "2025",
    description: "Минималистичная генеративная сцена с медленным движением камеры.",
    vIdx: 1,
  },
  {
    title: "Pulse Frame",
    category: "Motion & Video",
    year: "2026",
    description: "Короткий продуктовый фильм, объясняющий характер бренда за секунды.",
    vIdx: 2,
  },
  {
    title: "Neural Craft",
    category: "Creative Code",
    year: "2026",
    description: "Авторский подход к промпт-инжинирингу и управляемой генерации кадров.",
    vIdx: 3,
  },
  {
    title: "Monolith AI",
    category: "AI Generation",
    year: "2026",
    description: "Архитектурные формы и мягкий свет в генеративной визуализации.",
    vIdx: 0,
  },
  {
    title: "Drift Space",
    category: "Environment",
    year: "2026",
    description: "Цифровой мир на стыке технологий и художественного высказывания.",
    vIdx: 1,
  },
  {
    title: "Liquid Glass",
    category: "Motion & Video",
    year: "2026",
    description: "Симуляция оптических преломлений и текучих материалов в движении.",
    vIdx: 2,
  },
  {
    title: "Future Signal",
    category: "Postproduction",
    year: "2026",
    description: "Концепт, генерация и постпродакшн визуальной айдентики будущего.",
    vIdx: 3,
  },
  {
    title: "Cosmos Reel",
    category: "AI Generation",
    year: "2026",
    description: "Подборка лучших генеративных сцен и визуальных экспериментов студии.",
    vIdx: 0,
  },
  {
    title: "Mirage Lab",
    category: "Environment",
    year: "2026",
    description: "Референсные мудборды, перенесённые в живое кинематографичное видео.",
    vIdx: 1,
  },
  {
    title: "Echo Render",
    category: "Motion & Video",
    year: "2026",
    description: "Тонкая работа с ритмом, камерой и атмосферой в каждом кадре.",
    vIdx: 2,
  },
  {
    title: "Studio Cut",
    category: "Creative Code",
    year: "2026",
    description: "Финальная режиссёрская сборка визуальных исследований Cosmos.",
    vIdx: 3,
  },
];

export const PORTFOLIO_ITEMS: ProjectItem[] = RAW_ITEMS.map((item, idx) => ({
  id: idx + 1,
  title: item.title,
  category: item.category,
  year: item.year,
  description: item.description,
  videoSrc: USER_VIDEOS[item.vIdx].src,
  poster: USER_VIDEOS[item.vIdx].poster,
  tags: ["AI Generation", "Motion & Video", "Live WebGL"],
}));

export const GALLERY_ITEMS = PORTFOLIO_ITEMS.slice(0, 20);
export const PROJECTS_ITEMS = PORTFOLIO_ITEMS.slice(0, 24);

export const BRAND = {
  wordmark: "COSMOS",
  creatorName: "Cosmos Portfolio",
  role: "ИИ-креатор & Визуальный артист",
  availability: "Готов обсудить ваш следующий проект.",
  telegramUrl: "https://t.me/VAD1MSP",
  instagramUrl: "https://www.instagram.com/vadim__spirin/",
  emailUrl: "mailto:hello@example.com",
};
