const paths = {
  download: "M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5",
  time: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l3 2",
  close: "m6 6 12 12M18 6 6 18",
  today: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  week: "M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM7 3v4m10-4v4M3 10h18M8 14h.3m3.7 0h.3m3.7 0h.3M8 17.5h.3m3.7 0h.3",
  sections: "m12 3 10 5-10 5L2 8z M2 12l10 5 10-5 M2 16l10 5 10-5",
  rooms: "M3 21h18M6 21V4l11-2v19M17 6h3v15M13 12v1",
  courses: "M12 6Q8 3 2 5v15q6-2 10 1 4-3 10-1V5q-6-2-10 1v15",
  students: "m2 9 10-5 10 5-10 5z M6 11v6q6 5 12 0v-6M22 9v7",
  alerts: "M5 10a7 7 0 0 1 14 0v3l2 4H3l2-4z M10 20q2 3 4 0",
  people: "M15 20v-1a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v1M12 7.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0M16 4a3.5 3.5 0 0 1 0 7m1 3q5 0 5 6",
  person: "M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21a8 7 0 0 1 16 0",
  arrow: "M4 12h16m-6-6 6 6-6 6",
  down: "m6 9 6 6 6-6",
};
export function Glyph({ name, size = 18 }: { name: keyof typeof paths; size?: number }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" fill="none"><path d={paths[name]} /></svg>;
}
