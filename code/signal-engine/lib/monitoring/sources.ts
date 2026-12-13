/** Signal sources that report a change or a new thing appearing, as
 * opposed to a mention. They feed the Changes page and the Slack digest. */
export const CHANGE_SOURCES = ["Page change monitor", "Certificate Transparency Log", "GitHub"] as const;

export const isChangeSource = (sourceName: string) => (CHANGE_SOURCES as readonly string[]).includes(sourceName);
