// Emberwick Saga: real time. One simulated second is one second; a day is 24 hours; a year is 365 days.
// The clock counts whole milliseconds (S.ms), so a world is exactly the same however it is stepped.
export const MS = 3600000;                                         // milliseconds in an hour
export const DAY = 24, YEARDAYS = 365, YEAR = DAY * YEARDAYS, SEASON = YEAR / 4;      // in hours
export const WALKS = 1.2, HELPS = 7, ADULT = 16, ELDER = 55;      // ages, in years
const TAU = Math.PI * 2;
// Day 0 of the year is the spring equinox. Days lengthen to midsummer (day 91) and shorten to midwinter (day 274).
export const dayLength = (doy) => 12 + 4.2 * Math.sin(doy / YEARDAYS * TAU);
export const sunrise = (doy) => 12 - dayLength(doy) / 2;
export const sunset = (doy) => 12 + dayLength(doy) / 2;
// The usual temperature for the day of the year: coldest a month after midwinter, warmest a month after midsummer.
export const meanTemp = (doy) => 9 + 11 * Math.sin((doy - 30) / YEARDAYS * TAU);
// How much warmer or colder than the day's mean it is at this hour: coldest before dawn, warmest mid-afternoon.
export const hourTemp = (hour) => -4.5 * Math.cos((hour - 3) / 24 * TAU);
export const calendarOf = (t) => {
  const day = Math.floor(t / DAY), year = Math.floor(t / YEAR) + 1, doy = Math.floor((t % YEAR) / DAY), season = Math.min(3, Math.floor(doy / (YEARDAYS / 4))), dos = doy - Math.floor(season * YEARDAYS / 4) + 1;
  return { day, year, season, dos, doy, hour: t % DAY };
};
