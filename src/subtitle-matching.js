function subtitleFileInfo(name, fallback = '') {
    const value = String(name).normalize('NFKC').toLowerCase();
    const tag = (code) =>
        new RegExp('(?:^|[^\\p{L}\\p{N}])(?:' + code + ')(?=$|[^\\p{L}\\p{N}])', 'u').test(value);
    const simplified = /zh[._-]?(?:cn|hans)|简体|简中|简英|简[&+ ]英/.test(value) || tag('chs|sc|scjp');
    const traditional = /zh[._-]?(?:tw|hant)|繁体|繁中|繁英|繁[&+ ]英/.test(value) || tag('cht|tc|tcjp');
    const chinese = simplified || traditional || tag('zh|zho|chi') || /中文|中英|双语|简繁/.test(value);
    const english = tag('en|eng') || /英文|中英|简英|繁英|[简繁][&+ ]英/.test(value);
    // Foreign suffixes override a multilingual package's Chinese label.
    const foreign =
        value.match(/\[([a-z]{2,3})\]\.(?:srt|ass|ssa|vtt)$/)?.[1] ||
        value.match(
            /(?:\[|[._ -])(fra|fre|fr|spa|es|ger|deu|de|ita|it|por|pt|rus|ru|jpn|ja|kor|ko|ara|ar|tha|th|vie|vi|ind|id|dut|nld|nl|pol|pl|tur|tr|hin|hi)(?:\])?(?:[_-]\d+)?\.(?:srt|ass|ssa|vtt)$/
        )?.[1];
    const languages = {
        fra: 'fr',
        fre: 'fr',
        spa: 'es',
        ger: 'de',
        deu: 'de',
        ita: 'it',
        por: 'pt',
        rus: 'ru',
        jpn: 'ja',
        kor: 'ko',
        ara: 'ar',
        tha: 'th',
        vie: 'vi',
        ind: 'id',
        dut: 'nl',
        nld: 'nl',
        pol: 'pl',
        tur: 'tr',
        hin: 'hi',
    };
    const fullLanguages = {
        german: 'de',
        spanish: 'es',
        french: 'fr',
        italian: 'it',
        portuguese: 'pt',
        russian: 'ru',
        japanese: 'ja',
        korean: 'ko',
        arabic: 'ar',
        thai: 'th',
        vietnamese: 'vi',
        indonesian: 'id',
        dutch: 'nl',
        polish: 'pl',
        turkish: 'tr',
        hindi: 'hi',
        greek: 'el',
        hebrew: 'he',
        finnish: 'fi',
        estonian: 'et',
        hungarian: 'hu',
        swedish: 'sv',
        danish: 'da',
        norwegian: 'no',
        czech: 'cs',
        romanian: 'ro',
    };
    const fullLanguage = Object.keys(fullLanguages).find(tag);
    const bilingual = /中英|简英|繁英|双语|bilingual/.test(value) || tag('scjp|tcjp') || (chinese && english);
    return {
        language: simplified
            ? 'zh-cn'
            : traditional
              ? 'zh-tw'
              : chinese || bilingual
                ? 'zh'
                : english
                  ? 'en'
                  : foreign
                    ? languages[foreign] || foreign
                    : fullLanguage
                      ? fullLanguages[fullLanguage]
                      : fallback,
        bilingual,
    };
}
const CHINESE_SUBTITLES = 'zh-cn,zh-tw,zh';
function subtitlePreference(candidate, language) {
    const info = subtitleFileInfo(candidate.name, candidate.language);
    return (
        (language !== 'en' && info.language === 'zh-cn' ? 15 : 0) +
        (info.bilingual || candidate.bilingual ? (language === CHINESE_SUBTITLES ? 200 : 10) : 0)
    );
}

function subtitleTeam(name) {
    const tag = /^[\[【]([^\]】]{2,40})[\]】]/u.exec(name || '')?.[1]?.trim();
    if (
        !tag ||
        /^(?:\d+|[48]k|chs|cht|简体|繁体|中文|zh[-_]\w+|.*\d{3,4}p.*|web[- .]?dl|bdrip|bluray)$/i.test(tag)
    )
        return '';
    return /字幕组|字幕社|工作室|sub|team/i.test(tag) || /^[a-z][\w.-]+$/i.test(tag) ? tag.toLowerCase() : '';
}

// Count each team once per episode. A tie gives no continuity bonus.
function seasonSubtitleTeam(rows, candidatesOf) {
    const counts = new Map();
    for (const row of rows) {
        if (!row.parsed.tv || row.parsed.episode == null) continue;
        const files = candidatesOf
            ? candidatesOf(row)
            : [row.verifiedSubtitleCandidate || row.verifiedSubtitle];
        for (const file of files) {
            const team = subtitleTeam(file?.name) || subtitleTeam(file?.release);
            if (!team) continue;
            if (!counts.has(team)) counts.set(team, new Set());
            counts.get(team).add(row.parsed.episode);
        }
    }
    const [first, second] = [...counts].sort((a, b) => b[1].size - a[1].size);
    return first && first[1].size > (second?.[1].size || 0) && (!candidatesOf || first[1].size >= 2)
        ? first[0]
        : '';
}

