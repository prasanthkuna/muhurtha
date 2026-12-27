export type StoryLocale = "en" | "te" | "hi";
export type StoryCard = { id: string; title: string; text: string };
export type StoryPhase = { id: string; years: string; title: string; felt: string; left: string };
export type StoryArea = { id: string; title: string; months: string; text: string; action: string; practice: string };
export type StoryChart = {
  lagna: number | null;
  moon: number;
  star: number;
  pada: number;
  planets: { name: string; degree?: number; house: number; sign: number; rules: number[]; aspects: number[]; dignity?: string; retro?: boolean }[];
};
export type StoryView = {
  version: "story1";
  locale: StoryLocale;
  exact: boolean;
  dates_exact: boolean;
  themes: { id: string; title: string; gist: string }[];
  you: { portrait: { title: string; paragraphs: string[] }; areas: StoryCard[] };
  past: { phases: StoryPhase[] };
  forecast: {
    now: { title: string; text: string; months: string };
    next: { title: string; text: string; months: string };
    areas: StoryArea[];
  };
  chart?: StoryChart;
};

/** Show the new screens only when a complete story1 record exists for this language. */
export function storyOf(story: StoryView | undefined, locale: string): StoryView | undefined {
  if (!story || story.version !== "story1" || story.locale !== locale) return;
  if (!story.you?.portrait?.title || !story.you.portrait.paragraphs?.length) return;
  if (!Array.isArray(story.you.areas) || story.you.areas.length < 4) return;
  if (!Array.isArray(story.past?.phases) || story.past.phases.length < 1) return;
  if (!story.forecast?.now?.text || !story.forecast?.next?.text) return;
  if (!Array.isArray(story.forecast.areas) || story.forecast.areas.length < 2) return;
  return story;
}
