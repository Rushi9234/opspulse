import mongoose from 'mongoose';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import Incident from '../models/Incident.js';
import Service from '../models/Service.js';
import User from '../models/User.js';
import {
  createIncident,
  transitionIncidentStatus,
} from './incidentService.js';

let mongoServer;

async function createActor() {
  const uniqueId = new mongoose.Types.ObjectId().toString();

  return User.create({
    name: 'Test Engineer',
    email: `engineer-${uniqueId}@example.com`,
    passwordHash: 'test-password-hash',
  });
}

async function createService(createdBy) {
  const uniqueId = new mongoose.Types.ObjectId().toString();

  return Service.create({
    name: `Test Service ${uniqueId}`,
    tier: 'critical',
    ownerTeam: 'Test Team',
    createdBy,
  });
}

async function createIncidentFixture() {
  const actor = await createActor();
  const service = await createService(actor._id);
  const incident = await createIncident(
    {
      title: 'Payment API outage',
      description: 'Requests are failing.',
      service: service._id,
      severity: 'SEV2',
    },
    actor._id
  );

  return { actor, service, incident };
}

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
  await Promise.all([User.init(), Service.init(), Incident.init()]);
}, 600_000);

afterEach(async () => {
  vi.restoreAllMocks();
  await Incident.deleteMany({});
  await Service.deleteMany({});
  await User.deleteMany({});
});

afterAll(async () => {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }

  if (mongoServer) {
    await mongoServer.stop();
  }
}, 30_000);