function subtitleScore(row, file, language, timing = file.verification) {
    const version =
        subtitleReleaseMatches(row, file.name) ||
        subtitleReleaseMatches(row, file.release || file.archiveName);
    const team = subtitleTeam(file.name) || subtitleTeam(file.release || file.archiveName);
    const close =
        timing?.duration > 0 &&
        Math.abs(timing.duration - timing.end) <= Math.max(30, timing.duration * 0.05);
    return (
        (version ? 50 : 0) +
        (team && team === row.subtitleTeam ? 40 : 0) +
        (row.parsed?.tv && file.seasonPackVerified ? 35 : 0) +
        (close ? 30 : 0) +
        subtitlePreference(file, language)
    );
}
function subtitleCandidateLabel(candidate) {
    const language =
        { 'zh-cn': '简体中文', 'zh-tw': '繁体中文', zh: '中文', en: '英文' }[candidate.language] ||
        '语言未标注';
    return [
        candidate.fingerprint ? '迅雷指纹' : candidate.source,
        candidate.bilingual ? '双语' : '',
        language,
        candidate.name || candidate.release,
        candidate.fileSize || '',
        candidate.matchReason ? '待确认：' + candidate.matchReason : '',
        candidate.detailError ? '文件列表读取失败：' + candidate.detailError : '',
    ]
        .filter(Boolean)
        .join(' · ');
}
function subtitleQueryTitle(value, year = '') {
    return String(value ?? '')
        .normalize('NFKC')
        .replace(
            year ? new RegExp('[._\\s:(\\[-]+' + String(year).replace(/\D/g, '') + '[)\\]\\s]*$') : /$^/,
            ' '
        )
        .replace(/\s+/g, ' ')
        .trim();
}
function mediaTheatricalQuery(value) {
    return String(value || '')
        .normalize('NFKC')
        .replace(/^\s*(?:剧场版|劇場版)\s*[:：._ -]*/u, '')
        .replace(/[\s:：._-]*(?:剧场版|劇場版)\s*$/u, '')
        .trim();
}
const subtitleTitleKey = (value) => titleKey(String(value || '').replace(/[ː∶]/g, ':'));
const SUBTITLE_EPISODE_MAPPING_KEY = 'subtitle-episode-mappings-v1';
// TBS lists the Blu-ray bonus episode as episode 13. TMDB catalogs it as S00E01.
// https://www.tbs.co.jp/anime/sakamoto/disc/
const SUBTITLE_RELEASE_EPISODE_MAP = {
    65944: { title: 'Sakamoto desu ga', episode: 13, target: [0, 1] },
};
// TMDB also lists these as work aliases, which carry no season number on their own.
const SUBTITLE_SEASON_ALIASES = {
    '31724:2': ['コードギアス 反逆のルルーシュR2'],
    '60833:2': ['Mahouka Koukou no Rettousei: Raihousha Hen'],
    '82739:2': [
        '青春猪头少年不会梦到圣诞服女郎',
        '青春豬頭少年不會夢到聖誕服女郎',
        '青春ブタ野郎はサンタクロースの夢を見ない',
        'Rascal Does Not Dream of Santa Claus',
        'Seishun Buta Yarou wa Santa Claus no Yume wo Minai',
    ],
};
function subtitleSeasonTitles(parsed, seasonNumber = parsed.season) {
    if (!parsed.tv || !parsed.workResolved || seasonNumber == null || seasonNumber <= 0) return [];
    const season = parsed.seasons?.find((item) => item.season_number === seasonNumber);
    if (!season) return [];
    const workKey = subtitleTitleKey(parsed.query);
    const verified = SUBTITLE_SEASON_ALIASES[`${parsed.tmdbId}:${seasonNumber}`] || [];
    const label = subtitleQueryTitle(season.name, parsed.year);
    const key = subtitleTitleKey(label);
    if (
        !workKey ||
        !key ||
        key === workKey ||
        /^第[零〇一二两三四五六七八九十\d]+季$|^(?:s|season)\d*$/i.test(key) ||
        parsed.seasons.some(
            (item) => item.season_number !== seasonNumber && subtitleTitleKey(item.name) === key
        )
    )
        return verified;
    // Short season labels such as "Part 2" need the series title to identify the work.
    const qualified =
        key.startsWith(workKey) || (parsed.aliases || []).some((alias) => subtitleTitleKey(alias) === key);
    return [...verified, qualified ? label : `${parsed.query} ${label}`];
}
function subtitleReleaseChapter(parsed) {
    if (
        !parsed.tv ||
        !parsed.workResolved ||
        !(parsed.seasons || []).some(
            (season) => season.season_number > 0 && season.season_number === parsed.season
        )
    )
        return '';
    const release = parsed.videoReleaseTitle || '';
    return release &&
        ![parsed.query, ...(parsed.aliases || [])].some(
            (title) => subtitleTitleKey(title) === subtitleTitleKey(release)
        )
        ? release
        : '';
}
/** Recovers one chapter supported by different, already covered episodes of the same season. */
function subtitleSeasonRelease(rows) {
    const chapters = new Map();
    for (const row of rows) {
        const { parsed, verification } = row;
        const name = verification?.projectVideoName;
        if (!row.complete || !parsed.workResolved || !name || verification.work?.status === 'mismatch')
            continue;
        const title = subtitleQueryTitle(subtitleEpisodeName(name, parsed).title, parsed.year);
        const target = { ...parsed, videoReleaseTitle: title };
        if (!subtitleReleaseChapter(target) || !exactSubtitleEpisode(name, target)) continue;
        const match = subtitleCandidateFilter({ ...parsed, videoReleaseTitle: undefined }, [], name);
        if (match.excluded || match.hardMismatch || (!match.titleMatched && !match.related)) continue;
        const key = subtitleTitleKey(title);
        if (!chapters.has(key)) chapters.set(key, { title, episodes: new Set() });
        chapters.get(key).episodes.add(parsed.episode);
    }
    const supported = [...chapters.values()].filter((chapter) => chapter.episodes.size >= 2);
    if (supported.length === 1) return { title: supported[0].title, count: supported[0].episodes.size };
    return {
        title: '',
        reason:
            supported.length > 1
                ? '多个篇章分别得到不同集字幕支持，无法确定本次缺集所属篇章'
                : chapters.size
                  ? '同一篇章的有效线索不足两集'
                  : '已有字幕缺少可对应当前作品与季集的内部视频名',
    };
}
function subtitleWorkIdentity(parsed, fields, name) {
    const titleNumbers = String(parsed.query || '').match(/(?:19|20)\d{2}/g) || [];
    const years = (value) =>
        [
            ...String(value)
                .normalize('NFKC')
                .matchAll(/(?:^|[^\p{L}\p{N}])((?:19|20)\d{2})(?=$|[^\p{L}\p{N}])/gu),
        ]
            .map((m) => m[1])
            .filter(
                (y) =>
                    Number(y) <= new Date().getFullYear() + 1 &&
                    (!titleNumbers.includes(y) || y === String(parsed.year))
            );
    const clean = (value, isTitle = false) => {
        let text = String(value || '')
            .normalize('NFKC')
            .replace(/\.(?:srt|ass|ssa|vtt|zip|rar)$/i, '')
            .trim();
        // Strip only known version/language tags; meaningful title brackets stay intact.
        text = text.replace(
            /^(?:[\[【](?:v\d+(?:\.\d+)*|(?:简体|繁体|简中|繁中|中英|简英|繁英|chs|cht)(?:中英|双语|&英文)?(?:ass|ssa|srt|vtt)?)[\]】][. _-]*)+/i,
            ''
        );
        text = text.replace(
            /(?:[. _-]|\[)(?:chi|zho|zh|en|eng|chs|cht|zh[._-]?(?:cn|tw|hans|hant))\]?$/i,
            ''
        );
        text = text.replace(
            /^(?:【[^】]*(?:字幕组|字幕社|工作室)[^】]*】|\[[^\]]*(?:字幕组|字幕社|工作室)\])[. _-]*/i,
            ''
        );
        text = text.replace(/(?:^|[. _-])(?:杜比视界|特效字幕|双语字幕)(?=$|[. _-])/g, ' ');
        text = text.replace(
            /^(?:(?:简体|繁体|简中|繁中|中文|双语|中英|简英|繁英|chs|cht|eng)(?:双语|&英文|英文)?[. _\-]*)+/i,
            ''
        );
        if (parsed.tv && !isTitle) {
            const episode = subtitleEpisodeName(text, parsed);
            if (episode.title && episode.episode != null) text = episode.title;
        }
        // Strip release metadata, keeping numeric title tokens such as Blade Runner 2049.
        const year = !isTitle && years(text).at(-1);
        if (year) {
            const found = new RegExp('(?:^|[^\\p{L}\\p{N}])' + year + '(?=$|[^\\p{L}\\p{N}])', 'u').exec(
                text
            );
            if (found)
                text =
                    found.index === 0 && /^\d{4}/.test(found[0])
                        ? text.slice(found[0].length).replace(/^[. :_-]+/, '')
                        : text.slice(0, found.index);
        }
        text = text.split(
            /(?:^|[. _\[(-])(?:\d{3,4}p|4k|8k|BluRay|BDRip|WEB(?:[ ._-]?(?:DL|Rip))?|REMUX|HDTV|DVD(?:Rip)?|x26[45]|h[ ._-]?26[45]|HEVC|AVC|chs|cht|eng|简体|繁体|简中|繁中|中英|双语)(?=$|[. _\])&+-])/i
        )[0];
        text = text.replace(
            /(?:^|[. _-])(?:SE?\d{1,2}(?:[ ._-]*E[ ._-]*|[ ._-]+(?:EP?[ ._-]*)?)\d{1,3}|\d{1,2}x\d{1,3}|Season[ ._-]*\d{1,2}[ ._-]+\d{1,3})[\s\S]*$/i,
            ''
        );
        if (parsed.tv && !isTitle)
            text = text.replace(/(?:\s+-\s*|[ ._-]+(?:EP?|Episode)[ ._-]*)\d{1,3}(?:v\d+)?[ ._-]*$/i, '');
        if (parsed.tv)
            text = text.replace(
                /(?:[. _-]*(?:S\d{1,2}|Season[. _-]*\d{1,2}|第[零〇一二两三四五六七八九十百\d]+季))[. _-]*$/i,
                ''
            );
        return subtitleTitleKey(parsed.tv ? text : mediaTheatricalQuery(text));
    };
    const target = clean(subtitleQueryTitle(parsed.query, parsed.year), true);
    const fileYears = years(name),
        packYears = [...new Set(fields.flatMap(years))];
    const fileYear = fileYears.at(-1);
    // TV filenames use the series premiere year; later seasons have later release years.
    const laterSeason =
        parsed.tv &&
        parsed.season > 1 &&
        [name, ...fields].some((value) => exactSubtitleEpisode(value, parsed));
    const yearConflict = (year) =>
        parsed.year &&
        year &&
        String(parsed.year) !== year &&
        !(laterSeason && Number(year) >= Number(parsed.year));
    if (yearConflict(fileYear))
        return {
            titleMatched: false,
            hardMismatch: true,
            matchReason: `文件年份 ${fileYear} 与视频 ${parsed.year} 不符`,
        };
    if (!fileYear && packYears.length === 1 && yearConflict(packYears[0]))
        return {
            titleMatched: false,
            hardMismatch: true,
            matchReason: `资源年份 ${packYears[0]} 与视频 ${parsed.year} 不符`,
        };
    const variants = (value) => {
        const text = String(value || '').normalize('NFKC');
        return [text, text.replace(/^(.*?\D)\d+\s*:\s*(\S.*)$/, '$1:$2')]
            .map((value) => clean(value, true))
            .filter(Boolean);
    };
    const aliases = new Set([
        target,
        ...[
            subtitleQueryTitle(parsed.query, parsed.year),
            ...(parsed.aliases || []),
            parsed.tv && parsed.workResolved && SUBTITLE_RELEASE_EPISODE_MAP[parsed.tmdbId]?.title,
            ...subtitleSeasonTitles(parsed),
            subtitleReleaseChapter(parsed),
        ]
            .filter(Boolean)
            .flatMap(variants),
    ]);
    let packMatched = false;
    const splitMixed = (part) => {
        const mixed = part
            .normalize('NFKC')
            .replace(
                /^(?:【[^】]*(?:字幕组|字幕社|工作室)[^】]*】|\[[^\]]*(?:字幕组|字幕社|工作室)\])[. _-]*/i,
                ''
            )
            .trim()
            .match(/^([\p{Script=Han}\p{N}\p{P}\s]+?)[.\s]+([a-z].*)$/iu);
        return mixed ? [mixed[1], mixed[2]] : [part];
    };
    const groups = fields.map((field) =>
        String(field || '')
            .split(/[\/|\n·]/)
            .flatMap(splitMixed)
            .map((part) => clean(part))
            .filter(Boolean)
    );
    for (const parts of groups) {
        if (parts.some((part) => aliases.has(part))) {
            packMatched = true;
            // A list of several Chinese or English film titles is not a list of aliases.
            const foreign = [
                ...new Set(
                    parts.filter(
                        (part) => /[\p{Script=Han}]/u.test(part) !== /[\p{Script=Han}]/u.test(target)
                    )
                ),
            ];
            if (foreign.length === 1) aliases.add(foreign[0]);
        }
    }
    if (packMatched) {
        const foreign = [
            ...new Set(
                groups
                    .flat()
                    .filter((part) => /[\p{Script=Han}]/u.test(part) !== /[\p{Script=Han}]/u.test(target))
            ),
        ];
        if (foreign.length === 1) aliases.add(foreign[0]);
    }
    const fileTitle = clean(name);
    const numbered = fileTitle.match(/^(.*?\D)(\d{1,2})?$/);
    const unseasoned = parsed.tv && !/S\d+[ ._-]*E\d+/i.test(name);
    const fileEpisode =
        unseasoned &&
        (parseMediaName(name).episode ??
            Number(
                mediaStem(name)
                    .split(MEDIA_RELEASE_START)[0]
                    .match(/(?:^|[ ._[(\-])(\d{1,3})[ ._\])\[-]*$/)?.[1]
            ));
    const episodeNumber =
        Number.isInteger(fileEpisode) && fileEpisode > 0 && fileEpisode === Number(numbered?.[2]);
    if (
        numbered &&
        !aliases.has(fileTitle) &&
        !episodeNumber &&
        [...aliases].some((alias) => {
            const targetNumbered = alias.match(/^(.*?\D)(\d{1,2})?$/);
            return (
                targetNumbered &&
                targetNumbered[1] === numbered[1] &&
                (targetNumbered[2] || '') !== (numbered[2] || '')
            );
        })
    )
        return { titleMatched: false, hardMismatch: true, matchReason: '片名续集编号不符' };
    const fileParts = splitMixed(name)
        .map((part) => clean(part))
        .filter(Boolean);
    const generic =
        !fileTitle || /^(?:\d{1,3}|track\d+|台|港|简|繁|字幕|subtitle|subtitles)$/i.test(fileTitle);
    const mixedMatched =
        fileParts.length === 2 &&
        fileParts.some((part) => aliases.has(part)) &&
        /\p{Script=Han}/u.test(fileParts[0]) !== /\p{Script=Han}/u.test(fileParts[1]);
    if (mixedMatched) for (const part of fileParts) aliases.add(part);
    const matched =
        !!target &&
        (generic
            ? packMatched && packYears.length <= 1
            : aliases.has(fileTitle) ||
              mixedMatched ||
              (fileParts.length > 1 && fileParts.every((part) => aliases.has(part))));
    const titles = [fileTitle, ...groups.flat()];
    const related =
        !!target &&
        [...aliases].some(
            (alias) =>
                titles.some((part) => part && part.includes(alias)) ||
                (fileTitle && alias.includes(fileTitle))
        );
    return {
        titleMatched: matched,
        related,
        aliases: [...aliases],
        matchReason: matched ? '' : '文件片名未能确认为同一作品',
    };
}
/** Identifies explicitly marked stereoscopic subtitle releases and archive paths. */
function subtitle3dIssue(...fields) {
    return fields.some((value) =>
        /(?:^|[^a-z0-9])(?:3[ ._-]?d|(?:h(?:alf)?|f(?:ull)?)[ ._-]?(?:sbs|ou|tab)|sbs|side[ ._-]*by[ ._-]*side|top[ ._-]*(?:and[ ._-]*)?bottom)(?=$|[^a-z0-9])/i.test(
            String(value || '').normalize('NFKC')
        )
    )
        ? '3D 立体字幕已排除，请选择普通 2D 字幕'
        : '';
}
function danmakuLabel(value) {
    return /弹幕|彈幕|(?:^|[^a-z])(?:danmaku|danmu)(?:2ass)?(?=$|[^a-z])/i.test(
        String(value || '').replace(/(?:无|無|去除?|不含|关闭|關閉)[弹彈]幕/g, '')
    );
}
function subtitleFormatIssue(...fields) {
    return fields.some(danmakuLabel) ? '弹幕字幕已排除，请选择对白字幕' : subtitle3dIssue(...fields);
}
/** Checks the release and archive names along with any downloaded file names. */
function subtitleCandidateFormatIssue(candidate, ...fields) {
    return subtitleFormatIssue(
        candidate?.name,
        candidate?.release,
        ...(candidate?.archiveFields || []),
        ...fields
    );
}
function subtitleNetworkEditionMismatch(parsed, fields) {
    const network =
        /网络版|網絡版|ネット版|(?:^|[^a-z])(?:net|web)[ ._-]*(?:movie|edition|version)(?=$|[^a-z])/i;
    return (
        !parsed.tv &&
        fields.some((value) => network.test(String(value || ''))) &&
        ![parsed.query, ...(parsed.aliases || [])].some((value) => network.test(String(value || '')))
    );
}
function subtitleCandidateFilter(parsed, fields, name, semanticReview = false) {
    const text = String(name || '').normalize('NFKC');
    const opaque = /^[a-f0-9]{40}\.(?:srt|ass|ssa|vtt)$/i.test(text);
    const formatIssue = subtitleFormatIssue(text, ...fields);
    if (formatIssue) return { excluded: '内容', matchReason: formatIssue };
    const releaseLabel = parsed.tv ? text.replace(/(第\s*\d{1,3}\s*[話话集]\s*)「[^」]+」/g, '$1') : text;
    if (/(?:^|[^a-z])(?:MAD|AMV)(?=$|[^a-z])|混剪|合集|剪辑|恶搞|鬼畜|\d+帧/i.test(releaseLabel))
        return { excluded: '内容' };
    if (subtitleNetworkEditionMismatch(parsed, [...fields, text]))
        return { excluded: '内容', matchReason: '网络版不能作为电影版字幕' };
    if (
        !opaque &&
        !parsed.tv &&
        /\s+-\s*\d+(?=\s*(?:\.|\[|$))|(?:^|[^a-z])(?:EP|E)\s*\d{1,3}(?![a-z0-9])|\[\d+\]|第[\d零〇一二两三四五六七八九十百]+[话話集]|[\d零〇一二两三四五六七八九十百]+之卷/i.test(
            text
        )
    )
        return { excluded: '季集' };
    const match = subtitleWorkIdentity(parsed, fields, opaque ? '' : name);
    if (match.hardMismatch)
        return { ...match, excluded: match.matchReason === '片名续集编号不符' ? '无关' : '年份' };
    if (opaque)
        return {
            ...match,
            titleMatched: false,
            opaque: true,
            matchReason: '来源文件名缺少可识别片名，无法确认作品归属',
        };
    if (!match.titleMatched && !match.related && !semanticReview) return { ...match, excluded: '无关' };
    return match;
}
function horizontalScroll(text, style) {
    if (
        !text ||
        !/\\move/i.test(text) ||
        /karaoke|歌词|歌詞|^(?:op|ed)\b/i.test(style) ||
        /\\(?:k[fo]?|kt)\d/i.test(text)
    )
        return false;
    const move =
        /\{[^{}]*\\move\s*\(\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*,\s*\2\s*[,)]/i.exec(
            text
        );
    return !!move && Math.abs(Number(move[3]) - Number(move[1])) >= 240;
}
function* subtitleEvents(text, ext) {
    const lines = text.replace(/^\uFEFF/, '').split(/\r\n?|\n/);
    if (/^(?:ass|ssa)$/i.test(ext)) {
        let inEvents = false,
            fields = [
                'layer',
                'start',
                'end',
                'style',
                'name',
                'marginl',
                'marginr',
                'marginv',
                'effect',
                'text',
            ];
        for (const line of lines) {
            if (/^\s*\[/.test(line)) inEvents = /^\s*\[Events\]\s*$/i.test(line);
            if (!inEvents) continue;
            const record = /^\s*(Format|Dialogue|Comment)\s*:\s*(.*)$/i.exec(line);
            if (!record) continue;
            const type = record[1].toLowerCase();
            const values = record[2].split(',');
            if (type === 'format') {
                fields = values.map((value) => value.trim().toLowerCase());
                continue;
            }
            const column = fields.indexOf('text');
            if (column >= 0 && values.length >= fields.length)
                values.splice(
                    column,
                    values.length - fields.length + 1,
                    values.slice(column, values.length - (fields.length - column - 1)).join(',')
                );
            let drawing = false,
                hasDrawing = false,
                dialogue = '';
            for (const part of (values[column] || '').match(/\{[^}]*\}|[^{}]+|[{}]/g) || []) {
                if (/^\{[^}]*\}$/.test(part)) {
                    for (const tag of part.matchAll(/\\p(\d+)(?=\D|$)/gi)) drawing = Number(tag[1]) > 0;
                } else if (drawing) hasDrawing ||= !!part.trim();
                else dialogue += part;
            }
            dialogue = dialogue.replace(/\\[Nnh]/g, ' ').trim();
            const style = (values[fields.indexOf('style')] || '').trim();
            const kind =
                type === 'comment'
                    ? 'comment'
                    : !dialogue
                      ? hasDrawing
                          ? 'drawing'
                          : 'empty'
                      : /^(?:signs?|typeset(?:ting)?|credits?|招牌|特效)(?:$|[ _-])/i.test(style)
                        ? 'typeset'
                        : 'dialogue';
            const validFields = ['start', 'end', 'text'].every(
                (name) => fields.indexOf(name) >= 0 && fields.indexOf(name) === fields.lastIndexOf(name)
            );
            yield {
                kind,
                danmaku: danmakuLabel(style),
                scrolling: horizontalScroll(values[column], style),
                dialogue,
                start: values[fields.indexOf('start')],
                end: values[fields.indexOf('end')],
                malformed: !validFields || values.length !== fields.length,
            };
        }
        return;
    }
    let ignore = false,
        cue = null;
    for (const line of [...lines, '']) {
        if (!line.trim()) {
            if (cue) yield cue;
            cue = null;
            ignore = false;
            continue;
        }
        if (!cue && ext === 'vtt' && /^(?:NOTE(?:[ \t]|$)|STYLE\s*$|REGION\s*$)/.test(line)) ignore = true;
        if (ignore) continue;
        if (cue) {
            cue.dialogue += (cue.dialogue ? '\n' : '') + line.replace(/<[^>]*>/g, '').trim();
            continue;
        }
        if (line.includes('-->')) {
            const time = /^\s*(\S+)[ \t]+-->[ \t]+(\S+)(?:[ \t]+[^\r\n]*)?\s*$/.exec(line);
            cue = { kind: 'cue', dialogue: '', start: time?.[1], end: time?.[2], malformed: !time };
        }
    }
}

function subtitleSearchNames(parsed) {
    const names = [parsed.query, ...(parsed.aliases || [])]
        .map((name) => subtitleQueryTitle(name, parsed.year))
        .filter(Boolean);
    const unique = names.filter(
        (name, index) => names.findIndex((other) => titleKey(other) === titleKey(name)) === index
    );
    // Include an original Japanese title before spending the budget on regional Chinese variants.
    const japanese = unique.find((name) => /[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(name));
    const latin = unique.find(
        (name) =>
            /\p{Script=Latin}/u.test(name) &&
            !/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(name)
    );
    const theatrical =
        !parsed.tv &&
        unique
            .map(mediaTheatricalQuery)
            .find((name, index) => name && titleKey(name) !== titleKey(unique[index]));
    return [...new Set([unique[0], theatrical, japanese, latin, ...unique].filter(Boolean))].slice(0, 3);
}
function subtitleSeasonSearchNames(parsed) {
    const names = [...new Set(subtitleSeasonTitles(parsed))];
    const first = names[0];
    const other = names.find(
        (name) => name !== first && /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Latin}]/u.test(name)
    );
    return [first, other].filter(Boolean);
}

