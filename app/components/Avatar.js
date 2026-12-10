import { initials } from '@/lib/directory';

/** Round member photo, or their initials on a coloured circle when there is no photo. */
export default function Avatar({ name, thumb, size = 56, className = '' }) {
  const style = { width: size, height: size, fontSize: Math.round(size * 0.38) };
  if (thumb) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={`/api/files/${thumb}`} alt={name} className={`avatar ${className}`} style={style} loading="lazy" />;
  }
  return <span className={`avatar avatar-initials ${className}`} style={style} aria-label={name}>{initials(name)}</span>;
}
