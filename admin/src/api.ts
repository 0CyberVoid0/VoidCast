let adminKey = '';

export function setAdminKey(key: string) { adminKey = key; }
export function getAdminKey() { return adminKey || sessionStorage.getItem('voidcast_admin_key') || ''; }
export function storeAdminKey(key: string) { adminKey = key; sessionStorage.setItem('voidcast_admin_key', key); }
export function clearAdminKey() { adminKey = ''; sessionStorage.removeItem('voidcast_admin_key'); }

async function api(path: string, opts: RequestInit = {}) {
  const key = getAdminKey();
  const res = await fetch(path, {
    ...opts,
    headers: { 'X-Admin-Key': key, 'Content-Type': 'application/json', ...(opts.headers as any || {}) },
  });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
  return res.json();
}

export async function getStats() { return api('/api/admin/stats'); }
export async function getStream() { return api('/api/admin/stream'); }
export async function getHistory(limit = 50) { return api(`/api/admin/history?limit=${limit}`); }
export async function getListeners() { return api('/api/admin/listeners'); }
export async function setMode(mode: string) { return api('/api/mode', { method: 'POST', body: JSON.stringify({ mode }) }); }
export async function setTitle(title: string) { return api('/api/admin/title', { method: 'POST', body: JSON.stringify({ title }) }); }
export async function clearChat() { return api('/api/admin/chat/clear', { method: 'POST' }); }
export async function setSlowMode(enabled: boolean, seconds: number) { return api('/api/admin/chat/slowmode', { method: 'POST', body: JSON.stringify({ enabled, seconds }) }); }
export async function banUser(nickname: string, minutes: number = 30) { return api('/api/admin/ban', { method: 'POST', body: JSON.stringify({ nickname, minutes }) }); }
export async function unbanUser(ipHash: string) { return api('/api/admin/unban', { method: 'POST', body: JSON.stringify({ ip_hash: ipHash }) }); }
export async function getBans() { return api('/api/admin/bans'); }
export async function validateKey() { return api('/api/admin/stats'); }

// Polls
export async function createPoll(question: string, options: string[], duration: number) {
  return api('/api/admin/poll/create', { method: 'POST', body: JSON.stringify({ question, options, duration }) });
}
export async function closePoll() { return api('/api/admin/poll/close', { method: 'POST' }); }
export async function getPollStatus() { return api('/api/admin/poll/status'); }

// Alerts
export async function sendAlert(message: string, type: string = 'custom') {
  return api('/api/admin/alert', { method: 'POST', body: JSON.stringify({ text: message, level: type }) });
}

// Viewer History
export async function getViewerHistory() { return api('/api/admin/viewers/history'); }

// Schedule
export async function addScheduleEntry(title: string, time: string, room: string, description: string = '') {
  const startsAt = new Date(time).getTime();
  return api('/api/admin/schedule/add', { method: 'POST', body: JSON.stringify({ title, startsAt, room, description }) });
}
export async function removeScheduleEntry(id: string) {
  return api('/api/admin/schedule/remove', { method: 'POST', body: JSON.stringify({ id }) });
}
export async function getSchedule() { return fetch('/api/schedule').then(r => r.json()); }

// Rooms
export async function getRooms() { return fetch('/api/rooms').then(r => r.json()); }

// Badges
export async function setBadge(discordId: string, badge: string, color: string) {
  return api('/api/admin/badge', { method: 'POST', body: JSON.stringify({ discord_id: discordId, badge, color }) });
}
