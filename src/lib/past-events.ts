export type PastEvent = {
  name: string;
  date: string; // 2027-03-14
  place: string;
  about: string;
  photo?: string; // A file in public/, such as /events/lagos-finals.webp
  photoAlt?: string;
  videoUrl?: string; // The recording, such as a YouTube link
};

// Real events Gamersify has produced, newest first. The "Events we have run"
// part of the Event production page appears once there is one here.
export const pastEvents: PastEvent[] = [];
