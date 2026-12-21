function createSearchClient(request) {
    const cache = new Map();
    const get = (path, params = {}) => {
        const query = Object.entries({ language: 'zh-CN', ...params })
            .filter(([, value]) => value !== '')
            .map(([key, value]) => [key, String(value)])
            .sort(([a], [b]) => (a < b ? -1 : 1));
        const key = JSON.stringify([path, query]);
        const saved = cache.get(key);
        if (saved && Date.now() < saved.expires) return saved.promise;
        const entry = {
            expires: Date.now() + 600000,
            promise: request(path, params).catch((error) => {
                if (transientReadFailure(error)) entry.expires = Date.now() + 3000;
                else if (cache.get(key) === entry) cache.delete(key);
                throw error;
            }),
        };
        cache.delete(key);
        cache.set(key, entry);
        evict(cache, 500);
        return entry.promise;
    };
    return {
        get,
        clearCache() {
            const size = cache.size;
            cache.clear();
            return size;
        },
        async search(query, earlyStop = null, { onPage, check = () => {}, maxPages = 5 } = {}) {
            const candidates = new Map();
            const searchLanguage = async (language) => {
                const params = { query, include_adult: 'false', language };
                const append = (results) => {
                    for (const item of results) {
                        if (!['movie', 'tv'].includes(item.media_type)) continue;
                        const id = item.media_type + ':' + item.id;
                        const previous = candidates.get(id);
                        const titleAliases = [
                            ...new Set(
                                [
                                    ...(previous?.titleAliases || []),
                                    item.title,
                                    item.name,
                                    item.original_title,
                                    item.original_name,
                                ].filter(Boolean)
                            ),
                        ];
                        candidates.set(id, { ...(previous || item), titleAliases });
                    }
                };
                const loadPage = async (page) => {
                    check();
                    const started = Date.now();
                    const result = await get('/search/multi', page === 1 ? params : { ...params, page });
                    check();
                    return { result, timing: { language, page, elapsed: Date.now() - started } };
                };
                const appendPage = ({ result, timing }) => {
                    append(result.results || []);
                    onPage?.(candidates.values(), timing);
                };
                const first = await loadPage(1);
                appendPage(first);
                const maxPage = Math.min(first.result.total_pages || 1, maxPages);
                for (let page = 2; page <= maxPage; page += 2) {
                    if (earlyStop && (await earlyStop([...candidates.values()]))) break;
                    const pages = Array.from(
                        { length: Math.min(2, maxPage - page + 1) },
                        (_, index) => page + index
                    );
                    const results = await Promise.all(pages.map(loadPage));
                    results.forEach(appendPage);
                }
            };
            await searchLanguage('zh-CN');
            check();
            const exactTitle = () =>
                [...candidates.values()].some((item) =>
                    item.titleAliases.some((title) => titleKey(title) === titleKey(query))
                );
            // An English search alias may be absent from the localized and original names.
            if (!exactTitle()) {
                try {
                    await searchLanguage('en-US');
                } catch (error) {
                    check();
                    if (error.stop || !candidates.size) throw error;
                }
            }
            return [...candidates.values()];
        },
    };
}

/** Counts single-character insertions, deletions and substitutions. */
function importTitleDistance(left, right, limit) {
    if (Math.abs(left.length - right.length) > limit) return Infinity;
    let previous = Array.from({ length: right.length + 1 }, (_, index) => index);
    for (let i = 0; i < left.length; i++) {
        const current = [i + 1];
        for (let j = 0; j < right.length; j++)
            current.push(Math.min(previous[j + 1] + 1, current[j] + 1, previous[j] + (left[i] !== right[j])));
        if (Math.min(...current) > limit) return Infinity;
        previous = current;
    }
    return previous[right.length];
}

