import mongoose from 'mongoose';

const timelineEntrySchema = new mongoose.Schema(
  {
    type: {
      type: String,
      required: true,
      enum: ['note', 'status_change', 'assignment'],
    },
    message: {
      type: String,
      required: true,
      trim: true,
    },
    fromStatus: {
      type: String,
    },
    toStatus: {
      type: String,
    },
    author: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    _id: false,
  }
);

const incidentSchema = new mongoose.Schema(
  {
    // The incident service generates this from the document's ObjectId.
    code: {
      type: String,
      required: true,
      uppercase: true,
      match: /^INC-[0-9A-F]{6}$/,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 3,
      maxlength: 120,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 2000,
    },
    service: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Service',
      required: true,
    },
    severity: {
      type: String,
      required: true,
      enum: ['SEV1', 'SEV2', 'SEV3', 'SEV4'],
    },
    status: {
      type: String,
      enum: ['Open', 'Investigating', 'Identified', 'Monitoring', 'Resolved'],
      default: 'Open',
    },
    assignee: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    timeline: {
      type: [timelineEntrySchema],
      default: [],
    },
    resolutionSummary: {
      type: String,
      trim: true,
    },
    resolvedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

incidentSchema.index({ code: 1 }, { unique: true });
incidentSchema.index({ title: 'text' });
incidentSchema.index({ status: 1, severity: 1 });
incidentSchema.index({ service: 1, createdAt: -1 });
incidentSchema.index({ createdAt: -1 });

const Incident = mongoose.model('Incident', incidentSchema);

export default Incident;
