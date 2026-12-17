import crypto from 'node:crypto';
import mongoose from 'mongoose';

const escalationLevelSchema = new mongoose.Schema(
  {
    level: { type: Number, required: true, min: 1 },
    responderName: { type: String, required: true, trim: true },
    role: { type: String, required: true, trim: true },
    contact: { type: String, required: true, trim: true },
  },
  { _id: false }
);

const serviceSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    description: { type: String, default: '', trim: true },
    apiKey: {
      type: String,
      required: true,
      default: () => crypto.randomBytes(24).toString('hex'),
    },
    healthCheck: {
      enabled: { type: Boolean, default: true },
      url: { type: String, default: null },
      timeoutMs: { type: Number, default: 2000, min: 100 },
      latencyThresholdMs: { type: Number, default: 1000, min: 50 },
      failureThreshold: { type: Number, default: 2, min: 1 },
      consecutiveFailures: { type: Number, default: 0, min: 0 },
      consecutiveSuccesses: { type: Number, default: 0, min: 0 },
      lastCheckedAt: { type: Date, default: null },
      lastStatus: {
        type: String,
        enum: ['HEALTHY', 'DEGRADED', 'DOWN'],
        default: 'HEALTHY',
      },
    },
    escalationPolicy: {
      escalateAfterSeconds: { type: Number, default: 30, min: 10, max: 3600 },
      levels: {
        type: [escalationLevelSchema],
        required: true,
        validate: {
          validator: (levels) => Array.isArray(levels) && levels.length >= 1,
          message: 'Escalation policy must define at least a level 1 responder',
        },
      },
    },
  },
  { timestamps: true }
);

export const Service = mongoose.model('Service', serviceSchema);
