import mongoose, { Schema, type Model } from "mongoose";

// Sequential document numbers per prefix and year (collection sub_counters).
interface ISubCounter {
  _id: string;
  seq: number;
}

const schema = new Schema<ISubCounter>({ _id: { type: String, required: true }, seq: { type: Number, default: 0 } }, { collection: "sub_counters", versionKey: false });

export const SubCounter: Model<ISubCounter> = mongoose.models.SubCounter || mongoose.model<ISubCounter>("SubCounter", schema);
