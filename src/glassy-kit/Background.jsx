/** Full-screen wallpaper. Re-keys on change so a new wallpaper fades in. */
export default function Background({ src }) {
  const url = src || `${import.meta.env.BASE_URL}image.png`;
  return (
    <div className="g-bg" aria-hidden="true">
      <div key={url} className="g-bg__img" style={{ backgroundImage: `url("${url}")` }} />
      <div className="g-bg__shade" />
    </div>
  );
}