/** Retrieves candidates even when the complete misspelled title yields no TMDB results. */
function importSearchFragments(title, key) {
    const words = title.match(/\p{Script=Han}+|(?:(?!\p{Script=Han})[\p{L}\p{N}])+/gu) || [];
    const fragments = [];
    for (const word of words) {
        if (/^\p{Script=Han}+$/u.test(word)) {
            const chars = [...word];
            const size = Math.max(2, Math.floor(chars.length / 3));
            for (let i = 0; i + size <= chars.length; i += size)
                fragments.push(chars.slice(i, i + size).join(''));
            if (chars.length % size) fragments.push(chars.slice(-size).join(''));
            if (chars.length === 4) fragments.push(chars.slice(1, 3).join(''));
            if (chars.length <= 3) fragments.push(chars[0], chars.at(-1));
        } else if (titleKey(word).length >= 3) fragments.push(word);
    }
    if (words.length === 1 && !/\p{Script=Han}/u.test(title) && key.length >= 6) {
        const size = Math.max(3, Math.floor(key.length / 3));
        for (let i = 0; i + size <= key.length; i += size) fragments.push(key.slice(i, i + size));
        fragments.push(key.slice(-size));
    }
    return [...new Set(fragments)]
        .filter((part) => titleKey(part) !== key && /\p{L}/u.test(part))
        .slice(0, 4);
}

