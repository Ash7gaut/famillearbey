import { Router } from 'express';
import { cousinadeController as c } from '../controllers/cousinadeController.js';
import { asyncHandler, asyncMiddleware } from '../middleware/errorHandler.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.use(asyncMiddleware(requireAuth));

router.get('/', asyncHandler(c.list));
router.post('/', asyncHandler(c.create));
router.get('/:id', asyncHandler(c.get));
router.patch('/:id', asyncHandler(c.update));
router.delete('/:id', asyncHandler(c.remove));
router.put('/:id/status', asyncHandler(c.setStatus));

router.post('/:id/poll-options', asyncHandler(c.addPollOption));
router.delete('/:id/poll-options/:optionId', asyncHandler(c.removePollOption));
router.put('/:id/poll-options/:optionId/vote', asyncHandler(c.vote));
router.post('/:id/poll-options/:optionId/choose', asyncHandler(c.choosePollOption));

router.put('/:id/attendees', asyncHandler(c.upsertAttendees));
router.delete('/:id/attendees/:attendeeId', asyncHandler(c.removeAttendee));
router.put('/:id/attendees/:attendeeId/arrival', asyncHandler(c.setArrival));

router.post('/:id/items', asyncHandler(c.addItem));
router.patch('/:id/items/:itemId', asyncHandler(c.updateItem));
router.delete('/:id/items/:itemId', asyncHandler(c.removeItem));
router.put('/:id/items/:itemId/claim', asyncHandler(c.claimItem));

router.post('/:id/rides', asyncHandler(c.addRide));
router.patch('/:id/rides/:rideId', asyncHandler(c.updateRide));
router.delete('/:id/rides/:rideId', asyncHandler(c.removeRide));
router.put('/:id/rides/:rideId/passengers/:attendeeId', asyncHandler(c.addPassenger));
router.delete('/:id/rides/:rideId/passengers/:attendeeId', asyncHandler(c.removePassenger));

router.post('/:id/lodgings', asyncHandler(c.addLodging));
router.patch('/:id/lodgings/:lodgingId', asyncHandler(c.updateLodging));
router.delete('/:id/lodgings/:lodgingId', asyncHandler(c.removeLodging));
router.put('/:id/lodgings/:lodgingId/guests/:attendeeId', asyncHandler(c.addGuest));
router.delete('/:id/lodgings/:lodgingId/guests/:attendeeId', asyncHandler(c.removeGuest));

router.post('/:id/tasks', asyncHandler(c.addTask));
router.patch('/:id/tasks/:taskId', asyncHandler(c.updateTask));
router.delete('/:id/tasks/:taskId', asyncHandler(c.removeTask));

router.post('/:id/program', asyncHandler(c.addProgramEntry));
router.patch('/:id/program/:entryId', asyncHandler(c.updateProgramEntry));
router.delete('/:id/program/:entryId', asyncHandler(c.removeProgramEntry));

router.post('/:id/announcements', asyncHandler(c.addAnnouncement));
router.delete('/:id/announcements/:announcementId', asyncHandler(c.removeAnnouncement));

router.post('/:id/expenses', asyncHandler(c.addExpense));
router.delete('/:id/expenses/:expenseId', asyncHandler(c.removeExpense));

export default router;
