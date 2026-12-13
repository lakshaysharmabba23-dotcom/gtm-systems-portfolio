/** The apps are served under a path prefix on the public site.
 * next.config sets the prefix and exposes it here for client code. */
export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

/** Prefix a root-relative URL with the base path. Use it for fetch() and plain <a href>.
 * Next's <Link>, redirect() and router.push() add the prefix on their own. */
export const withBase = (path: string) => BASE_PATH + path;
