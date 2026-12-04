/**
 * YouTube links, read the legal way.
 *
 * A YouTube live match is played through YouTube's own embed player, with the
 * channel's player, controls and monetisation intact. Nothing is downloaded,
 * proxied, transcoded or restreamed — the iframe is exactly what YouTube gives
 * every embedder, and a channel that has disabled embedding simply says so.
 */

/** The 11-character video id inside any of YouTube's URL shapes. */
export function youtubeId(url: string): string | null {
  const patterns = [
    /(?:youtube\.com\/watch\?[^#]*\bv=)([\w-]{11})/i,
    /youtu\.be\/([\w-]{11})/i,
    /youtube\.com\/(?:live|embed|shorts)\/([\w-]{11})/i,
  ];
  for (const pattern of patterns) {
    const hit = url.match(pattern);
    if (hit) return hit[1];
  }
  return null;
}

/** True when this URL is a YouTube video, live or otherwise. */
export function isYouTube(url: string): boolean {
  return /(?:youtube\.com|youtu\.be)/i.test(url) && youtubeId(url) !== null;
}

/**
 * The embed URL. `mute=1` lets the player start without a gesture, which is what
 * mobile browsers require; the player's own volume button is always available.
 */
export function youtubeEmbed(url: string, opts: { autoplay?: boolean; muted?: boolean } = {}): string | null {
  const id = youtubeId(url);
  if (!id) return null;
  const params = new URLSearchParams({
    autoplay: opts.autoplay === false ? "0" : "1",
    mute: opts.muted === false ? "0" : "1",
    controls: "1",
    playsinline: "1",
    modestbranding: "1",
    rel: "0",
  });
  return `https://www.youtube.com/embed/${id}?${params.toString()}`;
}
