export function LoadingScreen({ message }: { message?: string }) {
  if (!message) return <span className="sr-only" role="status">Loading timetable</span>;
  return <div className="loading-screen" role="status">{message}</div>;
}
