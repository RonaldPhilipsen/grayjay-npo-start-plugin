// Shared helpers of the plugin tests: fixtures, routes, and views of the Grayjay objects.

import { readFileSync } from "node:fs"
import type { Livestream, Program, Collection, Season, Series } from "../types.ts"
import type { Route } from "./stub.ts"

/** The fields of the Grayjay objects. The type package does not declare them all. */
type Mapped = {
    name: string
    url: string
    shareUrl: string
    duration: number
    datetime: number
    isLive: boolean
    videoCount: number
    description: string
    thumbnail: string
    banner: string
    thumbnails: { sources: { url: string }[] }
    author: { name: string; url: string }
}
export const view = (value: unknown) => value as Mapped

export function fixture<T>(name: string): T {
    return JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), "utf8")) as T
}

export const program = fixture<Program>("program")
export const programPlus = fixture<Program>("program-plus")
export const series = fixture<Series>("series")
export const seasons = fixture<Season[]>("seasons")
export const seasonPrograms = fixture<Program[]>("season-programs")
export const collectionLive = fixture<Collection<Livestream>>("collection-live")

/** The time of the tests: 2026-12-24 12:00 UTC. */
export const TEST_TIME = new Date("2026-12-24T12:00:00Z")

/** The stub route of a call to the NPO domain service. */
export const domainRoute = (path: string, method = "GET") => `${method} /start/api/domain/${path}`
export const ok = (body: unknown) => ({ code: 200, body })

type StreamReply = { stream: { streamURL: string } }

/** A live manifest with the comment that NPO puts before the root element. */
export const MANIFEST = '<?xml version="1.0" encoding="UTF-8"?>\n<!-- Created with Unified Streaming Platform -->\n<MPD type="dynamic"></MPD>'

/** The routes of the token call and the stream call. Products with "LI_1" in their id have no protection. */
export function streamRoutes(refusal?: { code: number; body: string }): Record<string, Route> {
    let productId = ""
    return {
        [domainRoute("player-token")]: (url) => {
            productId = new URL(url).searchParams.get("productId") ?? ""
            return ok({ jwt: "token-1" })
        },
        "POST /stream-link": (_url, body) => {
            if (refusal) return { code: refusal.code, body: { status: refusal.code, body: refusal.body } }
            const reply = fixture<StreamReply>(productId === "LI_1" ? "stream-clear" : "stream-widevine")
            if ((JSON.parse(body ?? "{}") as { profileName?: string }).profileName === "hls") reply.stream.streamURL = "https://stream.test/live.m3u8"
            return ok(reply)
        },
        "GET /dash.mpd": ok(MANIFEST),
    }
}
