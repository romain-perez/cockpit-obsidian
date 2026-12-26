// The Cockpit opened by a phone widget shows in Scriptable, whose round buttons float over the top of the page.

/** A web page inside an app: neither a browser (they all say Safari), nor the icon of the home screen. Pure: tested. */
export const isEmbedded = (userAgent: string, standalone: boolean): boolean =>
  !standalone && /\((iPhone|iPad|Macintosh);.*AppleWebKit/.test(userAgent) && !/Safari\//.test(userAgent);