/** Returns the closest title matches and numbered sequels for a base film title. */
async function searchImportWorks(client, input, { onExactMovie, onPage, check } = {}) {
    const query = input.normalize('NFKC').trim();
    const suffix = query.match(
        /\s*(?:\(((?:19|20)\d{2})\)|\[((?:19|20)\d{2})\]|【((?:19|20)\d{2})】)$|(?:[\s._,·-]+|(?<=\p{Script=Han}))((?:19|20)\d{2})年?$/u
    );
    const titleWithYear = suffix && query.slice(0, suffix.index).trim();
    const yearHint = suffix && (suffix[1] || suffix[2] || suffix[3] || suffix[4]);
    const wantedYear =
        titleKey(titleWithYear) && Number(yearHint) <= new Date().getFullYear() + 1 ? yearHint : '';
    const searchTitle = wantedYear ? titleWithYear : query;
    const queryKey = titleKey(searchTitle);
    if (!queryKey) return [];
    const literalKey = wantedYear && suffix[4] && !query.endsWith('年') ? titleKey(query) : '';
    const readMatch = (item) => {
        const type = item.media_type;
        const title = item.title || item.name;
        if (!['movie', 'tv'].includes(type) || !title) return null;
        const date = item.release_date || item.first_air_date || '';
        const year = date.slice(0, 4);
        const names = [title, item.original_title, item.original_name, ...(item.titleAliases || [])]
            .filter(Boolean)
            .map(titleKey);
        return {
            match: { id: item.id, type, title, year, ...(type === 'tv' ? { firstAirDate: date } : {}) },
            names,
            animation: item.genre_ids?.includes(16),
        };
    };
    const matchesYear = (year) => !wantedYear || year === wantedYear;
    const reportPage = (items, timing) => {
        onPage?.(timing);
        if (!onExactMovie) return;
        for (const item of items) {
            if (item.media_type !== 'movie') continue;
            const result = readMatch(item);
            if (!result || !matchesYear(result.match.year) || !result.names.includes(queryKey)) continue;
            const report = onExactMovie;
            onExactMovie = null;
            report(result.match);
            break;
        }
    };
    const best = [];
    const sequels = [];
    const literal = [];
    const near = new Map();
    const queryChars = [...queryKey];
    const shortHanTitle = /^\p{Script=Han}{2}$/u.test(queryKey);
    const maxDistance = shortHanTitle ? 1 : queryChars.length < 3 ? 0 : queryChars.length < 5 ? 1 : 2;
    const numbers = (title) => (title.match(/\d+/g) || []).join(',');
    const queryNumbers = numbers(queryKey);
    const collectNear = ({ match, names }) => {
        if (!maxDistance || !matchesYear(match.year)) return;
        const distance = Math.min(
            ...names.map((name) => {
                if (numbers(name) !== queryNumbers) return Infinity;
                const chars = [...name];
                if (shortHanTitle && chars.length !== 3) return Infinity;
                const limit = queryChars.length === 4 && chars.length === 6 ? 2 : maxDistance;
                const edits = importTitleDistance(queryChars, chars, limit);
                return edits <= limit ? edits : Infinity;
            })
        );
        const id = match.type + ':' + match.id;
        if (distance >= (near.get(id)?.distance ?? Infinity)) return;
        near.set(id, {
            distance,
            match: {
                ...match,
                fuzzy: true,
                ...(match.type === 'tv' && wantedYear ? { seasonYear: wantedYear } : {}),
            },
        });
    };
    let bestRank = 3;
    const results = (
        await client.search(searchTitle, null, {
            check,
            onPage: onExactMovie || onPage ? reportPage : undefined,
        })
    )
        .map(readMatch)
        .filter(Boolean);
    const series = results.filter(({ match, names }) => match.type === 'tv' && names.includes(queryKey));
    const anime = series.some((item) => item.animation);
    const related = ({ match, names }) =>
        match.type === 'movie' &&
        matchesYear(match.year) &&
        names.some((name) => {
            const base = name.replace(/^(?:新?剧场版|新?劇場版|电影版|電影版|themovie)/, '');
            return (
                base.startsWith(queryKey) &&
                (queryChars.length >= 3 ||
                    base !== name ||
                    /^(?:剧场版|劇場版|电影版|電影版|themovie)/.test(base.slice(queryKey.length)))
            );
        });
    if (anime && client.get && !results.some(related)) {
        check?.();
        try {
            const page = await client.get('/search/movie', {
                query: searchTitle,
                include_adult: 'false',
                ...(wantedYear ? { primary_release_year: wantedYear } : {}),
            });
            for (const item of page.results || []) {
                const movie = readMatch({ ...item, media_type: 'movie' });
                if (movie && related(movie)) results.push(movie);
            }
        } catch (error) {
            if (error.stop) throw error;
        }
        check?.();
    }
    for (const result of results) {
        const { match, names } = result;
        const { type, year } = match;
        if (literalKey && names.includes(literalKey)) literal.push(match);
        if (!matchesYear(year)) continue;
        const rank = names.includes(queryKey)
            ? 0
            : names.some((name) => name.startsWith(queryKey))
              ? 1
              : names.some((name) => name.includes(queryKey))
                ? 2
                : 3;
        if (
            !wantedYear &&
            rank === 1 &&
            type === 'movie' &&
            !/\d$/.test(queryKey) &&
            names.some(
                (name) =>
                    name.startsWith(queryKey) &&
                    /^(?:[2-9]|[1-9]\d)(?!\d|d(?:$|[^a-z]))/.test(name.slice(queryKey.length))
            )
        )
            sequels.push(match);
        if (rank === 3 || rank > bestRank) continue;
        if (rank < bestRank) best.length = 0;
        bestRank = rank;
        best.push(type === 'tv' && wantedYear ? { ...match, seasonYear: wantedYear } : match);
    }
    // A bare four-digit suffix may be part of the exact work title.
    if (bestRank > 0 && literal.length) return literal;
    if (series.length && best.length && (!wantedYear || bestRank > 0 || anime)) {
        const unique = new Map();
        for (const match of [...best, ...results.filter(related).map((item) => item.match)])
            unique.set(match.type + ':' + match.id, match);
        return [...unique.values()];
    }
    if (best.length)
        return bestRank === 0 && best.some((match) => match.type === 'movie') ? [...best, ...sequels] : best;
    for (const result of results) collectNear(result);
    if (maxDistance && ![...near.values()].some(({ distance }) => distance === 1)) {
        for (const fragment of importSearchFragments(searchTitle, queryKey)) {
            check?.();
            for (const item of await client.search(fragment, null, {
                check,
                onPage: onPage && ((_items, timing) => onPage(timing)),
                maxPages: 2,
            })) {
                const result = readMatch(item);
                if (result) collectNear(result);
            }
            if ([...near.values()].some(({ distance }) => distance <= 1)) break;
        }
    }
    const closest = Math.min(...[...near.values()].map(({ distance }) => distance));
    return [...near.values()].filter(({ distance }) => distance === closest).map(({ match }) => match);
}

