import { beforeEach, expect, test, vi } from "vitest"
import "../NpoScript.ts"
import { domainRoute, fixture, ok, program, programPlus, TEST_TIME, view } from "../testing/helpers.ts"
import { installStub, type Route } from "../testing/stub.ts"

const session = fixture<object>("session")
const NOW = TEST_TIME.getTime() / 1000

let stub: ReturnType<typeof installStub>
function start(progress: Route, items: Route = ok({ items: [program, programPlus] }), sessionRoute: Route = ok(session), loggedIn = true) {
    stub = installStub({
        loggedIn,
        routes: {
            "GET /start/api/auth/session": sessionRoute,
            [domainRoute("recommendation-collection")]: items,
            [domainRoute("user-stream-progress", "POST")]: progress,
        },
    })
}
const history = () => (source as NpoSource).getUserHistory!().results.map((video) => video as unknown as { playbackTime: number; playbackDate: number })
const requestsTo = (part: string) => stub.requests.filter(({ url }) => url.includes(part))
beforeEach(() => void vi.setSystemTime(TEST_TIME))

test("the history has the position of each started programme, in the order of NPO", () => {
    start(
        ok({
            content: [
                { item_id: programPlus.productId, fraction_watched: 0.1, seconds_watched: 200 },
                { item_id: program.productId, fraction_watched: 0.4, seconds_watched: 1300.7 },
            ],
        }),
    )
    const videos = history()
    expect(videos.map((video) => [view(video).url.split("/").pop(), video.playbackTime, video.playbackDate])).toEqual([
        [program.slug, 1300, NOW],
        [programPlus.slug, 200, NOW - 1],
    ])
    expect(requestsTo("recommendation-collection")[0]?.url).toMatch(/collectionId=continue-watching-v0&collectionType=PROGRAM.*profileGuid=profile-1/)
    expect(JSON.parse(requestsTo("user-stream-progress")[0]!.body!)).toMatchObject({
        item_ids: [program.productId, programPlus.productId],
        profileGuid: "profile-1",
    })
})
test("a programme without a position is not in the history", () => {
    start(ok({ content: [{ item_id: program.productId, fraction_watched: 0, seconds_watched: 0 }] }))
    expect(history()).toEqual([])
})
test("an empty list asks for no progress", () => {
    start(ok({ content: [] }), ok({ items: [] }))
    expect(history()).toEqual([])
    expect(requestsTo("user-stream-progress")).toEqual([])
})
test("without a usable login the history is empty", () => {
    start(ok({ content: [] }), ok({ items: [program] }), ok({}))
    expect(history()).toEqual([])
    expect(requestsTo("recommendation-collection")).toEqual([])
})
test("a failed progress call is an error, so Grayjay does not see an empty history", () => {
    start({ code: 500, body: "" })
    expect(history).toThrow("(500)")
})