describe('incidentService', () => {
  it('creates an incident with a code generated from its ObjectId', async () => {
    const actor = await createActor();
    const service = await createService(actor._id);
    const protectedId = new mongoose.Types.ObjectId();

    const incident = await createIncident(
      {
        title: 'Payment API outage',
        service: service._id,
        severity: 'SEV2',
        createdBy: protectedId,
        status: 'Resolved',
        code: 'INC-ABCDEF',
        assignee: protectedId,
      },
      actor._id
    );

    expect(incident.code).toBe(
      `INC-${incident._id.toString().slice(-6).toUpperCase()}`
    );
    expect(incident.code).toMatch(/^INC-[0-9A-F]{6}$/);
    expect(incident.status).toBe('Open');
    expect(incident.createdBy.toString()).toBe(actor._id.toString());
    expect(incident.assignee).toBeNull();
  });

  it('rejects creation when the referenced service does not exist', async () => {
    const actor = await createActor();

    const error = await createIncident(
      {
        title: 'Payment API outage',
        service: new mongoose.Types.ObjectId(),
        severity: 'SEV2',
      },
      actor._id
    ).catch((caughtError) => caughtError);

    expect(error).toMatchObject({
      statusCode: 404,
      code: 'NOT_FOUND',
    });
  });

  it('rejects transition when the incident does not exist', async () => {
    const actor = await createActor();

    const error = await transitionIncidentStatus(
      new mongoose.Types.ObjectId(),
      'Investigating',
      undefined,
      actor._id
    ).catch((caughtError) => caughtError);

    expect(error).toMatchObject({
      statusCode: 404,
      code: 'NOT_FOUND',
    });
  });

  it('rejects an illegal transition and leaves the incident unchanged', async () => {
    const { actor, incident } = await createIncidentFixture();

    const error = await transitionIncidentStatus(
      incident._id,
      'Identified',
      undefined,
      actor._id
    ).catch((caughtError) => caughtError);

    expect(error).toMatchObject({
      statusCode: 422,
      code: 'INVALID_TRANSITION',
    });

    const unchangedIncident = await Incident.findById(incident._id);
    expect(unchangedIncident.status).toBe('Open');
    expect(unchangedIncident.timeline).toHaveLength(0);
  });

  it('successfully transitions an incident and appends a timeline entry', async () => {
    const { actor, incident } = await createIncidentFixture();

    const updatedIncident = await transitionIncidentStatus(
      incident._id,
      'Investigating',
      undefined,
      actor._id
    );

    expect(updatedIncident.status).toBe('Investigating');
    expect(updatedIncident.timeline).toHaveLength(1);
    expect(updatedIncident.timeline[0]).toMatchObject({
      type: 'status_change',
      fromStatus: 'Open',
      toStatus: 'Investigating',
      author: actor._id,
    });
    expect(updatedIncident.timeline[0].message).toContain(
      'Open to Investigating'
    );
  });

  it('resolves an incident with a trimmed summary and resolution date', async () => {
    const { actor, incident } = await createIncidentFixture();

    const updatedIncident = await transitionIncidentStatus(
      incident._id,
      'Resolved',
      '  Database failover completed  ',
      actor._id
    );

    expect(updatedIncident.status).toBe('Resolved');
    expect(updatedIncident.resolutionSummary).toBe(
      'Database failover completed'
    );
    expect(updatedIncident.resolvedAt).toBeInstanceOf(Date);
  });

  it('rejects a resolution summary shorter than 10 trimmed characters', async () => {
    const { actor, incident } = await createIncidentFixture();

    const error = await transitionIncidentStatus(
      incident._id,
      'Resolved',
      '  123456789  ',
      actor._id
    ).catch((caughtError) => caughtError);

    expect(error).toMatchObject({
      statusCode: 422,
      code: 'VALIDATION_ERROR',
    });
    expect(error.details[0].field).toBe('resolutionSummary');

    const unchangedIncident = await Incident.findById(incident._id);
    expect(unchangedIncident.status).toBe('Open');
    expect(unchangedIncident.timeline).toHaveLength(0);
  });

  it('reopens a resolved incident and clears its resolution fields', async () => {
    const { actor, incident } = await createIncidentFixture();

    await transitionIncidentStatus(
      incident._id,
      'Resolved',
      'Database failover completed',
      actor._id
    );

    const reopenedIncident = await transitionIncidentStatus(
      incident._id,
      'Investigating',
      undefined,
      actor._id
    );

    expect(reopenedIncident.status).toBe('Investigating');
    expect(reopenedIncident.resolutionSummary).toBeUndefined();
    expect(reopenedIncident.resolvedAt).toBeNull();
    expect(reopenedIncident.timeline).toHaveLength(2);
    expect(reopenedIncident.timeline[1]).toMatchObject({
      fromStatus: 'Resolved',
      toStatus: 'Investigating',
    });

    const persistedIncident = await Incident.findById(incident._id);
    expect(persistedIncident.status).toBe('Investigating');
    expect(persistedIncident.resolutionSummary).toBeUndefined();
    expect(persistedIncident.resolvedAt).toBeNull();
    expect(persistedIncident.timeline).toHaveLength(2);
    expect(persistedIncident.timeline[0]).toMatchObject({
      type: 'status_change',
      fromStatus: 'Open',
      toStatus: 'Resolved',
      author: actor._id,
    });
    expect(persistedIncident.timeline[0].message).toContain(
      'Open to Resolved'
    );
    expect(persistedIncident.timeline[1]).toMatchObject({
      type: 'status_change',
      fromStatus: 'Resolved',
      toStatus: 'Investigating',
      author: actor._id,
    });
    expect(persistedIncident.timeline[1].message).toContain(
      'Resolved to Investigating'
    );
  });

  it('returns 409 CONFLICT for a competing transition with a stale status', async () => {
    const { actor, incident } = await createIncidentFixture();
    const originalFindOneAndUpdate = Incident.findOneAndUpdate.bind(Incident);
    let updateCount = 0;
    let releaseUpdates;
    const bothUpdatesReady = new Promise((resolve) => {
      releaseUpdates = resolve;
    });

    vi.spyOn(Incident, 'findOneAndUpdate').mockImplementation((...args) => {
      updateCount += 1;

      if (updateCount === 2) {
        releaseUpdates();
      }

      return bothUpdatesReady.then(() => originalFindOneAndUpdate(...args));
    });

    const results = await Promise.allSettled([
      transitionIncidentStatus(
        incident._id,
        'Investigating',
        undefined,
        actor._id
      ),
      transitionIncidentStatus(
        incident._id,
        'Resolved',
        'Database failover completed',
        actor._id
      ),
    ]);

    const fulfilled = results.filter((result) => result.status === 'fulfilled');
    const rejected = results.filter((result) => result.status === 'rejected');

    expect(updateCount).toBe(2);
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(rejected[0].reason).toMatchObject({
      statusCode: 409,
      code: 'CONFLICT',
    });

    const persistedIncident = await Incident.findById(incident._id);
    expect(['Investigating', 'Resolved']).toContain(persistedIncident.status);
    expect(persistedIncident.timeline).toHaveLength(1);

    const persistedEntry = persistedIncident.timeline[0];
    expect(persistedEntry).toMatchObject({
      type: 'status_change',
      fromStatus: 'Open',
      author: actor._id,
    });

    if (persistedIncident.status === 'Investigating') {
      expect(persistedEntry.toStatus).toBe('Investigating');
      expect(persistedIncident.resolutionSummary).toBeUndefined();
      expect(persistedIncident.resolvedAt).toBeNull();
    } else {
      expect(persistedEntry.toStatus).toBe('Resolved');
      expect(persistedIncident.resolutionSummary).toBe(
        'Database failover completed'
      );
      expect(persistedIncident.resolvedAt).toBeInstanceOf(Date);
    }
  });
});
