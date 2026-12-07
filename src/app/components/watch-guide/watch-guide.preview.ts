/**
 * Synthetic presentation fixtures for the Watch Guide design preview, not API DTOs.
 * Every program, host and schedule below is fictional. Channel numbers are display
 * labels; IDs are local presentation keys and must never be sent to an API.
 * Starts are minutes after a sample 18:00, covering 18:00–20:00 with no stored date.
 * Showcase illustrates possible broader content that needs a future contract;
 * it does not assert replay support, approved content or a live broadcast.
 */
export interface GuideProgram {
  id: string;
  title: string;
  kind: 'Tournament' | 'Podcast' | 'Showcase';
  start: number;
  duration: number;
  description: string;
  host: string;
}

export interface GuideChannel {
  id: string;
  number: string;
  name: string;
  shortName: string;
  accent: string;
  strapline: string;
  programs: readonly GuideProgram[];
}

export const WATCH_GUIDE_CHANNELS: readonly GuideChannel[] = [
  {
    id: 'tekken-8', number: '01', name: 'TEKKEN 8', shortName: 'TEKKEN',
    accent: '#ff527f', strapline: 'Pressure. Punishes. One more round.',
    programs: [
      {
        id: 'tekken-iron-circuit', title: 'Iron Circuit Finals', kind: 'Tournament',
        start: 0, duration: 60,
        description: 'A fictional TEKKEN 8 finals bracket built around patient defense and explosive wall pressure.',
        host: 'Iron Circuit desk'
      },
      {
        id: 'tekken-mishima-mic', title: 'The Mishima Mic', kind: 'Podcast',
        start: 60, duration: 60,
        description: 'An imagined TEKKEN 8 roundtable on matchup habits, sidesteps and the next training session.',
        host: 'Mishima Mic panel'
      }
    ]
  },
  {
    id: 'street-fighter-6', number: '02', name: 'Street Fighter 6', shortName: 'SF6',
    accent: '#ffb447', strapline: 'Own the space. Spend the meter.',
    programs: [
      {
        id: 'sf6-drive-time', title: 'Drive Time', kind: 'Podcast',
        start: 0, duration: 30,
        description: 'A fictional Street Fighter 6 discussion of drive gauge decisions and finding your tournament pace.',
        host: 'Drive Time desk'
      },
      {
        id: 'sf6-neon-knockout', title: 'Neon Knockout', kind: 'Tournament',
        start: 30, duration: 60,
        description: 'An imagined Street Fighter 6 evening bracket with close sets and last-round adjustments.',
        host: 'Neon Knockout booth'
      },
      {
        id: 'sf6-corner-lab', title: 'The Corner Lab', kind: 'Showcase',
        start: 90, duration: 30,
        description: 'A conceptual Street Fighter 6 technique showcase exploring corner escapes and safe pressure.',
        host: 'Corner Lab desk'
      }
    ]
  },
  {
    id: 'city-of-the-wolves', number: '03', name: 'Fatal Fury: City of the Wolves', shortName: 'CITY OF THE WOLVES',
    accent: '#67d8bc', strapline: 'South Town has a new frequency.',
    programs: [
      {
        id: 'cotw-south-town', title: 'South Town Sessions', kind: 'Podcast',
        start: 0, duration: 45,
        description: 'An imagined City of the Wolves panel comparing character choices, REV usage and match preparation.',
        host: 'South Town Sessions panel'
      },
      {
        id: 'cotw-rev-circuit', title: 'REV Circuit', kind: 'Tournament',
        start: 45, duration: 75,
        description: 'A fictional City of the Wolves bracket following a new field through the evening rounds.',
        host: 'REV Circuit booth'
      }
    ]
  },
  {
    id: 'smash-ultimate', number: '04', name: 'Super Smash Bros. Ultimate', shortName: 'SMASH ULTIMATE',
    accent: '#89b8ff', strapline: 'Every stock tells a story.',
    programs: [
      {
        id: 'ultimate-last-stock', title: 'Last Stock League', kind: 'Tournament',
        start: 0, duration: 60,
        description: 'A fictional Smash Ultimate singles bracket featuring tense recoveries and changing stage picks.',
        host: 'Last Stock desk'
      },
      {
        id: 'ultimate-ledge-notes', title: 'Ledge Notes', kind: 'Podcast',
        start: 60, duration: 30,
        description: 'An imagined Smash Ultimate conversation about adaptation, ledge traps and keeping your composure.',
        host: 'Ledge Notes panel'
      },
      {
        id: 'ultimate-recovery-room', title: 'The Recovery Room', kind: 'Showcase',
        start: 90, duration: 30,
        description: 'A conceptual Smash Ultimate showcase of recovery routes and creative movement.',
        host: 'Recovery Room desk'
      }
    ]
  },
  {
    id: 'guilty-gear-strive', number: '05', name: 'Guilty Gear Strive', shortName: 'STRIVE',
    accent: '#f58b69', strapline: 'Turn the volume up. Break the wall.',
    programs: [
      {
        id: 'strive-roman-cancel', title: 'Roman Cancel Radio', kind: 'Podcast',
        start: 0, duration: 30,
        description: 'An imagined Strive panel talking meter choices, matchup practice and finding a main.',
        host: 'Roman Cancel Radio panel'
      },
      {
        id: 'strive-wallbreak', title: 'Wallbreak Weekend', kind: 'Tournament',
        start: 30, duration: 90,
        description: 'A fictional Guilty Gear Strive tournament block built around high-pressure sets and bold reads.',
        host: 'Wallbreak desk'
      }
    ]
  },
  {
    id: 'granblue-rising', number: '06', name: 'Granblue Fantasy Versus: Rising', shortName: 'GRANBLUE RISING',
    accent: '#9cd2f0', strapline: 'A new horizon for every set.',
    programs: [
      {
        id: 'rising-skybound', title: 'Skybound Circuit', kind: 'Tournament',
        start: 0, duration: 75,
        description: 'A fictional Granblue Fantasy Versus: Rising bracket with measured neutral and decisive conversions.',
        host: 'Skybound Circuit booth'
      },
      {
        id: 'rising-between-rounds', title: 'Between Skybound Rounds', kind: 'Podcast',
        start: 75, duration: 45,
        description: 'An imagined Rising roundtable on matchup notes, character comfort and preparing for the next set.',
        host: 'Skybound roundtable'
      }
    ]
  },
  {
    id: 'ultimate-marvel-vs-capcom-3', number: '07', name: 'Ultimate Marvel vs. Capcom 3', shortName: 'UMVC3',
    accent: '#e8ce64', strapline: 'Three characters. Endless possibilities.',
    programs: [
      {
        id: 'umvc3-assist-lab', title: 'The Assist Lab', kind: 'Showcase',
        start: 0, duration: 30,
        description: 'A conceptual UMVC3 team-building showcase of assist coverage and creative combo routes.',
        host: 'Assist Lab desk'
      },
      {
        id: 'umvc3-three-count', title: 'Three Count Clash', kind: 'Tournament',
        start: 30, duration: 60,
        description: 'A fictional UMVC3 bracket featuring team adaptations and dramatic final-character situations.',
        host: 'Three Count booth'
      },
      {
        id: 'umvc3-team-talk', title: 'Team Order Talk', kind: 'Podcast',
        start: 90, duration: 30,
        description: 'An imagined UMVC3 discussion of point characters, anchors and what makes a team click.',
        host: 'Team Order panel'
      }
    ]
  },
  {
    id: 'marvel-tokon', number: '08', name: 'MARVEL Tōkon: Fighting Souls', shortName: 'MARVEL TŌKON',
    accent: '#c49cf3', strapline: 'A new tag-team frequency.',
    programs: [
      {
        id: 'tokon-souls-in-sync', title: 'Souls in Sync', kind: 'Podcast',
        start: 0, duration: 60,
        description: 'An imagined MARVEL Tōkon conversation about team identity and the appeal of tag-team competition.',
        host: 'Souls in Sync panel'
      },
      {
        id: 'tokon-tag-team-notebook', title: 'Tag-Team Notebook', kind: 'Showcase',
        start: 60, duration: 60,
        description: 'A conceptual MARVEL Tōkon showcase exploring the game through a fictional community program.',
        host: 'Tag-Team Notebook desk'
      }
    ]
  }
];
