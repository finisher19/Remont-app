// app/components/categories.ts

// Единый список категорий
export const CATEGORIES = [
  "Работы",
  "Черновые",
  "Чистовые",
  "Инженерка",
  "Техника",
  "Сантехника",
  "Электрика",
  "Прочее",
] as const;

// Строгий тип категории (юнион из значений массива выше)
export type Category = typeof CATEGORIES[number];
