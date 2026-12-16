/* eslint-disable @next/next/no-img-element -- avatars come from any host the user pastes */
type P = { username: string; display_name?: string | null; avatar_url?: string | null };

export default function Avatar({ person, size = 32 }: { person: P; size?: number }) {
  const name = person.display_name ?? person.username;
  return person.avatar_url ? (
    <img src={person.avatar_url} alt="" width={size} height={size} className="shrink-0 rounded-full object-cover" style={{ width: size, height: size }} />
  ) : (
    <span
      aria-hidden
      className="display grid shrink-0 place-items-center rounded-full bg-raised text-flame"
      style={{ width: size, height: size, fontSize: size * 0.5 }}
    >
      {name[0]?.toUpperCase()}
    </span>
  );
}
