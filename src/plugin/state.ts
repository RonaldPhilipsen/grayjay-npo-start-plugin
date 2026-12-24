// The state of the plugin. Other modules cannot assign an imported `let`, so the state is one object.

/** The active NPO profile of the user. */
export type Profile = { guid: string; targetGroup: string; hasSubscription: boolean }

export const state: {
    settings: Record<string, unknown>
    /** The random visitor id that the NPO service asks for. Empty until the first use. */
    partyId: string
    /** `undefined` means not loaded, and `null` means that there is no usable login. */
    profile: Profile | null | undefined
} = { settings: {}, partyId: "", profile: undefined }

/** Clears all state. The tests call this. */
export function resetState(): void {
    state.settings = {}
    state.partyId = ""
    state.profile = undefined
}
