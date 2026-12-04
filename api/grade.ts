/** Vercel Function: POST /api/grade. All logic lives in server/grade.ts. */
import { handleGrade } from '../server/grade.js';

export default {
  fetch(request: Request) {
    return handleGrade(request, process.env);
  },
};
