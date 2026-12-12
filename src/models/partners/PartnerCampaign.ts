import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";

// A marketing campaign. Promo codes join a campaign via their campaignId;
// influencers are assigned here. Upcoming / running / ended is derived
// from the dates, so nothing has to flip a status on a schedule.

export interface IPartnerCampaign extends Document {
  name: string;
  description: string;
  startDate: Date;
  endDate: Date;
  influencerIds: Types.ObjectId[];
  isArchived: boolean;
  createdBy: Types.ObjectId | null;
  createdByName: string;
  endingNotifiedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const campaignSchema = new Schema<IPartnerCampaign>(
  {
    name: { type: String, required: true, trim: true },
    description: { type: String, default: "" },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    influencerIds: [{ type: Schema.Types.ObjectId, ref: "PartnerInfluencer" }],
    isArchived: { type: Boolean, default: false },
    createdBy: { type: Schema.Types.ObjectId, ref: "SuperAdmin", default: null },
    createdByName: { type: String, default: "" },
    endingNotifiedAt: { type: Date, default: null },
  },
  { timestamps: true, collection: "partner_campaigns" },
);

campaignSchema.index({ endDate: 1 });

export const PartnerCampaign: Model<IPartnerCampaign> =
  mongoose.models.PartnerCampaign || mongoose.model<IPartnerCampaign>("PartnerCampaign", campaignSchema);
