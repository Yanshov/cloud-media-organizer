// No desktop subtitle overrides on Android.
function readDesktopDefault(_key, fallback) {
    return fallback;
}

function mobileItem(item) {
    return {
        id: item.id,
        type: item.media_type,
        title: item.title || item.name,
        year: (item.release_date || item.first_air_date || '').slice(0, 4),
        poster: item.poster_path,
        backdrop: item.backdrop_path,
        rating: item.vote_average,
        overview: item.overview,
    };
}

async function catalog(client, query, check) {
    if (!query) {
        const { results } = await client.get('/trending/all/week');
        return results.filter((item) => ['tv', 'movie'].includes(item.media_type)).map(mobileItem);
    }
    const cards = new Map();
    const matches = await searchImportWorks(
        {
            async search(...args) {
                const results = await client.search(...args);
                for (const item of results) cards.set(item.media_type + item.id, mobileItem(item));
                return results;
            },
        },
        query,
        { check }
    );
    const unique = await deduplicateImportSeries(matches, client, check, () => {});
    return unique.map((match) => ({ ...cards.get(match.type + match.id), ...match }));
}

async function executeSearch(command, client, request, check, emit) {
    const { action, match, season } = command;
    if (action === 'catalog') return { items: await catalog(client, command.query, check) };
    const work = await loadImportWork(client, match, season, check);
    if (action === 'detail') {
        const detail = work.detail;
        return {
            detail: {
                ...match,
                ...mobileItem({ ...detail, media_type: match.type }),
                genres: (detail.genres || []).map((g) => g.name).join(' · '),
                seasons: (work.seasons || [])
                    .map((s) => ({
                        number: s.season_number,
                        count: s.episode_count,
                        year: s.air_date?.slice(0, 4),
                    }))
                    .sort((a, b) => (a.number === 0) - (b.number === 0) || a.number - b.number),
            },
        };
    }
    if (action === 'season') {
        if (!work.episodes.length) throw Error('该季尚无可查集数');
        const titles = new Map(work.seasonEpisodes.map((e) => [e.episode_number, e.name]));
        return { items: work.episodes.map((number) => ({ number, title: titles.get(number) })) };
    }
    const alternate = releaseEpisodeResolver(client, season, check, () => {});
    await forEachConcurrent(
        command.targets,
        3,
        async ({ number, seen }) => {
            const episode =
                match.type === 'tv'
                    ? { tv: true, season, episode: number, seasons: work.seasons }
                    : undefined;
            const find = async (identity) => {
                check();
                const path = torrentioPath(work.imdbId, identity);
                const { streams } = await request('resources', path);
                if (!Array.isArray(streams)) throw Error('资源列表格式异常');
                return selectMovieRelease(streams, new Set(seen), episode, identity);
            };
            try {
                if (episode && !work.episodes.includes(number)) throw Error('季集信息已变更，请重新选季');
                let release = await find(episode);
                if (!release && episode) {
                    const other = await alternate({ ...work, episode });
                    if (other && (other.season !== season || other.episode !== number))
                        release = await find(other);
                }
                if (release) {
                    const { filename, hash, label, resolution, magnet, fileIndex } = release;
                    emit({ number, release: { filename, hash, label, resolution, magnet, fileIndex } });
                } else emit({ number, issue: seen.length ? '没有更多候选' : '暂无符合条件的资源' });
            } catch (error) {
                check();
                emit({ number, issue: error.message });
            }
        },
        check
    );
    return {};
}

// A single local document and a private port. Only structured messages cross the boundary.
window.onmessage = ({ ports: [port] }) => {
    const send = (data) => port.postMessage(JSON.stringify(data));
    const pending = new Map();
    let serial = 0,
        active,
        client;
    const request = (service, path, params) =>
        new Promise((resolve, reject) => {
            const ticket = ++serial;
            pending.set(ticket, { resolve, reject });
            send({ ticket, service, path, params, id: active });
        });
    const connect = () => createSearchClient(paced(250, (path, params) => request('tmdb', path, params)));
    port.onmessage = async ({ data }) => {
        const command = JSON.parse(data);
        const { id, ticket } = command;
        if (ticket) {
            const task = pending.get(ticket);
            pending.delete(ticket);
            if (task) command.error ? task.reject(Error(command.error)) : task.resolve(command.body);
            return;
        }
        active = id;
        if (command.action === 'cancel') {
            for (const task of pending.values()) task.reject(Error('已取消'));
            pending.clear();
            client = null;
            return;
        }
        const check = () => {
            if (id !== active) throw Error('已取消');
        };
        const emit = (row) => {
            if (id === active) send({ id, row });
        };
        try {
            client ??= connect();
            if (command.refresh) client.clearCache();
            const result = await executeSearch(command, client, request, check, emit);
            if (id === active) send({ id, ...result });
        } catch (error) {
            if (id === active) send({ id, error: error.message });
        }
    };
    send({ ready: true });
};
