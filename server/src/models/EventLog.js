import mongoose from 'mongoose';

const eventLogSchema = new mongoose.Schema(
  {
    serviceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Service',
      required: true,
      index: true,
    },
    title: { type: String, required: true, trim: true },
    category: {
      type: String,
      enum: ['AVAILABILITY', 'LATENCY', 'RESOURCE', 'SECURITY', 'COST'],
      default: 'RESOURCE',
    },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
    createdAt: { type: Date, default: Date.now },
  },
  { versionKey: false }
);

eventLogSchema.index({ createdAt: -1 });

export const EventLog = mongoose.model('EventLog', eventLogSchema);
