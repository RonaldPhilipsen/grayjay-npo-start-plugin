import { expect, test } from "vitest"
import { domainRoute, ok, program, programPlus, streamRoutes, view } from "../testing/helpers.ts"
import { installStub } from "../testing/stub.ts"
import type { Program } from "../types.ts"
import "../NpoScript.ts"
import { contentDetails } from "./details.ts"

const VIDEO = "https://npo.nl/start/afspelen/rampvlucht-documentaire"
type Details = { video: { videoSources: unknown[] }; live?: unknown; subtitles: unknown[] }
const details = (url: string) => {
    const value = contentDetails(url)
    return { ...view(value), ...(value as unknown as Details) }
}
const start = (item: Program = program) =>
    installStub({
        routes: {
            ...streamRoutes(),
            [domainRoute("program-detail")]: ok(item),
            [domainRoute("livestream")]: ok({ guid: "g", slug: "npo1", productId: "LI_2", title: "NPO 1" }),
        },
    })

test("a programme has a source, subtitles and its long text", () => {
    start()
    const value = details(VIDEO)
    expect(value).toMatchObject({ name: "Rampvlucht - documentaire", isLive: false, description: program.synopsis?.long })
    expect(value.video.videoSources).toHaveLength(1)
    expect(value.subtitles).toHaveLength(1)
    expect(value.live).toBeUndefined()
})
test("the description takes the longest text that exists", () => {
    start({ ...program, synopsis: { brief: "b", short: "s", long: null } })
    expect(details(VIDEO).description).toBe("s")
    start({ ...program, synopsis: { brief: "b", short: "", long: null } })
    expect(details(VIDEO).description).toBe("b")
    start({ ...program, synopsis: null })
    expect(details(VIDEO).description).toBe("")
})
test("a live channel is live", () => {
    const stub = start()
    const value = details("https://npo.nl/start/live/npo1")
    expect(value.isLive).toBe(true)
    expect(value.live).toBe(value.video.videoSources[0])
    expect(stub.requests[0]?.url).toContain("livestream?slug=npo1")
})
test("only a protected live channel on Desktop has the chapter that jumps to the live point", () => {
    type WithChapters = { getContentChapters?: () => unknown[] }
    const chaptersOf = (url: string) => (contentDetails(url) as unknown as WithChapters).getContentChapters?.()
    start()
    expect(chaptersOf("https://npo.nl/start/live/npo1")).toHaveLength(1)
    expect(chaptersOf(VIDEO)).toBeUndefined()
})
test("a Plus programme that NPO refuses names NPO Plus", () => {
    installStub({ routes: { ...streamRoutes({ code: 412, body: "x" }), [domainRoute("program-detail")]: ok(programPlus) } })
    expect(() => contentDetails("https://npo.nl/start/afspelen/secrets-in-amsterdam")).toThrow("needs NPO Plus")
})
test("a link to a series is not a video", () => {
    expect(() => contentDetails("https://npo.nl/start/serie/penoza")).toThrow("This link is not a video of NPO Start.")
    expect(source.isContentDetailsUrl!("https://npo.nl/start/serie/penoza")).toBe(false)
    expect(source.isContentDetailsUrl!("https://npo.nl/start/live")).toBe(false)
    expect(source.isContentDetailsUrl!(VIDEO)).toBe(true)
    expect(source.isContentDetailsUrl!("https://npo.nl/start/live/npo1")).toBe(true)
})
