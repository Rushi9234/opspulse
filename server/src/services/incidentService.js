import Incident from '../models/Incident.js';
import Service from '../models/Service.js';
import AppError from '../utils/AppError.js';
import { validateIncidentTransition } from './incidentStateMachine.js';

export async function createIncident(data, actorId) {
  const serviceExists = await Service.exists({ _id: data.service });

  if (!serviceExists) {
    throw new AppError('Service not found', 404, 'NOT_FOUND');
  }

  const incident = new Incident({
    title: data.title,
    description: data.description,
    service: data.service,
    severity: data.severity,
    status: 'Open',
    createdBy: actorId,
  });

  incident.code = `INC-${incident._id.toString().slice(-6)}`.toUpperCase();

  await incident.save();
  return incident;
}

export async function transitionIncidentStatus(
  incidentId,
  nextStatus,
  resolutionSummary,
  actorId
) {
  const incident = await Incident.findById(incidentId);

  if (!incident) {
    throw new AppError('Incident not found', 404, 'NOT_FOUND');
  }

  const currentStatus = incident.status;
  validateIncidentTransition(currentStatus, nextStatus, resolutionSummary);

  const now = new Date();
  const update = {
    $set: { status: nextStatus },
    $push: {
      timeline: {
        type: 'status_change',
        message: `Status changed from ${currentStatus} to ${nextStatus}.`,
        fromStatus: currentStatus,
        toStatus: nextStatus,
        author: actorId,
        createdAt: now,
      },
    },
  };

  if (nextStatus === 'Resolved') {
    update.$set.resolutionSummary = resolutionSummary.trim();
    update.$set.resolvedAt = now;
  } else if (currentStatus === 'Resolved' && nextStatus === 'Investigating') {
    update.$unset = { resolutionSummary: 1 };
    update.$set.resolvedAt = null;
  }

  const updatedIncident = await Incident.findOneAndUpdate(
    { _id: incident._id, status: currentStatus },
    update,
    { new: true, runValidators: true }
  );

  if (!updatedIncident) {
    throw new AppError(
      'Incident status changed during the update. Refresh and try again.',
      409,
      'CONFLICT'
    );
  }

  return updatedIncident;
}
