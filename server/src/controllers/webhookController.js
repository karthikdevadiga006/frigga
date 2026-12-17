import { ingestAlert } from '../services/alertService.js';

export async function receiveAlert(req, res) {
  const result = await ingestAlert({
    service: req.service,
    payload: req.body,
    source: 'WEBHOOK',
  });

  return res.status(result.statusCode).json({
    success: true,
    data: result,
  });
}
