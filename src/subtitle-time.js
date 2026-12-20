const SUBTITLE_SHIFT_FORMAT = /\.(srt|ass|ssa|vtt)$/i;

function subtitleOffsetMs(ext, seconds) {
    if (!SUBTITLE_SHIFT_FORMAT.test('.' + ext)) throw new Error('只支持 SRT、ASS、SSA、VTT');
    const ass = ext === 'ass' || ext === 'ssa';
    const unit = ass ? 10 : 1;
    const offset = Math.sign(seconds) * Math.round((Math.abs(seconds) * 1000) / unit) * unit;
    if (!Number.isSafeInteger(offset) || !offset)
        throw new Error('请输入有效的非零秒数（' + (ass ? '最小 0.01 秒' : '最小 0.001 秒') + '）');
    return offset;
}

function shiftSubtitleTime(bytes, ext, seconds) {
    const offset = subtitleOffsetMs(ext, seconds);
    const ass = ext === 'ass' || ext === 'ssa';
    if (!bytes.length || bytes.length > SUBTITLE_LIMIT) throw new Error('字幕为空或超过 16 MiB');
    const { text, encoding } = subtitleDecode(bytes);
    const format = (ms, original) => {
        const hours = Math.floor(ms / 3600000);
        const pad = (value, width = 2) => String(value).padStart(width, '0');
        const clock = pad(Math.floor(ms / 60000) % 60) + ':' + pad(Math.floor(ms / 1000) % 60);
        const minuteOnly = ext === 'vtt' && !hours && original.split(':').length === 2;
        const prefix = minuteOnly ? '' : pad(hours, ass ? 1 : 2) + ':';
        const fraction = ass ? pad(Math.floor((ms % 1000) / 10)) : pad(ms % 1000, 3);
        return prefix + clock + (original.includes(',') ? ',' : '.') + fraction;
    };
    const read = (stamp) => {
        const parsed = subtitleTimestamp(stamp, ext);
        const ms = Math.round(parsed.time * 1000);
        if (parsed.issue || !Number.isSafeInteger(ms)) throw new Error('字幕时间轴异常，请检查源文件');
        return ms;
    };
    const shift = (ms) => {
        const result = ms + offset;
        if (!Number.isSafeInteger(result)) throw new Error('偏移后的时间超出范围');
        return result;
    };
    let first,
        count = 0,
        clipped = 0,
        removed = 0;
    const adjust = (start, end) => {
        const before = read(start),
            until = read(end);
        if (until < before) throw new Error('字幕的结束时间早于开始时间');
        const next = shift(before),
            last = shift(until);
        if (last <= 0) {
            removed++;
            return null;
        }
        const from = Math.max(0, next);
        const times = [format(from, start), format(last, end)];
        if (next < 0) clipped++;
        first ??= { before: [start, end], after: times };
        count++;
        return { times, from, last };
    };
    let output;
    if (ass) {
        let inEvents = false;
        let fields = [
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
        const lines = text.split(/(\r\n|\n|\r)/);
        for (let index = 0; index < lines.length; index += 2) {
            const line = lines[index];
            if (/^\s*\[/.test(line)) inEvents = /^\s*\[Events\]\s*$/i.test(line);
            if (!inEvents) continue;
            const match = /^(\s*(Format|Dialogue|Comment|Picture|Sound|Movie|Command)\s*:\s*)(.*)$/i.exec(
                line
            );
            if (!match) continue;
            const values = match[3].split(',');
            if (match[2].toLowerCase() === 'format') {
                fields = values.map((value) => value.trim().toLowerCase());
                continue;
            }
            const start = fields.indexOf('start'),
                end = fields.indexOf('end'),
                content = fields.indexOf('text');
            if (content >= 0 && values.length > fields.length)
                values.splice(
                    content,
                    values.length - fields.length + 1,
                    values.slice(content, values.length - (fields.length - content - 1)).join(',')
                );
            if (
                start < 0 ||
                end < 0 ||
                fields.lastIndexOf('start') !== start ||
                fields.lastIndexOf('end') !== end ||
                values.length !== fields.length
            )
                throw new Error('ASS/SSA 事件缺少有效的时间字段');
            const adjusted = adjust(values[start].trim(), values[end].trim());
            if (!adjusted) {
                lines[index] = '';
                if (index + 1 < lines.length) lines[index + 1] = '';
                continue;
            }
            for (const [field, timestamp] of [
                [start, adjusted.times[0]],
                [end, adjusted.times[1]],
            ])
                values[field] = values[field].replace(/\S+/, timestamp);
            lines[index] = match[1] + values.join(',');
        }
        output = lines.join('');
    } else {
        if (ext === 'vtt' && !/^WEBVTT(?:[ \t\r\n]|$)/.test(text)) throw new Error('WebVTT 缺少文件头');
        const blocks = text.split(/(\r?\n[ \t]*(?:\r?\n[ \t]*)+|\r[ \t]*(?:\r[ \t]*)+)/);
        for (let index = 0; index < blocks.length; index += 2) {
            const lines = blocks[index].split(/(\r\n|\n|\r)/);
            if (ext === 'vtt' && /^(?:WEBVTT|NOTE|STYLE|REGION)(?:[ \t]|$)/.test(lines[0])) continue;
            const stampLine = lines[0].includes('-->') ? 0 : 2;
            if (!lines[stampLine]?.includes('-->')) {
                if (!blocks[index].trim()) continue;
                throw new Error('字幕区块缺少有效时间行');
            }
            const match = /^(\s*)(\S+)([ \t]+-->[ \t]+)(\S+)([ \t].*)?$/.exec(lines[stampLine]);
            if (!match) throw new Error('字幕时间行格式异常');
            const adjusted = adjust(match[2], match[4]);
            if (!adjusted) {
                blocks[index] = '';
                if (index + 1 < blocks.length) blocks[index + 1] = '';
                continue;
            }
            lines[stampLine] = match[1] + adjusted.times[0] + match[3] + adjusted.times[1] + (match[5] || '');
            if (ext === 'vtt')
                for (let part = stampLine + 2; part < lines.length; part += 2)
                    lines[part] = lines[part].replace(/<(\d{2,}:\d{2}(?::\d{2})?\.\d{3})>/g, (_, stamp) => {
                        const ms = shift(read(stamp));
                        return ms <= adjusted.from || ms >= adjusted.last
                            ? ''
                            : '<' + format(ms, stamp) + '>';
                    });
            blocks[index] = lines.join('');
        }
        output = blocks.join('');
    }
    if (!count)
        throw new Error(removed ? '提前后整份字幕都会消失，请减小偏移量' : '没有找到可调整的字幕时间行');
    const bom = encoding !== 'utf-8' || (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf);
    const result = new TextEncoder().encode((bom ? '\uFEFF' : '') + output);
    if (result.length > SUBTITLE_LIMIT) throw new Error('调整后的字幕超过 16 MiB');
    return { bytes: result, seconds: offset / 1000, count, clipped, removed, first };
}
