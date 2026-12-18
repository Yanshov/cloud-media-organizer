/** Collects display names and supported aliases from a TMDB work. */
function mediaWorkNames(detail) {
    return [
        ...new Set(
            [
                detail.title,
                detail.name,
                detail.original_title,
                detail.original_name,
                ...(detail.workAliases || []),
                ...(detail.alternative_titles?.titles || detail.alternative_titles?.results || [])
                    .filter((item) => ['CN', 'TW', 'HK', 'JP', 'US', 'GB'].includes(item.iso_3166_1))
                    .map((item) => item.title),
            ]
                .filter((value) => typeof value === 'string' && value.trim())
                .map((value) => value.trim())
        ),
    ].slice(0, 40);
}
/** Loads and verifies the TMDB detail shared by movie search and organizer scans. */
async function mediaWorkBaseDetail(client, type, id, check = () => {}) {
    check();
    const detail = await client.get(`/${type}/${id}`, { append_to_response: 'alternative_titles' });
    check();
    if (String(detail.id) !== String(id)) throw new Error('作品资料编号与目标不一致');
    return detail;
}
/** Loads the work detail and adds verified English aliases when available. */
const mediaWorkDetails = new WeakMap();
async function mediaWorkDetail(client, type, id, check = () => {}) {
    let cache = mediaWorkDetails.get(client);
    if (!cache) {
        cache = new Map();
        mediaWorkDetails.set(client, cache);
    }
    const key = type + ':' + id;
    if (!cache.has(key))
        cache.set(
            key,
            (async () => {
                // Both responses are independent. The shared TMDB request pool still controls rate.
                const [detail, english] = await Promise.all([
                    mediaWorkBaseDetail(client, type, id),
                    client.get(`/${type}/${id}`, { language: 'en-US' }).catch((error) => {
                        if (error.stop) throw error;
                        return null;
                    }),
                ]);
                return { detail, english };
            })().catch((error) => {
                cache.delete(key);
                throw error;
            })
        );
    const { detail, english } = await cache.get(key);
    check();
    const result = { ...detail, workAliases: mediaWorkNames(detail) };
    // Original titles already include Japanese. English is an optional extra, never a prerequisite.
    try {
        if (
            !english ||
            String(english.id) !== String(id) ||
            (detail.release_date || detail.first_air_date || '').slice(0, 4) !==
                (english.release_date || english.first_air_date || '').slice(0, 4)
        )
            throw new Error('英文资料的编号或年份与作品不一致');
        result.workAliases = mediaWorkNames({
            ...result,
            workAliases: [...result.workAliases, english.title, english.name],
        });
    } catch (error) {
        check();
        if (error.stop || /编号或年份/.test(error.message)) throw error;
    }
    check();
    return result;
}
