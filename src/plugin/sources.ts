// The video source and the subtitles of a product.

import { currentProfile } from "./account.ts"
import { domain, NPO } from "./api.ts"
import type { Access } from "./mapping.ts"

const STREAM_LINK = "https://prod.npoplayer.nl/stream-link"

export type Playable = { source: DashSource | HLSSource; subtitles: ISubtitleSource[] }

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

export function playableOf(productId: string, duration: number, access: Access, live = false): Playable {
    const token = domain<{ jwt: string }>("player-token", { productId }).jwt
    const { url, licenseUri, subtitles } = streamOf(token, "dash", access)
    const fields = { name: "NPO Start", duration, url }
    if (licenseUri !== null) {
        // Desktop 29 cannot read the live manifest of NPO. The source stays, so that it works when Grayjay repairs this.
        if (live && isDesktop()) (bridge as NpoBridge).toast("Grayjay Desktop cannot play this protected live channel yet. It works on Android.")
        const definition: NpoDashWidevineSourceDef = { ...fields, licenseUri }
        return { source: new DashWidevineSource(definition as IDashWidevineSourceDef), subtitles }
    }
    if (live && isDesktop()) {
        // Desktop starts live DASH at the oldest point of the window. Its HLS player starts at the live point.
        return { source: new HLSSource({ ...fields, url: streamOf(token, "hls", access).url }), subtitles }
    }
    return { source: new DashSource(fields), subtitles }
}
