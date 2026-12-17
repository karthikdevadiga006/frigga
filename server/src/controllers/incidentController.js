import * as incidentService from '../services/incidentService.js';

export async function list(req, res) {
  const result = await incidentService.listIncidents(req.validatedQuery || req.query);
  return res.json({ success: true, data: result });
}

export async function metrics(_req, res) {
  const result = await incidentService.getIncidentMetrics();
  return res.json({ success: true, data: result });
}

export async function getById(req, res) {
  const result = await incidentService.getIncidentById(req.params.id);
  return res.json({ success: true, data: result });
}

export async function acknowledge(req, res) {
  const incident = await incidentService.acknowledgeIncident(req.params.id, req.body.actor);
  return res.json({ success: true, data: incident });
}

export async function resolve(req, res) {
  const incident = await incidentService.resolveIncident(
    req.params.id,
    req.body.actor,
    req.body.rootCause
  );
  return res.json({ success: true, data: incident });
}

export async function addNote(req, res) {
  const incident = await incidentService.addIncidentNote(
    req.params.id,
    req.body.actor,
    req.body.message
  );
  return res.status(201).json({ success: true, data: incident });
}
