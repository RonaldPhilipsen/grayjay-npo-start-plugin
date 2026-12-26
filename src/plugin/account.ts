// The active NPO profile and how far the user watched. A fault here never stops a video.

import { domainPost, expireLogin, HttpError, isLoginRefusal, npoGet, partyId } from "./api.ts"
import { state, type Profile } from "./state.ts"

type Session = { hasSubscription?: boolean; profile?: { guid: string; targetGroup: string } | null }
type Progress = { item_id: string; fraction_watched?: number | null; seconds_watched?: number | null }

/** The active profile, or null without a usable login. */
export function currentProfile(): Profile | null {
    if (!bridge.isLoggedIn()) return null
    if (state.profile !== undefined) return state.profile
    try {
        const { profile, hasSubscription } = npoGet<Session>("/api/auth/session")
        // NPO answers an expired login with code 200 and an empty session.
        if (profile) state.profile = { guid: profile.guid, targetGroup: profile.targetGroup, hasSubscription: hasSubscription === true }
        else expireLogin()
    } catch (error) {
        if (error instanceof HttpError && isLoginRefusal(error.code)) expireLogin()
        // Another fault can pass, so the next call asks again.
    }
    return state.profile ?? null
}

/** The profile values that the home page takes. Empty without a profile. */
export function profileQuery(): Record<string, string> {
    const profile = currentProfile()
    if (!profile) return {}
    return { profileGuid: profile.guid, targetGroup: profile.targetGroup, subscriptionType: profile.hasSubscription ? "premium" : "free" }
}

/** How far the active profile watched each product. A product that the user did not start can be absent. */
export function progressOf(productIds: string[]): Progress[] {
    const body = { item_ids: productIds, partyId: partyId(), profileGuid: currentProfile()?.guid }
    return domainPost<{ content?: Progress[] | null }>("user-stream-progress", body).content ?? []
}

/** A line such as "Watched: 40%", or an empty text. */
export function progressLine(productId: string): string {
    if (!currentProfile()) return ""
    try {
        const entry = progressOf([productId]).find((item) => item.item_id === productId)
        const percentage = Math.round((entry?.fraction_watched ?? 0) * 100)
        return percentage > 0 ? "Watched: " + percentage + "%" : ""
    } catch {
        return ""
    }
}
