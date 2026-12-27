import { describe, it, expect } from 'vitest';
import { parseChunks } from './helpers.js';

const last = async (chunks: string[]) => (await parseChunks<{ s: string }>(chunks)).at(-1)!;

describe('Unicode escapes', () => {
    it('decodes \\uXXXX', async () => {
        expect((await last(['{"s": "\\ud55c\\uAE00 \\u00e9"}'])).s).toBe('한글 é');
    });

    it('decodes escapes in keys', async () => {
        expect(await last(['{"\\ud55c": 1}'])).toEqual({ '한': 1 });
    });

    it('joins surrogate pairs', async () => {
        expect((await last(['{"s": "\\ud83c\\udf89"}'])).s).toBe('🎉');
    });

    it('never shows half an escape or half a character', async () => {
        const results = await parseChunks<{ s?: string }>('{"s": "a\\ud83c\\udf89b"}'.split(''));
        const seen = [...new Set(results.map(result => result.s))];
        expect(seen).toEqual([undefined, '', 'a', 'a🎉', 'a🎉b']);
    });

    it('holds back half of a character cut between chunks', async () => {
        const [high, low] = '🎉'.split('');
        const results = await parseChunks<{ s: string }>(['{"s": "a' + high, low + '"}']);
        expect(results.map(result => result.s)).toEqual(['a', 'a🎉']);
    });

    it('agrees with JSON.parse wherever the text is cut', async () => {
        const json = '{"s": "\\u0001\\\\u0041\\ud83d\\ude00x\\ud83dy\\n\\"\\u0022"}';
        for (let size = 1; size <= json.length; size++) {
            const chunks = json.match(new RegExp(`[^]{1,${size}}`, 'g'))!;
            expect((await last(chunks)).s).toBe(JSON.parse(json).s);
        }
    });

    it('goes on after a broken escape', async () => {
        const result = await parseChunks<{ s: string; t: number }>(['{"s": "\\u12x\\u"', ', "t": 1}']);
        expect(result.at(-1)).toEqual({ s: '\ufffdx\ufffd', t: 1 });
    });
});
