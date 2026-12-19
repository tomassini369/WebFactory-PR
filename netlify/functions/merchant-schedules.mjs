import { runSchedules } from '../lib/chatgpt-schedules.mjs';
export default async function handler() {
  await runSchedules();
}
export const config = { schedule: '17 * * * *' };
