import { Incident } from '../models/Incident.js';
import { dispatchNotification } from './dispatchService.js';

let isRunning = false;
let timer = null;

export async function processEscalations(now = new Date()) {
  if (isRunning) {
    return { skipped: true, escalated: 0, exhausted: 0 };
  }

  isRunning = true;
  let escalated = 0;
  let exhausted = 0;

  try {
    const candidates = await Incident.find({
      status: 'TRIGGERED',
      severity: 'CRIT',
      isOpen: true,
      escalationExhausted: false,
    }).populate('serviceId');

    for (const incident of candidates) {
      const service = incident.serviceId;
      if (!service || !service.escalationPolicy) {
        continue;
      }

      const elapsedSeconds = (now.getTime() - incident.lastEscalatedAt.getTime()) / 1000;
      if (elapsedSeconds < service.escalationPolicy.escalateAfterSeconds) {
        continue;
      }

      const nextLevel = service.escalationPolicy.levels.find(
        (lvl) => lvl.level === incident.currentEscalationLevel + 1
      );

      if (nextLevel) {
        // Conditional update prevents escalating an incident acknowledged moments earlier
        const updated = await Incident.findOneAndUpdate(
          {
            _id: incident._id,
            status: 'TRIGGERED',
            currentEscalationLevel: incident.currentEscalationLevel,
          },
          {
            $set: {
              currentEscalationLevel: nextLevel.level,
              assignedTo: nextLevel.responderName,
              lastEscalatedAt: now,
            },
            $push: {
              timeline: {
                $each: [
                  {
                    type: 'ESCALATED',
                    message: `Escalated to L${nextLevel.level} (${nextLevel.responderName})`,
                    actor: 'escalation-engine',
                    timestamp: now,
                  },
                ],
                $slice: -200,
              },
            },
          },
          { new: true }
        );

        if (updated) {
          escalated += 1;
          await dispatchNotification(updated, service, nextLevel);
        }
      } else {
        const updated = await Incident.findOneAndUpdate(
          {
            _id: incident._id,
            status: 'TRIGGERED',
            currentEscalationLevel: incident.currentEscalationLevel,
            escalationExhausted: false,
          },
          {
            $set: { escalationExhausted: true },
            $push: {
              timeline: {
                $each: [
                  {
                    type: 'NOTE',
                    message: 'Escalation chain exhausted',
                    actor: 'escalation-engine',
                    timestamp: now,
                  },
                ],
                $slice: -200,
              },
            },
          },
          { new: true }
        );

        if (updated) {
          exhausted += 1;
        }
      }
    }

    return { skipped: false, escalated, exhausted };
  } finally {
    isRunning = false;
  }
}

export function startEscalationWorker(intervalMs) {
  if (timer) return;
  timer = setInterval(() => {
    processEscalations().catch((err) => {
      console.error('Escalation worker error:', err.message);
    });
  }, intervalMs);
}

export function stopEscalationWorker() {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}