function subtitleEpisodeName(name, parsed) {
    const stem = String(name || '')
        .normalize('NFKC')
        .replace(/[【】]/g, (value) => (value === '【' ? '[' : ']'))
        .replace(/\.(?:srt|ass|ssa|vtt|zip|rar)$/i, '');
    const named = parseMediaName(stem + '.srt');
    const markers = [
        ...stem.matchAll(
            /(?:^|[^a-z0-9])SE?(\d{1,2})(?:[ ._-]*E[ ._-]*|[ ._-]+(?:EP?[ ._-]*)?)(\d{1,3})(?!\d)/gi
        ),
        ...stem.matchAll(/(?:^|[^a-z0-9])(\d{1,2})x(\d{1,3})(?!\d)/gi),
    ];
    const numbering = stem.split(
        new RegExp(
            MEDIA_RESOLUTION_BOUNDARY +
                '|(?:^|[ ._\\[(-])(?:BluRay|BDRip|WEB[ ._-]?(?:DL|Rip)|REMUX|HDTV|x26[45]|h[ ._-]?26[45]|HEVC|AVC|DTS|AAC|AC3)(?=$|[ ._\\])&+-])',
            'i'
        )
    )[0];
    const hashEpisodes = [
        ...numbering
            .split(/[「『]/, 1)[0]
            .matchAll(
                /(?:^|[ ._\[(-])#\s*(\d{1,3})(?:v\d+)?(?:[ ._]*[-~][ ._]*(\d{1,3})(?:v\d+)?)?(?=$|[ ._\])~-])/gi
            ),
    ];
    const numbered =
        stem.match(/第\s*(\d{1,3})\s*[集话話]/) ||
        stem.match(/(?:^|[ ._\[\]-])(?:EP?|Episode)[ ._-]*(\d{1,3})(?:v\d+)?(?=$|[ ._\]「『(])/i) ||
        hashEpisodes[0] ||
        stem.match(/\[(\d{1,3})(?:v\d+)?(?:[ ._-]+end)?\]/i) ||
        [...numbering.matchAll(/(?:^|[ ._-]+)(\d{1,3})(?:v\d+)?(?=$|[ ._\]「『(])/gi)].at(-1);
    const marker = markers[0];
    // [Group][Title_2nd][01] releases sometimes misspell 2nd as 2rd.
    const ordinal =
        !marker && named.season == null && numbered?.[0].startsWith('[')
            ? stem
                  .slice(0, numbered.index)
                  .match(/^(?:\[[^\]]+\])?\[([^\]]+?)[ ._-]+(1st|2nd|2rd|3rd|[4-9]th)\]$/i)
            : null;
    const sourceSeason = marker ? Number(marker[1]) : ordinal ? parseInt(ordinal[2], 10) : named.season;
    let season = sourceSeason;
    const episode = marker ? Number(marker[2]) : numbered ? Number(numbered[1]) : named.episode;
    let title = marker ? stem.slice(0, marker.index) : numbered ? stem.slice(0, numbered.index) : '';
    const withoutGroup = title.replace(/^\s*\[[^\]]+\][ ._-]*/, '').trim();
    if (ordinal) title = ordinal[1];
    else if (withoutGroup && !withoutGroup.startsWith('[')) title = withoutGroup;
    else if (title.includes('[')) title = named.query;
    title = title
        .replace(
            /(?:[ ._-]*(?:S\d{1,2}|Season[ ._-]*\d{1,2}|第\s*[零〇一二两三四五六七八九十\d]+\s*季))[ ._-]*$/i,
            ''
        )
        .replace(/^[ ._\[\]-]+|[ ._\[\]-]+$/g, '')
        .trim();
    // Keep the chapter for the work check when a season tag appears before it.
    if (!marker && sourceSeason != null && /^[ ._]*-[ ._]+\d/.test(numbered?.[0] || ''))
        title = title.replace(/([ ._-])(?:S|Season[ ._-]*)\d{1,2}[ ._]+(?=\p{L})/iu, '$1');
    const seriesTitle = mediaSeriesSearchTitle(title);
    if (seriesTitle?.season === season) title = seriesTitle.query;
    const aliases = new Set([parsed.query, ...(parsed.aliases || [])].filter(Boolean).map(subtitleTitleKey));
    const seasons = (parsed.seasons || []).filter((item) => item.season_number > 0);
    if (season == null && episode != null && parsed.workResolved && title) {
        const releaseTitle = subtitleTitleKey(subtitleReleaseChapter(parsed));
        const subtitleTitle = subtitleTitleKey(title);
        const titleSeasons = seasons.filter((item) =>
            subtitleSeasonTitles(parsed, item.season_number).some(
                (name) => subtitleTitleKey(name) === subtitleTitle
            )
        );
        if (titleSeasons.length === 1) season = titleSeasons[0].season_number;
        if (season == null && releaseTitle && releaseTitle === subtitleTitle) season = parsed.season;
        const suffix = title.match(/^(.*?)[ ._-]*(\d{1,2}|VIII|VII|VI|IV|IX|III|II|V|X|I)$/i);
        const roman = { I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6, VII: 7, VIII: 8, IX: 9, X: 10 };
        const number =
            suffix && (/^\d+$/.test(suffix[2]) ? Number(suffix[2]) : roman[suffix[2].toUpperCase()]);
        if (
            season == null &&
            !aliases.has(subtitleTitleKey(title)) &&
            suffix &&
            aliases.has(subtitleTitleKey(suffix[1])) &&
            seasons.some((item) => item.season_number === number)
        ) {
            season = number;
            title = suffix[1].trim();
        } else if (season == null) {
            const matches = seasons.filter((item) => {
                const label = subtitleTitleKey(item.name);
                if (!label || /^(?:season\d+|第[零〇一二两三四五六七八九十\d]+季)$/i.test(label))
                    return false;
                return aliases.has(subtitleTitleKey(title))
                    ? seasons.length === 1
                    : [...aliases].some((alias) => subtitleTitleKey(title) === alias + label);
            });
            if (matches.length === 1) season = matches[0].season_number;
            if (season == null && seasons.length === 1 && aliases.has(subtitleTitleKey(title)))
                season = seasons[0].season_number;
        }
    }
    const episodeAt = marker
        ? marker.index + marker[0].lastIndexOf(marker[2])
        : numbered
          ? numbered.index + numbered[0].indexOf(numbered[1])
          : -1;
    const pattern =
        episodeAt < 0
            ? stem
            : stem.slice(0, episodeAt) +
              '{episode}' +
              stem
                  .slice(episodeAt + (marker ? marker[2] : numbered[1]).length)
                  .replace(/「[^」]*」|『[^』]*』/g, '{episodeTitle}');
    return { stem, named, markers, hashEpisodes, sourceSeason, season, episode, title, pattern };
}
function subtitleEpisodeRange(parsed) {
    if (!parsed || parsed.episode == null) return null;
    const start = Number(parsed.episode),
        end = Number(parsed.endEpisode ?? parsed.episode);
    if (!Number.isInteger(start) || !Number.isInteger(end) || end < start) return null;
    return { start, end };
}
/** Keys a user-confirmed mapping by work ID and the original release filename stem. */
function subtitleEpisodeMappingKey(detail, parsed) {
    if (!parsed.tv || !parsed.workResolved || !parsed.tmdbId || detail.sourceSeason != null || !detail.title)
        return null;
    return JSON.stringify([String(parsed.tmdbId), detail.stem.toLowerCase()]);
}
/** Saves a manual assignment after a verified upload for the same work and filename. */
function rememberSubtitleEpisodeMapping(name, parsed) {
    const detail = subtitleEpisodeName(name, parsed);
    const key = subtitleEpisodeMappingKey(detail, parsed);
    const range = subtitleEpisodeRange(parsed);
    if (
        !key ||
        parsed.season == null ||
        !range ||
        range.start !== range.end ||
        detail.episode == null ||
        !subtitleWorkIdentity(parsed, [], name).titleMatched ||
        subtitleEpisodeIdentity(name, parsed).matched
    )
        return;
    const mappings = new Map(GM_getValue(SUBTITLE_EPISODE_MAPPING_KEY, []));
    mappings.delete(key);
    mappings.set(key, [parsed.season, range.start]);
    evict(mappings, 300);
    GM_setValue(SUBTITLE_EPISODE_MAPPING_KEY, [...mappings]);
}
/** Resolves the release's numbering without changing the numbers read from the filename. */
function subtitleEpisodeIdentity(name, parsed, seasonContext = null) {
    return resolveSubtitleEpisode(subtitleEpisodeName(name, parsed), parsed, seasonContext);
}
/** Applies numbering rules to parsed filename evidence. */
function resolveSubtitleEpisode(detail, parsed, seasonContext) {
    const {
        stem,
        named,
        markers,
        hashEpisodes,
        title,
        pattern,
        sourceSeason,
        episode: sourceEpisode,
    } = detail;
    let season = sourceSeason ?? seasonContext ?? detail.season,
        episode = sourceEpisode,
        evidence = sourceSeason != null ? 'filename' : seasonContext != null ? 'context' : 'inferred';
    const targetRange = subtitleEpisodeRange(parsed),
        sourceEndEpisode = named.endEpisode ?? sourceEpisode,
        exactRange = !!targetRange && episode === targetRange.start && sourceEndEpisode === targetRange.end;
    const multiple =
        markers.some(
            (mark) =>
                Number(mark[1]) !== season ||
                Number(mark[2]) !== episode ||
                (!exactRange &&
                    /^(?:[ ._-]*E\d|[ ._-]*[-~][ ._-]*(?:EP?)?\d)/i.test(
                        stem.slice(mark.index + mark[0].length)
                    ))
        ) ||
        hashEpisodes.some((match) => Number(match[1]) !== sourceEpisode || match[2] != null) ||
        (!exactRange && /(?:^|[ ._\[(])\d{1,3}[ ._]*[-~][ ._]*(?:EP?)?\d{1,3}(?!\d)/i.test(stem)) ||
        (named.endEpisode != null && named.endEpisode !== episode && !exactRange);
    const seasonTags = mediaSeasonNumbers(stem);
    const result = (matched, conflict) => ({
        matched,
        conflict,
        season,
        episode,
        endEpisode: sourceEndEpisode == null ? null : sourceEndEpisode + (episode - sourceEpisode),
        sourceSeason,
        sourceEpisode,
        evidence,
        title,
        pattern,
    });
    if (
        multiple ||
        seasonTags.size > 1 ||
        [...seasonTags].some((number) => season != null && number !== season) ||
        (parsed.tv && parsed.season > 0 && named.standalone && !markers.length)
    )
        return result(false, true);
    if (sourceSeason != null && seasonContext != null && sourceSeason !== seasonContext)
        return result(false, true);
    const mappingKey =
        sourceEpisode != null &&
        sourceEndEpisode === sourceEpisode &&
        subtitleEpisodeMappingKey(detail, parsed);
    const known = mappingKey && SUBTITLE_RELEASE_EPISODE_MAP[parsed.tmdbId];
    const recognized =
        known && subtitleTitleKey(known.title) === subtitleTitleKey(title) && known.episode === sourceEpisode;
    const mappedEpisode =
        (recognized && known.target) ||
        (mappingKey &&
            GM_getValue(SUBTITLE_EPISODE_MAPPING_KEY, []).find(([key]) => key === mappingKey)?.[1]);
    if (mappedEpisode) {
        [season, episode] = mappedEpisode;
        evidence = recognized ? 'release-mapping' : 'manual-mapping';
    }
    if (season != null && parsed.season != null && season !== parsed.season) return result(false, true);
    if (episode == null) return result(false, false);
    const seasons = parsed.seasons || [];
    if (season == null) {
        // Absolute numbering needs every preceding season's verified episode count.
        const regular = seasons
            .filter((item) => item.season_number > 0)
            .sort((a, b) => a.season_number - b.season_number);
        const index = regular.findIndex((item) => item.season_number === parsed.season);
        const complete =
            index >= 0 &&
            regular
                .slice(0, index + 1)
                .every(
                    (item, position) =>
                        item.season_number === position + 1 &&
                        Number.isInteger(item.episode_count) &&
                        item.episode_count > 0
                );
        if (complete) {
            const offset = regular.slice(0, index).reduce((sum, item) => sum + item.episode_count, 0);
            if (episode <= offset || episode > offset + regular[index].episode_count)
                return result(false, false);
            season = parsed.season;
            episode -= offset;
            evidence = 'absolute';
        }
    } else if (!mappedEpisode && sourceEndEpisode === sourceEpisode) {
        const mapped = mediaMapAbsoluteSeasonEpisode(seasons, season, episode);
        if (mapped) {
            episode = mapped.episode;
            evidence = 'absolute';
        }
    }
    const candidateEndEpisode = sourceEndEpisode + (episode - sourceEpisode);
    const matched =
        parsed.tv &&
        parsed.season != null &&
        targetRange &&
        season === parsed.season &&
        episode === targetRange.start &&
        candidateEndEpisode === targetRange.end &&
        !multiple;
    return result(
        matched,
        (season != null &&
            parsed.season != null &&
            (season !== parsed.season || episode !== parsed.episode)) ||
            (!!targetRange && candidateEndEpisode !== targetRange.end)
    );
}
/** Matches a package member using the same numbering as standalone search results. */
function subtitleArchiveEpisodeMatch(
    name,
    parsed,
    {
        fields = [],
        season = null,
        path = '',
        selectedSeason = false,
        trustedWork = false,
        sameVideo = false,
    } = {}
) {
    const folders = path.replace(/\\/g, '/').split('/').slice(0, -1);
    // A parent may label a multi-season bundle. A single-season subfolder supplies member context.
    const folderSeasons = new Set(folders.map(mediaSeasonNumber).filter((number) => number != null));
    const numbering = subtitleEpisodeName(name, parsed);
    // The member season takes precedence over the scope of the selected videos.
    if (
        numbering.sourceSeason != null &&
        numbering.episode != null &&
        numbering.sourceSeason !== parsed.season
    )
        return {
            matched: false,
            outOfScope: true,
            sourceSeason: numbering.sourceSeason,
            sourceEpisode: numbering.episode,
            season: parsed.season,
            episode: parsed.episode,
        };
    const generic =
        !numbering.title ||
        /^(?:subtitles?|字幕|中文|简中|繁中|chs|cht|zh(?:[-_. ]?(?:cn|tw))?)[ ._-]*$/i.test(numbering.title);
    const work = subtitleWorkIdentity(parsed, generic ? fields : [], name);
    const packageMatched =
        trustedWork ||
        fields.some((field) => {
            const title = String(field)
                .replace(/\.(?:zip|rar)$/i, '')
                .replace(/(?:^|[ ._-])(?:TV[ ._-]*)?\d{1,3}\s*[-~]\s*\d{1,3}(?=$|[ ._-]).*$/i, '');
            return subtitleWorkIdentity(parsed, [], title).titleMatched;
        });
    const hasWork = !work.hardMismatch && (sameVideo || work.titleMatched || (generic && packageMatched));
    const spansSeasons = new Set(fields.flatMap((field) => [...mediaSeasonNumbers(field)])).size > 1;
    const fractionalSeason =
        spansSeasons && /(?:^|[ ._\[-])S\d{1,2}\.\d\s+(?:-\s+)?\p{L}/iu.test(numbering.stem);
    if (fractionalSeason) return { matched: false, outOfScope: true };
    const context = folderSeasons.values().next().value ?? season;
    const numbers = resolveSubtitleEpisode(
        numbering,
        parsed,
        context ?? (generic && selectedSeason && !spansSeasons && parsed.season > 0 ? parsed.season : null)
    );
    const folderMismatch =
        folderSeasons.size > 1 ||
        (folderSeasons.size === 1 && season != null && context !== season) ||
        folders.some(
            (folder) =>
                /^(?:extras?|bonus|特典|花絮)$/i.test(folder) ||
                (parsed.season !== 0 && /^(?:specials?|特别篇|特別篇)$/i.test(folder))
        );
    const matched = !folderMismatch && numbers.matched && hasWork;
    return {
        ...numbers,
        matched,
        generic,
        needsIdentity: !folderMismatch && numbers.matched && generic && !hasWork && !work.hardMismatch,
        outOfScope:
            hasWork &&
            (folderMismatch ||
                (numbers.conflict &&
                    numbers.sourceEpisode != null &&
                    (parsed.season > 0 || numbers.evidence !== 'inferred'))),
        workReason: work.hardMismatch ? work.matchReason : !generic && !hasWork ? work.matchReason : '',
    };
}
function exactSubtitleEpisode(name, parsed) {
    return subtitleEpisodeIdentity(name, parsed).matched;
}
function subtitleReleaseEpisodeMatch(node, parsed, name) {
    const targetRange = subtitleEpisodeRange(parsed);
    if (!parsed.tv || parsed.season == null || !targetRange) return false;
    for (const video of [node?.originalName, node?.name]) {
        if (!video || !/^\s*\[[^\]]+\]\s*\[[^\]]+\]\s*\[\d{1,3}(?:v\d+)?\]/i.test(video)) continue;
        if (mediaSubtitleSuffix(video, name) === null) continue;
        const source = parseMediaName(video);
        const sourceRange = subtitleEpisodeRange(source);
        if (
            source.query &&
            sourceRange?.start === targetRange.start &&
            sourceRange.end === targetRange.end &&
            (source.season == null || source.season === parsed.season) &&
            (!source.year || !parsed.year || source.year === String(parsed.year))
        )
            return true;
    }
    return false;
}
/** Uses the video stem when a matched Thunder candidate lacks a usable subtitle name. */
function subtitleCandidateUploadName(row, candidate, name, ext) {
    if (candidate.fingerprint) {
        const language = ['zh-cn', 'zh-tw', 'zh', 'en', 'ja'].includes(candidate.language)
            ? candidate.language
            : 'zh';
        return subtitleUploadName(mediaStem(row.node.name) + '.' + language + '.' + ext, ext);
    }
    try {
        return subtitleUploadName(name, ext);
    } catch (error) {
        if (
            candidate.source !== '迅雷' ||
            !candidate.titleMatched ||
            candidate.hardMismatch ||
            candidate.opaque ||
            !['srt', 'ass', 'ssa', 'vtt'].includes(ext) ||
            candidate.ext !== ext
        )
            throw error;
        if (row.parsed?.tv) {
            if (!exactSubtitleEpisode(candidate.embeddedVideoName || candidate.name, row.parsed)) throw error;
        } else if (
            !row.parsed?.workResolved ||
            name !== candidate.name ||
            typeof name !== 'string' ||
            !name.replace(/[.\s]+$/, '') ||
            (name.includes('.') && !name.trimEnd().endsWith('.'))
        ) {
            throw error;
        }
        return subtitleUploadName(mediaStem(row.node.name) + '.' + ext, ext);
    }
}
function subtitleUploadName(name, ext) {
    if (typeof name !== 'string' || !name.trim()) throw new Error('来源未提供字幕原名，待处理');
    if (
        name !== name.trim() ||
        name.length >= 256 ||
        /[\\\/:*?"<>|\x00-\x1f\x7f]/.test(name) ||
        /^\.+|^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])\s*\./i.test(name) ||
        !/\.(?:srt|ass|ssa|vtt)$/i.test(name) ||
        name.split('.').at(-1).toLowerCase() !== ext
    )
        throw new Error('字幕原名不可用或扩展名与正文格式不符，待处理');
    return name;
}
/** Reports whether a direct subtitle can use its planned name in the video directory. */
function subtitleCandidateNameIssue(row, candidate) {
    const formatIssue = subtitleCandidateFormatIssue(candidate);
    if (formatIssue) return formatIssue;
    if (!candidate || isSubtitleArchive(candidate.ext)) return '';
    try {
        const name = subtitleCandidateUploadName(row, candidate, candidate.name, candidate.ext);
        return row.siblingNames?.has(name.toLowerCase()) ? '目标目录已有同名项目，待处理：' + name : '';
    } catch (error) {
        return error.message;
    }
}

