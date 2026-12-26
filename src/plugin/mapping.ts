// NPO items to Grayjay objects.

import type { Livestream, NpoImage, Program, Restriction, Season, Series, SeriesRef } from "../types.ts"
import { NPO } from "./api.ts"
import { LIVE_CHANNEL_URL, liveUrl, seasonUrl, seriesPlaylistUrl, seriesUrl, videoUrl } from "./links.ts"

export const PLATFORM = "NPO Start"
export type Access = "free" | "premium" | "none"

const nowSeconds = (): number => Math.floor(Date.now() / 1000)
export const idOf = (value: string): PlatformID => new PlatformID(PLATFORM, value, plugin.config.id)

function isActive({ isStreamReady, available }: Restriction, now: number): boolean {
    return isStreamReady && (available.from ?? 0) <= now && (available.till === null || available.till > now)
}

/** Who can watch an item now. */
export function accessOf(restrictions: Restriction[] | undefined, now: number): Access {
    const active = (restrictions ?? []).filter((entry) => isActive(entry, now)).map((entry) => entry.subscriptionType)
    if (active.includes("free")) return "free"
    return active.includes("premium") ? "premium" : "none"
}

export const accessNow = (program: Program): Access => accessOf(program.restrictions, nowSeconds())

export function imageOf(images: NpoImage[] | undefined): string {
    const byRole = (role: string): string | undefined => images?.find((image) => image.role === role)?.url
    return byRole("default") ?? byRole("collection_item") ?? ""
}

const thumbnailsOf = (images: NpoImage[] | undefined): Thumbnails => {
    const url = imageOf(images)
    return new Thumbnails(url === "" ? [] : [new Thumbnail(url, 0)])
}

/**
 * The broadcast date. Some programmes are available before their broadcast. They get the date of their release,
 * because Grayjay shows a video with a date in the future as not available yet.
 */
function dateOf(program: Program, now: number): number {
    const date = program.firstBroadcastDate ?? program.publishedDateTime ?? 0
    if (date <= now) return date
    const releases = (program.restrictions ?? []).filter((entry) => isActive(entry, now)).map((entry) => entry.available.from ?? now)
    return releases.length === 0 ? date : Math.min(...releases)
}

function authorOf(series: SeriesRef | null | undefined): PlatformAuthorLink {
    if (!series) return new PlatformAuthorLink(idOf("npo"), PLATFORM, NPO, "")
    return new PlatformAuthorLink(idOf(series.guid), series.title, seriesUrl(series.slug), imageOf(series.images))
}

/** The title with the episode number before it, because Grayjay has no field for the number and cuts long titles at the end. */
const titleOf = ({ programKey, title }: Program): string => (/^\d+$/.test(programKey ?? "") ? "Afl. " + programKey + ": " : "") + title

/** The fields that a programme has in a list and in its details. `series` is for lists that leave it out. */
export function videoFields(program: Program, series?: SeriesRef): IPlatformVideoDef {
    const now = nowSeconds()
    const url = videoUrl(program.slug)
    return {
        id: idOf(program.productId),
        name: titleOf(program) + (accessOf(program.restrictions, now) === "premium" ? " (NPO Plus)" : ""),
        thumbnails: thumbnailsOf(program.images),
        author: authorOf(program.series ?? series),
        datetime: dateOf(program, now),
        duration: program.durationInSeconds ?? 0,
        viewCount: 0,
        url,
        shareUrl: url,
        isLive: false,
    }
}

export function liveFields(live: Livestream): IPlatformVideoDef {
    const url = liveUrl(live.slug)
    return {
        id: idOf(live.productId),
        name: live.title,
        thumbnails: thumbnailsOf(live.images),
        author: new PlatformAuthorLink(idOf("live"), "NPO Live", LIVE_CHANNEL_URL, ""),
        datetime: nowSeconds(),
        duration: 0,
        viewCount: 0,
        url,
        shareUrl: url,
        isLive: true,
    }
}

export const toVideo = (program: Program, series?: SeriesRef): PlatformVideo => new PlatformVideo(videoFields(program, series))
export const toLiveVideo = (live: Livestream): PlatformVideo => new PlatformVideo(liveFields(live))

export function toChannel(series: Series): PlatformChannel {
    const image = imageOf(series.images)
    return new PlatformChannel({
        id: idOf(series.guid),
        name: series.title,
        thumbnail: image,
        banner: image,
        subscribers: 0,
        description: series.synopsis ?? "",
        url: seriesUrl(series.slug),
        links: {},
    })
}

/** The fields that a season has in a list and in its details. */
export function playlistFields(series: Series, season: Season): IPlatformPlaylistDef {
    return {
        id: idOf(season.guid),
        name: series.title + ": " + (season.label ? season.label : "Seizoen " + season.seasonKey),
        author: authorOf(series),
        datetime: 0,
        url: seasonUrl(series.slug, season.slug),
        thumbnail: imageOf(season.images) || imageOf(series.images),
        videoCount: -1,
    }
}

export const toPlaylist = (series: Series, season: Season): PlatformPlaylist => new PlatformPlaylist(playlistFields(series, season))

/** The fields that a whole series has as a playlist. */
export function seriesPlaylistFields(series: SeriesRef): IPlatformPlaylistDef {
    return {
        id: idOf(series.guid),
        name: series.title,
        author: authorOf(series),
        datetime: 0,
        url: seriesPlaylistUrl(series.slug),
        thumbnail: imageOf(series.images),
        videoCount: -1,
    }
}

export const toSeriesPlaylist = (series: SeriesRef): PlatformPlaylist => new PlatformPlaylist(seriesPlaylistFields(series))
