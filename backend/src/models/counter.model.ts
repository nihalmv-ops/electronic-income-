import mongoose, { Model, Schema } from 'mongoose';

export interface ICounter {
  _id: string;
  seq: number;
}

const counterSchema = new Schema<ICounter>(
  {
    _id: {
      type: String,
      required: true,
    },
    seq: {
      type: Number,
      required: true,
      default: 0,
    },
  },
  {
    collection: 'counters',
    versionKey: false,
  }
);

export const Counter: Model<ICounter> =
  (mongoose.models.Counter as Model<ICounter> | undefined) ||
  mongoose.model<ICounter>('Counter', counterSchema);

export async function getNextSequence(sequenceName: string): Promise<number> {
  const counter = await Counter.findByIdAndUpdate(
    sequenceName,
    { $inc: { seq: 1 } },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );
  return counter.seq;
}