/** Requires matching regular-season dates and episode counts before merging TV listings. */
async function deduplicateImportSeries(matches, client, check, log) {
    const candidates = matches.filter(
        (match) => match.type === 'tv' && /^\d{4}-\d{2}-\d{2}$/.test(match.firstAirDate)
    );
    const groups = groupBatch(candidates, (match) =>
        JSON.stringify([titleKey(match.title), match.firstAirDate])
    ).filter((group) => group.length > 1);
    const replacements = new Map();
    for (const group of groups) {
        const bySeasons = new Map();
        await forEachConcurrent(
            group,
            3,
            async (match, verify) => {
                try {
                    const detail = await mediaWorkBaseDetail(client, 'tv', match.id, verify);
                    const { seasons } = detail;
                    if (!Array.isArray(seasons)) return;
                    const regular = seasons.filter(
                        ({ season_number }) => Number.isSafeInteger(season_number) && season_number > 0
                    );
                    if (
                        regular.length < 2 ||
                        new Set(regular.map(({ season_number }) => season_number)).size !== regular.length ||
                        regular.some(
                            ({ air_date, episode_count }) =>
                                !/^\d{4}-\d{2}-\d{2}$/.test(air_date) ||
                                !Number.isSafeInteger(episode_count) ||
                                episode_count < 1
                        )
                    )
                        return;
                    const key = JSON.stringify(
                        regular
                            .sort((a, b) => a.season_number - b.season_number)
                            .map(({ season_number, air_date, episode_count }) => [
                                season_number,
                                air_date,
                                episode_count,
                            ])
                    );
                    bySeasons.set(match, {
                        key,
                        specials:
                            seasons.find(({ season_number }) => season_number === 0)?.episode_count ?? -1,
                    });
                } catch (error) {
                    check();
                    log('重复条目核对失败 · ' + match.title + ' · TMDB ' + match.id + ' · ' + error.message);
                }
            },
            check
        );
        const verified = group.filter((match) => bySeasons.has(match));
        for (const duplicates of groupBatch(verified, (match) => bySeasons.get(match).key)) {
            if (duplicates.length < 2) continue;
            const preferred = duplicates.reduce((best, match) =>
                bySeasons.get(match).specials > bySeasons.get(best).specials ? match : best
            );
            for (const match of duplicates) replacements.set(match, null);
            replacements.set(duplicates[0], preferred);
            log('合并重复剧集 · ' + preferred.title + ' · TMDB ' + duplicates.map(({ id }) => id).join('、'));
        }
    }
    return matches.flatMap((match) => (replacements.has(match) ? replacements.get(match) || [] : match));
}

