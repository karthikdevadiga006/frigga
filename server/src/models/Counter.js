import mongoose from 'mongoose';

const counterSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true },
    seq: { type: Number, required: true, default: 0 },
  },
  { versionKey: false }
);

counterSchema.statics.nextIncidentKey = async function nextIncidentKey() {
  const counter = await this.findOneAndUpdate(
    { _id: 'incident' },
    { $inc: { seq: 1 } },
    { upsert: true, new: true }
  );
  return `INC-${1000 + counter.seq}`;
};

export const Counter = mongoose.model('Counter', counterSchema);
