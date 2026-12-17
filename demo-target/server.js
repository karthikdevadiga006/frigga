import cors from 'cors';
import express from 'express';

const app = express();
const PORT = Number(process.env.PORT) || 4001;
const VALID_STATES = new Set(['HEALTHY', 'SLOW', 'DOWN']);

let currentState = 'HEALTHY';

app.use(cors());
app.use(express.json());

app.get('/health', async (_req, res) => {
  if (currentState === 'DOWN') {
    return res.status(500).json({ status: 'DOWN', service: 'payments-api-demo' });
  }

  if (currentState === 'SLOW') {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    return res.status(200).json({ status: 'SLOW', latencyMs: 1500, service: 'payments-api-demo' });
  }

  return res.status(200).json({ status: 'HEALTHY', service: 'payments-api-demo' });
});

app.get('/chaos', (_req, res) => {
  res.json({ state: currentState });
});

app.post('/chaos/:state', (req, res) => {
  const nextState = String(req.params.state || '').toUpperCase();
  if (!VALID_STATES.has(nextState)) {
    return res.status(400).json({
      error: `Invalid state '${nextState}'. Expected HEALTHY, SLOW, or DOWN.`,
    });
  }

  currentState = nextState;
  console.log(`Demo target state changed to ${currentState}`);
  return res.json({ state: currentState });
});

app.listen(PORT, () => {
  console.log(`Demo target listening on http://localhost:${PORT} (state: ${currentState})`);
});
