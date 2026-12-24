// The details of programmes and live channels.

import type { Livestream, Program } from "../types.ts"
import { progressLine } from "./account.ts"
import { domain } from "./api.ts"
import { parseLink } from "./links.ts"
import { accessNow, liveFields, videoFields } from "./mapping.ts"
import { isDesktop, playableOf } from "./sources.ts"

export function contentDetails(url: string): PlatformVideoDetails {
    const link = parseLink(url)
    if (link?.kind === "video") return programDetails(link.slug)
    if (link?.kind === "live") return liveDetails(link.slug)
    throw new ScriptException("This link is not a video of NPO Start.")
}

function programDetails(slug: string): PlatformVideoDetails {
    const program = domain<Program>("program-detail", { slug })
    const { source, subtitles } = playableOf(program.productId, program.durationInSeconds ?? 0, accessNow(program))
    const { long, short, brief } = program.synopsis ?? {}
    return new PlatformVideoDetails({
        ...videoFields(program),
        description: [progressLine(program.productId), long || short || brief || ""].filter((text) => text !== "").join("\n\n"),
        video: new VideoSourceDescriptor([source]),
        rating: new RatingLikes(0),
        subtitles,
    })
}

function liveDetails(slug: string): PlatformVideoDetails {
    const live = domain<Livestream>("livestream", { slug })
    const { source, subtitles } = playableOf(live.productId, 0, "free", true)
    return new PlatformVideoDetails({
        ...liveFields(live),
        description: "",
        video: new VideoSourceDescriptor([source]),
        live: source,
        rating: new RatingLikes(0),
        subtitles,
    })
}

/**
 * Desktop starts a protected live channel at the oldest point of the window, 3 hours ago for NPO 1.
 * Grayjay skips this chapter once, and its player does not seek past the live point.
 * The times are clock times, as the positions of these channels are. The other channels count from zero, so the chapter does not touch them.
 * The chapter ends in a year, because Desktop keeps the chapters of a link for as long as it runs.
 */
export function contentChapters(url: string): IChapter[] {
    if (!isDesktop() || parseLink(url)?.kind !== "live") return []
    const now = Math.floor(Date.now() / 1000)
    const year = 365 * 24 * 3600
    return [{ name: "Live", type: Type.Chapter.SKIPONCE, timeStart: now - year, timeEnd: now + year }]
}
