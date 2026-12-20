import mongoose from 'mongoose';

const serviceSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 500,
    },
    tier: {
      type: String,
      required: true,
      enum: ['critical', 'standard', 'internal'],
    },
    ownerTeam: {
      type: String,
      required: true,
      trim: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

serviceSchema.index({ name: 1 }, { unique: true });

const Service = mongoose.model('Service', serviceSchema);

export default Service;
