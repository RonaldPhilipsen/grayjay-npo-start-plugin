// Grayjay declarations that the @types/grayjay-source package lacks or has wrong.
// The package types cannot be merged, so the script uses these types with a cast.

/** The definition of a Widevine DASH source. The package wrongly asks for a `bearerToken`. */
type NpoDashWidevineSourceDef = Omit<IDashWidevineSourceDef, "bearerToken">

/** `bridge` with the parts that the package lacks. */
type NpoBridge = typeof bridge & { readonly buildPlatform?: string; toast(message: string): void }
