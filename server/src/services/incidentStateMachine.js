import AppError from '../utils/AppError.js';

export const allowedTransitions = Object.freeze({
  Open: Object.freeze(['Investigating', 'Resolved']),
  Investigating: Object.freeze(['Identified', 'Resolved']),
  Identified: Object.freeze(['Monitoring', 'Resolved']),
  Monitoring: Object.freeze(['Resolved', 'Investigating']),
  Resolved: Object.freeze(['Investigating']),
});

export function getAllowedTransitions(currentStatus) {
  if (!Object.hasOwn(allowedTransitions, currentStatus)) {
    return [];
  }

  return allowedTransitions[currentStatus];
}

export function validateIncidentTransition(
  currentStatus,
  nextStatus,
  resolutionSummary
) {
  const allowedNextStatuses = getAllowedTransitions(currentStatus);

  if (!allowedNextStatuses.includes(nextStatus)) {
    const allowedMessage = allowedNextStatuses.length
      ? `Allowed next statuses: ${allowedNextStatuses.join(', ')}.`
      : 'No transitions are allowed from this status.';

    throw new AppError(
      `Cannot transition incident from ${currentStatus} to ${nextStatus}.`,
      422,
      'INVALID_TRANSITION',
      [{ field: 'status', message: allowedMessage }]
    );
  }

  const normalizedSummary =
    typeof resolutionSummary === 'string' ? resolutionSummary.trim() : '';

  if (nextStatus === 'Resolved' && normalizedSummary.length < 10) {
    throw new AppError(
      'A resolution summary of at least 10 characters is required.',
      422,
      'VALIDATION_ERROR',
      [
        {
          field: 'resolutionSummary',
          message: 'Must be at least 10 characters after trimming.',
        },
      ]
    );
  }
}
