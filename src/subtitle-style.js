const SUBTITLE_STYLE_FORMAT = /\.(ass|ssa)$/i;

function subtitleStyleOptions(options = {}) {
    const font = String(options.font || 'Microsoft YaHei')
        .trim()
        .replace(/[\r\n,]/g, ' ');
    const size = Number(options.size);
    const outline = Number(options.outline);
    const shadow = Number(options.shadow);
    const margin = Number(options.margin);
    return {
        font: font || 'Microsoft YaHei',
        size: Number.isFinite(size) ? Math.min(96, Math.max(8, Math.round(size * 10) / 10)) : 20,
        outline: Number.isFinite(outline) ? Math.min(8, Math.max(0, Math.round(outline * 10) / 10)) : 2,
        shadow: Number.isFinite(shadow) ? Math.min(8, Math.max(0, Math.round(shadow * 10) / 10)) : 1,
        margin: Number.isFinite(margin) ? Math.min(300, Math.max(0, Math.round(margin))) : 30,
    };
}

function subtitleDefaultStyleLine(section, options = {}) {
    const value = subtitleStyleOptions(options);
    if (/^v4 styles$/i.test(section))
        return (
            'Style: Default,' +
            [
                value.font,
                value.size,
                16777215,
                16777215,
                0,
                0,
                0,
                0,
                1,
                value.outline,
                value.shadow,
                2,
                20,
                20,
                value.margin,
                0,
                1,
            ].join(',')
        );
    return (
        'Style: Default,' +
        [
            value.font,
            value.size,
            '&H00FFFFFF',
            '&H00FFFFFF',
            '&H00000000',
            '&H64000000',
            0,
            0,
            0,
            0,
            100,
            100,
            0,
            0,
            1,
            value.outline,
            value.shadow,
            2,
            20,
            20,
            value.margin,
            1,
        ].join(',')
    );
}

function subtitleStyleFields(section) {
    return /^v4 styles$/i.test(section)
        ? [
              'name',
              'fontname',
              'fontsize',
              'primarycolour',
              'secondarycolour',
              'tertiarycolour',
              'bold',
              'italic',
              'borderstyle',
              'outline',
              'shadow',
              'alignment',
              'marginl',
              'marginr',
              'marginv',
              'alphalevel',
              'encoding',
          ]
        : [
              'name',
              'fontname',
              'fontsize',
              'primarycolour',
              'secondarycolour',
              'outlinecolour',
              'backcolour',
              'bold',
              'italic',
              'underline',
              'strikeout',
              'scalex',
              'scaley',
              'spacing',
              'angle',
              'borderstyle',
              'outline',
              'shadow',
              'alignment',
              'marginl',
              'marginr',
              'marginv',
              'encoding',
          ];
}

function subtitleStyleStripText(text) {
    let drawing = false;
    let output = '';
    for (const part of String(text).match(/\{[^}]*\}|[^{}]+|[{}]/g) || []) {
        if (/^\{[^}]*\}$/.test(part)) {
            const draw = /\\p(\d+)(?=\D|$)/i.exec(part);
            if (draw) drawing = Number(draw[1]) > 0;
            continue;
        }
        if (!drawing) output += part;
    }
    return output.replace(/[ \t]+$/g, '');
}

function subtitleStyleNormalizeText(text) {
    return subtitleStyleStripText(text).replace(/\{[^}]*\\[^}]*\}/g, '');
}

function resetSubtitleStyle(bytes, ext, options = {}) {
    if (!SUBTITLE_STYLE_FORMAT.test('.' + ext)) throw new Error('默认样式目前只支持 ASS、SSA');
    if (!bytes.length || bytes.length > SUBTITLE_LIMIT) throw new Error('字幕为空或超过 16 MiB');
    const decoded = subtitleDecode(bytes);
    const text = decoded.text;
    const newline = text.match(/\r\n|\n|\r/)?.[0] || '\n';
    const lines = text.replace(/^\uFEFF/, '').split(/\r\n|\n|\r/);
    let section = '',
        styleSection = '',
        eventsSection = false,
        styleWritten = false,
        eventFields = null;
    let changed = 0,
        styleCount = 0,
        drawingRemoved = 0;
    const output = [];
    const emitStyle = () => {
        if (styleWritten || !styleSection) return;
        output.push('Format: ' + subtitleStyleFields(styleSection).join(','));
        output.push(subtitleDefaultStyleLine(styleSection, options));
        styleWritten = true;
    };
    for (const line of lines) {
        const heading = /^\s*\[([^\]]+)\]\s*$/.exec(line);
        if (heading) {
            if (styleSection && !styleWritten) emitStyle();
            section = heading[1].trim();
            styleSection = /^(?:v4\+? styles|v4 styles)$/i.test(section) ? section : '';
            eventsSection = /^events$/i.test(section);
            eventFields = null;
            styleWritten = false;
            output.push(line);
            continue;
        }
        if (styleSection) {
            if (/^\s*Format\s*:/i.test(line)) {
                if (!styleWritten) emitStyle();
                continue;
            }
            if (/^\s*Style\s*:/i.test(line)) {
                styleCount++;
                if (!styleWritten) emitStyle();
                continue;
            }
        }
        if (!eventsSection) {
            output.push(line);
            continue;
        }
        const record = /^(\s*)(Dialogue|Comment)\s*:\s*(.*)$/i.exec(line);
        if (/^\s*Format\s*:/i.test(line)) {
            eventFields = line
                .replace(/^\s*Format\s*:\s*/i, '')
                .split(',')
                .map((value) => value.trim().toLowerCase());
            output.push(line);
            continue;
        }
        if (!record || !eventFields) {
            output.push(line);
            continue;
        }
        const values = record[3].split(','),
            textIndex = eventFields.indexOf('text'),
            styleIndex = eventFields.indexOf('style'),
            effectIndex = eventFields.indexOf('effect');
        if (textIndex < 0 || values.length < eventFields.length) {
            output.push(line);
            continue;
        }
        if (values.length > eventFields.length)
            values.splice(
                textIndex,
                values.length - eventFields.length + 1,
                values.slice(textIndex).join(',')
            );
        const before = values[textIndex];
        const beforeStyle = styleIndex >= 0 ? values[styleIndex] : '';
        const normalized = subtitleStyleNormalizeText(before);
        if (/\\p\s*[1-9]/i.test(before)) drawingRemoved++;
        if (styleIndex >= 0) values[styleIndex] = 'Default';
        if (effectIndex >= 0) values[effectIndex] = '';
        values[textIndex] = normalized;
        if (before !== normalized || (styleIndex >= 0 && beforeStyle !== 'Default')) changed++;
        output.push(record[1] + record[2] + ': ' + values.join(','));
    }
    if (styleSection && !styleWritten) emitStyle();
    if (!styleSection) {
        const eventIndex = output.findIndex((line) => /^\s*\[events\]\s*$/i.test(line));
        if (eventIndex >= 0) {
            output.splice(
                eventIndex,
                0,
                '[V4+ Styles]',
                'Format: ' + subtitleStyleFields('V4+ Styles').join(','),
                subtitleDefaultStyleLine('V4+ Styles', options),
                ''
            );
            styleSection = 'V4+ Styles';
        }
    }
    if (!styleSection) throw new Error('ASS/SSA 缺少 Events 区段');
    const bom = bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf;
    const result = new TextEncoder().encode((bom ? '\uFEFF' : '') + output.join(newline));
    if (result.length > SUBTITLE_LIMIT) throw new Error('处理后的字幕超过 16 MiB');
    return { bytes: result, changed, styleCount, drawingRemoved, options: subtitleStyleOptions(options) };
}
