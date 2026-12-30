import { Response } from 'express';
import { calendarService } from '../services/calendarService.js';
import { AppError } from '../middleware/errorHandler.js';
import { isIsoDate } from '../utils/dates.js';
import type { AuthRequest } from '../middleware/auth.js';
import type { ApiResponse } from '../types/index.js';
import type { CalendarData } from '../types/calendar.js';

/** Couvre les bornes de navigation du front (année courante − 10 à + 5). */
const MAX_RANGE_DAYS = 7000;

export const calendarController = {
  async getRange(req: AuthRequest, res: Response<ApiResponse<CalendarData>>) {
    const from = String(req.query.from ?? '');
    const to = String(req.query.to ?? '');

    if (
      !isIsoDate(from) ||
      !isIsoDate(to) ||
      from > to ||
      (Date.parse(to) - Date.parse(from)) / 86_400_000 > MAX_RANGE_DAYS
    ) {
      throw new AppError(400, 'Période invalide', 'VALIDATION_ERROR');
    }

    const data = await calendarService.getRange(from, to, req.member);
    res.json({ data });
  },
};
