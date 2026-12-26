import { expect, test } from "vitest"
import { LIVE_CHANNEL_URL, liveUrl, parseLink, seasonUrl, seriesPlaylistUrl, seriesUrl, videoUrl } from "./links.ts"

test.each([
    ["https://npo.nl/start/afspelen/a_1", { kind: "video", slug: "a_1" }],
    ["https://npo.nl/start/video/a/meer-informatie", { kind: "video", slug: "a" }],
    ["https://npo.nl/start/serie/s/seizoen-1/a/afspelen", { kind: "video", slug: "a" }],
    ["https://www.npo.nl/start/live/npo1?x=1", { kind: "live", slug: "npo1" }],
    ["https://npo.nl/start/live", { kind: "liveChannel" }],
    ["https://npo.nl/start/live/", { kind: "liveChannel" }],
    ["https://npo.nl/start/serie/s", { kind: "series", slug: "s" }],
    ["https://npo.nl/start/serie/s/afleveringen", { kind: "series", slug: "s" }],
    ["https://npo.nl/start/serie/s/afleveringen/seizoen-1", { kind: "season", slug: "s", season: "seizoen-1" }],
    ["https://npo.nl/start/serie/s/seizoen-1", { kind: "season", slug: "s", season: "seizoen-1" }],
    ["https://npo.nl/start", null],
    ["https://npo.nl/start/zoeken?q=/start/live", null],
    ["https://npo.nl.example.org/start/live", null],
    ["not a link", null],
])("parseLink %s", (url, link) => expect(parseLink(url)).toEqual(link))

test("the plugin reads its own links", () => {
    expect(parseLink(videoUrl("a"))).toEqual({ kind: "video", slug: "a" })
    expect(parseLink(liveUrl("a"))).toEqual({ kind: "live", slug: "a" })
    expect(parseLink(seriesUrl("a"))).toEqual({ kind: "series", slug: "a" })
    expect(parseLink(seriesPlaylistUrl("a"))).toEqual({ kind: "seriesPlaylist", slug: "a" })
    expect(parseLink(seasonUrl("a", "b"))).toEqual({ kind: "season", slug: "a", season: "b" })
    expect(parseLink(LIVE_CHANNEL_URL)).toEqual({ kind: "liveChannel" })
})