/** Keep unknown resolutions, but exclude explicit SD, 720p and video above 2160p. */
function excludedReleaseResolution(label) {
    if (/(?:^|[^a-z0-9])sd(?:tv|rip)?\b|标清/i.test(label)) return true;
    if (/(?:^|[^a-z0-9])8[ .-]?k(?=$|[^a-z]|uhd|hdr|hevc)/i.test(label)) return true;
    if (
        /(?:^|[^\w])(?:720|576|540|480|360|240|144)(?!\s*(?:[kmgt]i?b|mbps|fps|kbps|分钟|集|[x×*]\s*\d))(?=$|[^\w])/i.test(
            label
        )
    )
        return true;
    for (const match of label.matchAll(
        /(?:^|\D)(\d{3,5})\s*[x×*]\s*(?!26[45]\b)(\d{3,5})(?!\d)|(?:^|\D)(\d{3,5})\s*[pi](?=$|[^a-z]|uhd|hdr|hevc)/gi
    )) {
        const height = Number(match[2] || match[3]);
        if (height <= 720 || height > 2160 || Number(match[1]) >= 7680) return true;
    }
    return false;
}
/** Selects the largest eligible MKV, or the largest eligible MP4 as a fallback. */
function selectMovieRelease(streams, excludedHashes = new Set(), episode, releaseEpisode = episode) {
    let best;
    for (const entry of streams) {
        const hash = entry?.infoHash;
        const filename = entry?.behaviorHints?.filename;
        if (typeof hash !== 'string' || !/^[a-f0-9]{40}$/i.test(hash)) continue;
        if (excludedHashes.has(hash.toLowerCase())) continue;
        if (typeof filename !== 'string' || mediaBonusName(filename)) continue;
        const format = filename.match(/\.(mkv|mp4)$/i)?.[1].toLowerCase();
        if (!format) continue;
        if (episode) {
            const stem = filename.split(/[\\/]/).at(-1).slice(0, -4);
            const identity = subtitleEpisodeIdentity(stem, releaseEpisode);
            if (
                !identity.matched ||
                (releaseEpisode !== episode &&
                    identity.sourceSeason == null &&
                    !subtitleEpisodeIdentity(stem, episode).matched)
            )
                continue;
        }
        const details = [entry.title, entry.description]
            .filter((value) => typeof value === 'string')
            .join('\n');
        const size = details.match(/💾\s*(\d+(?:\.\d+)?)\s*(GB|MB|TB)\b/i);
        const label = [entry.name, details, filename].join(' ').normalize('NFKC').replace(/_/g, ' ');
        if (/杜比视界|\b(?:dv\d*|dovi|dolby[ .-]*vision|dvhe|dvh1)\b/i.test(label)) continue;
        if (excludedReleaseResolution(label)) continue;
        const unit = size?.[2].toUpperCase();
        const bytes = size
            ? Number(size[1]) * { MB: 1024 ** 2, GB: 1024 ** 3, TB: 1024 ** 4 }[unit]
            : Number(entry.behaviorHints?.videoSize);
        if (!Number.isFinite(bytes) || bytes <= 0) continue;
        if (best && (format === best.format ? bytes <= best.bytes : format === 'mp4')) continue;
        const resolution = /\b(?:2160p|4k|uhd)\b/i.test(label) ? 2160 : /\b1080p\b/i.test(label) ? 1080 : 0;
        const remux = /\b(?:bd)?remux\b/i.test(label);
        const disc =
            !remux &&
            /原盘|\b(?:bdmv|(?:bd|br)[ .-]?(?:iso|disk|disc)|full[ .-]?(?:uhd[ .-]?)?blu[ .-]?ray)\b/i.test(
                label
            );
        const params = new URLSearchParams({ dn: filename });
        for (const source of Array.isArray(entry.sources) ? entry.sources : []) {
            if (typeof source === 'string' && /^tracker:(?:udp|https?):\/\//i.test(source))
                params.append('tr', source.slice('tracker:'.length));
        }
        best = {
            filename,
            format,
            hash: hash.toLowerCase(),
            fileIndex: nonNegativeInteger(entry.fileIdx),
            episode,
            bytes,
            label: size ? size[1] + ' ' + unit : (bytes / 1024 ** 3).toFixed(1) + ' GB',
            resolution,
            remux,
            disc,
            magnet: 'magnet:?xt=urn:btih:' + hash.toLowerCase() + '&' + params,
        };
    }
    return best;
}

function torrentioPath(imdbId, episode) {
    if (typeof imdbId !== 'string' || !/^tt\d{5,12}$/.test(imdbId)) throw new Error('TMDB 未提供 IMDb 编号');
    return episode ? 'series/' + imdbId + ':' + episode.season + ':' + episode.episode : 'movie/' + imdbId;
}

/** Resolves the work and loads authoritative episode numbers for the selected season. */
async function loadImportWork(client, match, season, check) {
    const { id, type } = match;
    const detail = await mediaWorkBaseDetail(client, type, id, check);
    const work = {
        id,
        type,
        title: detail.title || detail.name || match.title,
        year: (detail.first_air_date || detail.release_date || match.year || '').slice(0, 4),
        detail,
        imdbId: detail.imdb_id,
    };
    if (type !== 'tv') return work;
    if (season == null) return { ...work, seasons: detail.seasons || [] };
    if (!detail.seasons?.some((item) => item.season_number === season))
        throw new Error('TMDB 未找到第 ' + season + ' 季');
    const seriesPath = '/tv/' + id;
    const [seasonDetail, ids] = await Promise.all([
        client.get(seriesPath + '/season/' + season),
        client.get(seriesPath + '/external_ids'),
    ]);
    check();
    const seasonEpisodes = seasonDetail.episodes || [];
    const episodes = seasonEpisodes
        .map(({ episode_number }) => episode_number)
        .filter((number) => Number.isSafeInteger(number) && number > 0);
    return {
        ...work,
        imdbId: ids.imdb_id,
        episodes: [...new Set(episodes)].sort((a, b) => a - b),
        seasonEpisodes,
        seasons: detail.seasons,
    };
}

// https://www.themoviedb.org/tv/205050/episode_group/670ae22cb15d97b1a93c2deb

function verifiedTorrentioEpisode(work) {
    const { season, episode } = work.episode;
    if (work.id !== 205050 || work.imdbId !== 'tt28776190' || season !== 1 || episode < 26 || episode > 50)
        return;
    const original = work.seasonEpisodes.find(({ episode_number }) => episode_number === episode);
    const releaseNumber = episode - 25;
    const airDate = new Date(Date.UTC(2024, 9, 13 + (releaseNumber - 1) * 7)).toISOString().slice(0, 10);
    if (original?.air_date !== airDate) return;
    return {
        tv: true,
        season: 2,
        episode: releaseNumber,
        seasons: [
            { season_number: 1, episode_count: 25 },
            { season_number: 2, episode_count: 25 },
        ],
    };
}

/** Maps explicitly named alternate seasons onto the main TMDB season by episode ID. */
async function loadImportEpisodeGroups(client, work, season, check) {
    const byId = new Map(
        work.seasonEpisodes
            .filter(({ id }) => Number.isSafeInteger(id) && id > 0)
            .map((episode) => [episode.id, episode])
    );
    const mapped = new Map();
    if (!byId.size) return mapped;
    const language = { language: 'en-US' };
    const { results } = await client.get('/tv/' + work.id + '/episode_groups', language);
    check();
    const alternatives = (Array.isArray(results) ? results : []).filter(
        ({ type, group_count, id }) =>
            [1, 6, 7].includes(type) && group_count > 1 && /^[a-f0-9]{24}$/i.test(id)
    );
    for (const { id } of alternatives) {
        const { groups } = await client.get('/tv/episode_group/' + id, language);
        check();
        if (!Array.isArray(groups)) continue;
        const numbered = groups
            .flatMap(({ name, episodes }) => {
                const label = String(name || '')
                    .normalize('NFKC')
                    .trim();
                const match = /^(?:season\s+(\d+)|(\d+)(?:st|nd|rd|th)\s+season|第\s*(\d+)\s*季)$/i.exec(
                    label
                );
                if (!match || !Array.isArray(episodes) || !episodes.length) return [];
                const episodeNumbers = new Set(episodes.map(({ order }) => order + 1));
                if (
                    episodeNumbers.size !== episodes.length ||
                    episodes.some((_, i) => !episodeNumbers.has(i + 1))
                )
                    return [];
                return [{ season_number: Number(match[1] || match[2] || match[3]), episodes }];
            })
            .sort((a, b) => a.season_number - b.season_number);
        if (numbered.length < 2 || numbered.some(({ season_number }, i) => season_number !== i + 1)) continue;
        const seasons = numbered.map(({ season_number, episodes }) => ({
            season_number,
            episode_count: episodes.length,
        }));
        for (const { season_number, episodes } of numbered) {
            for (const entry of episodes) {
                const target = byId.get(entry.id);
                if (
                    !target ||
                    entry.season_number !== season ||
                    entry.episode_number !== target.episode_number
                )
                    continue;
                const key = target.episode_number;
                const previous = mapped.get(key);
                const episode = entry.order + 1;
                if (
                    previous === null ||
                    (previous && (previous.season !== season_number || previous.episode !== episode))
                ) {
                    mapped.set(key, null);
                    continue;
                }
                mapped.set(key, { tv: true, season: season_number, episode, seasons });
            }
        }
    }
    return mapped;
}

function releaseEpisodeResolver(client, season, check, log) {
    let episodeGroups;
    return async (work) => {
        if (season === 0) return;
        const verified = verifiedTorrentioEpisode(work);
        if (verified) return verified;
        episodeGroups ??= loadImportEpisodeGroups(client, work, season, check).catch((error) => {
            check();
            log('TMDB 剧集分组读取失败 · ' + work.title + ' · ' + error.message);
            episodeGroups = undefined;
            return null;
        });
        const mapped = await episodeGroups;
        return mapped?.get(work.episode.episode);
    };
}
