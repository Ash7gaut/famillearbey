export type CousinadePhase = 'planning' | 'confirmed' | 'live' | 'past' | 'cancelled';
export type CousinadeStatus = 'planning' | 'confirmed' | 'cancelled';
export type Answer = 'yes' | 'maybe' | 'no';
export type ItemCategory = 'savory' | 'sweet' | 'drinks' | 'equipment' | 'other';
export type RideDirection = 'outbound' | 'return';

export interface PersonRef {
  id: string;
  first_name: string;
  last_name: string;
  photo_url: string | null;
}

export interface CousinadeBase {
  id: string;
  title: string;
  description: string | null;
  status: CousinadeStatus;
  phase: CousinadePhase;
  start_date: string | null;
  end_date: string | null;
  start_time: string | null;
  place_name: string | null;
  place_address: string | null;
  created_by: string | null;
}

export interface CousinadeSummary extends CousinadeBase {
  yes_count: number;
  my_status: Answer | null;
  can_manage: boolean;
}

export interface PollOption {
  id: string;
  kind: 'date' | 'place';
  start_date: string | null;
  end_date: string | null;
  place_name: string | null;
  place_address: string | null;
  votes: { member: PersonRef; value: Answer }[];
  my_vote: Answer | null;
}

export interface Attendee {
  id: string;
  member: PersonRef | null;
  guest_name: string | null;
  status: Answer;
  is_child: boolean;
  diet: string | null;
  nights: number;
  note: string | null;
  responded_by: PersonRef | null;
  arrived_at: string | null;
  /** Part dans le partage des frais : 0, 0.5 ou 1. */
  share: number;
  can_edit: boolean;
}

export interface Item {
  id: string;
  label: string;
  category: ItemCategory;
  quantity: number;
  claimed: number;
  claims: { member: PersonRef; quantity: number }[];
  my_quantity: number;
  can_edit: boolean;
}

export interface Ride {
  id: string;
  direction: RideDirection;
  driver: PersonRef;
  from_place: string;
  ride_date: string;
  ride_time: string | null;
  seats: number;
  note: string | null;
  /** ids de participants (attendees) */
  passenger_ids: string[];
  can_edit: boolean;
}

export interface Lodging {
  id: string;
  name: string;
  capacity: number;
  address: string | null;
  note: string | null;
  /** ids de participants (attendees) */
  guest_ids: string[];
}

export interface Task {
  id: string;
  title: string;
  due_date: string | null;
  assignee: PersonRef | null;
  done: boolean;
  can_edit: boolean;
  can_toggle: boolean;
}

export interface ProgramEntry {
  id: string;
  day: string;
  start_time: string;
  end_time: string | null;
  title: string;
  place: string | null;
  description: string | null;
}

export interface Announcement {
  id: string;
  body: string;
  author: PersonRef | null;
  created_at: string;
}

export interface Expense {
  id: string;
  kind: 'expense' | 'reimbursement';
  label: string;
  amount_cents: number;
  paid_by: PersonRef | null;
  paid_to: PersonRef | null;
  created_at: string;
  can_edit: boolean;
}

export interface Budget {
  total_cents: number;
  adults: number;
  children: number;
  full_share_cents: number;
  total_shares: number;
  balances: { member: PersonRef; paid_cents: number; share_cents: number; balance_cents: number }[];
  transfers: { from: PersonRef; to: PersonRef; amount_cents: number }[];
}

export interface CousinadeDetail extends CousinadeBase {
  practical_info: string | null;
  rsvp_deadline: string | null;
  cancel_reason: string | null;
  whatsapp_group_id: string | null;
  album_id: string | null;
  can_manage: boolean;
  can_delete: boolean;
  organizers: (PersonRef & { phone: string | null })[];
  poll_options: PollOption[];
  attendees: Attendee[];
  items: Item[];
  rides: Ride[];
  lodgings: Lodging[];
  tasks: Task[];
  program: ProgramEntry[];
  announcements: Announcement[];
  expenses: Expense[];
  budget: Budget;
}
