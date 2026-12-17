import mongoose from 'mongoose';

const timelineEntrySchema = new mongoose.Schema(
  {
    type: {
      type: String,
      required: true,
      enum: ['TRIGGERED', 'DEDUPLICATED', 'ESCALATED', 'ACKNOWLEDGED', 'NOTE', 'RESOLVED', 'AUTO_RESOLVED'],
    },
    message: { type: String, required: true },
    actor: { type: String, required: true },
    timestamp: { type: Date, default: Date.now },
  },
  { _id: false }
);

const incidentSchema = new mongoose.Schema(
  {
    incidentKey: { type: String, required: true, unique: true },
    serviceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Service', required: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    severity: { type: String, required: true, enum: ['CRIT', 'WARN'] },
    category: {
      type: String,
      required: true,
      enum: ['AVAILABILITY', 'LATENCY', 'RESOURCE', 'SECURITY', 'COST'],
      default: 'RESOURCE',
    },
    source: { type: String, required: true, enum: ['HEALTH_POLLER', 'WEBHOOK'] },
    fingerprint: { type: String, required: true },
    status: {
      type: String,
      required: true,
      enum: ['TRIGGERED', 'ACKNOWLEDGED', 'RESOLVED'],
      default: 'TRIGGERED',
    },
    // MongoDB partial indexes do not support $ne, so isOpen tracks non-resolved state
    isOpen: { type: Boolean, required: true, default: true },
    alertCount: { type: Number, required: true, default: 1, min: 1 },
    lastSeenAt: { type: Date, required: true, default: Date.now },
    isFlapping: { type: Boolean, required: true, default: false },
    currentEscalationLevel: { type: Number, required: true, default: 1, min: 1 },
    assignedTo: { type: String, required: true },
    lastEscalatedAt: { type: Date, required: true, default: Date.now },
    escalationExhausted: { type: Boolean, required: true, default: false },
    triggeredAt: { type: Date, required: true, default: Date.now },
    acknowledgedAt: { type: Date, default: null },
    resolvedAt: { type: Date, default: null },
    mttaSeconds: { type: Number, default: null },
    mttrSeconds: { type: Number, default: null },
    rootCause: { type: String, default: null },
    timeline: { type: [timelineEntrySchema], default: [] },
  },
  { timestamps: true }
);

incidentSchema.index(
  { serviceId: 1, fingerprint: 1 },
  { unique: true, partialFilterExpression: { isOpen: true } }
);
incidentSchema.index({ status: 1, severity: 1, lastEscalatedAt: 1 });
incidentSchema.index({ serviceId: 1, status: 1, triggeredAt: -1 });

export const Incident = mongoose.model('Incident', incidentSchema);
