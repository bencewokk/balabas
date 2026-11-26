/**
 * All project content lives here. Add, remove or reorder entries and the
 * Work section follows: numbering (01, 02…) and the left/right alternation
 * are derived from the order of this array.
 *
 * Screenshots: drop them in src/assets/projects/ and import them below.
 * Astro resizes them and serves WebP automatically. Keep them wide (~1600px+).
 */
import type { ImageMetadata } from 'astro';
import { site } from './site';
import zenShot from '../assets/projects/zen.png';
import snackShot from '../assets/projects/snackandgo.png';

export type ChatMessage = { from: 'bot' | 'me'; text: string };

export type ProjectMedia =
  /** A screenshot inside the cutout. */
  | { kind: 'image'; src: ImageMetadata; alt: string }
  /** A fake chat exchange, drawn in HTML. `label` is what screen readers hear. */
  | { kind: 'chat'; label: string; messages: ChatMessage[] };

export type ProjectLink = {
  label: string;
  href: string;
  /** `button` = solid ink button, `text` = plain underlined link. Default: button. */
  style?: 'button' | 'text';
};

export interface Project {
  id: string;
  /** Small label above the title, after the number: "DESKTOP APP". */
  kicker: string;
  title: string;
  /** Put the yellow highlighter behind the title. */
  highlightTitle?: boolean;
  description: string;
  tags: string[];
  links?: ProjectLink[];
  /** Red handwritten note under the text. Keep it under ~50 characters. */
  note?: string;
  /** Accent fill (behind media) and an AA-safe darker shade for the kicker text. */
  accent: string;
  accentText: string;
  /** Cutout rotation in degrees, keep between -3 and 3. */
  tilt: number;
  /** Draw a red marker circle around the cutout. */
  circled?: boolean;
  media: ProjectMedia;
}

export const projects: Project[] = [
  {
    id: 'zen',
    kicker: 'DESKTOP APP',
    title: 'Zen',
    description:
      'Notion was expensive, so I made my own. A desktop app for deep work: block editor, quizzes, focus sessions and a PDF library, plus an AI agent that can run fully local on Ollama.',
    tags: ['Tauri 2', 'React', 'TypeScript', 'Ollama'],
    links: [{ label: 'get-zen.eu →', href: 'https://www.get-zen.eu/' }],
    note: "started as a Python script, now it's a real app",
    accent: '#4C6EF5',
    accentText: '#3451D1',
    tilt: -3,
    media: {
      kind: 'image',
      src: zenShot,
      alt: "Zen's home dashboard: a notes tree, a startup brief checklist, flashcard reviews due, deep work sessions, an action feed and a PDF library.",
    },
  },
  {
    id: 'snackandgo',
    kicker: 'LIVE PLATFORM',
    title: 'SnackAndGo',
    highlightTitle: true,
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
    accent: '#FF8A3D',
    accentText: '#A8430A',
    tilt: 2,
    media: {
      kind: 'image',
      src: snackShot,
      alt: 'The SnackAndGo homepage: "Fast, easy food ordering", with buttons for customers and venues and a big Order now button.',
    },
  },
  {
    id: 'safar',
    kicker: 'HOME SERVER · IN PROGRESS',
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
    accent: '#2FB380',
    accentText: '#18704C',
    tilt: -2,
    circled: true,
    media: {
      kind: 'chat',
      label: 'A Telegram chat. Sáfár asks: wants to run "git push" on zen, allow? I reply: allow.',
      messages: [
        { from: 'bot', text: 'Sáfár: wants to run "git push" on zen. allow?' },
        { from: 'me', text: 'allow' },
      ],
    },
  },
];
