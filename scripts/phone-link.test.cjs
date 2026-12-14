const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { randomBytes, createDecipheriv, createCipheriv, webcrypto } = require('node:crypto');

function load(extra = {}) {
    const context = vm.createContext({
        crypto: webcrypto,
        URLSearchParams,
        TextEncoder,
        TextDecoder,
        atob,
        btoa,
        window: { fetch },
        ...extra,
    });
    for (const file of ['core', 'works', 'search-engine', 'phone-link'])
        vm.runInContext(fs.readFileSync('src/' + file + '.js', 'utf8'), context);
    return context;
}

test('pairing accepts only private IPv4 addresses and authenticated replies to the current poll', async () => {
    const key = randomBytes(16);
    let stale;
    const api = load({
        GM_xmlhttpRequest({ data, onload }) {
            const input = Buffer.from(data, 'base64');
            const decipher = createDecipheriv('aes-128-gcm', key, input.subarray(0, 12));
            decipher.setAAD(Buffer.from('to-phone'));
            decipher.setAuthTag(input.subarray(-16));
            const request = JSON.parse(
                Buffer.concat([decipher.update(input.subarray(12, -16)), decipher.final()])
            );
            const iv = randomBytes(12);
            const cipher = createCipheriv('aes-128-gcm', key, iv);
            cipher.setAAD(Buffer.from('to-page'));
            const body = JSON.stringify({ seq: request.seq, peer: request.peer, job: { id: 'example' } });
            stale ??= Buffer.concat([iv, cipher.update(body), cipher.final(), cipher.getAuthTag()]).toString(
                'base64'
            );
            onload({ status: 200, responseText: stale });
        },
    });
    const code = ':25678/' + key.toString('base64');
    for (const host of ['8.8.8.8', '192.168.3.999', '127.0.0.1', '10.1.0.1.example.com', '172.32.0.1'])
        assert.throws(() => api.phoneAddress(host + code));
    const poll = await api.phoneChannel('192.168.0.2' + code);
    assert.equal((await poll({ folder: '电影' })).id, 'example');
    await assert.rejects(poll({ folder: '电影' }), /配对不一致/);
});

test('desktop verifies phone candidates again, skips changed files and rejects a changed directory', async () => {
    const hash = 'a'.repeat(40);
    const api = load({
        searchTorrentioMovie: async (_, e) => [
            { infoHash: hash, title: '💾 1 GB', behaviorHints: { filename: 'S02E0' + e.episode + '.mkv' } },
        ],
        mediaBonusName: () => false,
        subtitleEpisodeIdentity: () => ({ matched: true }),
    });
    const details = {
        '/tv/1': { id: 1, name: '圆桌派', seasons: [{ season_number: 2 }] },
        '/tv/1/season/2': { episodes: [{ episode_number: 1 }, { episode_number: 2 }] },
        '/tv/1/external_ids': { imdb_id: 'tt1234567' },
    };
    const client = { get: async (path) => details[path] };
    const job = {
        workId: 1,
        type: 'tv',
        season: 2,
        targets: [
            { number: 1, hash, filename: 'expired.mkv' },
            { number: 2, hash, filename: 'S02E02.mkv' },
        ],
    };
    const sent = [],
        rejected = [];
    await api.phoneCandidates(
        job,
        client,
        () => true,
        (work, candidate) => sent.push([work.episode.episode, candidate.filename]),
        (n) => rejected.push(n)
    );
    assert.deepEqual(sent, [[2, 'S02E02.mkv']]);
    assert.deepEqual(rejected, [1]);
    await assert.rejects(
        api.phoneCandidates(
            job,
            client,
            () => false,
            () => assert.fail(),
            () => assert.fail()
        ),
        /目录/
    );
    const config = api.phoneOptions(
        { open: false, assrtKey: 'configured', thunder: true },
        { open: true, assrt: false, language: 'en' }
    );
    assert.equal(config.open, false);
    assert.equal(config.assrtKey, '');
    assert.equal(config.language, 'en');
});
