// The parts of the NPO replies that the plugin uses. The service is not documented, so many fields are optional.

export type NpoImage = { url: string; role: string }

/** Who can watch an item, and when. The times are in seconds. */
export type Restriction = {
    subscriptionType: string
    isStreamReady: boolean
    available: { from: number | null; till: number | null }
}

export type SeriesRef = { guid: string; slug: string; title: string; type: string; images?: NpoImage[] }

export type Series = SeriesRef & { synopsis?: string | null }

export type Season = { guid: string; slug: string; seasonKey: string; label?: string | null; synopsis?: string | null; images?: NpoImage[] }

export type Synopsis = { brief?: string | null; short?: string | null; long?: string | null }

export type Program = {
    guid: string
    title: string
    slug: string
    productId: string
    /** The episode number in the season. A film has none. */
    programKey?: string | null | undefined
    durationInSeconds?: number | null
    firstBroadcastDate?: number | null
    publishedDateTime?: number | null
    synopsis?: Synopsis | null
    images?: NpoImage[]
    series?: SeriesRef | null
    restrictions?: Restriction[]
}

export type Livestream = { guid: string; slug: string; productId: string; title: string; images?: NpoImage[] }

export type Collection<T> = { title?: string | null; type?: string; items?: T[] | null }