function subtitleLanguageMatch(name, wanted) {
    const info = subtitleFileInfo(name);
    return wanted
        .split(',')
        .some((language) =>
            language === 'en'
                ? info.language === 'en' || info.bilingual
                : language === 'zh'
                  ? info.language.startsWith('zh')
                  : info.language === language
        );
}
/** Resolution and codec alone do not identify the video edition. */
function subtitleReleaseMatches(row, name) {
    if (!name) return false;
    const source = (value) =>
        value
            ?.match(/blu[ .-]?ray|bdrip|webrip|web[ ._-]?dl|remux|hdtv|dvd[ .-]?rip/i)?.[0]
            .toLowerCase()
            .replace(/[ ._-]/g, '');
    const original = row.node.originalName || row.node.name;
    const group = (value) =>
        subtitleTeam(value) ||
        value
            ?.match(/(?:x26[45]|HEVC|AVC|FLAC[\d.]*|AAC[\d.]*)-([a-z][a-z\d]+)(?:\.[^.]+)*$/i)?.[1]
            .toLowerCase();
    const a = source(original),
        b = source(name),
        release = group(original);
    if (a && b && a !== b) return false;
    const other = group(name);
    if (release && other) return release === other;
    return !!a && a === b;
}
function selectSubtitleCandidate(row, language) {
    const wanted = language.split(',');
    const scored = (row.candidates || [])
        .filter((candidate) => !subtitleCandidateFormatIssue(candidate))
        .map((candidate) => {
            const editionMismatch =
                row.parsed && subtitleNetworkEditionMismatch(row.parsed, [candidate.name, candidate.release]);
            const lang =
                wanted.includes(candidate.language) ||
                wanted.some((value) => subtitleLanguageMatch(candidate.name, value));
            const identity = candidate.identityMatched || candidate.titleMatched || candidate.aiAccepted;
            const reliable =
                !candidate.downloadFailed &&
                !candidate.hardMismatch &&
                !!identity &&
                lang &&
                !editionMismatch;
            return {
                candidate,
                reliable,
                score: subtitleScore(row, candidate, language),
                identity: Number(!!candidate.identityMatched),
            };
        })
        .sort(
            (a, b) =>
                Number(!!a.candidate.opaque) - Number(!!b.candidate.opaque) ||
                Number(b.reliable) - Number(a.reliable) ||
                b.score - a.score ||
                b.identity - a.identity
        );
    row.candidates = scored.map((item) => item.candidate);
    row.autoCandidates = scored.filter((item) => item.reliable).map((item) => item.candidate);
    row.selectedCandidate =
        row.autoCandidates.find(
            (candidate) => !candidate.opaque && !subtitleCandidateNameIssue(row, candidate)
        ) ||
        row.autoCandidates[0] ||
        null;
    row.aiSuggested = !!row.selectedCandidate?.aiAccepted;
}

