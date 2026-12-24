// The video source and the subtitles of a product.

import { currentProfile } from "./account.ts"
import { domain, NPO } from "./api.ts"
import type { Access } from "./mapping.ts"

const STREAM_LINK = "https://prod.npoplayer.nl/stream-link"

export type Playable = { source: DashSource | HLSSource; subtitles: ISubtitleSource[]; chapters?: IChapter[] }

type StreamReply = {
    stream?: { streamURL: string; drmType?: string | null; drm?: { licenseUrl?: string | null } | null }
    assets?: { subtitles?: { name: string; location: string }[] | null } | null
    /** The reason of a refusal, in Dutch. */
    body?: unknown
}

type Stream = { url: string; licenseUri: string | null; subtitles: ISubtitleSource[] }

function refusal(reply: StreamReply | null, code: number, access: Access): UnavailableException {
    if (access === "premium" && !currentProfile()?.hasSubscription)
        return new UnavailableException("This programme needs NPO Plus. Sign in with an account that has NPO Plus.")
    const reason = typeof reply?.body === "string" && reply.body !== "" ? reply.body : "code " + code
    return new UnavailableException("NPO Start refused this video: " + reason)
}

/** Asks the player service for a stream. The token is its only proof, so the login stays with npo.nl. */
function streamOf(token: string, profileName: "dash" | "hls", access: Access): Stream {
    const body = JSON.stringify({ profileName, drmType: "widevine", referrerUrl: NPO })
    const response = http.POST(STREAM_LINK, body, { Authorization: token, "Content-Type": "application/json" }, false)
    let reply: StreamReply | null = null
    try {
        reply = JSON.parse(response.body) as StreamReply | null
    } catch {
        // The refusal shows the code.
    }
    const stream = reply?.stream
    if (!response.isOk || !stream) throw refusal(reply, response.code, access)
    return {
        url: stream.streamURL,
        licenseUri: stream.drmType ? (stream.drm?.licenseUrl ?? "") : null,
        subtitles: (reply?.assets?.subtitles ?? []).map(({ name, location }) => ({ name, url: location, format: "text/vtt" })),
    }
}

const isDesktop = (): boolean => (bridge as NpoBridge).buildPlatform !== "android"

/**
 * Desktop starts live DASH at the oldest point of the window, 3 hours ago for NPO 1.
 * Grayjay skips this chapter once, and its player does not seek past the live point.
 * The chapter ends in a year, because Desktop keeps the chapters of a link for as long as it runs.
 */
const jumpToLive = (): IChapter => ({
    name: "Live",
    type: Type.Chapter.SKIPONCE,
    timeStart: 0,
    timeEnd: Math.floor(Date.now() / 1000) + 365 * 24 * 3600,
})

/**
 * Desktop 29 removes the XML declaration of a manifest but keeps the comment after it, and then its player cannot read the text.
 * A byte range that starts at the root element leaves both out.
 */
function withReadableManifest(source: DashWidevineSource, url: string): DashWidevineSource {
    const first = http.GET(url, {}, false).body.indexOf("<MPD")
    if (first < 0) throw new UnavailableException("NPO Start sent no readable live stream.")
    const modifyRequest: NpoRequestModifier["modifyRequest"] = (address, headers) => {
        if (!/\.mpd(\?|$)/.test(address)) return { url: address, headers }
        return {
            url: address,
            headers: { ...headers, Range: `bytes=${first}-`, "Accept-Encoding": "identity" },
            // The normal client of Desktop always asks for compression, and a part of a compressed text is not readable.
            options: { impersonateTarget: "chrome136" },
        }
    }
    return Object.assign(source, { getRequestModifier: (): NpoRequestModifier => ({ modifyRequest }) })
}

export function playableOf(productId: string, duration: number, access: Access, live = false): Playable {
    const token = domain<{ jwt: string }>("player-token", { productId }).jwt
    const { url, licenseUri, subtitles } = streamOf(token, "dash", access)
    const fields = { name: "NPO Start", duration, url }
    if (licenseUri !== null) {
        const definition: NpoDashWidevineSourceDef = { ...fields, licenseUri }
        const source = new DashWidevineSource(definition as IDashWidevineSourceDef)
        if (live && isDesktop()) return { source: withReadableManifest(source, url), subtitles, chapters: [jumpToLive()] }
        return { source, subtitles }
    }
    if (live && isDesktop()) {
        // Desktop starts live DASH at the oldest point of the window. Its HLS player starts at the live point.
        return { source: new HLSSource({ ...fields, url: streamOf(token, "hls", access).url }), subtitles }
    }
    return { source: new DashSource(fields), subtitles }
}
