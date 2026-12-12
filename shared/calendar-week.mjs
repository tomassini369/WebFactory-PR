// Work with civil dates so browser time zones and daylight-saving changes do not shift columns.
export function sundayWeek(dateKey) {
  const sunday = new Date(dateKey + 'T12:00:00Z');
  sunday.setUTCDate(sunday.getUTCDate() - sunday.getUTCDay());
  return Array.from({length: 7}, (_, offset) => {
    const day = new Date(sunday);
    day.setUTCDate(day.getUTCDate() + offset);
    return day.toISOString().slice(0, 10);
  });
}
