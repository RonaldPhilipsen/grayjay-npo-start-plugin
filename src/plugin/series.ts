// Series as channels, seasons as playlists, and the channel of the live channels.

import type { Livestream, Program, Season, Series } from "../types.ts"
import { domain } from "./api.ts"
import { LIVE_CHANNEL_URL, parseLink } from "./links.ts"
import { idOf, playlistFields, seriesPlaylistFields, toChannel, toLiveVideo, toPlaylist, toVideo } from "./mapping.ts"

const NEWEST = "-firstBroadcastDate"
const NOT_A_SERIES = "This link is not a series of NPO Start."

const keyParts = (season: Season): number[] => season.seasonKey.split("_").map((part) => Number(part) || 0)

/** Sorts seasons. NPO gives them in no useful order. A key such as "26_10" has a year and is newer than a plain number. */
export function newestFirst(seasons: Season[]): Season[] {
    return seasons.toSorted((left, right) => {
        const [a, b] = [keyParts(left), keyParts(right)]
        return b.length - a.length || (b[0] ?? 0) - (a[0] ?? 0) || (b[1] ?? 0) - (a[1] ?? 0)
    })
}

const seasonsOf = (series: Series): Season[] =>
    newestFirst(domain<Season[]>("series-seasons", { slug: series.slug, type: series.type, includePremiumContent: true }))

/** The episodes of a season, newest first. NPO sorts them by episode number, and that is not always the order of the dates. */
function episodesOf(season: Season): Program[] {
    const programs = domain<Program[]>("programs-by-season", { guid: season.guid, sort: NEWEST, includePremiumContent: true })
    return programs.toSorted((a, b) => (b.firstBroadcastDate ?? 0) - (a.firstBroadcastDate ?? 0))
}

/** The newest episodes of a series, and then one season per page. The seasons load when the user asks for page two. */
export class EpisodePager extends VideoPager {
    private readonly series: Series
    private readonly known = new Set<string>()
    private seasons: Season[] | undefined

    constructor(series: Series) {
        super([], true)
        this.series = series
        this.results = this.unknownOf(domain<Program[]>("programs-by-series", { seriesGuid: series.guid, limit: 20, sort: NEWEST }))
    }

    /** The videos that no earlier page had. */
    private unknownOf(programs: Program[]): PlatformVideo[] {
        const added = programs.filter((program) => !this.known.has(program.productId))
        for (const program of added) this.known.add(program.productId)
        return added.map((program) => toVideo(program, this.series))
    }

    override nextPage(): this {
        this.seasons ??= seasonsOf(this.series)
        this.results = []
        while (this.results.length === 0 && this.seasons[0] !== undefined) {
            // The season leaves the list after it loaded, so that a failed season can load again.
            this.results = this.unknownOf(episodesOf(this.seasons[0]))
            this.seasons.shift()
        }
        this.hasMore = this.seasons.length > 0
        return this
    }
}

function seriesOf(url: string): Series {
    const link = parseLink(url)
    if (link?.kind !== "series") throw new ScriptException(NOT_A_SERIES)
    return domain<Series>("series-detail", { slug: link.slug })
}

const isLiveChannel = (url: string): boolean => parseLink(url)?.kind === "liveChannel"

/** The channel that holds the live channels. */
export function liveChannel(): PlatformChannel {
    return new PlatformChannel({
        id: idOf("live"),
        name: "NPO Live",
        thumbnail: "",
        banner: "",
        subscribers: 0,
        description: "The live channels of NPO Start.",
        url: LIVE_CHANNEL_URL,
        links: {},
    })
}

export function channelOf(url: string): PlatformChannel {
    return isLiveChannel(url) ? liveChannel() : toChannel(seriesOf(url))
}

export function channelContents(url: string): VideoPager {
    if (!isLiveChannel(url)) return new EpisodePager(seriesOf(url))
    const channels = domain<{ livestream?: Livestream | null }[]>("guide-channels")
    return new VideoPager(
        channels.flatMap(({ livestream }) => (livestream ? [toLiveVideo(livestream)] : [])),
        false,
    )
}

export function channelPlaylists(url: string): PlaylistPager {
    if (isLiveChannel(url)) return new PlaylistPager([], false)
    const series = seriesOf(url)
    return new PlaylistPager(
        seasonsOf(series).map((season) => toPlaylist(series, season)),
        false,
    )
}

/** The episodes of a series from the first to the last, one season per page. */
class SeriesPlaylistPager extends VideoPager {
    private readonly series: Series
    private readonly seasons: Season[]

    constructor(series: Series) {
        super([], true)
        this.series = series
        this.seasons = seasonsOf(series).toReversed()
        this.nextPage()
    }

    override nextPage(): this {
        this.results = []
        while (this.results.length === 0 && this.seasons[0] !== undefined) {
            // The season leaves the list after it loaded, so that a failed season can load again.
            this.results = firstToLast(this.series, this.seasons[0])
            this.seasons.shift()
        }
        this.hasMore = this.seasons.length > 0
        return this
    }
}

const firstToLast = (series: Series, season: Season): PlatformVideo[] =>
    episodesOf(season)
        .toReversed()
        .map((program) => toVideo(program, series))

/** The playlist of a link: a whole series or one season. */
export function playlistOf(url: string): PlatformPlaylistDetails {
    const link = parseLink(url)
    if (link?.kind !== "seriesPlaylist") return seasonPlaylist(url)
    const series = domain<Series>("series-detail", { slug: link.slug })
    return new PlatformPlaylistDetails({ ...seriesPlaylistFields(series), contents: new SeriesPlaylistPager(series) })
}

/** A season as a playlist, from its first episode to its last. */
export function seasonPlaylist(url: string): PlatformPlaylistDetails {
    const link = parseLink(url)
    if (link?.kind !== "season") throw new ScriptException("This link is not a season of NPO Start.")
    const series = domain<Series>("series-detail", { slug: link.slug })
    const season = seasonsOf(series).find((entry) => entry.slug === link.season)
    if (!season) throw new UnavailableException("NPO Start did not find this season.")
    const videos = firstToLast(series, season)
    return new PlatformPlaylistDetails({ ...playlistFields(series, season), videoCount: videos.length, contents: new VideoPager(videos, false) })
}
