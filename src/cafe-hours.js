// Cafe opening hours shared by the Worker API (server-side closed-cafe check).
// GENERATED from the CAFES data in public/index.html — keep the two in sync:
// after editing hours in either place run: python3 scripts/check_hours_sync.py
// Format: index 0=Sunday .. 6=Saturday, [open, close] in hours (Asia/Taipei),
// close may exceed 24 (25 = 01:00 next day), null = closed that day.
export const CAFE_HOURS = {
  cafe_01: [[13, 25], [13, 25], [13, 25], [13, 25], [13, 25], [13, 25], [13, 25]], // 未央咖啡店
  cafe_02: [[12, 20], null, null, [12, 20], [12, 20], [12, 22], [12, 22]], // AGCT apartment
  cafe_03: [[12, 23], [13, 23], [13, 23], [13, 23], [13, 23], [13, 23], [12, 23]], // Picnic Cafe 野餐咖啡
  cafe_04: [[13, 19], [14, 19], [14, 19], [14, 19], [14, 19], [14, 19], [13, 19]], // Flügel Studio
  cafe_05: [[10, 21.5], [10, 21.5], [10, 21.5], [10, 21.5], [10, 21.5], [10, 21.5], [10, 21.5]], // 湛盧咖啡 台大館
  cafe_06: [[12, 20], [12, 20], [12, 20], [12, 20], [12, 20], [12, 20], [12, 20]], // 聞山咖啡台大店
  cafe_07: [[11, 19], null, null, [11, 19], [11, 19], [11, 19], [11, 19]], // 靈感咖啡 Vegan Coffee Shop
  cafe_08: [[10, 21], [10, 21], [10, 21], [10, 21], [10, 21], [10, 21], [10, 21]], // 也好珈琲營業所 Yehow Coffee
  cafe_09: [[10, 18.5], [10, 18.5], [10, 18.5], [10, 18.5], [10, 18.5], [10, 18.5], [10, 18.5]], // 達文西咖啡台大旗艦店（溫州店）
  cafe_10: [[7.5, 22.5], [7.5, 22.5], [7.5, 22.5], [7.5, 22.5], [7.5, 22.5], [7.5, 22.5], [7.5, 22.5]], // ALL DAY ROASTING COMPANY 師大店
  cafe_11: [[14, 24], [14, 24], null, [12, 24], [12, 24], [12, 24], [14, 24]], // 半路咖啡 Halfway Cafe
  cafe_12: [[12, 22], [12, 23], [12, 23], [12, 23], [12, 23], [12, 23], [12, 22]], // 葉子咖啡
  cafe_13: [[14, 26], [14, 26], [14, 26], [14, 26], [14, 26], [14, 26], [14, 26]], // Rebirth Cafe & Restaurant
  cafe_14: [[11, 22], [12, 22], [12, 22], [12, 22], [12, 22], [12, 22], [11, 22]], // 米米咖啡 Mimi's Cafe
  cafe_15: [[9.5, 21], [10, 21], [10, 21], [10, 21], [10, 21], [10, 21], [9.5, 21]], // 銅樂咖啡 Brass Joy
  cafe_16: [[11.5, 23], [11.5, 23], [11.5, 23], [11.5, 23], [11.5, 23], [11.5, 23], [11.5, 23]], // 人性空間 新生南路店
  cafe_17: [[10.5, 21], [10.5, 21], [10.5, 22.5], [10.5, 22.5], [10.5, 22.5], [10.5, 22.5], [10.5, 22.5]], // 欒樹下書房/咖啡 Editor Books & Cafe
  cafe_18: [[12, 23], null, [16, 23.5], [13, 23.5], [13, 23.5], [13, 24], [12, 24]], // 小公館Cafe / La Bistro Cafe
  cafe_19: [[11, 22], [11, 22], [11, 22], [11, 22], [11, 22], [11, 22], [11, 22]], // Stoppage Time 補時
  cafe_20: [[8, 17], [8, 17], [8, 17], [8, 17], [8, 17], [8, 17], [8, 17]], // Melbourne Press Cafe 墨爾本布蕾斯咖啡廳
  cafe_21: [[11, 21], [11, 21], [11, 21], [11, 17], [11, 21], [11, 21], [11, 21]], // 路燈咖啡 師大店
  cafe_22: [[14, 23.5], [14, 23.5], null, [14, 23.5], [14, 23.5], [14, 23.5], [14, 23.5]], // 布拉格咖啡館 Café Prague
  cafe_23: [[12, 20], null, [12, 20], [12, 20], [12, 20], [12, 20], [12, 20]], // 後台 Backstage Café
  cafe_24: [[12, 20], null, [12, 20], [12, 20], [12, 20], [12, 20], [12, 20]], // 璞豆咖啡.日常 Poodle Café
  cafe_25: [[13, 25.5], [13, 25.5], [13, 25.5], [13, 25.5], [13, 25.5], [13, 25.5], [13, 25.5]], // 羊跳蚤
};

// Is the cafe open at the given instant (epoch ms), in Asia/Taipei time?
// Taipei is UTC+8 year-round (no DST), so shift and read UTC fields.
export function isCafeOpen(cafeId, atMs = Date.now()) {
  const hours = CAFE_HOURS[cafeId];
  if (!hours) return false;
  const t = new Date(atMs + 8 * 60 * 60 * 1000);
  const day = t.getUTCDay();
  const cur = t.getUTCHours() + t.getUTCMinutes() / 60 + t.getUTCSeconds() / 3600;
  const today = hours[day], yday = hours[(day + 6) % 7];
  if (yday && yday[1] > 24 && cur < yday[1] - 24) return true; // overnight spill
  return Boolean(today && cur >= today[0] && cur < today[1]);
}
