import { afterEach, beforeEach, expect, test, vi } from "vitest"
import { collectionLive, program, programPlus, seasons, series, TEST_TIME, view } from "../testing/helpers.ts"
import { accessOf, imageOf, toChannel, toLiveVideo, toPlaylist, toVideo } from "./mapping.ts"

beforeEach(() => void vi.useFakeTimers({ now: TEST_TIME }))
afterEach(() => void vi.useRealTimers())

const open = (subscriptionType: string, till: number | null, isStreamReady = true) => ({ subscriptionType, isStreamReady, available: { from: 100, till } })
test.each([
    [[open("free", null), open("premium", 900)], "free"],
    [[open("free", 200), open("premium", 900)], "premium"],
    [[open("free", 900, false)], "none"],
    [undefined, "none"],
])("accessOf %#", (list, access) => expect(accessOf(list, 500)).toBe(access))

test("a Plus programme has a suffix", () => expect(view(toVideo(programPlus)).name).toBe("Afl. 3: Secrets in Amsterdam (NPO Plus)"))
test("an item without restrictions has no suffix", () => {
    const { restrictions: _, ...item } = programPlus
    expect(view(toVideo(item)).name).toBe("Afl. 3: Secrets in Amsterdam")
})
test.each([
    ["15", "Afl. 15: Title"],
    [null, "Title"],
    [undefined, "Title"],
    ["", "Title"],
    ["26_10", "Title"],
])("the episode number %j gives the name %j", (programKey, name) => {
    const { restrictions: _, ...item } = program
    expect(view(toVideo({ ...item, title: "Title", programKey })).name).toBe(name)
})
test("a programme links to its series", () => {
    const mapped = view(toVideo(program))
    expect(mapped.url).toBe("https://npo.nl/start/afspelen/rampvlucht-documentaire")
    expect(mapped.author.url).toBe("https://npo.nl/start/serie/rampvlucht-documentaire")
    expect(mapped.duration).toBe(3319)
    expect(mapped.datetime).toBe(1665001200)
    expect(mapped.isLive).toBe(false)
})
test("a programme without a series has NPO Start as author", () => {
    const { series: _, ...item } = program
    expect(view(toVideo(item)).author).toMatchObject({ name: "NPO Start", url: "https://npo.nl/start" })
})
test("a programme that is available before its broadcast has the date of its release", () => {
    // Grayjay shows a date in the future as a video that is not available yet.
    const from = TEST_TIME.getTime() / 1000 - 86400
    const preview = {
        ...program,
        firstBroadcastDate: from + 10 * 86400,
        restrictions: [{ subscriptionType: "free", isStreamReady: true, available: { from, till: null } }],
    }
    expect(view(toVideo(preview)).datetime).toBe(from)
})
test("a live channel is a live video", () => {
    const live = collectionLive.items![0]!
    expect(view(toLiveVideo(live))).toMatchObject({
        name: live.title,
        url: "https://npo.nl/start/live/" + live.slug,
        isLive: true,
        author: { name: "NPO Live", url: "https://npo.nl/start/live" },
    })
})
test("a series is a channel", () => {
    const channel = view(toChannel(series))
    expect(channel).toMatchObject({ name: "PENOZA", url: "https://npo.nl/start/serie/penoza", description: series.synopsis })
    expect(channel.thumbnail).toMatch(/^https:/)
})
test("a season is a playlist of its series", () => {
    const season = { ...seasons[0]!, seasonKey: "3", slug: "seizoen-3", label: null }
    expect(view(toPlaylist(series, season))).toMatchObject({ name: "PENOZA: Seizoen 3", url: "https://npo.nl/start/serie/penoza/afleveringen/seizoen-3" })
    expect(view(toPlaylist(series, { ...season, label: "Het begin" })).name).toBe("PENOZA: Het begin")
})
test("imageOf takes the default image, else the collection image", () => {
    const image = (role: string) => ({ role, url: "https://image.test/" + role })
    expect(imageOf([image("title"), image("collection_item"), image("default")])).toBe("https://image.test/default")
    expect(imageOf([image("title"), image("collection_item")])).toBe("https://image.test/collection_item")
    expect(imageOf([image("title")])).toBe("")
    expect(imageOf(undefined)).toBe("")
})
