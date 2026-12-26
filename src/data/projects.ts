/**
 * All project content lives here. Add, remove or reorder entries and the Work
 * section follows; the text alternates left and right by itself.
 */
import type { SceneName } from '../paint/scenes';
import { site } from './site';

export type Scenario = {
  /** Short tab label, e.g. "Laptop". */
  tab: string;
  title: string;
  /** What you text, shown in a chat bubble after "You text:". */
  prompt: string;
  /** Each line starts with a bold name, then the text. */
  lines: { name: string; text: string; highlight?: boolean }[];
};

export type ProjectLink = {
  label: string;
  href: string;
  /** `button` = solid ink button, `text` = plain underlined link. Default: button. */
  style?: 'button' | 'text';
};

export interface Project {
  id: string;
  /** Small label above the title. */
  kicker: string;
  title: string;
  description: string;
  tags: string[];
  links?: ProjectLink[];
  /** Handwritten note under the text. Keep it under ~50 characters. */
  note?: string;
  /** Which composition is painted behind it, see src/paint/scenes.ts. */
  scene: SceneName;
  /** Tabbed scenarios comparing two approaches. Wrap code in `backticks`. */
  scenarios?: { label: string; items: Scenario[] };
}

export const projects: Project[] = [
  {
    id: 'merid',
    kicker: 'Hospital data layer',
    title: 'Merid',
    description:
      "Hospitals don't have a data problem, they have an action problem. Merid connects a hospital's systems (patient record, nurse roster, beds, OR planning, pharmacy) into one live picture, so a short-staffed night or a missing bed shows up before it hurts. AI proposes, a person confirms. Hosted in Europe, built for GDPR and NEN 7510.",
    tags: ['Go', 'SvelteKit', 'Postgres', 'Mistral'],
    links: [{ label: 'merid.space →', href: 'https://merid.space' }],
    note: 'patient data never leaves Europe',
    scene: 'pulse',
  },
  {
    id: 'snackandgo',
    kicker: 'Live platform',
    title: 'SnackAndGo',
    description:
      'Food ordering for Eindhoven restaurants. We take 4%, where Uber Eats and Thuisbezorgd take 10–20%. Customers pay with iDEAL and the money goes straight to the restaurant. One codebase, first built for Hungary, now running in the Netherlands.',
    tags: ['TypeScript', 'MongoDB', 'Mollie Connect', 'iDEAL'],
    links: [
      { label: 'nl.snackandgo.eu →', href: 'https://nl.snackandgo.eu' },
      {
        label: "Run a venue in Eindhoven? We're looking for partners →",
        href: 'https://nl.snackandgo.eu/buffet-contact',
        style: 'text',
      },
    ],
    note: 'Hungarian receipt rules (hi, NAV) sent us west',
    scene: 'stripes',
  },
  {
    id: 'safar',
    kicker: 'Home server, in progress',
    title: 'Sáfár',
    description:
      'Sáfár is old Hungarian for steward. Mine is an old Dell laptop turned into a home server that an AI agent runs: email, calendar, overnight jobs. Anything risky pings me on Telegram first and waits for my “allow”.',
    tags: ['Rust', 'Anthropic API', 'Telegram'],
    links: [
      {
        label: 'Want to test it? Email me →',
        href: `mailto:${site.email}?subject=${encodeURIComponent('Sáfár tester')}`,
      },
    ],
    note: 'Grok bot + Instinct on steroids. fails closed, promise',
    scene: 'frames',
    scenarios: {
      label: 'Three scenarios comparing Instinct and Sáfár',
      items: [
        {
          tab: 'Laptop',
          title: '“My laptop is acting up”',
          prompt: '“My fan is going crazy and Zoom keeps freezing before my 2 PM call.”',
          lines: [
            {
              name: 'Instinct',
              text: "can't see your machine. It lives in the cloud, so it can only find troubleshooting articles or book a repair.",
            },
            {
              name: 'Sáfár',
              highlight: true,
              text: 'spots a background app hogging 95% of the CPU and asks: “Quit CreativeCloudHelper and clear Zoom’s cache? Approve.” One tap, and the laptop cools down.',
            },
          ],
        },
        {
          tab: 'Coding',
          title: '“Build me a tool on my own data”',
          prompt: '“Turn my 200 client CSVs into a dashboard I can filter by overdue invoices.”',
          lines: [
            {
              name: 'Instinct',
              text: "you'd upload 200 confidential files to its cloud and get back a static report, not a live tool.",
            },
            {
              name: 'Sáfár',
              highlight: true,
              text: 'builds a local app wired to your `Clients\\` folder without uploading a single row, runs the tests and asks you to approve. It updates itself whenever a new CSV lands.',
            },
          ],
        },
        {
          tab: 'Tickets',
          title: "Instinct's own game: “Get me two tickets for Friday's show”",
          prompt: "“Grab two tickets for Friday's show when they go on sale at 10.”",
          lines: [
            {
              name: 'Instinct',
              text: 'buys from a fresh automated browser in the cloud. Ticket sites distrust exactly that: CAPTCHAs, queues, blocked checkouts, and no passkey.',
            },
            {
              name: 'Sáfár',
              highlight: true,
              text: 'buys from your own signed-in browser on your home connection, at a normal pace. At checkout, Windows Hello asks: “2 tickets, €84, Friday 20:00: approve?” To the site, it’s just you.',
            },
          ],
        },
      ],
    },
  },
];
