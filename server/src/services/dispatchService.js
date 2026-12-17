import { env } from '../config/env.js';
import { NotificationLog } from '../models/NotificationLog.js';

const CHANNELS_BY_SEVERITY = {
  CRIT: ['VOICE', 'WHATSAPP', 'SLACK', 'EMAIL'],
  WARN: ['SLACK', 'EMAIL'],
  INFO: [],
};

async function sendDiscordWebhook(incident, service, level) {
  if (!env.DISCORD_WEBHOOK_URL) {
    return null;
  }

  const content = `[${incident.severity}] ${incident.incidentKey} | ${service.name}: ${incident.title} (Assigned to L${level.level} ${level.responderName})`;

  try {
    const response = await fetch(env.DISCORD_WEBHOOK_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content }),
      signal: AbortSignal.timeout(3000),
    });

    return {
      channel: 'WEBHOOK',
      recipient: 'discord-webhook',
      status: response.ok ? 'DELIVERED' : 'FAILED',
      payloadSummary: content,
    };
  } catch (err) {
    return {
      channel: 'WEBHOOK',
      recipient: 'discord-webhook',
      status: 'FAILED',
      payloadSummary: `${content} (Error: ${err.message})`,
    };
  }
}

export async function dispatchNotification(incident, service, level) {
  const channels = CHANNELS_BY_SEVERITY[incident.severity] || [];
  if (channels.length === 0) {
    return [];
  }

  const summary = `[${incident.severity}] ${incident.incidentKey} - ${incident.title} (${service.name})`;
  const entries = channels.map((channel) => ({
    incidentId: incident._id,
    channel,
    recipient: `${level.responderName} (${level.contact})`,
    escalationLevel: level.level,
    status: 'SIMULATED_SENT',
    payloadSummary: summary,
  }));

  const webhookEntry = await sendDiscordWebhook(incident, service, level);
  if (webhookEntry) {
    entries.push({
      incidentId: incident._id,
      escalationLevel: level.level,
      ...webhookEntry,
    });
  }

  try {
    return await NotificationLog.insertMany(entries);
  } catch (err) {
    console.error('Failed to persist notification logs:', err.message);
    return [];
  }
}
