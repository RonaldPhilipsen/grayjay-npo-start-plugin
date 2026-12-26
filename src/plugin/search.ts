// Search for episodes and for series. NPO gives one page of results per search.

import type { Collection, Program, Series } from "../types.ts"
import { domain, partyId } from "./api.ts"
import { toChannel, toSeriesPlaylist, toVideo } from "./mapping.ts"
import { liveChannel } from "./series.ts"

function find<T>(searchType: "broadcasts" | "series", text: string): T[] {
    const searchQuery = text.trim()
    if (searchQuery === "") return []
    const subscriptionType = bridge.isLoggedIn() ? "premium" : "anonymous"
    return domain<Collection<T>>("search-collection-items", { searchType, searchQuery, subscriptionType, partyId: partyId() }).items ?? []
}

export function searchVideos(query: string): VideoPager {
    const programs = find<Program>("broadcasts", query)
    return new VideoPager(
        programs.map((program) => toVideo(program)),
        false,
    )
}

/** Grayjay Desktop does not open a pasted channel link, so this search is the way to the channel "NPO Live". */
export function searchSeries(query: string): ChannelPager {
    const live = /\b(?:npo|live)\b/i.test(query) ? [liveChannel()] : []
    return new ChannelPager([...live, ...find<Series>("series", query).map(toChannel)], false)
}

export const searchPlaylists = (query: string): PlaylistPager => new PlaylistPager(find<Series>("series", query).map(toSeriesPlaylist), false)
