// The details of programmes and live channels.

import type { Livestream, Program } from "../types.ts"
import { progressLine } from "./account.ts"
import { domain } from "./api.ts"
import { parseLink } from "./links.ts"
import { accessNow, liveFields, videoFields } from "./mapping.ts"
import { playableOf } from "./sources.ts"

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
    const { source, subtitles, chapters } = playableOf(live.productId, 0, "free", true)
    const details = new PlatformVideoDetails({
        ...liveFields(live),
        description: "",
        video: new VideoSourceDescriptor([source]),
        live: source,
        rating: new RatingLikes(0),
        subtitles,
    })
    return chapters ? Object.assign(details, { getContentChapters: () => chapters }) : details
}
