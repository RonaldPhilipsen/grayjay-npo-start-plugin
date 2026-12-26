import { beforeEach, expect, test } from "vitest"
import { domainRoute, fixture, ok, program, streamRoutes, view } from "../testing/helpers.ts"
import { installStub, type Route } from "../testing/stub.ts"
import { domain } from "./api.ts"
import { currentProfile, profileQuery, progressLine } from "./account.ts"
import { contentDetails } from "./details.ts"
import { homeFeed } from "./home.ts"

const SESSION = "GET /start/api/auth/session"
const session = fixture<{ hasSubscription: boolean; profile: object }>("session")
const EXPIRED = "Your NPO login expired. Sign in again."

let stub: ReturnType<typeof installStub>
function start(sessionRoute: Route = ok(session), loggedIn = true, progress?: Route) {
    stub = installStub({
        loggedIn,
        routes: {
            ...streamRoutes(),
            [SESSION]: sessionRoute,
            [domainRoute("user-stream-progress", "POST")]:
                progress ??
                ok({
                    content: [
                        { item_id: program.productId, fraction_watched: 0.4, seconds_watched: 1300 },
                        { item_id: "KN_3", fraction_watched: 0 },
                    ],
                }),
            [domainRoute("program-detail")]: ok(program),
            [domainRoute("livestream")]: ok({ guid: "g", slug: "npo1", productId: "LI_2", title: "NPO 1" }),
            [domainRoute("recommendation-layout")]: ok({ collections: [{ collectionId: "p1", type: "PROGRAM" }] }),
            [domainRoute("recommendation-collection")]: ok({ items: [program] }),
        },
    })
}
const requestsTo = (part: string) => stub.requests.filter(({ url }) => url.includes(part))
beforeEach(() => start())

test("without login there is no profile request", () => {
    start(ok(session), false)
    expect(currentProfile()).toBeNull()
    expect(profileQuery()).toEqual({})
    expect(progressLine(program.productId)).toBe("")
    expect(stub.requests).toEqual([])
    expect(stub.toasts).toEqual([])
})
test("the active profile is used and read once", () => {
    expect(currentProfile()?.guid).toBe("profile-1")
    currentProfile()
    expect(requestsTo("/auth/session")).toHaveLength(1)
    expect(requestsTo("/auth/session")[0]?.auth).toBe(true)
})
test("the profile query names the profile and the subscription", () => {
    expect(profileQuery()).toEqual({ profileGuid: "profile-1", targetGroup: "adults", subscriptionType: "premium" })
})
test("an account without NPO Plus has the free type", () => {
    start(ok({ ...session, hasSubscription: false }))
    expect(profileQuery()).toMatchObject({ subscriptionType: "free" })
})
test("home sends the profile with both calls", () => {
    homeFeed()
    expect(requestsTo("recommendation-layout")[0]?.url).toContain("profileGuid=profile-1")
    expect(requestsTo("recommendation-collection")[0]?.url).toContain("profileGuid=profile-1")
})
test.each([
    [200, {}],
    [401, {}],
    [403, {}],
])("an expired login (%i) keeps free content working", (code, body) => {
    start({ code, body })
    expect(currentProfile()).toBeNull()
    expect(homeFeed().results.length).toBeGreaterThan(0)
    expect(stub.toasts).toEqual([EXPIRED])
})
test.each([401, 403])("content that refuses the expired login (%i) is read without it", (code) => {
    const refuseLogin =
        (body: unknown): Route =>
        (_url, _body, auth) =>
            auth ? { code, body: "" } : ok(body)
    stub = installStub({
        routes: {
            ...streamRoutes(),
            [SESSION]: refuseLogin({}),
            [domainRoute("player-token")]: refuseLogin({ jwt: "token-1" }),
            [domainRoute("user-stream-progress", "POST")]: refuseLogin({ content: null }),
            [domainRoute("program-detail")]: refuseLogin(program),
            [domainRoute("recommendation-layout")]: refuseLogin({ collections: [{ collectionId: "p1", type: "PROGRAM" }] }),
            [domainRoute("recommendation-collection")]: refuseLogin({ items: [program] }),
        },
    })
    expect(homeFeed().results.length).toBeGreaterThan(0)
    expect(view(contentDetails("https://npo.nl/start/afspelen/rampvlucht-documentaire")).name).toBe("Afl. 1: " + program.title)
    expect(stub.toasts).toEqual([EXPIRED])
})
test("a refusal with and without the login does not end the login", () => {
    stub = installStub({ routes: { [SESSION]: ok(session), [domainRoute("player-token")]: { code: 403, body: "" } } })
    expect(() => domain("player-token")).toThrow("(403)")
    expect(currentProfile()?.guid).toBe("profile-1")
    expect(stub.toasts).toEqual([])
})
test("a service fault is not an expired login, and the next call asks again", () => {
    start({ code: 500, body: "" })
    expect(currentProfile()).toBeNull()
    expect(stub.toasts).toEqual([])
    currentProfile()
    expect(requestsTo("/auth/session")).toHaveLength(2)
})
test("the progress line shows a percentage", () => {
    expect(progressLine(program.productId)).toBe("Watched: 40%")
    expect(JSON.parse(requestsTo("user-stream-progress")[0]!.body!)).toMatchObject({ item_ids: [program.productId], profileGuid: "profile-1" })
})
test.each(["KN_2", "KN_3"])("no progress gives no line (%s)", (id) => expect(progressLine(id)).toBe(""))
test.each([{ code: 500, body: "" }, ok({ content: null }), ok("")])("a failed progress call gives no line", (route) => {
    start(ok(session), true, route)
    expect(progressLine(program.productId)).toBe("")
})
test("the details start with the progress line", () => {
    expect(view(contentDetails("https://npo.nl/start/afspelen/rampvlucht-documentaire")).description).toBe("Watched: 40%\n\n" + program.synopsis?.long)
})
test("a live channel has no progress line", () => {
    expect(view(contentDetails("https://npo.nl/start/live/npo1")).description).toBe("")
    expect(requestsTo("user-stream-progress")).toEqual([])
})
