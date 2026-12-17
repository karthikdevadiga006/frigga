import mongoose from 'mongoose';

const notificationLogSchema = new mongoose.Schema(
  {
    incidentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Incident',
      required: true,
      index: true,
    },
    channel: {
      type: String,
      required: true,
      enum: ['VOICE', 'WHATSAPP', 'SLACK', 'EMAIL', 'WEBHOOK'],
    },
    recipient: { type: String, required: true },
    escalationLevel: { type: Number, required: true, min: 1 },
    status: {
      type: String,
      required: true,
      enum: ['SIMULATED_SENT', 'DELIVERED', 'FAILED'],
    },
    payloadSummary: { type: String, required: true },
    createdAt: { type: Date, default: Date.now },
  },
  { versionKey: false }
);

export const NotificationLog = mongoose.model('NotificationLog', notificationLogSchema);
