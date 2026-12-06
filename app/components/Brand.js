// The association's logo, or its short name in a circle when no logo has been uploaded.
export function BrandMark({ brand, className = '' }) {
  if (brand.logo_path) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={`/api/brand/logo?v=${encodeURIComponent(brand.logo_path)}`} alt={brand.org_name} className={`brand-logo ${className}`} />;
  }
  return <div className={`brand-badge ${className}`}>{brand.short_name}</div>;
}

/** Only the branding fields (safe to pass to the browser). */
export const brandProps = (s) => ({
  org_name: s.org_name, short_name: s.short_name, tagline: s.tagline, logo_path: s.logo_path, help_contact: s.help_contact,
});
