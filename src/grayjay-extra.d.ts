// Grayjay declarations that the @types/grayjay-source package lacks or has wrong.
// The package types cannot be merged, so the script uses these types with a cast.

/** The definition of a Widevine DASH source. The package wrongly asks for a `bearerToken`. */
type NpoDashWidevineSourceDef = Omit<IDashWidevineSourceDef, "bearerToken">

/** `bridge` with the parts that the package lacks. */
type NpoBridge = typeof bridge & { readonly buildPlatform?: string; toast(message: string): void }

/** A request modifier. The package lacks `impersonateTarget`, which makes Grayjay Desktop send the request with libcurl. */
type NpoRequestModifier = {
    modifyRequest(url: string, headers: Record<string, string>): { url: string; headers: Record<string, string>; options?: { impersonateTarget: string } }
}

/** `source` with the functions that the package lacks. */
type NpoSource = typeof source & { getContentChapters?: (url: string) => IChapter[]; getUserHistory?: () => VideoPager }

/** A video definition with the watch progress: a position in seconds and a Unix time. */
type NpoHistoryVideoDef = IPlatformVideoDef & { readonly playbackTime: number; readonly playbackDate: number }
