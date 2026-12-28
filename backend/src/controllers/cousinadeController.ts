import { Response } from 'express';
import { cousinadeService } from '../services/cousinadeService.js';
import { getDetail, listSummaries } from '../services/cousinadeDetail.js';
import { cousinadePollService } from '../services/cousinadePollService.js';
import { cousinadeAttendeeService } from '../services/cousinadeAttendeeService.js';
import { cousinadeLogisticsService } from '../services/cousinadeLogisticsService.js';
import { cousinadePlanningService } from '../services/cousinadePlanningService.js';
import { cousinadeExpenseService } from '../services/cousinadeExpenseService.js';
import type { Actor } from '../services/cousinadeShared.js';
import { requireParam } from '../utils/params.js';
import { AppError } from '../middleware/errorHandler.js';
import type { AuthRequest } from '../middleware/auth.js';
import type { ApiResponse } from '../types/index.js';
import type { CousinadeDetail, CousinadeSummary } from '../types/cousinade.js';

type Body = Record<string, unknown>;

function actor(req: AuthRequest): Actor {
  if (!req.member) throw new AppError(401, 'Connexion requise', 'UNAUTHORIZED');
  return { id: req.member.id, is_admin: req.member.is_admin };
}

const body = (req: AuthRequest) => (req.body ?? {}) as Body;
const param = (req: AuthRequest, name: string) => requireParam(req.params[name], name);

/** Toute écriture renvoie le détail à jour de la cousinade `:id`. */
function write(action: (id: string, me: Actor, req: AuthRequest) => Promise<void>) {
  return async (req: AuthRequest, res: Response<ApiResponse<CousinadeDetail>>) => {
    const id = param(req, 'id');
    await action(id, actor(req), req);
    res.json({ data: await getDetail(id, actor(req)) });
  };
}

export const cousinadeController = {
  async list(req: AuthRequest, res: Response<ApiResponse<CousinadeSummary[]>>) {
    res.json({ data: await listSummaries(actor(req)) });
  },

  async get(req: AuthRequest, res: Response<ApiResponse<CousinadeDetail>>) {
    res.json({ data: await getDetail(param(req, 'id'), actor(req)) });
  },

  async create(req: AuthRequest, res: Response<ApiResponse<CousinadeDetail>>) {
    const id = await cousinadeService.create(actor(req), body(req));
    res.status(201).json({ data: await getDetail(id, actor(req)) });
  },

  async remove(req: AuthRequest, res: Response) {
    await cousinadeService.remove(param(req, 'id'), actor(req));
    res.status(204).send();
  },

  update: write((id, me, req) => cousinadeService.update(id, me, body(req))),
  setStatus: write((id, me, req) => cousinadeService.setStatus(id, me, body(req))),
  addPollOption: write((id, me, req) => cousinadePollService.addOption(id, me, body(req))),
  removePollOption: write((id, me, req) => cousinadePollService.removeOption(id, me, param(req, 'optionId'))),
  vote: write((id, me, req) => cousinadePollService.vote(id, me, param(req, 'optionId'), body(req).value)),
  choosePollOption: write((id, me, req) => cousinadePollService.choose(id, me, param(req, 'optionId'))),
  upsertAttendees: write((id, me, req) => cousinadeAttendeeService.upsert(id, me, body(req).attendees)),
  removeAttendee: write((id, me, req) => cousinadeAttendeeService.remove(id, me, param(req, 'attendeeId'))),
  setArrival: write((id, me, req) => cousinadeAttendeeService.setArrival(id, me, param(req, 'attendeeId'), body(req).arrived)),
  addItem: write((id, me, req) => cousinadeLogisticsService.addItem(id, me, body(req))),
  updateItem: write((id, me, req) => cousinadeLogisticsService.updateItem(id, me, param(req, 'itemId'), body(req))),
  removeItem: write((id, me, req) => cousinadeLogisticsService.removeItem(id, me, param(req, 'itemId'))),
  claimItem: write((id, me, req) => cousinadeLogisticsService.claimItem(id, me, param(req, 'itemId'), body(req).quantity)),
  addRide: write((id, me, req) => cousinadeLogisticsService.addRide(id, me, body(req))),
  updateRide: write((id, me, req) => cousinadeLogisticsService.updateRide(id, me, param(req, 'rideId'), body(req))),
  removeRide: write((id, me, req) => cousinadeLogisticsService.removeRide(id, me, param(req, 'rideId'))),
  addPassenger: write((id, me, req) => cousinadeLogisticsService.addPassenger(id, me, param(req, 'rideId'), param(req, 'attendeeId'))),
  removePassenger: write((id, me, req) => cousinadeLogisticsService.removePassenger(id, me, param(req, 'rideId'), param(req, 'attendeeId'))),
  addLodging: write((id, me, req) => cousinadeLogisticsService.addLodging(id, me, body(req))),
  updateLodging: write((id, me, req) => cousinadeLogisticsService.updateLodging(id, me, param(req, 'lodgingId'), body(req))),
  removeLodging: write((id, me, req) => cousinadeLogisticsService.removeLodging(id, me, param(req, 'lodgingId'))),
  addGuest: write((id, me, req) => cousinadeLogisticsService.addGuest(id, me, param(req, 'lodgingId'), param(req, 'attendeeId'))),
  removeGuest: write((id, me, req) => cousinadeLogisticsService.removeGuest(id, me, param(req, 'lodgingId'), param(req, 'attendeeId'))),
  addTask: write((id, me, req) => cousinadePlanningService.addTask(id, me, body(req))),
  updateTask: write((id, me, req) => cousinadePlanningService.updateTask(id, me, param(req, 'taskId'), body(req))),
  removeTask: write((id, me, req) => cousinadePlanningService.removeTask(id, me, param(req, 'taskId'))),
  addProgramEntry: write((id, me, req) => cousinadePlanningService.addProgramEntry(id, me, body(req))),
  updateProgramEntry: write((id, me, req) => cousinadePlanningService.updateProgramEntry(id, me, param(req, 'entryId'), body(req))),
  removeProgramEntry: write((id, me, req) => cousinadePlanningService.removeProgramEntry(id, me, param(req, 'entryId'))),
  addAnnouncement: write((id, me, req) => cousinadePlanningService.addAnnouncement(id, me, body(req).body)),
  removeAnnouncement: write((id, me, req) => cousinadePlanningService.removeAnnouncement(id, me, param(req, 'announcementId'))),
  addExpense: write((id, me, req) => cousinadeExpenseService.add(id, me, body(req))),
  removeExpense: write((id, me, req) => cousinadeExpenseService.remove(id, me, param(req, 'expenseId'))),
};