function subtitleAICandidate(result, row, language, onReject = () => {}) {
    const deny = (reason) => {
        onReject(reason);
        return null;
    };
    if (
        !Number.isInteger(result?.index) ||
        !Number.isFinite(result.confidence) ||
        result.confidence < 0.9 ||
        result.confidence > 1
    )
        return deny('未指定候选或置信度不足 90%');
    const candidate = row.candidates?.[result.index];
    if (!candidate) return deny('候选编号不在列表中');
    const formatIssue = subtitleCandidateFormatIssue(candidate);
    if (formatIssue) return deny(formatIssue);
    if (candidate.hardMismatch || candidate.downloadFailed) return deny('候选已有冲突或下载失败');
    if (candidate.mainTitleFallback || candidate.opaque)
        return deny('仅主名搜索或来源文件名不含可识别片名，需要手动确认');
    const parsed = row.parsed,
        identity = candidate.workIdentity,
        targetRange = subtitleEpisodeRange(parsed);
    const match = subtitleWorkIdentity(parsed, [candidate.release], candidate.name || '');
    if (match.hardMismatch) return deny(match.matchReason || '作品信息冲突');
    if (subtitleNetworkEditionMismatch(parsed, [candidate.name, candidate.release]))
        return deny('网络版不能作为电影版字幕');
    if (identity) {
        if (
            !!identity.tv !== !!parsed.tv ||
            (parsed.tmdbId && identity.tmdbId && String(parsed.tmdbId) !== String(identity.tmdbId))
        )
            return deny('类型或 TMDB 编号冲突');
        if (!parsed.tv && parsed.year && identity.year && String(parsed.year) !== String(identity.year))
            return deny('年份冲突');
    }
    const episodes = [candidate.name, candidate.release]
        .filter(Boolean)
        .map((name) => subtitleEpisodeIdentity(name, parsed));
    if (parsed.tv) {
        if (parsed.season == null || !targetRange) return deny('目标季集不完整');
        if (
            identity &&
            (Number(identity.season) !== parsed.season ||
                ![targetRange.start, targetRange.end].includes(Number(identity.episode)))
        )
            return deny('接口季集冲突');
        if (
            (!episodes.some((episode) => episode.matched) && !identity) ||
            episodes.some((episode) => episode.conflict)
        )
            return deny('字幕缺少准确季集或季集冲突');
        const sameWorkId =
            parsed.tmdbId && identity?.tmdbId && String(parsed.tmdbId) === String(identity.tmdbId);
        if (
            !sameWorkId &&
            !match.titleMatched &&
            !subtitleWorkIdentity(parsed, [], candidate.release).titleMatched
        )
            return deny('季集号相同，但缺少可核对的作品名称或编号');
    } else if (episodes.some((episode) => episode.season != null && episode.episode != null))
        return deny('电影候选含剧集季集编号');
    const wanted = language.split(',');
    const languageMatch =
        wanted.includes(candidate.language) ||
        (candidate.bilingual && wanted.some((value) => value.startsWith('zh'))) ||
        wanted.some((value) => subtitleLanguageMatch(candidate.name || '', value));
    if (!languageMatch) return deny('字幕语言未确认或不符合所选语言');
    return candidate;
}
function createSubtitleReviewer(ai, language, log = () => {}, check = () => {}) {
    let parseFailures = 0,
        disabled = false;
    const decisions = new Map(),
        pending = new Map();
    const familyKey = (row, candidate) => {
        const parsed = row.parsed;
        const pattern = (name) => (parsed.tv ? subtitleEpisodeIdentity(name, parsed).pattern : name);
        return JSON.stringify([
            parsed.tmdbId || '',
            titleKey(parsed.query),
            parsed.year || '',
            !!parsed.tv,
            parsed.season,
            parsed.aliases || [],
            language,
            candidate.source,
            pattern(candidate.name),
            pattern(candidate.release),
            candidate.ext,
            candidate.language,
            !!candidate.bilingual,
            candidate.workIdentity || null,
        ]);
    };
    const applyDecisions = (row, found) => {
        let reused = 0;
        const rejected = new Set();
        for (const candidate of found) {
            const decision = decisions.get(familyKey(row, candidate));
            if (!decision || candidate.titleMatched || candidate.identityMatched || candidate.aiAccepted)
                continue;
            if (decision.state === 'rejected') {
                rejected.add(candidate);
                log('AI 排除候选', `${row.node.name} · ${candidate.name} · ${decision.reason}`);
            } else if (decision.state === 'accepted') {
                const accepted = subtitleAICandidate(
                    { index: row.candidates.indexOf(candidate), confidence: decision.confidence },
                    row,
                    language,
                    (reason) => {
                        candidate.matchReason = reason;
                        log('AI 建议未采用', `${row.node.name} · ${candidate.name} · ${reason}`);
                    }
                );
                if (accepted) {
                    accepted.aiAccepted = true;
                    accepted.matchReason = '';
                    reused++;
                }
            }
        }
        row.candidates = row.candidates.filter((candidate) => !rejected.has(candidate));
        selectSubtitleCandidate(row, language);
        return reused;
    };
    return async (row, found, verify = check) => {
        verify();
        const cached = applyDecisions(row, found);
        if (row.selectedCandidate) {
            if (cached)
                log(
                    'AI 命名复用',
                    `${row.node.name} · 同作品、同季、同命名格式 · ${cached} 份候选通过逐集核验`
                );
            return;
        }
        if (disabled) return;
        const candidates = new Map();
        for (const candidate of found) {
            if (
                candidate.opaque ||
                candidate.hardMismatch ||
                candidate.detailError ||
                candidate.mainTitleFallback ||
                candidate.downloadFailed
            )
                continue;
            if (
                row.parsed.tv &&
                !subtitleAICandidate(
                    { index: row.candidates.indexOf(candidate), confidence: 1 },
                    row,
                    language,
                    (reason) => {
                        candidate.matchReason = reason;
                    }
                )
            )
                continue;
            candidates.set(familyKey(row, candidate), candidate);
        }
        const fresh = [...candidates].filter(([key]) => !decisions.has(key) && !pending.has(key));
        const tasks = new Set([...candidates.keys()].map((key) => pending.get(key)).filter(Boolean));
        for (let offset = 0; offset < fresh.length; offset += 20) {
            const batch = fresh.slice(offset, offset + 20);
            const task = Promise.resolve()
                .then(async () => {
                    verify();
                    if (disabled) return;
                    log(
                        'AI 候选判断',
                        `${row.node.name} · 合并 ${batch.length} 种命名格式，后续同季集数复用`
                    );
                    try {
                        const samples = batch.map(([, candidate], index) => {
                            const episode = subtitleEpisodeIdentity(candidate.name, row.parsed);
                            return {
                                index,
                                name: String(candidate.name || '').slice(0, 200),
                                ...(candidate.release && candidate.release !== candidate.name
                                    ? { release: String(candidate.release).slice(0, 120) }
                                    : {}),
                                ...(candidate.language ? { language: candidate.language } : {}),
                                ...(candidate.bilingual ? { bilingual: true } : {}),
                                ...(episode.season != null ? { season: episode.season } : {}),
                                ...(episode.episode != null ? { episode: episode.episode } : {}),
                            };
                        });
                        const result = await ai.disambiguateSubtitle({
                            work: {
                                title: row.parsed.query,
                                aliases: [...new Set(row.parsed.aliases || [])]
                                    .filter(
                                        (alias) =>
                                            String(alias).normalize('NFKC').trim().toLowerCase() !==
                                            String(row.parsed.query).normalize('NFKC').trim().toLowerCase()
                                    )
                                    .slice(0, 8)
                                    .map((alias) => String(alias).slice(0, 80)),
                                ...(row.parsed.year ? { year: row.parsed.year } : {}),
                                tv: !!row.parsed.tv,
                                ...(row.parsed.season != null ? { season: row.parsed.season } : {}),
                                ...(row.parsed.episode != null ? { episode: row.parsed.episode } : {}),
                            },
                            candidates: samples,
                        });
                        verify();
                        parseFailures = 0;
                        for (const [key] of batch) decisions.set(key, { state: 'unknown' });
                        if (
                            Number.isInteger(result?.index) &&
                            batch[result.index] &&
                            Number.isFinite(result.confidence) &&
                            result.confidence >= 0.9 &&
                            result.confidence <= 1
                        ) {
                            const [key] = batch[result.index];
                            decisions.set(key, { state: 'accepted', confidence: result.confidence });
                        }
                        log(
                            'AI 判断依据',
                            `${row.node.name} · index=${result?.index ?? '无'} · confidence=${result?.confidence ?? '无'} · ${String(result?.reason || '未提供依据').slice(0, 300)}`
                        );
                        for (const item of Array.isArray(result?.rejected) ? result.rejected : []) {
                            if (
                                !Number.isInteger(item?.index) ||
                                item.index === result.index ||
                                !batch[item.index] ||
                                !Number.isFinite(item.confidence) ||
                                item.confidence < 0.9 ||
                                item.confidence > 1 ||
                                typeof item.reason !== 'string' ||
                                !item.reason.trim()
                            )
                                continue;
                            const [key, excluded] = batch[item.index];
                            if (excluded.identityMatched || excluded.titleMatched || excluded.aiAccepted)
                                continue;
                            decisions.set(key, { state: 'rejected', reason: item.reason.slice(0, 200) });
                        }
                    } catch (error) {
                        verify();
                        if (error.stop) throw error;
                        for (const [key] of batch) decisions.set(key, { state: 'unknown' });
                        log('AI 字幕建议', `${row.node.name} · 判断失败：${error.message}；继续其他来源`);
                        parseFailures = error.aiParse ? parseFailures + 1 : 0;
                        if (parseFailures >= 2) {
                            disabled = true;
                            log('AI 字幕建议', '连续两次解析失败，本批剩余 AI 判断已停用');
                        }
                    }
                })
                .finally(() => {
                    for (const [key] of batch) pending.delete(key);
                });
            for (const [key] of batch) pending.set(key, task);
            tasks.add(task);
        }
        const outcomes = await Promise.allSettled(tasks);
        const failure = outcomes.find((outcome) => outcome.status === 'rejected');
        if (failure) throw failure.reason;
        verify();
        const accepted = applyDecisions(row, found);
        if (accepted) log('AI 字幕建议', `${row.node.name} · ${accepted} 份候选通过作品与季集复核`);
    };
}
