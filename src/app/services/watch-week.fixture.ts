import type { ChannelWeek } from './watch-week-contract';

// Junes docs/watch-guide-week.example.json. Synthetic fall-back week for tests only.
export const weekFixture: ChannelWeek = {
  "gameId": 18,
  "serverTime": "2026-11-01T05:15:00+00:00",
  "timeZone": "America/New_York",
  "scheduleRevision": 42,
  "updatedAt": "2026-11-01T04:00:00+00:00",
  "nextRefreshAt": "2026-11-01T05:20:00+00:00",
  "days": [
    {
      "date": "2026-11-01",
      "startsAt": "2026-11-01T04:00:00+00:00",
      "endsAt": "2026-11-02T05:00:00+00:00",
      "status": "locked",
      "coverage": "partial",
      "gaps": [
        {
          "startsAt": "2026-11-01T07:30:00+00:00",
          "endsAt": "2026-11-01T08:00:00+00:00"
        },
        {
          "startsAt": "2026-11-01T09:00:00+00:00",
          "endsAt": "2026-11-02T03:00:00+00:00"
        }
      ],
      "programs": [
        {
          "airingId": "00000001-0001-4000-8000-000000000001",
          "programId": "00000001-0002-4000-8000-000000000002",
          "kind": "replay",
          "title": "Harbor Cup finals",
          "startsAt": "2026-11-01T03:00:00+00:00",
          "endsAt": "2026-11-01T05:00:00+00:00"
        },
        {
          "airingId": "00000002-0001-4000-8000-000000000001",
          "programId": "00000002-0002-4000-8000-000000000002",
          "kind": "replay",
          "title": "Metro Open top eight",
          "startsAt": "2026-11-01T05:00:00+00:00",
          "endsAt": "2026-11-01T07:00:00+00:00"
        },
        {
          "airingId": "00000003-0001-4000-8000-000000000001",
          "programId": "00000003-0002-4000-8000-000000000002",
          "kind": "plannedLive",
          "title": "Night League final",
          "startsAt": "2026-11-01T05:30:00+00:00",
          "endsAt": "2026-11-01T06:30:00+00:00"
        },
        {
          "airingId": "00000004-0001-4000-8000-000000000001",
          "programId": "00000004-0002-4000-8000-000000000002",
          "kind": "reserved",
          "title": "Studio break",
          "startsAt": "2026-11-01T07:00:00+00:00",
          "endsAt": "2026-11-01T07:30:00+00:00"
        },
        {
          "airingId": "00000005-0001-4000-8000-000000000001",
          "programId": "00000005-0002-4000-8000-000000000002",
          "kind": "replay",
          "title": "Summit Invitational highlights",
          "startsAt": "2026-11-01T08:00:00+00:00",
          "endsAt": "2026-11-01T09:00:00+00:00"
        },
        {
          "airingId": "00000006-0001-4000-8000-000000000001",
          "programId": "00000006-0002-4000-8000-000000000002",
          "kind": "replay",
          "title": "Coastal Classic finals",
          "startsAt": "2026-11-02T03:00:00+00:00",
          "endsAt": "2026-11-02T06:00:00+00:00"
        }
      ]
    },
    {
      "date": "2026-11-02",
      "startsAt": "2026-11-02T05:00:00+00:00",
      "endsAt": "2026-11-03T05:00:00+00:00",
      "status": "draft",
      "coverage": "full",
      "gaps": [],
      "programs": [
        {
          "airingId": "00000006-0001-4000-8000-000000000001",
          "programId": "00000006-0002-4000-8000-000000000002",
          "kind": "replay",
          "title": "Coastal Classic finals",
          "startsAt": "2026-11-02T03:00:00+00:00",
          "endsAt": "2026-11-02T06:00:00+00:00"
        },
        {
          "airingId": "00000007-0001-4000-8000-000000000001",
          "programId": "00000007-0002-4000-8000-000000000002",
          "kind": "replay",
          "title": "Winter Circuit pools",
          "startsAt": "2026-11-02T06:00:00+00:00",
          "endsAt": "2026-11-02T14:00:00+00:00"
        },
        {
          "airingId": "00000008-0001-4000-8000-000000000001",
          "programId": "00000008-0002-4000-8000-000000000002",
          "kind": "replay",
          "title": "Winter Circuit semifinals",
          "startsAt": "2026-11-02T14:00:00+00:00",
          "endsAt": "2026-11-02T22:00:00+00:00"
        },
        {
          "airingId": "00000009-0001-4000-8000-000000000001",
          "programId": "00000009-0002-4000-8000-000000000002",
          "kind": "replay",
          "title": "Winter Circuit finals",
          "startsAt": "2026-11-02T22:00:00+00:00",
          "endsAt": "2026-11-03T05:00:00+00:00"
        }
      ]
    },
    {
      "date": "2026-11-03",
      "startsAt": "2026-11-03T05:00:00+00:00",
      "endsAt": "2026-11-04T05:00:00+00:00",
      "status": "draft",
      "coverage": "empty",
      "gaps": [],
      "programs": [
        {
          "airingId": "0000000a-0001-4000-8000-000000000001",
          "programId": "0000000a-0002-4000-8000-000000000002",
          "kind": "reserved",
          "title": "Studio maintenance",
          "startsAt": "2026-11-03T05:00:00+00:00",
          "endsAt": "2026-11-04T05:00:00+00:00"
        }
      ]
    },
    {
      "date": "2026-11-04",
      "startsAt": "2026-11-04T05:00:00+00:00",
      "endsAt": "2026-11-05T05:00:00+00:00",
      "status": "draft",
      "coverage": "empty",
      "gaps": [
        {
          "startsAt": "2026-11-04T05:00:00+00:00",
          "endsAt": "2026-11-05T05:00:00+00:00"
        }
      ],
      "programs": [
        {
          "airingId": "0000000b-0001-4000-8000-000000000001",
          "programId": "0000000b-0002-4000-8000-000000000002",
          "kind": "plannedLive",
          "title": "Midweek Open pools",
          "startsAt": "2026-11-04T18:00:00+00:00",
          "endsAt": "2026-11-04T20:00:00+00:00"
        }
      ]
    },
    {
      "date": "2026-11-05",
      "startsAt": "2026-11-05T05:00:00+00:00",
      "endsAt": "2026-11-06T05:00:00+00:00",
      "status": "draft",
      "coverage": "empty",
      "gaps": [
        {
          "startsAt": "2026-11-05T05:00:00+00:00",
          "endsAt": "2026-11-06T05:00:00+00:00"
        }
      ],
      "programs": []
    },
    {
      "date": "2026-11-06",
      "startsAt": "2026-11-06T05:00:00+00:00",
      "endsAt": "2026-11-07T05:00:00+00:00",
      "status": "draft",
      "coverage": "partial",
      "gaps": [
        {
          "startsAt": "2026-11-06T05:00:00+00:00",
          "endsAt": "2026-11-06T18:00:00+00:00"
        },
        {
          "startsAt": "2026-11-06T20:00:00+00:00",
          "endsAt": "2026-11-07T05:00:00+00:00"
        }
      ],
      "programs": [
        {
          "airingId": "0000000c-0001-4000-8000-000000000001",
          "programId": "00000001-0002-4000-8000-000000000002",
          "kind": "replay",
          "title": "Harbor Cup finals",
          "startsAt": "2026-11-06T18:00:00+00:00",
          "endsAt": "2026-11-06T20:00:00+00:00"
        }
      ]
    },
    {
      "date": "2026-11-07",
      "startsAt": "2026-11-07T05:00:00+00:00",
      "endsAt": "2026-11-08T05:00:00+00:00",
      "status": "draft",
      "coverage": "partial",
      "gaps": [
        {
          "startsAt": "2026-11-07T05:00:00+00:00",
          "endsAt": "2026-11-08T03:00:00+00:00"
        }
      ],
      "programs": [
        {
          "airingId": "0000000d-0001-4000-8000-000000000001",
          "programId": "0000000c-0002-4000-8000-000000000002",
          "kind": "replay",
          "title": "Riverside Cup top eight",
          "startsAt": "2026-11-08T03:00:00+00:00",
          "endsAt": "2026-11-08T06:00:00+00:00"
        }
      ]
    }
  ]
};
