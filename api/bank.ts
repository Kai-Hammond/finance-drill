/** Vercel Function: GET /api/bank. All logic lives in server/bank.ts. */
import { handleBank } from '../server/bank.js';

export default {
  fetch(request: Request) {
    return handleBank(request, process.env);
  },
};
