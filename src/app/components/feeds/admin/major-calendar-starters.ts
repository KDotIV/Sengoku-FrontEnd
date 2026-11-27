import { CreateMajorCalendarEdition } from '../../../services/feeds.models';

export interface MajorStarter {
  key: string;
  edition: CreateMajorCalendarEdition;
  dates: string;
  note: string;
  sources: { label: string; url: string }[];
}
// Researched 2026-11-27. Editable, inactive drafts, never automatic seeds.
// Midnight/end-of-day values represent calendar dates, not bracket start times.
const edition = (name: string, circuit: string, start: string, end: string, city: string, state: string, country: string, gameIds: number[]): CreateMajorCalendarEdition => ({
  name, circuit, startsAt: start, endsAt: end, city, state, country, gameIds,
  startggId: null, registrationOpensAt: null, registrationClosesAt: null, online: false, active: false
});
export const MAJOR_STARTERS: readonly MajorStarter[] = [
  {
    key: 'capcom-2026', dates: 'March 11–15, 2026 · Tokyo, Japan',
    edition: edition('CAPCOM CUP 12 / SFL World Championship 2025', 'Capcom Pro Tour', '2026-03-11T00:00:00+09:00', '2026-03-15T23:59:59+09:00', 'Tokyo', 'Tokyo', 'JP', [43868]),
    note: 'Combined event weekend. Capcom Cup finals were March 14; the Street Fighter League final was March 15. Do not roll dates forward automatically.',
    sources: [{ label: 'Capcom event report', url: 'https://www.capcom.co.jp/ir/news/pdf/260316b.pdf' }, { label: 'Official tournament schedule', url: 'https://sf.esports.capcom.com/capcomcup/cc12/en/' }]
  },
  {
    key: 'tekken-2025-finals', dates: 'January 29–February 1, 2026 · Malmö, Sweden',
    edition: edition('TEKKEN World Tour 2025 Global Finals', 'TEKKEN World Tour', '2026-01-29T00:00:00+01:00', '2026-02-01T23:59:59+01:00', 'Malmö', 'Skåne', 'SE', [49783]),
    note: 'The 2025 season concluded in calendar year 2026. Includes the group-stage days.',
    sources: [{ label: 'Bandai Namco announcement', url: 'https://www.bandainamcoent.com/news/tekken-8-armor-king-and-a-new-fighter-coming-this-winter' }]
  },
  {
    key: 'combo-2026', dates: 'May 22–24, 2026 · Schaumburg, Illinois',
    edition: edition('COMBO BREAKER 2026', 'COMBO BREAKER', '2026-05-22T00:00:00-05:00', '2026-05-24T23:59:59-05:00', 'Schaumburg', 'IL', 'US', [43868, 49783, 33945, 48548, 610, 36963, 48599]),
    note: 'Selected supported games from the published lineup; this is not the entire tournament lineup.',
    sources: [{ label: 'Organizer dates and venue', url: 'https://combobreaker.org/news/' }, { label: 'Tournament lineup', url: 'https://www.start.gg/tournament/combo-breaker-2026/details' }]
  },
  {
    key: 'ceo-2026', dates: 'August 14–16, 2026 · Orlando, Florida',
    edition: edition('CEO 2026', 'CEO', '2026-08-14T00:00:00-04:00', '2026-08-16T23:59:59-04:00', 'Orlando', 'FL', 'US', []),
    note: 'Rosen Shingle Creek. Select confirmed games before saving; no lineup is assumed.',
    sources: [{ label: 'CEO organizer', url: 'https://ceogaming.org/ceo/' }]
  },
  {
    key: 'frosty-2026', dates: 'January 29–February 1, 2026 · Lombard, Illinois',
    edition: edition('Frosty Faustings XVIII 2026', 'Frosty Faustings', '2026-01-29T00:00:00-06:00', '2026-02-01T23:59:59-06:00', 'Lombard', 'IL', 'US', [33945, 48548, 43868, 49783, 610, 36963, 48599, 1386]),
    note: 'Includes Thursday special team events. Selected supported games from the organizer’s tournament listing.',
    sources: [{ label: 'Organizer event guide', url: 'https://frostyfaustings.com/ff2026/' }, { label: 'Tournament listing', url: 'https://www.start.gg/tournament/frosty-faustings-xviii-2026/attendee/20226672' }]
  },
  {
    key: 'dreamhack-birmingham-2026', dates: 'March 27–29, 2026 · Birmingham, United Kingdom',
    edition: edition('DreamHack Birmingham 2026', 'DreamHack', '2026-03-27T00:00:00+00:00', '2026-03-29T23:59:59+01:00', 'Birmingham', 'West Midlands', 'GB', []),
    note: 'Separate city edition. The UTC offset changes during this weekend. Verify the fighting-game lineup before saving.',
    sources: [{ label: 'Organizer announcement', url: 'https://dreamhack.com/birmingham/updates/2025/09/18/dreamhack-and-esl-one-two-giant-gaming-events-one-city-nothing-like-it/' }]
  },
  {
    key: 'dreamhack-atlanta-2026', dates: 'May 15–17, 2026 · Atlanta, Georgia',
    edition: edition('DreamHack Atlanta 2026', 'DreamHack', '2026-05-15T00:00:00-04:00', '2026-05-17T23:59:59-04:00', 'Atlanta', 'GA', 'US', [43868, 49783]),
    note: 'Selected supported Road to EWC games. Keep this separate from other DreamHack cities and years.',
    sources: [{ label: 'Official dates and location', url: 'https://dreamhack.com/atlanta/faq/' }, { label: 'Official event lineup', url: 'https://dreamhack.com/atlanta/updates/event-guide-dreamhack-atlanta-2026/' }]
  },
  {
    key: 'dreamhack-stockholm-2026', dates: 'November 27–29, 2026 · Stockholm, Sweden',
    edition: edition('DreamHack Stockholm 2026', 'DreamHack', '2026-11-27T00:00:00+01:00', '2026-11-29T23:59:59+01:00', 'Stockholm', 'Stockholm', 'SE', []),
    note: 'Festival dates are confirmed; verify applicable fighting-game competitions before selecting games or activating.',
    sources: [{ label: 'Official 2026 schedule', url: 'https://dreamhack.com/stockholm/schedule/' }]
  },
  {
    key: 'tekken-2026-finals', dates: 'January 14–17, 2027 · Singapore',
    edition: edition('TEKKEN World Tour 2026 Global Finals', 'TEKKEN World Tour', '2027-01-14T00:00:00+08:00', '2027-01-17T23:59:59+08:00', 'Singapore', 'Singapore', 'SG', [49783]),
    note: 'Confirmed next edition at Evo Singapore. The season is 2026; the event dates are in 2027. Registration cutoff time is not inferred from a date-only announcement.',
    sources: [{ label: 'Official finals announcement', url: 'https://tekkenworldtour.com/finals' }]
  }
];
