// Links of npo.nl. Grayjay has no `URL` class, so a regular expression reads them.

import { NPO } from "./api.ts"

export type NpoLink =
    | { kind: "video" | "live" | "series" | "seriesPlaylist"; slug: string }
    | { kind: "season"; slug: string; season: string }
    | { kind: "liveChannel" }

const PLAYLIST_MARK = "#playlist"
export const LIVE_CHANNEL_URL = NPO + "/live"
export const videoUrl = (slug: string): string => NPO + "/afspelen/" + slug
export const liveUrl = (slug: string): string => NPO + "/live/" + slug
export const seriesUrl = (slug: string): string => NPO + "/serie/" + slug
/** All seasons of a series as one playlist. NPO has no such page, so the mark keeps the link apart from the channel. A browser opens the series. */
export const seriesPlaylistUrl = (slug: string): string => seriesUrl(slug) + PLAYLIST_MARK
export const seasonUrl = (slug: string, season: string): string => NPO + "/serie/" + slug + "/afleveringen/" + season

export function parseLink(url: string): NpoLink | null {
    const match = /^https?:\/\/(?:www\.)?npo\.nl\/start\/([^?#]+)/i.exec(url)
    const [section, a, b, c] = (match?.[1] ?? "").split("/").filter((part) => part !== "")
    if (section === "live") return a === undefined ? { kind: "liveChannel" } : { kind: "live", slug: a }
    if (a === undefined) return null
    if (section === "afspelen" || section === "video") return { kind: "video", slug: a }
    if (section !== "serie") return null
    if (b === undefined) return { kind: url.endsWith(PLAYLIST_MARK) ? "seriesPlaylist" : "series", slug: a }
    if (b === "afleveringen") return c === undefined ? { kind: "series", slug: a } : { kind: "season", slug: a, season: c }
    return c === undefined ? { kind: "season", slug: a, season: b } : { kind: "video", slug: c }
}
