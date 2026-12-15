export const eliteServiceCategories = [
  "educational-support", "business-support", "welfare-support", "teaching-support",
] as const;
export type EliteServiceCategory = (typeof eliteServiceCategories)[number];
export const eliteServiceTitles: Record<EliteServiceCategory, string> = {
  "educational-support": "حمایت آموزشی",
  "business-support": "حمایت کسب‌وکار",
  "welfare-support": "خدمات تفریحی و رفاهی",
  "teaching-support": "پشتیبانی تحصیلی",
};
export function isEliteServiceCategory(value: string): value is EliteServiceCategory {
  return eliteServiceCategories.some((category) => category === value);
}
export const eliteRequestStatuses = {
  submitted: "در انتظار بررسی",
  reviewed: "بررسی شد",
  declined: "درخواست رد شد",
} as const;
